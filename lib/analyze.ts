import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { fetchLetterboxdProfile } from "./letterboxd";
import { letterboxdRating, type LetterboxdRating } from "./letterboxd-rating";
import { fetchSerializdProfile } from "./serializd";
import { parseTvTimeFile } from "./tvtime";
import { parseLetterboxdFile } from "./letterboxdImport";
import {
  TmdbError,
  enrichTitles,
  getTitle,
  hasTmdbKey,
  recommendFromSeed,
  watchProvidersFr,
} from "./tmdb";
import { parseFrProviders } from "./providers";
import { rankCandidates, type Candidate } from "./recommend";
import { buildExclusions, isWatched, normalizeTitle, type WatchedKey } from "./exclusion";
import { savePrefs } from "./prefs";
import type { EnrichedTitle, MediaKind, RawTitle, ScrapedProfile } from "./types";

export class AnalyzeError extends Error {}

const CACHE_MS = 1000 * 60 * 60 * 24; // 24 h
const MAX_SEEDS = 18;

async function assertTmdb() {
  if (!hasTmdbKey()) {
    throw new AnalyzeError(
      "Aucune clé TMDB n'est configurée : ajoute TMDB_API_KEY dans .env puis relance le serveur. Tu peux explorer la démo en attendant.",
    );
  }
}

export function sourceFor(kind: MediaKind): "letterboxd" | "serializd" {
  return kind === "film" ? "letterboxd" : "serializd";
}

export async function getStoredProfile(kind: MediaKind, source: string, username: string) {
  return db.profile.findUnique({
    where: { kind_source_username: { kind, source, username } },
    include: { entries: true, watchlist: true, suggestions: { select: { id: true } } },
  });
}

export function isFresh(fetchedAt: Date) {
  return Date.now() - fetchedAt.getTime() < CACHE_MS;
}

/**
 * Analyse un profil public : collecte, enrichissement TMDB, recommandations.
 * Le cache 24 h est respecté sauf si force = true (bouton « Actualiser »).
 */
export async function analyzeUser(
  kind: MediaKind,
  source: "letterboxd" | "serializd",
  usernameRaw: string,
  force = false,
): Promise<{ profileId: string; cached: boolean; warning?: string }> {
  const username = usernameRaw.trim();
  if (!username) throw new AnalyzeError("Indique un nom d'utilisateur.");

  const stored = await getStoredProfile(kind, source, username);
  if (stored && !force && isFresh(stored.fetchedAt) && stored.suggestions.length > 0) {
    await activate(kind, stored.id);
    return { profileId: stored.id, cached: true };
  }

  await assertTmdb();

  const scraped = source === "letterboxd" ? await fetchLetterboxdProfile(username, { includeWatchlist: true }) : await fetchSerializdProfile(username);
  const watchlistTitles = "watchlist" in scraped ? (scraped as ScrapedProfile & { watchlist: RawTitle[] }).watchlist : [];
  const result = await saveAndRecommend(kind, source, username, scraped, watchlistTitles, stored?.id);
  return { ...result, cached: false };
}

/** Import TV Time (CSV ou ZIP) — pas de collecte réseau, mêmes structures ensuite. */
export async function importTvTime(fileName: string, bytes: Uint8Array): Promise<{ profileId: string }> {
  const titles = parseTvTimeFile(fileName, bytes);
  if (!titles.length) {
    throw new AnalyzeError(
      "Aucune série reconnue dans ce fichier. Vérifie qu'il s'agit bien de l'export TV Time (CSV ou ZIP).",
    );
  }
  await assertTmdb();
  const username = fileName.replace(/\.(zip|csv)$/i, "").slice(0, 60) || "Import TV Time";
  const existing = await getStoredProfile("tv", "tvtime", username);
  return saveAndRecommend(
    "tv",
    "tvtime",
    username,
    {
      displayName: "Import TV Time",
      avatarUrl: null,
      bio: "Import du fichier d'export TV Time.",
      filmsCount: titles.length,
      titles,
      historyComplete: true,
    },
    [],
    existing?.id,
  );
}

/** Import de l'export Letterboxd (CSV ou ZIP) — tout l'historique, notes incluses. */
export async function importLetterboxd(fileName: string, bytes: Uint8Array): Promise<{ profileId: string }> {
  const parsed = parseLetterboxdFile(fileName, bytes);
  if (!parsed.titles.length) {
    throw new AnalyzeError(
      "Aucun film reconnu dans ce fichier. Utilise l'export Letterboxd (watched.csv, ratings.csv, reviews.csv) en CSV ou ZIP.",
    );
  }
  await assertTmdb();
  const username = fileName.replace(/\.(zip|csv)$/i, "").slice(0, 60) || "Import Letterboxd";
  const existing = await getStoredProfile("film", "letterboxd-csv", username);
  return saveAndRecommend(
    "film",
    "letterboxd-csv",
    username,
    {
      displayName: "Import Letterboxd",
      avatarUrl: null,
      bio: "Import de l'export CSV Letterboxd.",
      filmsCount: parsed.titles.length,
      titles: parsed.titles,
      historyComplete: parsed.complete,
    },
    [],
    existing?.id,
  );
}

/** Démo : écrit les profils et suggestions sans aucun appel réseau. */
export async function loadDemo(): Promise<{ filmProfileId: string; tvProfileId: string }> {
  const { buildDemo } = await import("./demo");
  const ids: Record<string, string> = {};
  for (const kind of ["film", "tv"] as const) {
    const data = buildDemo(kind);
    const id = `demo-${kind}`;
    await db.profile.upsert({
      where: { id },
      create: {
        id,
        kind,
        source: "demo",
        username: data.username,
        displayName: data.displayName,
        bio: data.bio,
        isDemo: true,
        totalCount: data.entries.length,
        fetchedAt: new Date(),
      },
      update: { fetchedAt: new Date(), lastError: null, totalCount: data.entries.length },
    });
    await db.entry.deleteMany({ where: { profileId: id } });
    await db.watchItem.deleteMany({ where: { profileId: id } });
    await db.suggestion.deleteMany({ where: { profileId: id } });
    await db.entry.createMany({
      data: data.entries.map((e) => ({
        profileId: id,
        tmdbId: e.tmdbId,
        title: e.title,
        year: e.year,
        rating: e.rating,
        genres: JSON.stringify(e.genres),
        countryCode: null,
        countryName: e.countryName,
      })),
    });
    await db.suggestion.createMany({
      data: data.suggestions.map((s) => ({
        profileId: id,
        tmdbId: s.tmdbId,
        mediaKind: kind,
        title: s.title,
        year: s.year,
        poster: null,
        overview: s.overview,
        genres: JSON.stringify(s.genres),
        countryName: s.countryName,
        providers: JSON.stringify(s.providers),
        score: s.score,
        reason: s.reason,
        common: s.common,
        seedTmdbId: s.seedTmdbId,
        seedTitle: s.seedTitle,
        seedRating: s.seedRating,
        voteAverage: s.voteAverage,
        voteCount: s.voteCount,
        popularity: s.popularity,
        tmdbLink: s.tmdbLink,
      })),
    });
    ids[kind] = id;
  }
  await savePrefs({ filmProfileId: ids.film, tvProfileId: ids.tv, includeWatchlist: false });
  return { filmProfileId: ids.film, tvProfileId: ids.tv };
}

async function activate(kind: MediaKind, profileId: string) {
  await savePrefs(kind === "film" ? { filmProfileId: profileId } : { tvProfileId: profileId });
}

/** Associe chaque titre lu à son identifiant TMDB quand on l'a. */
function buildWatchedKeys(raws: RawTitle[], enriched: EnrichedTitle[]): WatchedKey[] {
  const byKey = new Map<string, number>();
  for (const e of enriched) {
    byKey.set(`${normalizeTitle(e.title)}|${e.year ?? ""}`, e.tmdbId);
  }
  const found = (title: string, year: number | null) => {
    const key = normalizeTitle(title);
    for (const delta of [0, -1, 1]) {
      if (year == null && delta !== 0) continue;
      const id = byKey.get(`${key}|${year == null ? "" : year + delta}`);
      if (id) return id;
    }
    return null;
  };

  const keys = new Map<string, WatchedKey>();
  for (const raw of raws) {
    const title = normalizeTitle(raw.title);
    if (!title) continue;
    const key = `${title}|${raw.year ?? ""}`;
    if (keys.has(key)) continue;
    keys.set(key, { tmdbId: found(raw.title, raw.year), title: raw.title, year: raw.year });
  }
  return [...keys.values()];
}

async function saveAndRecommend(
  kind: MediaKind,
  source: string,
  username: string,
  scraped: ScrapedProfile,
  watchlistTitles: RawTitle[],
  existingId?: string,
): Promise<{ profileId: string; warning?: string }> {
  const profileId = existingId ?? `${kind}-${source}-${username}`.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 60);

  // Enrichissement TMDB de tout l'historique (les mieux notés d'abord).
  const report = await enrichTitles(kind, scraped.titles);
  const warnings: string[] = [];
  if (report.truncated) warnings.push("Analyse TMDB limitée à une partie des titres ; tout l'historique reste exclu.");
  if (report.unmatched > 0) warnings.push(`${report.unmatched} titre(s) non reconnu(s) par TMDB.`);

  const historyComplete = scraped.historyComplete !== false;
  const historyRead = scraped.titles.length;
  if (!historyComplete) {
    warnings.push(
      `Historique partiel : ${historyRead} titre(s) lu(s)${
        scraped.filmsCount ? ` sur ${scraped.filmsCount}` : ""
      }. Aucune recommandation n'est affichée.`,
    );
  }
  const watchedKeys = buildWatchedKeys(scraped.titles, report.titles);

  const warningText = warnings.length ? warnings.join(" ") : null;
  await db.profile.upsert({
    where: { id: profileId },
    create: {
      id: profileId,
      kind,
      source,
      username,
      displayName: scraped.displayName,
      avatarUrl: scraped.avatarUrl,
      bio: scraped.bio,
      totalCount: scraped.filmsCount ?? scraped.titles.length,
      historyRead,
      historyComplete,
      watchedKeys: JSON.stringify(watchedKeys),
      fetchedAt: new Date(),
      lastError: warningText,
    },
    update: {
      displayName: scraped.displayName,
      avatarUrl: scraped.avatarUrl,
      bio: scraped.bio,
      totalCount: scraped.filmsCount ?? scraped.titles.length,
      historyRead,
      historyComplete,
      watchedKeys: JSON.stringify(watchedKeys),
      fetchedAt: new Date(),
      lastError: warningText,
      source,
    },
  });

  await db.entry.deleteMany({ where: { profileId } });
  await db.watchItem.deleteMany({ where: { profileId } });
  await db.suggestion.deleteMany({ where: { profileId } });

  if (report.titles.length) {
    await db.entry.createMany({
      data: report.titles.map((e) => ({
        profileId,
        tmdbId: e.tmdbId,
        title: e.title,
        year: e.year,
        rating: e.rating,
        watchedAt: e.watchedAt ?? null,
        poster: e.poster,
        genres: JSON.stringify(e.genres),
        countryCode: e.countryCode,
        countryName: e.countryName,
        director: e.director ?? null,
      })),
    });
  }

  // Watchlist : on la reconnaît par titre (enrichissement léger).
  if (watchlistTitles.length) {
    const watchReport = await enrichTitles(kind, watchlistTitles, 40);
    if (watchReport.titles.length) {
      await db.watchItem.createMany({
        data: watchReport.titles.map((w) => ({
          profileId,
          tmdbId: w.tmdbId,
          title: w.title,
          year: w.year,
          poster: w.poster,
          genres: JSON.stringify(w.genres),
          countryName: w.countryName,
        })),
      });
    }
  }

  // Historique partiel : on s'arrête ici, sans aucune suggestion.
  if (!historyComplete) {
    await activate(kind, profileId);
    return { profileId, warning: warnings.join(" ") };
  }

  const watchlistIds = new Set((await db.watchItem.findMany({ where: { profileId } })).map((w) => w.tmdbId));
  const result = await buildSuggestions(kind, profileId, report.titles, watchlistIds, watchedKeys);
  await db.profile.update({ where: { id: profileId }, data: { excludedCount: result.excluded } });
  if (result.warning) warnings.push(result.warning);
  if (warnings.length) {
    await db.profile.update({ where: { id: profileId }, data: { lastError: warnings.join(" ") } });
  }

  await activate(kind, profileId);
  return { profileId, warning: warnings.length ? warnings.join(" ") : undefined };
}

/**
 * Graines = 15 à 18 titres les mieux notés (>= 7/10, soit 3,5/5).
 * Candidats = recommendations (+ similar pour les films), dédoublonnés,
 * puis score de correspondance du moteur (lib/recommend.ts).
 */
async function buildSuggestions(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  watchlistIds: Set<number>,
  watchedKeys: WatchedKey[] = [],
): Promise<{ count: number; excluded: number; warning?: string }> {
  const seeds = entries
    .filter((e) => e.rating != null && e.rating >= 7)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, MAX_SEEDS);

  if (seeds.length === 0) {
    return {
      count: 0,
      excluded: 0,
      warning:
        kind === "film"
          ? "Pas assez de notes : ajoute des notes d'au moins 3,5/5 sur Letterboxd pour lancer les recommandations."
          : "Pas assez de notes : ajoute des notes d'au moins 7/10 sur Serializd (ou TV Time) pour lancer les recommandations.",
    };
  }

  const exclusions = buildExclusions(watchedKeys);
  const watched = new Set([...entries.map((e) => e.tmdbId), ...exclusions.ids]);
  // Candidats déjà vus, retirés du pool : compteur affiché sur les listes.
  const removedSeen = new Set<number>();
  const grouped = new Map<
    number,
    {
      tmdbId: number;
      title: string;
      year: number | null;
      poster: string | null;
      overview: string | null;
      voteAverage: number;
      voteCount: number;
      popularity: number;
      seeds: { title: string; rating: number; genres: string[]; countryName: string | null }[];
    }
  >();

  // Les graines sont indépendantes : trois appels à la fois, sans dépasser TMDB.
  for (let i = 0; i < seeds.length; i += 3) {
    const chunk = seeds.slice(i, i + 3);
    const results = await Promise.all(chunk.map((seed) => recommendFromSeed(seed.tmdbId, kind).then((recs) => ({ seed, recs }))));
    for (const { seed, recs } of results) {
      for (const rec of recs) {
        if (watched.has(rec.tmdbId) || isWatched(rec, exclusions)) {
          removedSeen.add(rec.tmdbId);
          continue;
        }
        const current = grouped.get(rec.tmdbId);
        const seedLink = {
          title: seed.title,
          rating: seed.rating ?? 0,
          genres: seed.genres,
          countryName: seed.countryName,
        };
        if (current) {
          if (!current.seeds.some((s) => s.title === seed.title)) current.seeds.push(seedLink);
        } else {
          grouped.set(rec.tmdbId, { ...rec, seeds: [seedLink] });
        }
      }
    }
  }

  const eligible = [];
  for (const c of grouped.values()) {
    if (!c.poster || !c.overview || c.voteCount < 20) continue;
    if (isWatched(c, exclusions)) {
      removedSeen.add(c.tmdbId);
      continue;
    }
    eligible.push(c);
  }
  const shortlist = eligible
    .sort((a, b) => b.seeds.length - a.seeds.length || b.voteAverage - a.voteAverage)
    .slice(0, 80);

  const details = new Map<number, EnrichedTitle>();
  for (let i = 0; i < shortlist.length; i += 6) {
    const chunk = shortlist.slice(i, i + 6);
    const found = await Promise.all(
      chunk.map(async (c) => {
        try {
          const detail = await getTitle(kind, c.tmdbId);
          return [c.tmdbId, detail] as const;
        } catch {
          return null;
        }
      }),
    );
    for (const f of found) {
      if (!f) continue;
      const [, d] = f;
      details.set(f[0], {
        tmdbId: d.tmdbId,
        title: d.title,
        year: d.year,
        rating: null,
        poster: d.poster,
        genres: d.genres,
        countryCode: d.countryCode,
        countryName: d.countryName,
        director: d.director,
      });
    }
  }

  // Note Letterboxd des candidats retenus, pour la note de qualité.
  // Letterboxd ne suit que les films : les séries gardent la note TMDB seule.
  // politeFetchText sérialise les appels (~1 par seconde) et le cache de 30 jours
  // évite de relire les mêmes pages à chaque analyse.
  const letterboxd = new Map<number, LetterboxdRating>();
  if (kind === "film") {
    await Promise.all(
      shortlist.map(async (c) => {
        letterboxd.set(c.tmdbId, await letterboxdRating(c.tmdbId));
      }),
    );
  }

  const candidates: Candidate[] = shortlist
    .filter((c) => details.has(c.tmdbId))
    .map((c) => {
      const d = details.get(c.tmdbId)!;
      return {
        tmdbId: c.tmdbId,
        title: d.title || c.title,
        year: d.year ?? c.year,
        genres: d.genres,
        countryName: d.countryName,
        director: d.director,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        letterboxd: letterboxd.get(c.tmdbId) ?? null,
        seeds: c.seeds,
      };
    })
    .filter((c) => {
      if (isWatched(c, exclusions)) {
        removedSeen.add(c.tmdbId);
        return false;
      }
      return true;
    });

  // La watchlist n'est pas exclue ici : elle est stockée avec un drapeau,
  // pour que l'option « Inclure ma watchlist » fonctionne sans refaire l'analyse.
  const ranked = rankCandidates(candidates, entries, {
    watched,
    watchlist: new Set<number>(),
    minVotes: 20,
  }).slice(0, 60);

  // Les disponibilités sont indépendantes : six requêtes à la fois.
  const providerMap = new Map<number, ReturnType<typeof parseFrProviders>>();
  for (let i = 0; i < ranked.length; i += 6) {
    const chunk = ranked.slice(i, i + 6);
    await Promise.all(
      chunk.map(async (item) => {
        const raw = await watchProvidersFr(kind, item.tmdbId);
        providerMap.set(item.tmdbId, parseFrProviders(raw));
      }),
    );
  }

  const rows: Prisma.SuggestionCreateManyInput[] = [];
  for (const item of ranked) {
    const meta = grouped.get(item.tmdbId);
    if (!meta) continue;
    const detail = details.get(item.tmdbId);
    rows.push({
      profileId,
      tmdbId: item.tmdbId,
      mediaKind: kind,
      title: item.title,
      year: item.year,
      poster: meta.poster,
      overview: meta.overview,
      genres: JSON.stringify(item.genres),
      countryCode: detail?.countryCode ?? null,
      countryName: item.countryName,
      director: item.director ?? null,
      providers: JSON.stringify(providerMap.get(item.tmdbId) ?? []),
      score: item.score,
      inWatchlist: watchlistIds.has(item.tmdbId),
      reason: item.reason,
      common: item.common,
      seedTmdbId: null,
      seedTitle: item.bestSeed?.title ?? null,
      seedRating: item.bestSeed?.rating ?? null,
      voteAverage: meta.voteAverage,
      voteCount: meta.voteCount,
      popularity: meta.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${item.tmdbId}`,
    });
  }

  if (rows.length) await db.suggestion.createMany({ data: rows });

  return {
    count: rows.length,
    excluded: removedSeen.size,
    warning: rows.length === 0 ? "Aucun titre ne passe les filtres (affiche, synopsis, 20 votes minimum)." : undefined,
  };
}

/** Relance l'analyse d'un profil stocké (bouton « Actualiser »). */
export async function refreshProfile(kind: MediaKind) {
  const { getPrefs } = await import("./prefs");
  const prefs = await getPrefs();
  const id = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (!id) throw new AnalyzeError("Aucun profil à actualiser.");
  const profile = await db.profile.findUnique({ where: { id } });
  if (!profile) throw new AnalyzeError("Ce profil n'existe plus. Relance une analyse depuis l'accueil.");
  if (profile.source === "demo") throw new AnalyzeError("La démo ne se met pas à jour.");
  if (profile.source === "tvtime") throw new AnalyzeError("Un import TV Time ne se met pas à jour : réimporte le fichier.");
  return analyzeUser(kind, profile.source as "letterboxd" | "serializd", profile.username, true);
}

export { TmdbError };
