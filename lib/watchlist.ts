import { db } from "./db";
import { normalizeTitle } from "./exclusion";
import { canonicalCandidates, canonicalScore } from "./match";
import { getCachedScores, mergeScoreCache } from "./score-cache";
import { getPrefs } from "./prefs";
import { buildAffinities } from "./recommend";
import { getTitle, type TmdbTitle } from "./tmdb";
import type { EnrichedTitle, MediaKind } from "./types";

/** Watchlist d'un propriétaire (invité ou compte) : titres à voir plus tard. */

export type WatchlistItemView = {
  id: string;
  kind: MediaKind;
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  createdAt: Date | string;
};

function parseKind(value: string): MediaKind {
  return value === "tv" ? "tv" : "film";
}

/** Titres de la watchlist du propriétaire, les plus récents d'abord. */
export async function loadWatchlist(ownerId: string | null, kind?: MediaKind): Promise<WatchlistItemView[]> {
  if (!ownerId) return [];
  const rows = await db.watchlistItem
    .findMany({ where: { ownerId, ...(kind ? { kind } : {}) }, orderBy: { createdAt: "desc" } })
    .catch(() => []);
  return rows.map((r) => ({
    id: r.id,
    kind: parseKind(r.kind),
    tmdbId: r.tmdbId,
    title: r.title,
    year: r.year,
    poster: r.poster,
    createdAt: r.createdAt,
  }));
}

export type WatchlistEnrichedItem = WatchlistItemView & {
  /** Score de correspondance (0–100), null si le titre n'a pas pu être évalué. */
  score: number | null;
  /** Note TMDB sur 10, null si elle est inconnue. */
  voteAverage: number | null;
  /** Durée du film en minutes, null pour une série ou si elle est inconnue. */
  runtime: number | null;
  /** Nombre de saisons d'une série, null pour un film ou si elle est inconnu. */
  seasons: number | null;
  /** Date de sortie en salle en France « AAAA-MM-JJ » (films), ou null. */
  releaseDate: string | null;
};

function parseGenres(value: string): string[] {
  try {
    const list = JSON.parse(value) as unknown;
    return Array.isArray(list) ? list.filter((g): g is string => typeof g === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Watchlist avec le % de recommandation, la note TMDB et la durée de chaque film.
 * Le score est calculé comme sur la fiche du titre (même moteur, avec la note
 * Letterboxd pour les films et Series Graph pour les séries).
 */
export async function loadWatchlistEnriched(
  ownerId: string | null,
  kind: MediaKind,
): Promise<WatchlistEnrichedItem[]> {
  const rows = await loadWatchlist(ownerId, kind);
  if (!ownerId || rows.length === 0) {
    return rows.map((r) => ({ ...r, score: null, voteAverage: null, runtime: null, seasons: null, releaseDate: null }));
  }

  const prefs = await getPrefs(ownerId);
  const profileId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const profile = profileId
    ? await db.profile.findUnique({ where: { id: profileId }, include: { entries: true } }).catch(() => null)
    : null;

  // Ancien score enregistré : repli seulement si la fiche TMDB ne répond pas.
  const stored = new Map<number, { score: number | null; voteAverage: number | null }>();
  if (profile) {
    const saved = await db.suggestion
      .findMany({
        where: { profileId: profile.id, mediaKind: kind, tmdbId: { in: rows.map((r) => r.tmdbId) } },
        select: { tmdbId: true, score: true, voteAverage: true },
      })
      .catch(() => []);
    for (const s of saved) stored.set(s.tmdbId, { score: s.score, voteAverage: s.voteAverage });
  }

  const entries: EnrichedTitle[] = profile
    ? profile.entries.map((e) => ({
        tmdbId: e.tmdbId,
        title: e.title,
        year: e.year,
        rating: e.rating,
        poster: e.poster,
        genres: parseGenres(e.genres),
        countryCode: e.countryCode,
        countryName: e.countryName,
        director: e.director,
      }))
    : [];
  const affinities = profile ? buildAffinities(entries) : null;
  const cachedScores = profile
    ? await getCachedScores(
        kind,
        profile.id,
        entries,
        rows.map((r) => r.tmdbId),
      ).catch(() => new Map<number, number>())
    : new Map<number, number>();

  const meta = new Map<
    number,
    {
      score: number | null;
      voteAverage: number | null;
      runtime: number | null;
      seasons: number | null;
      releaseDate: string | null;
    }
  >();
  for (const [tmdbId, s] of stored) meta.set(tmdbId, { ...s, runtime: null, seasons: null, releaseDate: null });

  const toFetch = rows.filter((r) => r.tmdbId > 0);
  const CHUNK = 6;
  const details = new Map<number, TmdbTitle>();
  for (let i = 0; i < toFetch.length; i += CHUNK) {
    const chunk = toFetch.slice(i, i + CHUNK);
    await Promise.all(
      chunk.map(async (item) => {
        const detail = await getTitle(kind, item.tmdbId).catch(() => null);
        if (!detail) return;
        // Les identifiants de la démo (900000 et plus) n'ont pas de fiche TMDB.
        // De vrais titres récents ont aussi un identifiant au-dessus de 900000 :
        // on ne garde donc le résultat que si le titre correspond.
        if (item.tmdbId >= 900000 && normalizeTitle(detail.title) !== normalizeTitle(item.title)) return;
        details.set(item.tmdbId, detail);
      }),
    );
  }

  // Scores déjà en cache : aucun appel Letterboxd / Series Graph. Les titres
  // absents sont calculés une fois, puis mémorisés pour les lectures suivantes.
  const missingDetails = [...details.entries()]
    .filter(([tmdbId]) => !cachedScores.has(tmdbId))
    .map(([, detail]) => detail);
  const candidates =
    affinities && missingDetails.length
      ? await canonicalCandidates(kind, missingDetails, { timeoutMs: 2500 })
      : new Map();
  const scored = new Map<number, number>();
  for (const [tmdbId, detail] of details) {
    const cached = cachedScores.get(tmdbId);
    const candidate = candidates.get(tmdbId);
    const score = cached ?? (affinities && candidate ? canonicalScore(candidate, affinities) : null);
    if (score != null) scored.set(tmdbId, score);
    meta.set(tmdbId, {
      score,
      voteAverage: detail.voteAverage,
      runtime: kind === "film" ? detail.runtime : null,
      seasons: kind === "tv" ? detail.seasons : null,
      releaseDate: kind === "film" ? detail.theatricalDate ?? null : null,
    });
  }
  if (profile && scored.size > 0) {
    await mergeScoreCache(kind, profile.id, entries, scored).catch(() => undefined);
  }

  return rows.map((r) => ({
    ...r,
    score: meta.get(r.tmdbId)?.score ?? null,
    voteAverage: meta.get(r.tmdbId)?.voteAverage ?? null,
    runtime: meta.get(r.tmdbId)?.runtime ?? null,
    seasons: meta.get(r.tmdbId)?.seasons ?? null,
    releaseDate: meta.get(r.tmdbId)?.releaseDate ?? null,
  }));
}

/** Nombre de titres de la watchlist, sans charger les fiches. */
export async function countWatchlist(ownerId: string | null, kind: MediaKind): Promise<number> {
  if (!ownerId) return 0;
  return db.watchlistItem.count({ where: { ownerId, kind } }).catch(() => 0);
}

/** Identifiants TMDB de la watchlist, pour filtrer ou marquer les propositions. */
export async function watchlistIdsFor(ownerId: string | null, kind: MediaKind): Promise<Set<number>> {
  if (!ownerId) return new Set();
  const rows = await db.watchlistItem
    .findMany({ where: { ownerId, kind }, select: { tmdbId: true } })
    .catch(() => []);
  return new Set(rows.map((r) => r.tmdbId));
}

export async function isInWatchlist(ownerId: string | null, kind: MediaKind, tmdbId: number): Promise<boolean> {
  if (!ownerId) return false;
  const row = await db.watchlistItem
    .findUnique({ where: { ownerId_kind_tmdbId: { ownerId, kind, tmdbId } }, select: { id: true } })
    .catch(() => null);
  return Boolean(row);
}

/** Marque (ou non) les suggestions du profil actif et du profil « notes » comme étant dans la watchlist. */
async function syncSuggestionFlags(ownerId: string, kind: MediaKind, tmdbId: number, inWatchlist: boolean): Promise<void> {
  const prefs = await db.prefs
    .findUnique({ where: { id: ownerId }, select: { filmProfileId: true, tvProfileId: true } })
    .catch(() => null);
  const ids = new Set<string>();
  const active = kind === "film" ? prefs?.filmProfileId : prefs?.tvProfileId;
  if (active) ids.add(active);
  const notes = await db.profile
    .findUnique({ where: { kind_source_username: { kind, source: "notes", username: ownerId } }, select: { id: true } })
    .catch(() => null);
  if (notes) ids.add(notes.id);
  if (ids.size === 0) return;
  await db.suggestion
    .updateMany({ where: { profileId: { in: [...ids] }, tmdbId, mediaKind: kind }, data: { inWatchlist } })
    .catch(() => undefined);
}

export async function addToWatchlist(
  ownerId: string,
  kind: MediaKind,
  item: { tmdbId: number; title: string; year?: number | null; poster?: string | null },
): Promise<void> {
  await db.watchlistItem.upsert({
    where: { ownerId_kind_tmdbId: { ownerId, kind, tmdbId: item.tmdbId } },
    create: {
      ownerId,
      kind,
      tmdbId: item.tmdbId,
      title: item.title.slice(0, 200),
      year: item.year ?? null,
      poster: item.poster ?? null,
    },
    update: { title: item.title.slice(0, 200), year: item.year ?? null, poster: item.poster ?? null },
  });
  await syncSuggestionFlags(ownerId, kind, item.tmdbId, true);
}

export async function removeFromWatchlist(ownerId: string, kind: MediaKind, tmdbId: number): Promise<void> {
  await db.watchlistItem.deleteMany({ where: { ownerId, kind, tmdbId } });
  await syncSuggestionFlags(ownerId, kind, tmdbId, false);
}
