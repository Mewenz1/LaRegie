import { cacheGet, cacheSet } from "./cache";
import { db } from "./db";
import { canonicalCandidate, canonicalScore, loadDetails } from "./match";
import { buildAffinities, scoreBreakdown, type Affinities, type ScoreBreakdown } from "./recommend";
import { SCORE_VERSION } from "./score-version";
import { getTitle, type TmdbTitle } from "./tmdb";
import type { EnrichedTitle, MediaKind, SuggestionView } from "./types";

/**
 * Cache des scores canoniques par profil.
 * La signature change dès qu'une entrée du profil change (titre, note, genre,
 * pays ou réalisateur) : un cache plus ancien n'est jamais relu.
 */
const SCORE_CACHE_TTL = 1000 * 60 * 60 * 24 * 120;
const CACHE_PREFIX = "profile-scores";

/** Signature stable de l'historique, indépendante de l'ordre des entrées. */
export function profileScoreSignature(entries: EnrichedTitle[]): string {
  const lines = entries
    .map(
      (e) =>
        `${e.tmdbId}|${e.rating ?? "x"}|${e.genres.join(",")}|${e.countryName ?? ""}|${e.director ?? ""}`,
    )
    .sort();
  let a = 2166136261 >>> 0;
  let b = 5381 >>> 0;
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      a = Math.imul(a ^ code, 16777619) >>> 0;
      b = Math.imul(b, 33) + code >>> 0;
    }
    a = Math.imul(a ^ 31, 16777619) >>> 0;
    b = (Math.imul(b, 33) + 31) >>> 0;
  }
  return `${entries.length}-${a.toString(36)}-${b.toString(36)}`;
}

function cacheKey(kind: MediaKind, profileId: string, signature: string): string {
  return `${CACHE_PREFIX}:${SCORE_VERSION}:${kind}:${profileId}:${signature}`;
}

type CachedScores = Record<string, number>;

function readFromMap(raw: CachedScores | null): Map<number, number> {
  const out = new Map<number, number>();
  if (!raw || typeof raw !== "object") return out;
  for (const [id, value] of Object.entries(raw)) {
    const tmdbId = Number(id);
    if (Number.isInteger(tmdbId) && tmdbId > 0 && typeof value === "number" && Number.isFinite(value)) {
      out.set(tmdbId, Math.round(value));
    }
  }
  return out;
}

/** Scores déjà en cache pour les identifiants demandés, sans aucun appel réseau. */
export async function getCachedScores(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  ids: number[],
): Promise<Map<number, number>> {
  if (!profileId || entries.length === 0 || ids.length === 0) return new Map();
  const raw = await cacheGet<CachedScores>(cacheKey(kind, profileId, profileScoreSignature(entries)), SCORE_CACHE_TTL).catch(
    () => null,
  );
  const stored = readFromMap(raw);
  const wanted = new Set(ids);
  const out = new Map<number, number>();
  for (const [id, score] of stored) if (wanted.has(id)) out.set(id, score);
  return out;
}

/** Ajoute ou remplace des scores dans le cache du profil, sans écraser les autres. */
export async function mergeScoreCache(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  scores: Map<number, number> | Record<number, number> | Record<string, number>,
): Promise<void> {
  if (!profileId || entries.length === 0) return;
  const key = cacheKey(kind, profileId, profileScoreSignature(entries));
  const current = readFromMap(await cacheGet<CachedScores>(key, SCORE_CACHE_TTL).catch(() => null));
  const add = scores instanceof Map ? scores : readFromMap(scores as CachedScores);
  for (const [id, value] of add) {
    if (Number.isInteger(id) && id > 0 && Number.isFinite(value)) current.set(id, Math.round(value));
  }
  const body: CachedScores = {};
  for (const [id, value] of current) body[String(id)] = value;
  await cacheSet(key, body).catch(() => undefined);
}

/** Remplace le cache du profil par les scores fournis (après un recalcul complet). */
export async function seedScoreCache(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  entriesAndScores: Array<{ tmdbId: number; score: number }>,
): Promise<void> {
  if (!profileId || entries.length === 0 || entriesAndScores.length === 0) return;
  const body: CachedScores = {};
  for (const item of entriesAndScores) {
    if (Number.isInteger(item.tmdbId) && item.tmdbId > 0 && Number.isFinite(item.score)) {
      body[String(item.tmdbId)] = Math.round(item.score);
    }
  }
  await cacheSet(cacheKey(kind, profileId, profileScoreSignature(entries)), body).catch(() => undefined);
}

/**
 * Scores canoniques pour des identifiants : cache d'abord ; les titres absents
 * sont calculés (fiche TMDB + Letterboxd / Series Graph), puis mémorisés.
 */
export async function getCanonicalScores(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  ids: number[],
  opts: { computeMissing?: boolean; affinities?: Affinities } = {},
): Promise<Map<number, number>> {
  const unique = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
  if (unique.length === 0 || entries.length === 0) return new Map();
  const cached = await getCachedScores(kind, profileId, entries, unique);
  if (cached.size === unique.length || opts.computeMissing === false) return cached;
  const aff = opts.affinities ?? buildAffinities(entries);
  const missing = unique.filter((id) => !cached.has(id));
  const details = await loadDetails(kind, missing);
  const fresh = await Promise.all(
    details.map(async (detail) => {
      const candidate = await canonicalCandidate(kind, detail);
      return { tmdbId: detail.tmdbId, score: canonicalScore(candidate, aff) };
    }),
  );
  const out = new Map(cached);
  for (const item of fresh) out.set(item.tmdbId, item.score);
  if (fresh.length > 0) {
    await mergeScoreCache(
      kind,
      profileId,
      entries,
      new Map(fresh.map((f) => [f.tmdbId, f.score])),
    );
  }
  return out;
}

/** Score d'un titre déjà chargé : cache d'abord, calcul canonique si absent. */
export async function getTitleScoreCached(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  detail: TmdbTitle,
): Promise<number> {
  const cached = await getCachedScores(kind, profileId, entries, [detail.tmdbId]);
  const hit = cached.get(detail.tmdbId);
  if (hit != null) return hit;
  const affinities = buildAffinities(entries);
  const candidate = await canonicalCandidate(kind, detail);
  const score = canonicalScore(candidate, affinities);
  await mergeScoreCache(kind, profileId, entries, new Map([[detail.tmdbId, score]]));
  return score;
}

/** Score et détail du calcul, avec cache pour le score. */
export async function getTitleBreakdownCached(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  detail: TmdbTitle,
): Promise<ScoreBreakdown> {
  const affinities = buildAffinities(entries);
  const candidate = await canonicalCandidate(kind, detail);
  const result = scoreBreakdown({ ...candidate, seeds: [] }, affinities);
  await mergeScoreCache(kind, profileId, entries, new Map([[detail.tmdbId, result.score]]));
  return result;
}

/**
 * Précharge en arrière-plan les scores du profil actif : suggestions
 * enregistrées, watchlist et derniers titres notés (page Noter). Les titres
 * déjà en cache ne déclenchent aucun appel réseau.
 */
export async function warmProfileScores(kind: MediaKind, ownerId: string): Promise<number> {
  const prefs = await db.prefs.findUnique({
    where: { id: ownerId },
    select: { filmProfileId: true, tvProfileId: true },
  });
  const profileId = kind === "film" ? prefs?.filmProfileId : prefs?.tvProfileId;
  if (!profileId) return 0;
  const profile = await db.profile
    .findUnique({
      where: { id: profileId },
      select: {
        source: true,
        entries: {
          select: {
            tmdbId: true,
            title: true,
            year: true,
            rating: true,
            poster: true,
            genres: true,
            countryCode: true,
            countryName: true,
            director: true,
          },
        },
      },
    })
    .catch(() => null);
  if (!profile || profile.source === "demo" || profile.entries.length === 0) return 0;
  const entries: EnrichedTitle[] = profile.entries.map((e) => ({
    tmdbId: e.tmdbId,
    title: e.title,
    year: e.year,
    rating: e.rating,
    poster: e.poster,
    genres: (() => {
      try {
        const parsed = JSON.parse(e.genres) as unknown;
        return Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === "string") : [];
      } catch {
        return [];
      }
    })(),
    countryCode: e.countryCode,
    countryName: e.countryName,
    director: e.director,
  }));
  const [suggestions, watchlist, legacyWatchlist, lastRated] = await Promise.all([
    db.suggestion
      .findMany({ where: { profileId, mediaKind: kind }, select: { tmdbId: true } })
      .catch(() => []),
    db.watchlistItem
      .findMany({ where: { ownerId, kind }, select: { tmdbId: true } })
      .catch(() => []),
    db.watchItem
      .findMany({ where: { profileId }, select: { tmdbId: true } })
      .catch(() => []),
    db.entry
      .findMany({
        where: { profileId, rating: { not: null } },
        orderBy: [{ watchedAt: "desc" }, { id: "desc" }],
        take: 20,
        select: { tmdbId: true },
      })
      .catch(() => []),
  ]);
  const ids = [
    ...suggestions.map((s) => s.tmdbId),
    ...watchlist.map((w) => w.tmdbId),
    ...legacyWatchlist.map((w) => w.tmdbId),
    ...lastRated.map((e) => e.tmdbId),
  ];
  const scores = await getCanonicalScores(kind, profileId, entries, ids, { computeMissing: true });
  return scores.size;
}

/** Précharge le score d'un seul titre (ajout watchlist, par exemple). */
export async function warmTitleScore(kind: MediaKind, ownerId: string, tmdbId: number): Promise<void> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return;
  const prefs = await db.prefs
    .findUnique({ where: { id: ownerId }, select: { filmProfileId: true, tvProfileId: true } })
    .catch(() => null);
  const profileId = kind === "film" ? prefs?.filmProfileId : prefs?.tvProfileId;
  if (!profileId) return;
  const profile = await db.profile
    .findUnique({
      where: { id: profileId },
      include: { entries: true },
    })
    .catch(() => null);
  if (!profile || profile.source === "demo" || profile.entries.length === 0) return;
  const entries: EnrichedTitle[] = profile.entries.map((e) => {
    let genres: string[] = [];
    try {
      const parsed = JSON.parse(e.genres) as unknown;
      if (Array.isArray(parsed)) genres = parsed.filter((g): g is string => typeof g === "string");
    } catch {
      genres = [];
    }
    return {
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      rating: e.rating,
      poster: e.poster,
      genres,
      countryCode: e.countryCode,
      countryName: e.countryName,
      director: e.director,
    };
  });
  if (entries.length === 0) return;
  const cached = await getCachedScores(kind, profileId, entries, [tmdbId]);
  if (cached.has(tmdbId)) return;
  const detail = await getTitle(kind, tmdbId).catch(() => null);
  if (!detail) return;
  await getTitleScoreCached(kind, profileId, entries, detail);
}

/** Enregistre les scores déjà calculés des suggestions (sans réseau). */
export async function seedSuggestionScores(
  kind: MediaKind,
  profileId: string,
  entries: EnrichedTitle[],
  items: Array<Pick<SuggestionView, "tmdbId" | "score">>,
): Promise<void> {
  await seedScoreCache(kind, profileId, entries, items);
}
