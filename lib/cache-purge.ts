import { db } from "./db";
import { GENRE_RANK_CACHE_VERSION } from "./genre-picks";
import { PLATFORM_CACHE_VERSION } from "./prefs";
import { RECENT_PICKS_CACHE_VERSION } from "./recent-picks";
import { SCORE_VERSION } from "./score-version";

/** Ancienneté maximale des caches génériques et des scores de profil inutilisés. */
const GENERIC_MAX_AGE_DAYS = 90;
const PROFILE_SCORES_MAX_AGE_DAYS = 30;

export type PurgeResult = {
  deletedOldVersions: number;
  deletedExpired: number;
};

function isCurrentVersionKey(key: string): boolean {
  if (key.startsWith("recent-picks:")) return key.startsWith(`recent-picks:${RECENT_PICKS_CACHE_VERSION}:`);
  if (key.startsWith("genre-picks:")) return key.startsWith(`genre-picks:${GENRE_RANK_CACHE_VERSION}:`);
  if (key.startsWith("plateformes:")) return key.startsWith(`plateformes:${PLATFORM_CACHE_VERSION}:`);
  return false;
}

/**
 * Purge les anciennes clés de cache (versions de calcul dépassées, vieux
 * marqueurs de version, scores de profil et caches génériques trop anciens).
 * Ne touche jamais aux clés de la version courante.
 */
export async function purgeOldCaches(): Promise<PurgeResult> {
  const now = Date.now();
  const versionedPrefixes = [
    "recent-picks:v",
    "genre-picks:v",
    "plateformes:v",
    "score-version:",
    "profile-scores:",
  ];
  const rows = await db.tmdbCache.findMany({
    where: { OR: versionedPrefixes.map((prefix) => ({ key: { startsWith: prefix } })) },
    select: { key: true, body: true, createdAt: true },
  });

  const staleKeys: string[] = [];
  const currentScoreMarker = JSON.stringify(SCORE_VERSION);
  for (const row of rows) {
    const ageDays = (now - row.createdAt.getTime()) / 86_400_000;
    if (row.key.startsWith("score-version:")) {
      if (row.body !== currentScoreMarker) staleKeys.push(row.key);
      continue;
    }
    if (row.key.startsWith("profile-scores:")) {
      if (ageDays > PROFILE_SCORES_MAX_AGE_DAYS) staleKeys.push(row.key);
      continue;
    }
    if (!isCurrentVersionKey(row.key)) staleKeys.push(row.key);
  }

  let deletedOldVersions = 0;
  for (let i = 0; i < staleKeys.length; i += 400) {
    const chunk = staleKeys.slice(i, i + 400);
    const res = await db.tmdbCache.deleteMany({ where: { key: { in: chunk } } });
    deletedOldVersions += res.count;
  }

  const expired = await db.tmdbCache.findMany({
    where: {
      createdAt: { lt: new Date(now - GENERIC_MAX_AGE_DAYS * 86_400_000) },
      NOT: [{ key: { startsWith: "score-version:" } }, { key: { startsWith: "profile-scores:" } }],
    },
    select: { key: true },
  });
  let deletedExpired = 0;
  for (let i = 0; i < expired.length; i += 400) {
    const chunk = expired.slice(i, i + 400).map((r) => r.key);
    const res = await db.tmdbCache.deleteMany({ where: { key: { in: chunk } } });
    deletedExpired += res.count;
  }
  return { deletedOldVersions, deletedExpired };
}
