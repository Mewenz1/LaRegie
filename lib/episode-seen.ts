import { findNotesProfile, markWatching, syncNotesProfile } from "./analyze";
import { db } from "./db";
import { getPrefs } from "./prefs";
import { getSeasonEpisodes } from "./tmdb";

/** Un épisode vu place la série dans « En cours de visionnage ». */
async function ensureWatching(ownerId: string, tmdbId: number): Promise<void> {
  await markWatching(ownerId, tmdbId).catch((err) => console.error("[episode-seen] en cours", err));
}

/**
 * Plus aucun épisode vu : si aucune saison n'est notée ni datée, la série
 * quitte « En cours de visionnage ». Une entrée créée uniquement par les cases
 * « vu » est supprimée ; une entrée qui a une note ou une date reste dans « Vus ».
 */
async function leaveWatchingIfEmpty(ownerId: string, tmdbId: number): Promise<void> {
  const remaining = await db.episodeSeen.count({ where: { ownerId, tmdbId } });
  if (remaining > 0) return;
  const prefs = await getPrefs(ownerId);
  const notes = await findNotesProfile("tv", ownerId);
  const profileIds = [...new Set([prefs.tvProfileId, notes?.id].filter((id): id is string => Boolean(id)))];
  for (const profileId of profileIds) {
    const seasons = await db.seasonEntry.count({ where: { profileId, tmdbId } });
    if (seasons > 0) continue;
    const profile = await db.profile.findUnique({ where: { id: profileId }, select: { id: true, source: true } });
    if (!profile) continue;
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: {
        id: true,
        watching: true,
        stopped: true,
        rating: true,
        watchedAt: true,
        rewatchCount: true,
        favorite: true,
      },
    });
    if (!entry || !entry.watching) continue;
    const onlyWatching =
      entry.rating == null &&
      entry.watchedAt == null &&
      entry.rewatchCount === 0 &&
      !entry.favorite &&
      !entry.stopped;
    if (onlyWatching && profile.source === "notes") {
      await db.entry.delete({ where: { id: entry.id } }).catch(() => undefined);
      await syncNotesProfile(profile.id, false).catch(() => undefined);
    } else {
      await db.entry.update({ where: { id: entry.id }, data: { watching: false } });
    }
  }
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
