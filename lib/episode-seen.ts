import { leaveWatchingIfEmpty, markWatching } from "./analyze";
import { db } from "./db";
import { getSeasonEpisodes } from "./tmdb";

/** Un épisode vu place la série dans « En cours de visionnage ». */
async function ensureWatching(ownerId: string, tmdbId: number): Promise<void> {
  await markWatching(ownerId, tmdbId, { auto: true }).catch((err) => console.error("[episode-seen] en cours", err));
}

/** Marque ou démarque tous les épisodes connus d'une saison. Renvoie le nombre d'épisodes touchés. */
export async function markSeasonSeen(
  ownerId: string,
  tmdbId: number,
  season: number,
  seen: boolean,
): Promise<number> {
  if (!seen) {
    const res = await db.episodeSeen.deleteMany({ where: { ownerId, tmdbId, season } });
    await leaveWatchingIfEmpty(ownerId, tmdbId).catch((err) => console.error("[episode-seen] en cours", err));
    return res.count;
  }
  const episodes = await getSeasonEpisodes(tmdbId, season);
  for (const ep of episodes) {
    const key = { ownerId, tmdbId, season, episode: ep.number };
    await db.episodeSeen.upsert({
      where: { ownerId_tmdbId_season_episode: key },
      create: key,
      update: {},
    });
  }
  if (episodes.length > 0) await ensureWatching(ownerId, tmdbId);
  return episodes.length;
}

/** Marque ou démarque un seul épisode. */
export async function setEpisodeSeen(
  ownerId: string,
  tmdbId: number,
  season: number,
  episode: number,
  seen: boolean,
): Promise<void> {
  const key = { ownerId, tmdbId, season, episode };
  if (seen) {
    await db.episodeSeen.upsert({
      where: { ownerId_tmdbId_season_episode: key },
      create: key,
      update: {},
    });
    await ensureWatching(ownerId, tmdbId);
  } else {
    await db.episodeSeen.deleteMany({ where: key });
    await leaveWatchingIfEmpty(ownerId, tmdbId).catch((err) => console.error("[episode-seen] en cours", err));
  }
}
