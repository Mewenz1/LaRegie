import { db } from "./db";
import { getOwnerId } from "./owner";
import { dayParis, seriesInProgress, type SeriesProgressItem, type SeriesSeasonMeta } from "./series-progress";
import { getTitle, hasTmdbKey } from "./tmdb";
import type { EnrichedTitle, ProfileView } from "./types";

export type SeriesProgressResult = {
  /** Séries en cours de visionnage. */
  items: SeriesProgressItem<EnrichedTitle>[];
  /** Séries mises à l'arrêt. */
  stopped: SeriesProgressItem<EnrichedTitle>[];
  /** Identifiants des séries à retirer de la liste « Vus » (en cours + à l'arrêt). */
  inProgressIds: Set<number>;
};

/**
 * Charge les séries en cours de visionnage et à l'arrêt d'un profil séries :
 * saisons enregistrées en base, séries marquées « en cours » ou « à l'arrêt »,
 * nombre de saisons et dates de début TMDB.
 */
export async function loadSeriesProgress(profile: ProfileView, today?: string): Promise<SeriesProgressResult> {
  const empty: SeriesProgressResult = { items: [], stopped: [], inProgressIds: new Set() };
  if (profile.kind !== "tv" || !hasTmdbKey()) return empty;
  const [rows, watchingRows, stoppedRows, untrackedRows] = await Promise.all([
    db.seasonEntry
      .findMany({
        where: { profileId: profile.id },
        select: { tmdbId: true, season: true, watchedAt: true },
      })
      .catch(() => []),
    db.entry
      .findMany({
        where: { profileId: profile.id, watching: true },
        select: { tmdbId: true },
      })
      .catch(() => []),
    db.entry
      .findMany({
        where: { profileId: profile.id, stopped: true },
        select: { tmdbId: true },
      })
      .catch(() => []),
    db.entry
      .findMany({
        where: { profileId: profile.id, untracked: true },
        select: { tmdbId: true },
      })
      .catch(() => []),
  ]);
  // Séries « ne plus suivre » : hors En cours et À l'arrêt, gardées dans Vus.
  const untrackedIds = new Set(untrackedRows.map((r) => r.tmdbId));
  const activeRows = rows.filter((r) => !untrackedIds.has(r.tmdbId));
  const watchingIds = new Set(watchingRows.map((r) => r.tmdbId).filter((id) => !untrackedIds.has(id)));
  const stoppedIds = new Set(stoppedRows.map((r) => r.tmdbId).filter((id) => !untrackedIds.has(id)));
  if (rows.length === 0 && watchingIds.size === 0 && stoppedIds.size === 0) return empty;
  const entryIds = new Set(profile.entries.map((e) => e.tmdbId));
  const ids = [...new Set([...rows.map((r) => r.tmdbId), ...watchingIds, ...stoppedIds])].filter((id) =>
    entryIds.has(id),
  );
  // Dernière date de cochage d'un épisode (tri d'« En cours ») et épisodes cochés (carte).
  const episodeLast = new Map<number, string>();
  const episodeSeen = new Map<number, { season: number; episode: number }[]>();
  const ownerId = await getOwnerId().catch(() => null);
  if (ownerId) {
    const seen = await db.episodeSeen
      .findMany({
        where: { ownerId, tmdbId: { in: ids } },
        select: { tmdbId: true, season: true, episode: true, createdAt: true },
      })
      .catch(() => [] as { tmdbId: number; season: number; episode: number; createdAt: Date }[]);
    for (const row of seen) {
      const day = dayParis(row.createdAt);
      const prevDay = episodeLast.get(row.tmdbId);
      if (!prevDay || day > prevDay) episodeLast.set(row.tmdbId, day);
      const list = episodeSeen.get(row.tmdbId) ?? [];
      list.push({ season: row.season, episode: row.episode });
      episodeSeen.set(row.tmdbId, list);
    }
  }
  const metas = new Map<number, SeriesSeasonMeta>();
  for (let i = 0; i < ids.length; i += 5) {
    const chunk = ids.slice(i, i + 5);
    const details = await Promise.all(chunk.map((id) => getTitle("tv", id).catch(() => null)));
    details.forEach((detail, index) => {
      if (!detail) return;
      const airDates = new Map<number, string | null>();
      const episodesBySeason = new Map<number, number | null>();
      for (const season of detail.seasonList) {
        airDates.set(season.number, season.airDate);
        episodesBySeason.set(season.number, season.episodes);
      }
      metas.set(chunk[index], { totalSeasons: detail.seasons, airDates, episodesBySeason });
    });
  }
  const { items, stopped } = seriesInProgress(profile.entries, activeRows, metas, {
    watchingIds,
    stoppedIds,
    today,
    episodeLast,
    episodeSeen,
  });
  return {
    items,
    stopped,
    inProgressIds: new Set([...items, ...stopped].map((item) => item.entry.tmdbId)),
  };
}
