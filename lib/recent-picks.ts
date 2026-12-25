import { cacheGet, cacheSet } from "./cache";
import { countryCodeFromName, countryName } from "./countries";
import { buildExclusions, isWatched, type WatchedKey } from "./exclusion";
import { canonicalCandidates } from "./match";
import { getCachedScores, mergeScoreCache } from "./score-cache";
import { parseFrProviders } from "./providers";
import { MIN_SCORE, TV_MIN_POPULARITY, TV_MIN_VOTES, buildAffinities, scoreCandidate, type SeedLink } from "./recommend";
import {
  discoverByCountry,
  discoverByDirector,
  genreCatalog,
  getTitle,
  hasTmdbKey,
  recommendFromSeed,
  watchProvidersFr,
  type DiscoverCandidate,
} from "./tmdb";
import type { MediaKind, ProfileView, Provider, SuggestionView, EnrichedTitle } from "./types";

/**
 * Propositions de la page « Noter » : elles partent des 20 derniers titres
 * notés (les plus récents d'abord). Pour chaque titre, TMDB donne des titres
 * proches et les autres films de sa saga, les films du même réalisateur et des
 * titres du même pays ; on retire les titres déjà vus, puis on classe avec le
 * moteur du site. Les suites de saga, les mêmes réalisateurs et les mêmes pays
 * passent en premier.
 */

/** Nombre de titres récents utilisés comme point de départ. */
export const RECENT_SEED_LIMIT = 10;
/** Nombre de propositions affichées sur la page Noter. */
export const RECENT_PICK_LIMIT = 10;
const MIN_VOTES = 20;
/** Candidats gardés avant de demander fiche et disponibilités. */
const DETAIL_LIMIT = 12;
/** Graines traitées en même temps. */
const SEED_BATCH = 5;
/** Fiches et disponibilités traitées en même temps. */
const DETAIL_BATCH = 6;
/** Version des clés de cache des propositions récentes (purge des anciennes versions). */
export const RECENT_PICKS_CACHE_VERSION = "v12";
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
    if (aw !== bw) {
      // Un titre daté passe toujours avant un titre sans date.
      if (aw && bw) return bw.localeCompare(aw);
      return aw ? -1 : 1;
    }
    return b.id.localeCompare(a.id);
  });
}

/** Réapplique le score canonique en cache à des propositions déjà calculées, sans réseau. */
async function rescorePicks(
  kind: MediaKind,
  profileId: string,
  items: SuggestionView[],
  entries: EnrichedTitle[],
): Promise<SuggestionView[]> {
  if (items.length === 0) return items;
  const scores = await getCachedScores(kind, profileId, entries, items.map((i) => i.tmdbId));
  return items
    .map((item) => {
      const score = scores.get(item.tmdbId);
      return score == null ? item : { ...item, score };
    })
    .filter((item) => item.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score);
}

export async function loadRecentPicks(
  kind: MediaKind,
  profile: ProfileView,
  recentEntries: EnrichedTitle[],
  watchedKeys: WatchedKey[],
): Promise<SuggestionView[]> {
  const seeds = recentEntries.slice(0, RECENT_SEED_LIMIT);
  if (seeds.length === 0 || !hasTmdbKey()) return [];
  const scoringEntries = profile.entries.length ? profile.entries : seeds;

  const cacheKey = `recent-picks:${RECENT_PICKS_CACHE_VERSION}:${kind}:${profile.id}:${profile.entries.length}:${watchedKeys.length}:${seeds
    .map((e) => `${e.tmdbId}:${e.rating ?? "x"}`)
    .join(",")}`;
  const cached = await cacheGet<SuggestionView[]>(cacheKey, CACHE_TTL);
  if (cached) return rescorePicks(kind, profile.id, cached, scoringEntries);

  try {
    const exclusions = buildExclusions(watchedKeys.length ? watchedKeys : profile.entries);
    const watched = new Set<number>([...profile.entries.map((e) => e.tmdbId), ...exclusions.ids]);
    const catalog = await genreCatalog(kind).catch(() => []);
    const genreNames = new Map(catalog.map((g) => [g.id, g.name]));

    // Poids de chaque graine : la plus récente compte le plus (1), la plus ancienne 0,25.
    const seedWeight = new Map<number, number>();
    seeds.forEach((s, i) => {
      seedWeight.set(s.tmdbId, seeds.length === 1 ? 1 : 1 - (i / (seeds.length - 1)) * 0.75);
    });
    /**
     * Classement interne : les titres proches des films les plus récents montent,
     * et une suite de saga récente passe devant (Dune 3 après Dune 1 et Dune 2).
     * Le score affiché reste le score de correspondance, avec un petit bonus.
     */
    const rankOf = (
      base: number,
      inCollection: boolean,
      collectionWeight: number,
      weight: number,
      directorWeight: number,
      countryWeight: number,
    ) =>
      base +
      Math.round(30 * weight) +
      (inCollection ? Math.round(24 * collectionWeight * collectionWeight) : 0) +
      Math.round(16 * directorWeight) +
      Math.round(8 * countryWeight);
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
      /** Film de la même saga qu'un film récent. */
      inCollection: boolean;
      /** Poids de la graine la plus récente qui relie ce titre. */
      weight: number;
      /** Poids de la graine récente dont la saga contient ce film (0 sinon). */
      collectionWeight: number;
      /** Titre du film récent de la même saga. */
      collectionSeed: string | null;
      /** Film du même réalisateur qu'un film récent. */
      sameDirector: boolean;
      directorSeed: string | null;
      directorWeight: number;
      /** Titre du même pays qu'un film récent. */
      countrySeed: string | null;
      countryWeight: number;
    };
    type RecInput = {
      tmdbId: number;
      title: string;
      year: number | null;
      poster: string | null;
      overview: string | null;
      genreIds: number[];
      countryCode: string | null;
      voteAverage: number;
      voteCount: number;
      popularity: number;
      inCollection: boolean;
    };
    const pool = new Map<number, PoolItem>();

    /** Ajoute un candidat au vivier, avec la graine récente qui le relie. */
    const addCandidate = (
      rec: RecInput,
      link: SeedLink,
      weight: number,
      flags?: { director?: boolean; country?: boolean },
    ) => {
      if (watched.has(rec.tmdbId) || isWatched(rec, exclusions)) return;
      // Un autre film de la saga est gardé même s'il est peu voté ou sans synopsis (suite à venir).
      if (!rec.poster) return;
      if (!rec.inCollection && (!rec.overview || rec.voteCount < MIN_VOTES)) return;
      // Séries : une série trop peu votée ou trop peu connue sur TMDB est écartée.
      if (!rec.inCollection && kind === "tv" && (rec.voteCount < TV_MIN_VOTES || rec.popularity < TV_MIN_POPULARITY)) return;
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
          inCollection: rec.inCollection,
          weight,
          collectionWeight: rec.inCollection ? weight : 0,
          collectionSeed: rec.inCollection ? link.title : null,
          sameDirector: Boolean(flags?.director),
          directorSeed: flags?.director ? link.title : null,
          directorWeight: flags?.director ? weight : 0,
          countrySeed: flags?.country ? link.title : null,
          countryWeight: flags?.country ? weight : 0,
        };
        pool.set(rec.tmdbId, item);
      } else {
        item.weight = Math.max(item.weight, weight);
        if (rec.inCollection) {
          item.inCollection = true;
          if (weight > item.collectionWeight) {
            item.collectionWeight = weight;
            item.collectionSeed = link.title;
          }
        }
        if (flags?.director && weight > item.directorWeight) {
          item.sameDirector = true;
          item.directorWeight = weight;
          item.directorSeed = link.title;
        }
        if (flags?.country && weight > item.countryWeight) {
          item.countryWeight = weight;
          item.countrySeed = link.title;
        }
        if (!item.overview && rec.overview) item.overview = rec.overview;
      }
      if (!item.seeds.some((s) => s.title === link.title)) item.seeds.push(link);
    };
    const toRec = (c: DiscoverCandidate): RecInput => ({
      tmdbId: c.tmdbId,
      title: c.title,
      year: c.year,
      poster: c.poster,
      overview: c.overview,
      genreIds: c.genreIds,
      countryCode: c.countryCode,
      voteAverage: c.voteAverage,
      voteCount: c.voteCount,
      popularity: c.popularity,
      inCollection: false,
    });

    const seedLinks = new Map<number, SeedLink>();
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
        seedLinks.set(seed.tmdbId, link);
        const weight = seedWeight.get(seed.tmdbId) ?? 0.25;
        for (const rec of recs) addCandidate(rec, link, weight);
      }
    }

    // Films des mêmes réalisateurs que les films récents (les 10 plus récents).
    if (kind === "film") {
      const directorSeeds = new Map<number, { seed: EnrichedTitle; weight: number }>();
      for (let i = 0; i < seeds.length; i += SEED_BATCH) {
        const chunk = seeds.slice(i, i + SEED_BATCH);
        const details = await Promise.all(chunk.map((s) => getTitle("film", s.tmdbId).catch(() => null)));
        details.forEach((d, idx) => {
          const dirId = d?.directorId;
          if (!dirId) return;
          const seed = chunk[idx];
          const weight = seedWeight.get(seed.tmdbId) ?? 0.25;
          const cur = directorSeeds.get(dirId);
          if (!cur || weight > cur.weight) directorSeeds.set(dirId, { seed, weight });
        });
      }
      const topDirectors = [...directorSeeds.entries()].sort((a, b) => b[1].weight - a[1].weight).slice(0, 6);
      // Les réalisateurs sont cherchés ensemble pour réduire l'attente.
      await Promise.all(
        topDirectors.map(async ([dirId, info]) => {
          const link = seedLinks.get(info.seed.tmdbId);
          if (!link) return;
          const list = await discoverByDirector(dirId, 2).catch(() => []);
          for (const c of list) addCandidate(toRec(c), link, info.weight, { director: true });
        }),
      );
    }

    // Titres des mêmes pays que les titres récents (les 5 pays les plus récents).
    const countrySeeds = new Map<string, { seed: EnrichedTitle; weight: number }>();
    for (const seed of seeds) {
      const code = seed.countryCode ?? countryCodeFromName(seed.countryName);
      if (!code) continue;
      const weight = seedWeight.get(seed.tmdbId) ?? 0.25;
      const cur = countrySeeds.get(code);
      if (!cur || weight > cur.weight) countrySeeds.set(code, { seed, weight });
    }
    const topCountries = [...countrySeeds.entries()].sort((a, b) => b[1].weight - a[1].weight).slice(0, 4);
    await Promise.all(
      topCountries.map(async ([code, info]) => {
        const link = seedLinks.get(info.seed.tmdbId);
        if (!link) return;
        const list = await discoverByCountry(kind, code, 1).catch(() => []);
        for (const c of list) addCandidate(toRec(c), link, info.weight, { country: true });
      }),
    );

    if (pool.size === 0) {
      await cacheSet(cacheKey, []);
      return [];
    }

    const affinities = buildAffinities(scoringEntries);
    const shortlist = [...pool.values()]
      .map((c) => {
        const scored = scoreCandidate(
          {
            tmdbId: c.tmdbId,
            title: c.title,
            year: c.year,
            genres: c.genres,
            countryName: c.countryName,
            voteAverage: c.voteAverage,
            voteCount: c.voteCount,
            popularity: c.popularity,
            seeds: c.seeds,
            kind,
          },
          affinities,
        );
        return {
          ...scored,
          score: scored.score,
          rank: rankOf(scored.score, c.inCollection, c.collectionWeight, c.weight, c.directorWeight, c.countryWeight),
        };
      })
      .filter((s) => s.score >= MIN_SCORE || pool.get(s.tmdbId)?.inCollection)
      .sort((a, b) => b.rank - a.rank || b.seeds.length - a.seeds.length || b.voteAverage - a.voteAverage)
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

    // Score canonique : fiche TMDB complète + Letterboxd (films) ou Series Graph (séries).
    const finalDetails = shortlist
      .map((s) => details.get(s.tmdbId))
      .filter((d): d is NonNullable<typeof d> => Boolean(d));
    const canonical = await canonicalCandidates(kind, finalDetails, { timeoutMs: 2000 });

    const finalScored = shortlist
      .filter((s) => details.has(s.tmdbId) && canonical.has(s.tmdbId))
      .map((s) => {
        const meta = pool.get(s.tmdbId)!;
        const d = details.get(s.tmdbId)!;
        const base = canonical.get(s.tmdbId)!;
        const scored = scoreCandidate({ ...base, seeds: s.seeds, kind }, affinities);
        const rank = rankOf(
          scored.score,
          meta.inCollection,
          meta.collectionWeight,
          meta.weight,
          meta.directorWeight,
          meta.countryWeight,
        );
        const reason =
          meta.inCollection && meta.collectionSeed
            ? `Même saga que ${meta.collectionSeed}, que tu as vu récemment`
            : meta.sameDirector && meta.directorSeed
              ? `Du même réalisateur que ${meta.directorSeed}, que tu as vu récemment`
              : meta.countrySeed
                ? `Même pays que ${meta.countrySeed}, que tu as vu récemment`
                : scored.reason;
        return {
          ...scored,
          title: d.title || s.title,
          year: d.year ?? s.year,
          genres: d.genres.length ? d.genres : s.genres,
          countryName: d.countryName ?? s.countryName,
          director: d.director ?? null,
          rank,
          reason,
        };
      })
      .filter((s) => s.score >= MIN_SCORE)
      .sort((a, b) => b.rank - a.rank || b.seeds.length - a.seeds.length)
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
        seedTitle: (meta.inCollection ? meta.collectionSeed : s.bestSeed?.title) ?? null,
        seedRating: (() => {
          const seedName = meta.inCollection ? meta.collectionSeed : s.bestSeed?.title;
          const seed = s.seeds.find((x) => x.title === seedName) ?? s.bestSeed;
          return seed && !seed.unrated ? seed.rating : null;
        })(),
        voteAverage: d?.voteAverage ?? meta.voteAverage,
        popularity: d?.popularity ?? meta.popularity,
        tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${s.tmdbId}`,
      };
    });

    await cacheSet(cacheKey, items);
    await mergeScoreCache(kind, profile.id, scoringEntries, new Map(items.map((item) => [item.tmdbId, item.score]))).catch(
      () => undefined,
    );
    return items;
  } catch (err) {
    console.error("[recent-picks]", kind, err);
    return [];
  }
}
