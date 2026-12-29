import { db } from "./db";
import { getSeasonEpisodes } from "./tmdb";

/** Marque ou démarque tous les épisodes connus d'une saison. Renvoie le nombre d'épisodes touchés. */
export async function markSeasonSeen(
  ownerId: string,
  tmdbId: number,
  season: number,
  seen: boolean,
): Promise<number> {
  if (!seen) {
    const res = await db.episodeSeen.deleteMany({ where: { ownerId, tmdbId, season } });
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
  } else {
    await db.episodeSeen.deleteMany({ where: key });
  }
}
