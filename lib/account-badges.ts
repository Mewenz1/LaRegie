import { db } from "./db";
import { getPrefs } from "./prefs";
import {
  bestBadgeId,
  bestTitleId,
  buildRewards,
  selectedBadge,
  selectedTitle,
  type RewardBadge,
  type RewardTitle,
  type RewardsState,
} from "./badges";
import type { MediaKind } from "./types";

export type SpaceRewards = {
  media: MediaKind;
  titles: RewardTitle[];
  badges: RewardBadge[];
  /** Choix enregistré : null = automatique, "" = aucun, sinon identifiant. */
  storedTitle: string | null;
  storedBadge: string | null;
  defaultTitleId: string | null;
  defaultBadgeId: string | null;
  /** Titre et badge réellement affichés pour cet espace. */
  title: RewardTitle | null;
  badge: RewardBadge | null;
};

export type AccountRewards = Record<MediaKind, SpaceRewards>;

function spaceRewards(
  state: RewardsState,
  media: MediaKind,
  storedTitle: string | null,
  storedBadge: string | null,
): SpaceRewards {
  const titles = state.titles.filter((t) => t.media === media);
  const badges = state.badges.filter((b) => b.media === media);
  const defaultTitleId = bestTitleId(titles, media);
  const defaultBadgeId = bestBadgeId(badges, media);
  return {
    media,
    titles,
    badges,
    storedTitle,
    storedBadge,
    defaultTitleId,
    defaultBadgeId,
    title: selectedTitle(titles, storedTitle, defaultTitleId),
    badge: selectedBadge(badges, storedBadge, defaultBadgeId),
  };
}

/** Titres et badges d'un compte, séparés entre films et séries. */
export async function getAccountRewards(
  accountId: string,
  ownerId?: string | null,
): Promise<AccountRewards> {
  const owner = ownerId ?? `u_${accountId}`;
  const [prefs, account] = await Promise.all([
    getPrefs(owner),
    db.account.findUnique({
      where: { id: accountId },
      select: {
        shownTitle: true,
        shownBadge: true,
        shownTvTitle: true,
        shownTvBadge: true,
      },
    }),
  ]);
  const [filmEntries, tvCount, tvSeasons] = await Promise.all([
    prefs.filmProfileId
      ? db.entry
          .findMany({
            where: { profileId: prefs.filmProfileId },
            select: { tmdbId: true, watchedAt: true, cinema: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
    prefs.tvProfileId
      ? db.entry.count({ where: { profileId: prefs.tvProfileId } }).catch(() => 0)
      : Promise.resolve(0),
    prefs.tvProfileId
      ? db.seasonEntry
          .findMany({
            where: { profileId: prefs.tvProfileId, watchedAt: { not: null } },
            select: { watchedAt: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const state = buildRewards({
    filmEntries,
    tvSeasons,
    tvCount,
    cinemaGoal: prefs.cinemaGoal,
  });
  return {
    film: spaceRewards(state, "film", account?.shownTitle ?? null, account?.shownBadge ?? null),
    tv: spaceRewards(state, "tv", account?.shownTvTitle ?? null, account?.shownTvBadge ?? null),
  };
}
