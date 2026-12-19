import { db } from "./db";
import type { MediaKind } from "./types";

/** Titres exclus des propositions par un propriétaire (invité ou compte). */

export type ExcludedTitleView = {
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

/** Tous les titres exclus du propriétaire, les plus récents d'abord. */
export async function loadExcluded(ownerId: string | null): Promise<ExcludedTitleView[]> {
  if (!ownerId) return [];
  const rows = await db.excludedTitle
    .findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } })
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

/** Identifiants TMDB exclus, pour filtrer une liste de propositions. */
export async function excludedIdsFor(ownerId: string | null, kind: MediaKind): Promise<Set<number>> {
  if (!ownerId) return new Set();
  const rows = await db.excludedTitle
    .findMany({ where: { ownerId, kind }, select: { tmdbId: true } })
    .catch(() => []);
  return new Set(rows.map((r) => r.tmdbId));
}

/** Retire les titres exclus d'une liste. */
export function withoutExcluded<T extends { tmdbId: number }>(items: T[], ids: Set<number>): T[] {
  if (ids.size === 0) return items;
  return items.filter((item) => !ids.has(item.tmdbId));
}

export async function addExcluded(
  ownerId: string,
  kind: MediaKind,
  item: { tmdbId: number; title: string; year?: number | null; poster?: string | null },
): Promise<void> {
  await db.excludedTitle.upsert({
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
}

export async function removeExcluded(ownerId: string, kind: MediaKind, tmdbId: number): Promise<void> {
  await db.excludedTitle.deleteMany({ where: { ownerId, kind, tmdbId } });
}
