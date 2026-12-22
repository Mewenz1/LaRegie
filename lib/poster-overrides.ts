import { db } from "./db";
import { posterKey } from "./poster-key";
import type { MediaKind } from "./types";

/** Affiches personnalisées choisies par un propriétaire (compte ou invité). */

export type PosterOverride = {
  kind: MediaKind;
  tmdbId: number;
  poster: string;
};

export async function loadPosterOverrides(ownerId: string | null): Promise<PosterOverride[]> {
  if (!ownerId) return [];
  const rows = await db.posterOverride
    .findMany({ where: { ownerId }, select: { kind: true, tmdbId: true, poster: true } })
    .catch(() => []);
  return rows.map((r) => ({
    kind: r.kind === "tv" ? "tv" : "film",
    tmdbId: r.tmdbId,
    poster: r.poster,
  }));
}

/** Table { "film:123": url } pour remplacer une affiche à l'affichage. */
export function posterOverrideMap(list: PosterOverride[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of list) out[posterKey(o.kind, o.tmdbId)] = o.poster;
  return out;
}

export async function setPosterOverride(
  ownerId: string,
  kind: MediaKind,
  tmdbId: number,
  poster: string,
): Promise<void> {
  await db.posterOverride.upsert({
    where: { ownerId_kind_tmdbId: { ownerId, kind, tmdbId } },
    create: { ownerId, kind, tmdbId, poster },
    update: { poster },
  });
}

export async function clearPosterOverride(ownerId: string, kind: MediaKind, tmdbId: number): Promise<void> {
  await db.posterOverride.deleteMany({ where: { ownerId, kind, tmdbId } });
}
