import { db } from "./db";
import type { MediaKind } from "./types";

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
