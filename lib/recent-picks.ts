import { cacheGet, cacheSet } from "./cache";
import { countryName } from "./countries";
import { buildExclusions, isWatched, type WatchedKey } from "./exclusion";
import { parseFrProviders } from "./providers";
import { MIN_SCORE, buildAffinities, scoreCandidate, type Candidate, type SeedLink } from "./recommend";
import { genreCatalog, getTitle, hasTmdbKey, recommendFromSeed, watchProvidersFr } from "./tmdb";
import type { MediaKind, ProfileView, Provider, SuggestionView, EnrichedTitle } from "./types";

/**
 * Propositions de la page « Noter » : elles partent des derniers titres ajoutés
 * (20 au plus). Pour chaque titre, TMDB donne des titres proches ; on retire
 * les titres déjà vus, puis on classe avec le moteur du site.
 */

/** Nombre de titres récents utilisés comme point de départ. */
export const RECENT_SEED_LIMIT = 20;
/** Nombre de propositions affichées sur la page Noter. */
export const RECENT_PICK_LIMIT = 24;
const MIN_VOTES = 20;
/** Candidats gardés avant de demander fiche et disponibilités. */
const DETAIL_LIMIT = 30;
/** Graines traitées en même temps. */
const SEED_BATCH = 5;
/** Fiches et disponibilités traitées en même temps. */
const DETAIL_BATCH = 6;
/** Durée de vie du résultat en base (6 h) : recalculé dès que les titres récents changent. */
const CACHE_TTL = 1000 * 60 * 60 * 6;

/**
 * Ordre « ajouté récemment » : date de vision la plus récente d'abord
 * (imports), puis ordre d'ajout dans la base (identifiants créés du plus récent au plus ancien).
 */
export function sortByRecency<T extends { id: string; watchedAt: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const aw = a.watchedAt ?? "";
    const bw = b.watchedAt ?? "";
    if (aw && bw && aw !== bw) return bw.localeCompare(aw);
    return b.id.localeCompare(a.id);
  });
}

export async function loadRecentPicks(
  kind: MediaKind,
  profile: ProfileView,
  recentEntries: EnrichedTitle[],
  watchedKeys: WatchedKey[],
): Promise<SuggestionView[]> {
  const seeds = recentEntries.slice(0, RECENT_SEED_LIMIT);
  if (seeds.length === 0 || !hasTmdbKey()) return [];

  const cacheKey = `recent-picks:v1:${kind}:${profile.id}:${profile.entries.length}:${watchedKeys.length}:${seeds
    .map((e) => `${e.tmdbId}:${e.rating ?? "x"}`)
    .join(",")}`;
  const cached = await cacheGet<SuggestionView[]>(cacheKey, CACHE_TTL);
  if (cached) return cached;

  try {
    const exclusions = buildExclusions(watchedKeys.length ? watchedKeys : profile.entries);
    const watched = new Set<number>([...profile.entries.map((e) => e.tmdbId), ...exclusions.ids]);
    const catalog = await genreCatalog(kind).catch(() => []);
    const genreNames = new Map(catalog.map((g) => [g.id, g.name]));

    type PoolItem = {
      tmdbId: number;
      title: string;
      year: number | null;
      poster: string | null;
      overview: string | null;
      genres: string[];
      countryName: string | null;
      voteAverage: number;
      voteCount: number;
      popularity: number;
      seeds: SeedLink[];
    };
    const pool = new Map<number, PoolItem>();

    for (let i = 0; i < seeds.length; i += SEED_BATCH) {
      const chunk = seeds.slice(i, i + SEED_BATCH);
      const results = await Promise.all(
        chunk.map(async (seed) => ({
          seed,
          recs: await recommendFromSeed(seed.tmdbId, kind).catch(() => []),
        })),
      );
      for (const { seed, recs } of results) {
        const link: SeedLink = {
          title: seed.title,
          rating: seed.rating ?? (kind === "film" ? 8 : 7.5),
          genres: seed.genres,
          countryName: seed.countryName,
          unrated: seed.rating == null,
        };
        for (const rec of recs) {
          if (watched.has(rec.tmdbId) || isWatched(rec, exclusions)) continue;
          if (!rec.poster || !rec.overview || rec.voteCount < MIN_VOTES) continue;
          let item = pool.get(rec.tmdbId);
          if (!item) {
            item = {
              tmdbId: rec.tmdbId,
              title: rec.title,
              year: rec.year,
              poster: rec.poster,
              overview: rec.overview,
              genres: rec.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n)),
              countryName: rec.countryCode ? countryName(rec.countryCode) : null,
              voteAverage: rec.voteAverage,
              voteCount: rec.voteCount,
              popularity: rec.popularity,
              seeds: [],
            };
            pool.set(rec.tmdbId, item);
          }
          if (!item.seeds.some((s) => s.title === link.title)) item.seeds.push(link);
        }
      }
    }

    if (pool.size === 0) {
      await cacheSet(cacheKey, []);
      return [];
    }

    const affinities = buildAffinities(profile.entries.length ? profile.entries : seeds);
    const shortlist = [...pool.values()]
      .map((c) =>
        scoreCandidate(
          {
            tmdbId: c.tmdbId,
            title: c.title,
            year: c.year,
            genres: c.genres,
            countryName: c.countryName,
            voteAverage: c.voteAverage,
            voteCount: c.voteCount,
            seeds: c.seeds,
            kind,
          },
          affinities,
        ),
      )
      .filter((s) => s.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score || b.seeds.length - a.seeds.length || b.voteAverage - a.voteAverage)
      .slice(0, DETAIL_LIMIT);

    if (shortlist.length === 0) {
      await cacheSet(cacheKey, []);
      return [];
    }

    const details = new Map<number, Awaited<ReturnType<typeof getTitle>>>();
    const providers = new Map<number, Provider[]>();
    for (let i = 0; i < shortlist.length; i += DETAIL_BATCH) {
      const chunk = shortlist.slice(i, i + DETAIL_BATCH);
      await Promise.all(
        chunk.map(async (item) => {
          const [detail, raw] = await Promise.all([
            getTitle(kind, item.tmdbId).catch(() => null),
            watchProvidersFr(kind, item.tmdbId).catch(() => null),
          ]);
          if (detail) details.set(item.tmdbId, detail);
          providers.set(item.tmdbId, parseFrProviders(raw));
        }),
      );
    }

    const finalScored = shortlist
      .map((s) => {
        const d = details.get(s.tmdbId);
        if (!d) return s;
        const candidate: Candidate = {
          ...s,
          title: d.title || s.title,
          year: d.year ?? s.year,
          genres: d.genres.length ? d.genres : s.genres,
          countryName: d.countryName ?? s.countryName,
          director: d.director ?? null,
        };
        return scoreCandidate(candidate, affinities);
      })
      .sort((a, b) => b.score - a.score || b.seeds.length - a.seeds.length)
      .slice(0, RECENT_PICK_LIMIT);

    const items: SuggestionView[] = finalScored.map((s) => {
      const meta = pool.get(s.tmdbId)!;
      const d = details.get(s.tmdbId);
      return {
        id: `recent-${kind}-${s.tmdbId}`,
        tmdbId: s.tmdbId,
        mediaKind: kind,
        title: s.title,
        year: s.year,
        poster: d?.poster ?? meta.poster,
        overview: d?.overview ?? meta.overview,
        genres: s.genres,
        countryCode: d?.countryCode ?? null,
        countryName: s.countryName,
        director: d?.director ?? s.director ?? null,
        providers: providers.get(s.tmdbId) ?? [],
        score: s.score,
        reason: s.reason,
        common: s.common,
        seedTitle: s.bestSeed?.title ?? null,
        seedRating: s.bestSeed && !s.bestSeed.unrated ? s.bestSeed.rating : null,
        voteAverage: meta.voteAverage,
        popularity: meta.popularity,
        tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${s.tmdbId}`,
      };
    });

    await cacheSet(cacheKey, items);
    return items;
  } catch (err) {
    console.error("[recent-picks]", kind, err);
    return [];
  }
}
