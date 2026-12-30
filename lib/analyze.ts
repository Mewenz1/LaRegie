import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { fetchLetterboxdProfile } from "./letterboxd";
import { canonicalCandidates } from "./match";
import { parseTvTimeFile } from "./tvtime";
import { parseTraktFile } from "./trakt";
import { parseLetterboxdFile, planDiaryImport, type DiaryCsvEntry, type DiaryResolver } from "./letterboxdImport";
import {
  TmdbError,
  discoverByCountry,
  discoverByProviders,
  enrichTitles,
  frProviderIds,
  genreCatalog,
  getTitle,
  hasTmdbKey,
  matchTitle,
  recommendFromSeed,
  watchProvidersFr,
  type DiscoverCandidate,
  type TmdbTitle,
} from "./tmdb";
import { parseFrProviders } from "./providers";
import { cacheSet } from "./cache";
import { countryCodeFromName, countryName } from "./countries";
import { buildAffinities, MIN_SCORE, rankCandidates, scoreCandidate, type Candidate } from "./recommend";
import { seriesGraphRatings } from "./seriesgraph";
import { isIsoDate, todayIso } from "./agenda";
import { averageSeasonRatings } from "./seasons";
import { buildExclusions, isWatched, normalizeTitle, type WatchedKey } from "./exclusion";
import { requireOwner } from "./owner";
import { getPrefs, platformSuggestionsKey, savePrefs } from "./prefs";
import { addToWatchlist, removeFromWatchlist, watchlistIdsFor } from "./watchlist";
import { isScoreVersionStale, markScoreVersion } from "./score-version";
import { mergeScoreCache, seedSuggestionScores } from "./score-cache";
import type { EnrichedTitle, MediaKind, RawTitle, ScrapedProfile } from "./types";

export class AnalyzeError extends Error {}

/** Profils créés par les notes étoilées du site (mode éphémère ou compte). */
export const NOTES_SOURCE = "notes";

/** Préfixe le nom interne d'un import pour que chaque propriétaire ait le sien. */
function scopedUsername(ownerId: string, name: string): string {
  return `${ownerId}~${name}`.slice(0, 80);
}

const CACHE_MS = 1000 * 60 * 60 * 24; // 24 h
const MAX_SEEDS = 30;

/** Note minimale d'une graine : 4,5/5 (9/10) pour les films, 7/10 pour les séries. */
const MIN_SEED_RATING: Record<MediaKind, number> = { film: 9, tv: 7 };

/** Découvertes pays ajoutées au vivier principal. */
const COUNTRY_DISCOVERY_LIMIT = 12;

/**
 * Nombre de candidats dont on demande la note Letterboxd complète pour le film.
 * Letterboxd répond une requête à la fois (~1 s) : on note d'abord les meilleurs
 * candidats pour que les 60 suggestions enregistrées aient toutes la note complète.
 */
const LETTERBOXD_POOL_LIMIT = 72;
const COUNTRY_DISCOVERY_PAGES = 2;
const COUNTRY_POOL_LIMIT = 30;

async function assertTmdb() {
  if (!hasTmdbKey()) {
    throw new AnalyzeError(
      "Aucune clé TMDB n'est configurée : ajoute TMDB_API_KEY dans .env puis relance le serveur. Tu peux explorer la démo en attendant.",
    );
  }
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
  source: "letterboxd",
  usernameRaw: string,
  force = false,
): Promise<{ profileId: string; cached: boolean; warning?: string }> {
  const username = usernameRaw.trim();
  if (!username) throw new AnalyzeError("Indique un nom d'utilisateur.");
  const { ownerId } = await requireOwner();

  const stored = await getStoredProfile(kind, source, username);
  if (stored && !force && isFresh(stored.fetchedAt) && stored.suggestions.length > 0) {
    await activate(kind, stored.id, ownerId);
    return { profileId: stored.id, cached: true };
  }

  await assertTmdb();

  const scraped = await fetchLetterboxdProfile(username, { includeWatchlist: true });
  const watchlistTitles = "watchlist" in scraped ? (scraped as ScrapedProfile & { watchlist: RawTitle[] }).watchlist : [];
  const result = await saveAndRecommend(kind, source, username, scraped, watchlistTitles, ownerId, stored?.id);
  return { ...result, cached: false };
}

/** Import TV Time (CSV ou ZIP) — pas de collecte réseau, mêmes structures ensuite. */
export async function importTvTime(
  fileName: string,
  bytes: Uint8Array,
): Promise<{ profileId: string; titles: number }> {
  const titles = parseTvTimeFile(fileName, bytes);
  if (!titles.length) {
    throw new AnalyzeError(
      "Aucune série reconnue dans ce fichier. Vérifie qu'il s'agit bien de l'export TV Time (CSV ou ZIP).",
    );
  }
  await assertTmdb();
  const { ownerId } = await requireOwner();
  const username = scopedUsername(ownerId, fileName.replace(/\.(zip|csv)$/i, "").slice(0, 60) || "Import TV Time");
  const existing = await getStoredProfile("tv", "tvtime", username);
  const saved = await saveAndRecommend(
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
    ownerId,
    existing?.id,
  );
  return { ...saved, titles: titles.length };
}

/** Import de l'export Trakt (ZIP JSON) — séries vues et notes sur 10. */
export async function importTrakt(
  fileName: string,
  bytes: Uint8Array,
): Promise<{ profileId: string; titles: number }> {
  const parsed = parseTraktFile(fileName, bytes);
  if (!parsed.titles.length) {
    throw new AnalyzeError(
      "Aucune série reconnue dans ce fichier. Vérifie qu'il s'agit bien de l'export Trakt (Settings → Data → Raw Export, fichier ZIP).",
    );
  }
  if (!parsed.complete) {
    throw new AnalyzeError(
      "Le fichier ne contient pas l'historique des séries vues (watched-shows.json). Utilise le ZIP complet de Trakt (Settings → Data → Raw Export).",
    );
  }
  await assertTmdb();
  const { ownerId } = await requireOwner();
  const username = scopedUsername(ownerId, fileName.replace(/\.(zip|json)$/i, "").slice(0, 60) || "Import Trakt");
  const existing = await getStoredProfile("tv", "trakt", username);
  const saved = await saveAndRecommend(
    "tv",
    "trakt",
    username,
    {
      displayName: "Import Trakt",
      avatarUrl: null,
      bio: "Import du fichier d'export Trakt.",
      filmsCount: parsed.titles.length,
      titles: parsed.titles,
      historyComplete: true,
    },
    [],
    ownerId,
    existing?.id,
  );
  return { ...saved, titles: parsed.titles.length };
}

/** Import de l'export Letterboxd (CSV ou ZIP) — tout l'historique, notes incluses. */
export async function importLetterboxd(
  fileName: string,
  bytes: Uint8Array,
): Promise<{
  profileId: string;
  titles: number;
  watchlistAdded: number;
  diary?: DiaryImportResult;
  warning?: string;
}> {
  const parsed = parseLetterboxdFile(fileName, bytes);
  if (!parsed.titles.length) {
    const seen = parsed.files.length
      ? `Fichiers CSV lus : ${parsed.files.join(", ")}.`
      : "Aucun fichier CSV trouvé dans ce ZIP.";
    throw new AnalyzeError(
      `${seen} Il faut le watched.csv de l'export Letterboxd (Settings → Data → Export your data).`,
    );
  }
  await assertTmdb();
  const { ownerId } = await requireOwner();
  const username = scopedUsername(ownerId, fileName.replace(/\.(zip|csv)$/i, "").slice(0, 60) || "Import Letterboxd");
  const existing = await getStoredProfile("film", "letterboxd-csv", username);
  const saved = await saveAndRecommend(
    "film",
    "letterboxd-csv",
    username,
    {
      // profile.csv de l'export donne le nom du compte Letterboxd.
      displayName: parsed.username ?? "Import Letterboxd",
      avatarUrl: null,
      bio: "Import de l'export CSV Letterboxd.",
      filmsCount: parsed.titles.length,
      titles: parsed.titles,
      historyComplete: parsed.complete,
    },
    [],
    ownerId,
    existing?.id,
  );

  // watchlist.csv : les films à voir plus tard vont dans la watchlist du propriétaire.
  let watchlistAdded = 0;
  if (parsed.watchlist.length) {
    const watchReport = await enrichTitles("film", parsed.watchlist, 40).catch(() => null);
    if (watchReport) {
      for (const w of watchReport.titles) {
        await addToWatchlist(ownerId, "film", {
          tmdbId: w.tmdbId,
          title: w.title,
          year: w.year,
          poster: w.poster,
        });
        watchlistAdded += 1;
      }
    }
  }
  // diary.csv du ZIP : séances datées et notes ajoutées à l'agenda du profil actif.
  const diary = parsed.diary.length ? await importDiaryToAgenda(ownerId, parsed.diary) : undefined;
  return { ...saved, titles: parsed.titles.length, watchlistAdded, diary };
}

export type DiaryImportResult = {
  /** Séances ajoutées à l'agenda (films datés ou nouveaux films ajoutés). */
  added: number;
  /** Séances ignorées parce que le jour a déjà une activité dans l'agenda. */
  skippedDays: number;
  /** Séances ignorées parce que le film a déjà une date. */
  skippedDated: number;
  /** Notes du diary ajoutées à des films qui n'en avaient pas. */
  rated: number;
  /** Séances dont le film n'a pas été reconnu sur TMDB. */
  unknown: number;
  /** Nombre de séances lues dans le fichier. */
  total: number;
};

/**
 * Ajoute diary.csv à l'agenda des films du profil actif :
 * - un jour qui a déjà un film dans l'agenda est ignoré (rien n'est ajouté) ;
 * - un film déjà vu sans date reçoit le jour de sa séance ;
 * - un film absent de l'historique est ajouté aux films vus puis daté (le titre
 *   anglais du diary est retrouvé sur TMDB, même si l'historique est en français) ;
 * - un film déjà daté garde sa date.
 */
export async function importDiaryToAgenda(ownerId: string, diary: DiaryCsvEntry[]): Promise<DiaryImportResult> {
  const prefs = await getPrefs(ownerId);
  let profile = prefs.filmProfileId
    ? await db.profile.findUnique({
        where: { id: prefs.filmProfileId },
        select: { id: true, source: true, watchedKeys: true, totalCount: true },
      })
    : null;
  // Profil actif absent ou démo : on passe par le profil « notes ».
  if (!profile || profile.source === "demo") {
    const notes = await findNotesProfile("film", ownerId);
    const id = notes?.id ?? notesProfileId(ownerId, "film");
    if (!notes) {
      await db.profile.create({
        data: {
          id,
          kind: "film",
          source: NOTES_SOURCE,
          username: ownerId,
          displayName: "Mes notes",
          bio: "Films notés sur le site (étoiles sur 5).",
          totalCount: 0,
          historyRead: 0,
          historyComplete: true,
        },
      });
    }
    await activate("film", id, ownerId);
    profile = { id, source: NOTES_SOURCE, watchedKeys: "[]", totalCount: 0 };
  }
  const target = profile;

  const entries = await db.entry.findMany({
    where: { profileId: target.id },
    select: { tmdbId: true, title: true, year: true, watchedAt: true, rating: true },
  });
  // Titres absents de l'historique : retrouvés sur TMDB (titre + année).
  const details = new Map<number, TmdbTitle>();
  const resolve: DiaryResolver = async (title, year) => {
    try {
      const found = await matchTitle("film", { title, year, rating: null, watchedAt: null });
      if (!found) return null;
      details.set(found.tmdbId, found);
      return found.tmdbId;
    } catch {
      return null;
    }
  };
  const plan = await planDiaryImport(entries, diary, resolve);
  const updates = new Map(plan.updates.map((u) => [u.tmdbId, u.date]));
  const ratings = new Map(plan.ratings.map((r) => [r.tmdbId, r.rating]));
  // Les notes du diary complètent seulement les films qui n'ont pas encore de note.
  const unrated = new Set(entries.filter((e) => e.rating == null).map((e) => e.tmdbId));
  const rated = new Set<number>();

  // Détails TMDB des nouveaux films (fiche déjà en cache après la recherche, sinon fiche directe).
  const additions: { tmdbId: number; date: string; detail: TmdbTitle }[] = [];
  let unknown = plan.unknown;
  for (const a of plan.additions) {
    const detail = details.get(a.tmdbId) ?? (await getTitle("film", a.tmdbId).catch(() => null));
    if (detail) additions.push({ ...a, detail });
    else unknown += 1;
  }

  const ops = [];
  if (updates.size || unrated.size) {
    const notes = await findNotesProfile("film", ownerId).catch(() => null);
    const notesIds = new Set<number>();
    const notesWanted = [...updates.keys(), ...[...ratings.keys()].filter((id) => unrated.has(id))];
    if (notes && notes.id !== target.id && notesWanted.length) {
      const notesRows = await db.entry.findMany({
        where: { profileId: notes.id, tmdbId: { in: notesWanted } },
        select: { tmdbId: true },
      });
      for (const r of notesRows) notesIds.add(r.tmdbId);
    }
    for (const [tmdbId, date] of updates) {
      const rating = unrated.has(tmdbId) ? ratings.get(tmdbId) : undefined;
      if (rating != null) rated.add(tmdbId);
      ops.push(
        db.entry.update({
          where: { profileId_tmdbId: { profileId: target.id, tmdbId } },
          data: { watchedAt: date, ...(rating != null ? { rating } : {}) },
        }),
      );
      if (notes && notes.id !== target.id && notesIds.has(tmdbId)) {
        ops.push(
          db.entry.update({
            where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
            data: { watchedAt: date },
          }),
        );
      }
    }
    // Films déjà datés (ou d'un jour déjà rempli) : on ajoute seulement la note manquante.
    const additionIds = new Set(plan.additions.map((a) => a.tmdbId));
    for (const [tmdbId, rating] of ratings) {
      if (!unrated.has(tmdbId) || updates.has(tmdbId) || additionIds.has(tmdbId)) continue;
      rated.add(tmdbId);
      ops.push(
        db.entry.update({
          where: { profileId_tmdbId: { profileId: target.id, tmdbId } },
          data: { rating },
        }),
      );
    }
  }
  if (ops.length) await db.$transaction(ops);

  if (additions.length) {
    for (const a of additions) {
      if (ratings.get(a.tmdbId) != null) rated.add(a.tmdbId);
    }
    await db.entry.createMany({
      data: additions.map((a) => ({
        profileId: target.id,
        tmdbId: a.tmdbId,
        title: a.detail.title,
        year: a.detail.year,
        rating: ratings.get(a.tmdbId) ?? null,
        watchedAt: a.date,
        poster: a.detail.poster,
        genres: JSON.stringify(a.detail.genres),
        countryCode: a.detail.countryCode,
        countryName: a.detail.countryName,
        director: a.detail.director,
      })),
    });
    const ids = additions.map((a) => a.tmdbId);
    await db.suggestion.deleteMany({ where: { profileId: target.id, tmdbId: { in: ids } } }).catch(() => undefined);
    await db.watchlistItem.deleteMany({ where: { ownerId, kind: "film", tmdbId: { in: ids } } }).catch(() => undefined);
    if (target.source === NOTES_SOURCE) {
      await syncNotesProfile(target.id, true);
    } else {
      const keys = parseWatchedKeys(target.watchedKeys);
      const seen = new Set(keys.map((k) => k.tmdbId));
      for (const a of additions) {
        if (!seen.has(a.tmdbId)) keys.push({ tmdbId: a.tmdbId, title: a.detail.title, year: a.detail.year });
      }
      await db.profile.update({
        where: { id: target.id },
        data: {
          watchedKeys: JSON.stringify(keys),
          totalCount: { increment: additions.length },
          prefsDirty: true,
        },
      });
    }
  }

  return {
    added: updates.size + additions.length,
    skippedDays: plan.skippedDays,
    skippedDated: plan.skippedDated,
    rated: rated.size,
    unknown,
    total: plan.total,
  };
}

/** Démo : écrit les profils et suggestions sans aucun appel réseau. */
export async function loadDemo(): Promise<{ filmProfileId: string; tvProfileId: string }> {
  const { ownerId } = await requireOwner();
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
        director: s.director,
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
  await savePrefs({ filmProfileId: ids.film, tvProfileId: ids.tv, includeWatchlist: false }, ownerId);
  return { filmProfileId: ids.film, tvProfileId: ids.tv };
}

async function activate(kind: MediaKind, profileId: string | null, ownerId?: string) {
  await savePrefs(kind === "film" ? { filmProfileId: profileId } : { tvProfileId: profileId }, ownerId);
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
  ownerId: string,
  existingId?: string,
): Promise<{ profileId: string; warning?: string }> {
  const profileId = existingId ?? `${kind}-${source}-${username}`.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 60);

  // Enrichissement TMDB de tout l'historique (les mieux notés d'abord).
  const report = await enrichTitles(kind, scraped.titles);
  const warnings: string[] = [];
  if (report.truncated) warnings.push("Analyse TMDB limitée à une partie des titres ; tout l'historique reste exclu.");

  const historyComplete = scraped.historyComplete !== false;
  const historyRead = scraped.titles.length;
  if (!historyComplete) {
    warnings.push(
      `Historique partiel : ${historyRead} titre${historyRead > 1 ? "s" : ""} lu${historyRead > 1 ? "s" : ""}${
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

  // Les séances « revoir » et coups de cœur déjà enregistrés sont gardés lors d'une nouvelle analyse.
  const previousRows = await db.entry
    .findMany({
      where: { profileId },
      select: { tmdbId: true, rewatchCount: true, favorite: true, cinema: true, cinemaNote: true },
    })
    .catch(() => []);
  const previousRewatches = new Map(previousRows.filter((e) => e.rewatchCount > 0).map((e) => [e.tmdbId, e.rewatchCount]));
  const previousFavorites = new Set(previousRows.filter((e) => e.favorite).map((e) => e.tmdbId));
  const previousCinema = new Set(previousRows.filter((e) => e.cinema).map((e) => e.tmdbId));
  const previousCinemaNotes = new Map(
    previousRows.filter((e) => e.cinemaNote && e.cinemaNote.trim()).map((e) => [e.tmdbId, e.cinemaNote as string]),
  );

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
        rewatchCount: previousRewatches.get(e.tmdbId) ?? 0,
        favorite: e.favorite === true || previousFavorites.has(e.tmdbId),
        cinema: previousCinema.has(e.tmdbId),
        cinemaNote: previousCinemaNotes.get(e.tmdbId) ?? null,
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
    await markScoreVersion(kind, profileId);
    await activate(kind, profileId, ownerId);
    return { profileId, warning: warnings.join(" ") };
  }

  const watchlistIds = new Set((await db.watchItem.findMany({ where: { profileId } })).map((w) => w.tmdbId));
  const result = await buildSuggestions(kind, profileId, report.titles, watchlistIds, watchedKeys);
  await seedSuggestionScores(
    kind,
    profileId,
    report.titles,
    result.rows.map((r) => ({ tmdbId: r.tmdbId, score: r.score ?? 0 })),
  );
  await db.profile.update({ where: { id: profileId }, data: { excludedCount: result.excluded } });
  if (result.warning) warnings.push(result.warning);
  if (warnings.length) {
    await db.profile.update({ where: { id: profileId }, data: { lastError: warnings.join(" ") } });
  }

  await markScoreVersion(kind, profileId);
  await activate(kind, profileId, ownerId);
  return { profileId, warning: warnings.length ? warnings.join(" ") : undefined };
}

/**
 * Choisit les graines : les mieux notées, en couvrant d'abord les genres et
 * les réalisateurs du profil, puis en complétant avec les mieux notées.
 * Une graine sert seulement à demander des titres proches à TMDB.
 */
export function pickSeeds(
  entries: EnrichedTitle[],
  kind: MediaKind,
  limit = MAX_SEEDS,
  minRatingOverride?: number,
): EnrichedTitle[] {
  const minRating = minRatingOverride ?? MIN_SEED_RATING[kind];
  const eligible = entries
    .filter((e) => e.rating != null && e.rating >= minRating)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  if (eligible.length <= limit) return eligible;

  const picked: EnrichedTitle[] = [];
  const pickedIds = new Set<number>();
  const add = (entry: EnrichedTitle) => {
    if (picked.length >= limit || pickedIds.has(entry.tmdbId)) return;
    picked.push(entry);
    pickedIds.add(entry.tmdbId);
  };

  // 1. Un titre par genre, en commençant par les genres les plus rares.
  const genreCount = new Map<string, number>();
  for (const entry of eligible) for (const g of entry.genres) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
  const coveredGenres = new Set<string>();
  const genres = [...genreCount.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "fr"));
  for (const [genre] of genres) {
    if (picked.length >= limit) break;
    if (coveredGenres.has(genre)) continue;
    const best = eligible.find((e) => e.genres.includes(genre) && !pickedIds.has(e.tmdbId));
    if (!best) continue;
    add(best);
    for (const g of best.genres) coveredGenres.add(g);
  }

  // 2. Un titre par réalisateur encore absent, les plus présents d'abord.
  const directorCount = new Map<string, number>();
  for (const entry of eligible) {
    if (entry.director) directorCount.set(entry.director, (directorCount.get(entry.director) ?? 0) + 1);
  }
  const directors = [...directorCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  for (const [director] of directors) {
    if (picked.length >= limit) break;
    if (picked.some((e) => e.director === director)) continue;
    const best = eligible.find((e) => e.director === director && !pickedIds.has(e.tmdbId));
    if (best) add(best);
  }

  // 3. Compléter avec les mieux notées restantes.
  for (const entry of eligible) {
    if (picked.length >= limit) break;
    add(entry);
  }
  return picked;
}

/** Pays les plus aimés du profil, en code ISO, pour la découverte TMDB. */
function topCountries(entries: EnrichedTitle[], limit: number): string[] {
  const weights = new Map<string, number>();
  for (const entry of entries) {
    // Un titre vu sans note ne compte pas dans les recommandations.
    if (entry.rating == null) continue;
    const code = entry.countryCode ?? countryCodeFromName(entry.countryName);
    if (!code) continue;
    const weight = Math.max(0.4, entry.rating / 10);
    weights.set(code, (weights.get(code) ?? 0) + weight);
  }
  return [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([code]) => code);
}

/**
 * Graines = jusqu'à 30 titres, notés au moins 4,5/5 (films) ou 7/10 (séries).
 * Candidats = recommendations (+ similar pour les films) + découvertes par pays,
 * dédoublonnés, puis score de correspondance du moteur (lib/recommend.ts).
 */
type BuildOptions = {
  /** Note minimale d'une graine (sur 10). Par défaut celle de la source. */
  seedMinRating?: number;
  /**
   * N'écrit pas les propositions tout de suite : elles sont renvoyées dans `rows`
   * pour un remplacement atomique (l'ancienne liste reste visible pendant le calcul).
   */
  deferWrite?: boolean;
};

type BuiltSuggestions = {
  count: number;
  excluded: number;
  warning?: string;
  rows: Prisma.SuggestionCreateManyInput[];
};

async function buildSuggestions(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  watchlistIds: Set<number>,
  watchedKeys: WatchedKey[] = [],
  options: BuildOptions = {},
): Promise<BuiltSuggestions> {
  const seeds = pickSeeds(entries, kind, MAX_SEEDS, options.seedMinRating);

  if (seeds.length === 0) {
    return {
      rows: [],
      count: 0,
      excluded: 0,
      warning:
        options.seedMinRating !== undefined
          ? "Note quelques titres avec au moins 3 étoiles pour lancer les recommandations."
          : kind === "film"
            ? "Pas assez de notes : ajoute des notes d'au moins 4,5/5 sur Letterboxd pour lancer les recommandations."
            : "Pas assez de notes : ajoute des notes d'au moins 7/10 (TV Time, Trakt ou étoiles sur le site) pour lancer les recommandations.",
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

  // Découvertes par pays : les pays les plus aimés du profil, pour ne pas
  // dépendre seulement des « similaires » de TMDB.
  const affinities = buildAffinities(entries);
  const genreNames = new Map((await genreCatalog(kind)).map((g) => [g.id, g.name]));
  const countryIds = new Set<number>();
  const countryScore = new Map<number, number>();
  const countryCodes = new Set(topCountries(entries, COUNTRY_DISCOVERY_LIMIT));
  // Les pays des graines sont aussi explorés : un film aimé isolé (Iran, par
  // exemple) ne doit pas rester hors du vivier.
  for (const seed of seeds) {
    const code = seed.countryCode ?? countryCodeFromName(seed.countryName);
    if (code) countryCodes.add(code);
  }
  for (const code of [...countryCodes].slice(0, 20)) {
    let list: DiscoverCandidate[];
    try {
      list = await discoverByCountry(kind, code, COUNTRY_DISCOVERY_PAGES);
    } catch {
      continue;
    }
    for (const c of list) {
      if (grouped.has(c.tmdbId)) continue;
      if (!c.poster || !c.overview || c.voteCount < 20) continue;
      if (isWatched(c, exclusions)) {
        removedSeen.add(c.tmdbId);
        continue;
      }
      const genres = c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
      const candidate: Candidate = {
        tmdbId: c.tmdbId,
        title: c.title,
        year: c.year,
        genres,
        countryName: c.countryCode ? countryName(c.countryCode) : countryName(code),
        kind,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        seeds: [],
      };
      grouped.set(c.tmdbId, {
        tmdbId: c.tmdbId,
        title: c.title,
        year: c.year,
        poster: c.poster,
        overview: c.overview,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        popularity: c.popularity,
        seeds: [],
      });
      countryIds.add(c.tmdbId);
      countryScore.set(c.tmdbId, scoreCandidate(candidate, affinities).score);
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
  const seedShortlist = eligible
    .filter((c) => !countryIds.has(c.tmdbId))
    .sort((a, b) => b.seeds.length - a.seeds.length || b.voteAverage - a.voteAverage)
    .slice(0, 80);

  // Les découvertes pays sont notées avant les détails : on garde les meilleures.
  const countryShortlist = [...countryIds]
    .map((id) => grouped.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .sort((a, b) => (countryScore.get(b.tmdbId) ?? 0) - (countryScore.get(a.tmdbId) ?? 0))
    .slice(0, COUNTRY_POOL_LIMIT);

  const shortlist = [...seedShortlist, ...countryShortlist];
  // La note communautaire Series Graph entre dans la qualité des séries.
  const seriesGraph = kind === "tv" ? await seriesGraphRatings(shortlist.map((c) => c.tmdbId)) : null;

  const details = new Map<number, EnrichedTitle>();
  const tmdbDetails = new Map<number, TmdbTitle>();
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
      tmdbDetails.set(f[0], d);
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

  const candidates: Candidate[] = shortlist
    .filter((c) => details.has(c.tmdbId) && tmdbDetails.has(c.tmdbId))
    .map((c) => {
      const d = tmdbDetails.get(c.tmdbId)!;
      return {
        tmdbId: c.tmdbId,
        title: d.title || c.title,
        year: d.year ?? c.year,
        genres: d.genres,
        countryName: d.countryName,
        director: d.director,
        kind,
        voteAverage: d.voteAverage,
        voteCount: d.voteCount,
        popularity: d.popularity,
        seriesGraph: seriesGraph?.get(c.tmdbId) ?? null,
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

  const rankOptions = { watched, watchlist: new Set<number>(), minVotes: 20 };
  // La watchlist n'est pas exclue ici : elle est stockée avec un drapeau,
  // pour que l'option « Inclure ma watchlist » fonctionne sans refaire l'analyse.
  // Films : première passe sans Letterboxd pour choisir les candidats à noter,
  // puis note Letterboxd complète (cache 30 jours) et classement définitif.
  if (kind === "film") {
    const pool = rankCandidates(candidates, entries, rankOptions)
      .filter((c) => c.score >= MIN_SCORE - 5)
      .slice(0, LETTERBOXD_POOL_LIMIT);
    const poolDetails = pool
      .map((c) => tmdbDetails.get(c.tmdbId))
      .filter((d): d is TmdbTitle => Boolean(d));
    const canonical = await canonicalCandidates("film", poolDetails);
    for (const candidate of candidates) {
      const rated = canonical.get(candidate.tmdbId);
      if (rated) candidate.letterboxd = rated.letterboxd ?? null;
    }
  }
  const ranked = rankCandidates(candidates, entries, rankOptions)
    .filter((c) => c.score >= MIN_SCORE)
    .slice(0, 60);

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
    const full = tmdbDetails.get(item.tmdbId);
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
      voteAverage: full?.voteAverage ?? meta.voteAverage,
      voteCount: full?.voteCount ?? meta.voteCount,
      popularity: full?.popularity ?? meta.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${item.tmdbId}`,
    });
  }

  if (!options.deferWrite && rows.length) await db.suggestion.createMany({ data: rows });

  return {
    rows,
    count: rows.length,
    excluded: removedSeen.size,
    warning:
      rows.length === 0
        ? "Aucun titre ne passe les filtres (affiche, synopsis, 20 votes, 50 % de correspondance)."
        : undefined,
  };
}

function parseWatchedKeys(raw: string | null): WatchedKey[] {
  try {
    const value: unknown = JSON.parse(raw || "[]");
    return Array.isArray(value) ? (value as WatchedKey[]) : [];
  } catch {
    return [];
  }
}

function parseGenres(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Recalcule les recommandations d'un profil déjà stocké, sans nouvelle collecte.
 * Sert aux imports CSV/ZIP, dont la première analyse a pu s'arrêter en chemin.
 */
export async function rebuildProfile(kind: MediaKind, profileId: string, ownerId?: string, activateProfile = true) {
  const profile = await db.profile.findUnique({ where: { id: profileId } });
  if (!profile) throw new AnalyzeError("Ce profil n'existe plus. Réimporte ton fichier depuis l'accueil.");
  if (profile.source === "demo") throw new AnalyzeError("La démo ne se met pas à jour.");

  const rows = await db.entry.findMany({ where: { profileId } });
  if (!rows.length) throw new AnalyzeError("Ce profil n'a aucun titre enregistré. Réimporte ton fichier.");
  const buildOptions = profile.source === NOTES_SOURCE ? { seedMinRating: 6 } : undefined;
  const entries: EnrichedTitle[] = rows.map((r) => ({
    tmdbId: r.tmdbId,
    title: r.title,
    year: r.year,
    rating: r.rating,
    watchedAt: r.watchedAt,
    poster: r.poster,
    genres: parseGenres(r.genres),
    countryCode: r.countryCode,
    countryName: r.countryName,
    director: r.director,
  }));

  const watchedKeys = parseWatchedKeys(profile.watchedKeys);
  const legacyWatchlist = (await db.watchItem.findMany({ where: { profileId } })).map((w) => w.tmdbId);
  const ownerWatchlist = ownerId ? [...(await watchlistIdsFor(ownerId, kind))] : [];
  const watchlistIds = new Set([...legacyWatchlist, ...ownerWatchlist]);
  // Calcul d'abord, remplacement ensuite : l'ancienne liste reste affichée pendant
  // le recalcul (qui peut durer une minute) et si le calcul échoue.
  const result = await buildSuggestions(kind, profileId, entries, watchlistIds, watchedKeys, {
    ...buildOptions,
    deferWrite: true,
  });
  await db.$transaction([
    db.suggestion.deleteMany({ where: { profileId } }),
    ...(result.rows.length ? [db.suggestion.createMany({ data: result.rows })] : []),
  ]);
  await db.profile.update({
    where: { id: profileId },
    data: {
      fetchedAt: new Date(),
      excludedCount: result.excluded,
      prefsDirty: false,
      lastError: result.warning ?? (profile.source === NOTES_SOURCE ? null : profile.lastError),
    },
  });
  await markScoreVersion(kind, profileId);
  await seedSuggestionScores(
    kind,
    profileId,
    entries,
    result.rows.map((r) => ({ tmdbId: r.tmdbId, score: r.score ?? 0 })),
  );
  if (activateProfile) await activate(kind, profileId, ownerId);
  return { profileId, count: result.count, warning: result.warning };
}

/** Relance l'analyse d'un profil stocké (bouton « Actualiser »). */
export async function refreshProfile(kind: MediaKind) {
  const { ownerId } = await requireOwner();
  const prefs = await getPrefs(ownerId);
  const id = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (!id) throw new AnalyzeError("Aucun profil à actualiser.");
  const profile = await db.profile.findUnique({ where: { id } });
  if (!profile) throw new AnalyzeError("Ce profil n'existe plus. Relance une analyse depuis l'accueil.");
  if (profile.source === "demo") throw new AnalyzeError("La démo ne se met pas à jour.");
  // Import CSV/ZIP ou notes : pas de collecte à refaire, on recalcule depuis la base.
  if (
    profile.source === "letterboxd-csv" ||
    profile.source === "tvtime" ||
    profile.source === "trakt" ||
    profile.source === NOTES_SOURCE
  ) {
    return rebuildProfile(kind, profile.id, ownerId);
  }
  if (profile.source === "letterboxd") return analyzeUser(kind, "letterboxd", profile.username, true);
  throw new AnalyzeError(
    "Cette ancienne analyse par pseudo n'est plus disponible. Importe ton export Letterboxd, TV Time ou Trakt depuis l'accueil.",
  );
}

/* ----------------- Notes étoilées (compte éphémère ou compte) ----------------- */

function notesProfileId(ownerId: string, kind: MediaKind): string {
  return `${ownerId}-notes-${kind}`.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 80);
}

/** Profil « notes » d'un propriétaire pour ce type (ou null s'il n'a encore rien noté). */
export async function findNotesProfile(kind: MediaKind, ownerId: string) {
  return db.profile.findUnique({ where: { kind_source_username: { kind, source: NOTES_SOURCE, username: ownerId } } });
}

/**
 * Met à jour le nombre de titres notés et la liste des titres exclus.
 * `markDirty` signale que les préférences restent à recalculer (bouton « Actualiser les préférences »).
 */
export async function syncNotesProfile(profileId: string, markDirty = false): Promise<number> {
  const rows = await db.entry.findMany({
    where: { profileId },
    select: { tmdbId: true, title: true, year: true },
  });
  const watchedKeys: WatchedKey[] = rows.map((r) => ({ tmdbId: r.tmdbId, title: r.title, year: r.year }));
  await db.profile.update({
    where: { id: profileId },
    data: {
      totalCount: rows.length,
      historyRead: rows.length,
      historyComplete: true,
      watchedKeys: JSON.stringify(watchedKeys),
      ...(markDirty ? { prefsDirty: true } : {}),
    },
  });
  return rows.length;
}

/** Le profil « notes » devient actif s'il n'y en a pas, ou s'il remplace la démo / un autre profil notes. */
async function shouldActivateNotes(ownerId: string, kind: MediaKind, profileId: string): Promise<boolean> {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (!activeId || activeId === profileId) return true;
  const active = await db.profile.findUnique({ where: { id: activeId }, select: { source: true } });
  return !active || active.source === NOTES_SOURCE || active.source === "demo";
}

/**
 * Note un film ou une série (0,5 à 5 étoiles par demi-étoile, stockées sur 10 comme un import).
 * N'enregistre que la note, sans recalculer les propositions : le titre sort juste
 * des listes. Le calcul se fait au clic sur « Actualiser les préférences ».
 */
export async function rateTitle(ownerId: string, kind: MediaKind, tmdbId: number, stars: number) {
  if (!Number.isFinite(stars) || stars < 0.5 || stars > 5) {
    throw new AnalyzeError("La note doit être comprise entre 0,5 et 5 étoiles.");
  }
  const half = Math.round(stars * 2) / 2;
  await assertTmdb();
  const detail = await getTitle(kind, tmdbId).catch((err) => {
    if (err instanceof TmdbError) throw err;
    throw new AnalyzeError("Ce titre est introuvable sur TMDB.");
  });
  const existing = await findNotesProfile(kind, ownerId);
  const profileId = existing?.id ?? notesProfileId(ownerId, kind);
  if (!existing) {
    await db.profile.create({
      data: {
        id: profileId,
        kind,
        source: NOTES_SOURCE,
        username: ownerId,
        displayName: "Mes notes",
        bio: kind === "film" ? "Films notés sur le site (étoiles sur 5)." : "Séries notées sur le site (étoiles sur 5).",
        totalCount: 0,
        historyRead: 0,
        historyComplete: true,
      },
    });
  }
  const rating = Math.round(half * 20) / 10; // 3,5 étoiles -> 7/10
  const data = {
    title: detail.title,
    year: detail.year,
    rating,
    poster: detail.poster,
    genres: JSON.stringify(detail.genres),
    countryCode: detail.countryCode,
    countryName: detail.countryName,
    director: detail.director,
  };
  await db.entry.upsert({
    where: { profileId_tmdbId: { profileId, tmdbId } },
    create: { profileId, tmdbId, ...data, watchedAt: todayIso() },
    update: data,
  });
  await syncNotesProfile(profileId, true);
  // Un titre noté n'a plus besoin d'être exclu : il sort déjà des propositions.
  await db.excludedTitle.deleteMany({ where: { ownerId, kind, tmdbId } }).catch(() => undefined);
  // Un titre vu disparaît de la watchlist.
  await removeFromWatchlist(ownerId, kind, tmdbId).catch(() => undefined);

  // Un titre noté est aussi marqué comme vu dans le profil actif (import),
  // pour apparaître dans « Vus » et sortir des listes.
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (activeId && activeId !== profileId) {
    const active = await db.profile.findUnique({
      where: { id: activeId },
      select: { id: true, source: true, watchedKeys: true },
    });
    if (active && active.source !== NOTES_SOURCE && active.source !== "demo") {
      const existingEntry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId: active.id, tmdbId } },
        select: { id: true },
      });
      await db.entry.upsert({
        where: { profileId_tmdbId: { profileId: active.id, tmdbId } },
        create: { profileId: active.id, tmdbId, ...data, watchedAt: todayIso() },
        update: data,
      });
      const keys = parseWatchedKeys(active.watchedKeys);
      if (!keys.some((k) => k.tmdbId === tmdbId)) {
        keys.push({ tmdbId, title: detail.title, year: detail.year });
      }
      await db.profile.update({
        where: { id: active.id },
        data: {
          watchedKeys: JSON.stringify(keys),
          prefsDirty: true,
          ...(existingEntry ? {} : { totalCount: { increment: 1 } }),
        },
      });
      await db.suggestion.deleteMany({ where: { profileId: active.id, tmdbId } }).catch(() => undefined);
    }
  }

  const activateNotes = await shouldActivateNotes(ownerId, kind, profileId);
  if (activateNotes) await activate(kind, profileId, ownerId);
  return { profileId, needsRefresh: true };
}

/**
 * Retire une note.
 * Profil importé actif : le titre reste vu, seule la note est effacée.
 * Profil « notes » actif : le titre est retiré, et le profil est supprimé quand il devient vide.
 */
export async function unrateTitle(ownerId: string, kind: MediaKind, tmdbId: number) {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({ where: { id: activeId }, select: { id: true, source: true } })
    : null;
  const existing = await findNotesProfile(kind, ownerId);

  if (active && active.source === NOTES_SOURCE) {
    await db.entry.deleteMany({ where: { profileId: active.id, tmdbId } });
    const remaining = await syncNotesProfile(active.id, true);
    if (remaining === 0) {
      await db.suggestion.deleteMany({ where: { profileId: active.id } });
      if (activeId === active.id) await activate(kind, null, ownerId);
      await db.profile.delete({ where: { id: active.id } }).catch(() => undefined);
      return { profileId: null, count: 0 };
    }
    return { profileId: active.id, needsRefresh: true };
  }

  if (active && active.source !== "demo") {
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId: active.id, tmdbId } },
      select: { id: true, rating: true },
    });
    if (entry && entry.rating != null) {
      await db.entry.update({ where: { id: entry.id }, data: { rating: null } });
      await db.profile.update({ where: { id: active.id }, data: { prefsDirty: true } });
    }
  }

  // Copie dans le profil « notes » (quand le profil actif est un import).
  if (existing && existing.id !== active?.id) {
    await db.entry.deleteMany({ where: { profileId: existing.id, tmdbId } });
    const remaining = await syncNotesProfile(existing.id, true);
    if (remaining === 0) {
      await db.suggestion.deleteMany({ where: { profileId: existing.id } }).catch(() => undefined);
      if (activeId === existing.id) await activate(kind, null, ownerId);
      await db.profile.delete({ where: { id: existing.id } }).catch(() => undefined);
    }
  }
  return { profileId: active && active.source !== "demo" ? active.id : null, needsRefresh: true };
}

/**
 * Marque un titre comme vu sans note, ou l'enlève des vus (la note éventuelle est supprimée).
 * Un titre vu sans note sort des propositions mais ne pèse pas dans les recommandations.
 */
export async function markSeen(ownerId: string, kind: MediaKind, tmdbId: number, seen: boolean) {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({
        where: { id: activeId },
        select: { id: true, source: true, watchedKeys: true, totalCount: true },
      })
    : null;
  const target = active && active.source !== "demo" ? active : null;

  if (!seen) {
    // Enlève le titre des vus, avec sa note s'il y en a une.
    if (!target) return { seen: false };
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId: target.id, tmdbId } },
      select: { id: true },
    });
    if (!entry) return { seen: false };
    await db.entry.delete({ where: { id: entry.id } });
    await db.seasonEntry.deleteMany({ where: { profileId: target.id, tmdbId } }).catch(() => undefined);
    if (target.source === NOTES_SOURCE) {
      const remaining = await syncNotesProfile(target.id, true);
      if (remaining === 0) {
        await db.suggestion.deleteMany({ where: { profileId: target.id } });
        if (activeId === target.id) await activate(kind, null, ownerId);
        await db.profile.delete({ where: { id: target.id } }).catch(() => undefined);
      }
    } else {
      // Profil importé actif : la note avait aussi été copiée dans le profil « notes ».
      const notes = await findNotesProfile(kind, ownerId).catch(() => null);
      if (notes && notes.id !== target.id) {
        const notesEntry = await db.entry.findUnique({
          where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
          select: { id: true },
        });
        if (notesEntry) {
          await db.entry.delete({ where: { id: notesEntry.id } });
          const remainingNotes = await syncNotesProfile(notes.id, true);
          if (remainingNotes === 0) {
            await db.suggestion.deleteMany({ where: { profileId: notes.id } }).catch(() => undefined);
            await db.profile.delete({ where: { id: notes.id } }).catch(() => undefined);
          }
        }
      }
      const keys = parseWatchedKeys(target.watchedKeys).filter((k) => k.tmdbId !== tmdbId);
      await db.profile.update({
        where: { id: target.id },
        data: {
          watchedKeys: JSON.stringify(keys),
          totalCount: Math.max(0, (target.totalCount ?? 0) - 1),
          prefsDirty: true,
        },
      });
    }
    return { seen: false };
  }

  await assertTmdb();
  const detail = await getTitle(kind, tmdbId).catch((err) => {
    if (err instanceof TmdbError) throw err;
    throw new AnalyzeError("Ce titre est introuvable sur TMDB.");
  });
  const data = {
    title: detail.title,
    year: detail.year,
    rating: null,
    watchedAt: todayIso(),
    poster: detail.poster,
    genres: JSON.stringify(detail.genres),
    countryCode: detail.countryCode,
    countryName: detail.countryName,
    director: detail.director,
  };

  // Sans profil actif (démo ou aucun) : on crée le profil « notes » et on l'active.
  if (!target) {
    const notes = await findNotesProfile(kind, ownerId);
    const profileId = notes?.id ?? notesProfileId(ownerId, kind);
    if (!notes) {
      await db.profile.create({
        data: {
          id: profileId,
          kind,
          source: NOTES_SOURCE,
          username: ownerId,
          displayName: "Mes notes",
          bio: kind === "film" ? "Films notés sur le site (étoiles sur 5)." : "Séries notées sur le site (étoiles sur 5).",
          totalCount: 0,
          historyRead: 0,
          historyComplete: true,
        },
      });
    }
    await db.entry.upsert({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      create: { profileId, tmdbId, ...data },
      update: {},
    });
    await syncNotesProfile(profileId, true);
    await db.suggestion.deleteMany({ where: { profileId, tmdbId } }).catch(() => undefined);
    await removeFromWatchlist(ownerId, kind, tmdbId).catch(() => undefined);
    if (await shouldActivateNotes(ownerId, kind, profileId)) await activate(kind, profileId, ownerId);
    return { seen: true };
  }

  const existing = await db.entry.findUnique({
    where: { profileId_tmdbId: { profileId: target.id, tmdbId } },
    select: { id: true },
  });
  await removeFromWatchlist(ownerId, kind, tmdbId).catch(() => undefined);
  if (existing) return { seen: true };
  await db.entry.create({ data: { profileId: target.id, tmdbId, ...data } });
  if (target.source === NOTES_SOURCE) {
    await syncNotesProfile(target.id, true);
  } else {
    const keys = parseWatchedKeys(target.watchedKeys);
    keys.push({ tmdbId, title: detail.title, year: detail.year });
    await db.profile.update({
      where: { id: target.id },
      data: { watchedKeys: JSON.stringify(keys), totalCount: { increment: 1 }, prefsDirty: true },
    });
  }
  await db.suggestion.deleteMany({ where: { profileId: target.id, tmdbId } }).catch(() => undefined);
  return { seen: true };
}

/**
 * Ajoute une série à « En cours de visionnage » (l'utilisateur a répondu « Non »
 * à « Vus en entier ? »). L'entrée porte watching = true et n'a pas de note.
 */
export async function markWatching(ownerId: string, tmdbId: number, options: { auto?: boolean } = {}) {
  const kind: MediaKind = "tv";
  const prefs = await getPrefs(ownerId);
  const activeId = prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({
        where: { id: activeId },
        select: { id: true, source: true, watchedKeys: true, totalCount: true, historyRead: true },
      })
    : null;
  const target = active && active.source !== "demo" ? active : null;

  async function ensureEntry(profileId: string): Promise<boolean> {
    const existing = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { id: true, watching: true },
    });
    if (existing) {
      if (!existing.watching) {
        await db.entry.update({ where: { id: existing.id }, data: { watching: true } });
      }
      return false;
    }
    await assertTmdb();
    const detail = await getTitle(kind, tmdbId).catch((err) => {
      if (err instanceof TmdbError) throw err;
      throw new AnalyzeError("Cette série est introuvable sur TMDB.");
    });
    await db.entry.create({
      data: {
        profileId,
        tmdbId,
        watching: true,
        autoWatching: options.auto === true,
        title: detail.title,
        year: detail.year,
        rating: null,
        watchedAt: null,
        poster: detail.poster,
        genres: JSON.stringify(detail.genres),
        countryCode: detail.countryCode,
        countryName: detail.countryName,
        director: detail.director,
      },
    });
    return true;
  }

  if (!target) {
    const notes = await findNotesProfile(kind, ownerId);
    const profileId = notes?.id ?? notesProfileId(ownerId, kind);
    if (!notes) {
      await db.profile.create({
        data: {
          id: profileId,
          kind,
          source: NOTES_SOURCE,
          username: ownerId,
          displayName: "Mes notes",
          bio: "Séries notées sur le site (étoiles sur 5).",
          totalCount: 0,
          historyRead: 0,
          historyComplete: true,
        },
      });
    }
    await ensureEntry(profileId);
    // Pas de prefsDirty : les recommandations bougeront quand une saison sera notée.
    await syncNotesProfile(profileId, false);
    await db.suggestion.deleteMany({ where: { profileId, tmdbId } }).catch(() => undefined);
    await removeFromWatchlist(ownerId, kind, tmdbId).catch(() => undefined);
    if (await shouldActivateNotes(ownerId, kind, profileId)) await activate(kind, profileId, ownerId);
    return { watching: true };
  }

  const created = await ensureEntry(target.id);
  await removeFromWatchlist(ownerId, kind, tmdbId).catch(() => undefined);
  if (target.source === NOTES_SOURCE) {
    await syncNotesProfile(target.id, false);
  } else if (created) {
    const keys = parseWatchedKeys(target.watchedKeys);
    if (!keys.some((k) => k.tmdbId === tmdbId)) {
      const detail = await getTitle(kind, tmdbId).catch(() => null);
      keys.push({ tmdbId, title: detail?.title ?? "", year: detail?.year ?? null });
    }
    // Pas de prefsDirty : les recommandations bougeront quand une saison sera notée.
    await db.profile.update({
      where: { id: target.id },
      data: {
        watchedKeys: JSON.stringify(keys),
        totalCount: { increment: 1 },
        historyRead: { increment: 1 },
      },
    });
  }
  await db.suggestion.deleteMany({ where: { profileId: target.id, tmdbId } }).catch(() => undefined);
  await db.excludedTitle.deleteMany({ where: { ownerId, kind, tmdbId } }).catch(() => undefined);
  return { watching: true };
}

/**
 * Plus aucun épisode vu : une série ajoutée uniquement par les cases « vu »
 * quitte « En cours de visionnage » si aucune saison n'est notée ni datée.
 * Une série marquée à la main (« Non » à « Vus en entier ? ») n'est pas touchée.
 */
export async function leaveWatchingIfEmpty(ownerId: string, tmdbId: number): Promise<void> {
  const remaining = await db.episodeSeen.count({ where: { ownerId, tmdbId } });
  if (remaining > 0) return;
  const prefs = await getPrefs(ownerId);
  const notes = await findNotesProfile("tv", ownerId);
  const profileIds = [...new Set([prefs.tvProfileId, notes?.id].filter((id): id is string => Boolean(id)))];
  for (const profileId of profileIds) {
    const seasons = await db.seasonEntry.count({ where: { profileId, tmdbId } });
    if (seasons > 0) continue;
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { id: true, watching: true, stopped: true, autoWatching: true },
    });
    if (!entry || !entry.watching || !entry.autoWatching || entry.stopped) continue;
    await db.entry.delete({ where: { id: entry.id } }).catch(() => undefined);
    const profile = await db.profile
      .findUnique({ where: { id: profileId }, select: { source: true, watchedKeys: true } })
      .catch(() => null);
    if (!profile) continue;
    if (profile.source === NOTES_SOURCE) {
      await syncNotesProfile(profileId, false).catch(() => undefined);
    } else {
      // Retire le titre ajouté à l'historique importé par markWatching.
      const keys = parseWatchedKeys(profile.watchedKeys).filter((k) => k.tmdbId !== tmdbId);
      await db.profile
        .update({
          where: { id: profileId },
          data: {
            watchedKeys: JSON.stringify(keys),
            totalCount: { decrement: 1 },
            historyRead: { decrement: 1 },
          },
        })
        .catch(() => undefined);
    }
  }
}

/**
 * Met une série « à l'arrêt » (stopped = true) ou la remet en cours (false).
 * Seule une série déjà présente dans l'historique du profil actif peut être
 * arrêtée : elle a déjà des saisons saisies mais pas toutes.
 */
export async function setSeriesStopped(ownerId: string, tmdbId: number, stopped: boolean) {
  const kind: MediaKind = "tv";
  const prefs = await getPrefs(ownerId);
  const activeId = prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({
        where: { id: activeId },
        select: { id: true, source: true },
      })
    : null;
  let profileId: string | undefined;
  if (active && active.source !== "demo") {
    profileId = active.id;
  } else {
    const notes = await findNotesProfile(kind, ownerId);
    profileId = notes?.id;
  }
  if (!profileId) throw new AnalyzeError("Ajoute d'abord des saisons à cette série.");
  const entry = await db.entry.findUnique({
    where: { profileId_tmdbId: { profileId, tmdbId } },
    select: { id: true },
  });
  if (!entry) throw new AnalyzeError("Ajoute d'abord des saisons à cette série.");
  await db.entry.update({ where: { id: entry.id }, data: { stopped } });
  return { stopped };
}

/**
 * Ne plus suivre une série : retire l'entrée, les saisons et les épisodes vus
 * de ce propriétaire (profil actif et profil « notes »).
 */
export async function untrackSeries(ownerId: string, tmdbId: number): Promise<void> {
  const prefs = await getPrefs(ownerId);
  const notes = await findNotesProfile("tv", ownerId).catch(() => null);
  const profileIds = [...new Set([prefs.tvProfileId, notes?.id].filter((id): id is string => Boolean(id)))];
  await db.episodeSeen.deleteMany({ where: { ownerId, tmdbId } }).catch(() => undefined);
  for (const profileId of profileIds) {
    const profile = await db.profile
      .findUnique({
        where: { id: profileId },
        select: { id: true, source: true, watchedKeys: true, totalCount: true },
      })
      .catch(() => null);
    if (!profile) continue;
    await db.seasonEntry.deleteMany({ where: { profileId, tmdbId } }).catch(() => undefined);
    const entry = await db.entry
      .findUnique({ where: { profileId_tmdbId: { profileId, tmdbId } }, select: { id: true } })
      .catch(() => null);
    if (entry) await db.entry.delete({ where: { id: entry.id } }).catch(() => undefined);
    if (profile.source === NOTES_SOURCE) {
      const remaining = await syncNotesProfile(profileId, true).catch(() => 1);
      if (remaining === 0) {
        await db.suggestion.deleteMany({ where: { profileId } }).catch(() => undefined);
        if (prefs.tvProfileId === profileId) await activate("tv", null, ownerId).catch(() => undefined);
        await db.profile.delete({ where: { id: profileId } }).catch(() => undefined);
      }
    } else {
      const keys = parseWatchedKeys(profile.watchedKeys);
      const hadKey = keys.some((k) => k.tmdbId === tmdbId);
      if (entry || hadKey) {
        await db.profile
          .update({
            where: { id: profileId },
            data: {
              watchedKeys: JSON.stringify(keys.filter((k) => k.tmdbId !== tmdbId)),
              totalCount: hadKey ? Math.max(0, (profile.totalCount ?? 0) - 1) : undefined,
              prefsDirty: true,
            },
          })
          .catch(() => undefined);
      }
      await db.suggestion.deleteMany({ where: { profileId, tmdbId } }).catch(() => undefined);
    }
  }
}

/**
 * Enregistre la note et/ou la date de fin d'une saison de série.
 * La note de la série (Entry.rating) devient la moyenne des saisons notées.
 */
export async function setSeasonEntry(
  ownerId: string,
  tmdbId: number,
  season: number,
  change: { stars?: number | null; date?: string | null },
) {
  if (!Number.isInteger(season) || season < 1 || season > 100) {
    throw new AnalyzeError("Numéro de saison invalide.");
  }
  let rating: number | null | undefined;
  if ("stars" in change) {
    if (change.stars === null) rating = null;
    else {
      const stars = Number(change.stars);
      if (!Number.isFinite(stars) || stars < 0.5 || stars > 5) {
        throw new AnalyzeError("La note doit être comprise entre 0,5 et 5 étoiles.");
      }
      const half = Math.round(stars * 2) / 2;
      rating = Math.round(half * 20) / 10;
    }
  }
  let date: string | null | undefined;
  if ("date" in change) {
    if (change.date === null) date = null;
    else {
      const value = String(change.date).trim();
      if (!isIsoDate(value)) throw new AnalyzeError("Choisis une date valide.");
      date = value;
    }
  }
  if (rating === undefined && date === undefined) throw new AnalyzeError("Rien à enregistrer.");

  const kind: MediaKind = "tv";
  const prefs = await getPrefs(ownerId);
  const activeId = prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({
        where: { id: activeId },
        select: { id: true, source: true, watchedKeys: true },
      })
    : null;

  // Sans profil actif (démo ou aucun) : on crée le profil « notes » et on l'active.
  let target: { id: string; source: string };
  if (active && active.source !== "demo") {
    target = active;
  } else {
    const notes = await findNotesProfile(kind, ownerId);
    const profileId = notes?.id ?? notesProfileId(ownerId, kind);
    if (!notes) {
      await db.profile.create({
        data: {
          id: profileId,
          kind,
          source: NOTES_SOURCE,
          username: ownerId,
          displayName: "Mes notes",
          bio: "Séries notées sur le site (étoiles sur 5).",
          totalCount: 0,
          historyRead: 0,
          historyComplete: true,
        },
      });
    }
    target = { id: profileId, source: NOTES_SOURCE };
    if (await shouldActivateNotes(ownerId, kind, profileId)) await activate(kind, profileId, ownerId);
  }

  // Le titre doit exister dans le profil cible (sinon on le crée depuis TMDB).
  const existingEntry = await db.entry.findUnique({
    where: { profileId_tmdbId: { profileId: target.id, tmdbId } },
    select: { id: true },
  });
  if (!existingEntry) {
    await assertTmdb();
    const detail = await getTitle(kind, tmdbId).catch((err) => {
      if (err instanceof TmdbError) throw err;
      throw new AnalyzeError("Cette série est introuvable sur TMDB.");
    });
    await db.entry.create({
      data: {
        profileId: target.id,
        tmdbId,
        title: detail.title,
        year: detail.year,
        rating: null,
        watchedAt: rating ? todayIso() : null,
        poster: detail.poster,
        genres: JSON.stringify(detail.genres),
        countryCode: detail.countryCode,
        countryName: detail.countryName,
        director: detail.director,
      },
    });
    if (target.source === NOTES_SOURCE) {
      await syncNotesProfile(target.id, false);
    } else if (active && target.id === active.id) {
      const keys = parseWatchedKeys(active.watchedKeys);
      if (!keys.some((k) => k.tmdbId === tmdbId)) {
        keys.push({ tmdbId, title: detail.title, year: detail.year });
      }
      await db.profile.update({
        where: { id: active.id },
        data: { watchedKeys: JSON.stringify(keys), totalCount: { increment: 1 }, historyRead: { increment: 1 } },
      });
      await db.suggestion.deleteMany({ where: { profileId: active.id, tmdbId } }).catch(() => undefined);
    }
    await db.excludedTitle.deleteMany({ where: { ownerId, kind, tmdbId } }).catch(() => undefined);
  }

  // Écrit la saison dans un profil, puis recalcule la note de la série.
  async function applyTo(profileId: string): Promise<void> {
    const key = { profileId, tmdbId, season };
    const current = await db.seasonEntry.findUnique({
      where: { profileId_tmdbId_season: key },
      select: { id: true, rating: true, watchedAt: true },
    });
    const nextRating = rating !== undefined ? rating : current?.rating ?? null;
    const nextDate = date !== undefined ? date : current?.watchedAt ?? null;
    if (nextRating == null && nextDate == null) {
      if (current) await db.seasonEntry.delete({ where: { id: current.id } });
    } else {
      await db.seasonEntry.upsert({
        where: { profileId_tmdbId_season: key },
        create: { profileId, tmdbId, season, rating: nextRating, watchedAt: nextDate },
        update: { rating: nextRating, watchedAt: nextDate },
      });
    }
    const rows = await db.seasonEntry.findMany({
      where: { profileId, tmdbId },
      select: { rating: true },
    });
    const average = averageSeasonRatings(rows.map((r) => r.rating));
    // Note moyenne de la série : null quand plus aucune saison n'est notée.
    await db.entry.update({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      data: { rating: average },
    });
    if (average != null) {
      await db.profile.update({ where: { id: profileId }, data: { prefsDirty: true } }).catch(() => undefined);
    }
  }

  await applyTo(target.id);

  // Profil importé actif : on copie la saison dans le profil « notes » s'il existe.
  if (target.source !== NOTES_SOURCE) {
    const notes = await findNotesProfile(kind, ownerId).catch(() => null);
    if (notes && notes.id !== target.id) {
      const notesEntry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
        select: { id: true },
      });
      if (notesEntry) await applyTo(notes.id);
    }
  }
  return { ok: true };
}

/**
 * Recalcule les recommandations des profils du propriétaire dont les notes ont
 * changé (profil actif et profil « notes »), une seule fois chacun.
 * Appelé après une note pour que les propositions suivent les étoiles.
 */
export async function refreshDirtyProfiles(ownerId: string, kind: MediaKind): Promise<{ rebuilt: number }> {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({ where: { id: activeId }, select: { id: true, source: true, prefsDirty: true } })
    : null;
  const notes = await findNotesProfile(kind, ownerId);
  // Un seul profil affiché : le profil actif, sinon le profil « notes ».
  const target =
    active && active.source !== "demo"
      ? active
      : notes
        ? { id: notes.id, source: notes.source, prefsDirty: notes.prefsDirty }
        : null;
  if (!target) return { rebuilt: 0 };
  // Les suggestions calculées avec une ancienne formule sont recalculées comme les notes modifiées.
  const stale = await isScoreVersionStale(kind, target);
  if (!target.prefsDirty && !stale) return { rebuilt: 0 };
  // La démo et les anciens profils Letterboxd ne se recalculent pas depuis la base.
  if (target.source === "demo" || target.source === "letterboxd") return { rebuilt: 0 };
  try {
    await rebuildProfile(kind, target.id, ownerId, false);
    return { rebuilt: 1 };
  } catch (err) {
    console.error("[refresh-dirty]", target.id, err);
    return { rebuilt: 0 };
  }
}

/**
 * Recalcule les propositions à partir de toutes les notes (bouton « Actualiser les préférences »).
 * Même moteur et mêmes poids qu'un import.
 */
export async function refreshNotes(kind: MediaKind, ownerId: string) {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const active = activeId
    ? await db.profile.findUnique({ where: { id: activeId }, select: { id: true, source: true } })
    : null;
  const notes = await findNotesProfile(kind, ownerId);
  // Même profil que la page Recommandations : le profil actif, sinon le profil « notes ».
  const target = active && active.source !== "demo" ? active : notes ? { id: notes.id, source: notes.source } : null;
  if (!target) throw new AnalyzeError("Note d'abord au moins un titre pour calculer tes préférences.");
  const count = await db.entry.count({ where: { profileId: target.id } });
  if (count === 0) throw new AnalyzeError("Note d'abord au moins un titre pour calculer tes préférences.");
  if (target.source === NOTES_SOURCE) {
    const activateNotes = await shouldActivateNotes(ownerId, kind, target.id);
    if (activateNotes) await activate(kind, target.id, ownerId);
  }
  return rebuildProfile(kind, target.id, ownerId, false);
}

const PLATFORM_SUGGESTION_LIMIT = 60;
const PLATFORM_DISCOVER_PAGES = 4;

/**
 * Cherche jusqu'à 60 titres disponibles en France sur les plateformes choisies,
 * notés avec le même moteur que les propositions de base. Le résultat est rangé
 * dans le cache (table TmdbCache) : les propositions de base ne sont pas touchées.
 */
export async function buildPlatformSuggestions(kind: MediaKind, ownerId: string): Promise<{ count: number }> {
  const prefs = await getPrefs(ownerId);
  const platforms = prefs.platforms;
  if (!platforms.length) throw new AnalyzeError("Choisis d'abord tes plateformes dans Modifier mon profil.");
  const profileId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (!profileId) throw new AnalyzeError("Aucun profil à analyser pour ce type.");
  const profile = await db.profile.findUnique({ where: { id: profileId } });
  if (!profile) throw new AnalyzeError("Ce profil n'existe plus. Relance une analyse depuis l'accueil.");
  if (profile.source === "demo") throw new AnalyzeError("La démo ne se met pas à jour.");
  if (!hasTmdbKey()) throw new AnalyzeError("Aucune clé TMDB n'est configurée : impossible de chercher plus de titres.");
  const rows = await db.entry.findMany({ where: { profileId } });
  if (!rows.length) throw new AnalyzeError("Ce profil n'a aucun titre enregistré. Réimporte ton fichier.");
  const entries: EnrichedTitle[] = rows.map((r) => ({
    tmdbId: r.tmdbId,
    title: r.title,
    year: r.year,
    rating: r.rating,
    watchedAt: r.watchedAt,
    poster: r.poster,
    genres: parseGenres(r.genres),
    countryCode: r.countryCode,
    countryName: r.countryName,
    director: r.director,
  }));
  const watchedKeys = parseWatchedKeys(profile.watchedKeys);
  const exclusions = buildExclusions(watchedKeys.length ? watchedKeys : entries);
  const watched = new Set([...entries.map((e) => e.tmdbId), ...exclusions.ids]);
  const legacyWatchlist = (await db.watchItem.findMany({ where: { profileId } })).map((w) => w.tmdbId);
  const ownerWatchlist = [...(await watchlistIdsFor(ownerId, kind))];
  const watchlistIds = new Set([...legacyWatchlist, ...ownerWatchlist]);
  const providerIds = await frProviderIds(kind, platforms);
  if (!providerIds.length) throw new AnalyzeError("Aucune plateforme choisie n'est disponible en France pour ce type.");

  // Deux tris complémentaires : titres connus et titres bien notés, tous sur les plateformes choisies.
  const [popular, topRated] = await Promise.all([
    discoverByProviders(kind, providerIds, { pages: PLATFORM_DISCOVER_PAGES, sortBy: "popularity.desc", minVotes: 50 }),
    discoverByProviders(kind, providerIds, { pages: PLATFORM_DISCOVER_PAGES, sortBy: "vote_average.desc", minVotes: 200 }),
  ]);
  const pool = new Map<number, DiscoverCandidate>();
  for (const c of [...popular, ...topRated]) {
    if (pool.has(c.tmdbId)) continue;
    if (!c.poster || !c.overview || c.voteCount < 20) continue;
    if (watched.has(c.tmdbId) || isWatched({ tmdbId: c.tmdbId, title: c.title, year: c.year }, exclusions)) continue;
    pool.set(c.tmdbId, c);
  }

  // Fiches détaillées (genres, pays, réalisateur) : six requêtes à la fois.
  const candidates: Candidate[] = [];
  const meta = new Map<number, DiscoverCandidate>();
  const detailById = new Map<number, TmdbTitle>();
  const poolList = [...pool.values()];
  for (let i = 0; i < poolList.length; i += 6) {
    const chunk = poolList.slice(i, i + 6);
    const found = await Promise.all(
      chunk.map(async (c) => {
        try {
          return [c, await getTitle(kind, c.tmdbId)] as const;
        } catch {
          return null;
        }
      }),
    );
    for (const f of found) {
      if (!f) continue;
      const [c, d] = f;
      if (isWatched({ tmdbId: d.tmdbId, title: d.title, year: d.year }, exclusions)) continue;
      meta.set(c.tmdbId, c);
      detailById.set(c.tmdbId, d);
      candidates.push({
        tmdbId: c.tmdbId,
        title: d.title || c.title,
        year: d.year ?? c.year,
        genres: d.genres,
        countryName: d.countryName,
        director: d.director,
        kind,
        voteAverage: d.voteAverage,
        voteCount: d.voteCount,
        popularity: d.popularity,
        seeds: [],
      });
    }
  }

  const ranked = rankCandidates(candidates, entries, { watched, watchlist: new Set<number>(), minVotes: 20 }).filter(
    (c) => c.score >= MIN_SCORE,
  );
  const selected = new Set(platforms);
  const chosen: typeof ranked = [];
  const providerMap = new Map<number, ReturnType<typeof parseFrProviders>>();
  for (let i = 0; i < ranked.length && chosen.length < PLATFORM_SUGGESTION_LIMIT; i += 6) {
    const chunk = ranked.slice(i, i + 6);
    await Promise.all(
      chunk.map(async (item) => {
        const raw = await watchProvidersFr(kind, item.tmdbId).catch(() => null);
        providerMap.set(item.tmdbId, parseFrProviders(raw));
      }),
    );
    for (const item of chunk) {
      if (chosen.length >= PLATFORM_SUGGESTION_LIMIT) break;
      if ((providerMap.get(item.tmdbId) ?? []).some((p) => selected.has(p.code))) chosen.push(item);
    }
  }

  // Score canonique : fiche TMDB complète + Letterboxd (films) ou Series Graph (séries).
  const chosenDetails = chosen
    .map((item) => detailById.get(item.tmdbId))
    .filter((d): d is TmdbTitle => Boolean(d));
  const canonical = await canonicalCandidates(kind, chosenDetails);
  const platformAffinities = buildAffinities(entries);
  const finalChosen: typeof chosen = [];
  for (const item of chosen) {
    const base = canonical.get(item.tmdbId);
    if (!base) continue;
    const scored = scoreCandidate({ ...base, seeds: [] }, platformAffinities);
    if (scored.score < MIN_SCORE) continue;
    finalChosen.push({ ...item, ...scored });
  }
  finalChosen.sort((a, b) => b.score - a.score);

  const items = finalChosen.map((item) => {
    const src = meta.get(item.tmdbId);
    const full = detailById.get(item.tmdbId);
    return {
      id: `plat-${kind}-${item.tmdbId}`,
      tmdbId: item.tmdbId,
      mediaKind: kind,
      title: item.title,
      year: item.year,
      poster: src?.poster ?? null,
      overview: src?.overview ?? null,
      genres: item.genres,
      countryCode: src?.countryCode ?? null,
      countryName: item.countryName ?? null,
      director: item.director ?? null,
      providers: providerMap.get(item.tmdbId) ?? [],
      score: item.score,
      reason: item.reason,
      common: item.common,
      seedTitle: item.bestSeed?.title ?? null,
      seedRating: item.bestSeed?.rating ?? null,
      voteAverage: full?.voteAverage ?? src?.voteAverage ?? item.voteAverage,
      popularity: full?.popularity ?? src?.popularity ?? item.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${item.tmdbId}`,
      inWatchlist: watchlistIds.has(item.tmdbId),
    };
  });
  await cacheSet(platformSuggestionsKey(kind, profileId, platforms), { items });
  await mergeScoreCache(
    kind,
    profileId,
    entries,
    new Map(finalChosen.map((item) => [item.tmdbId, item.score])),
  );
  return { count: items.length };
}

export { TmdbError };
