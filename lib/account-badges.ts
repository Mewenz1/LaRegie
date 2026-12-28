import { db } from "./db";
import { getPrefs } from "./prefs";
import {
  buildRewards,
  selectedBadge,
  selectedTitle,
  type RewardBadge,
  type RewardTitle,
} from "./badges";

export type AccountRewards = {
  titles: RewardTitle[];
  badges: RewardBadge[];
  defaultTitleId: string | null;
  defaultBadgeId: string | null;
  /** Choix enregistré : null = automatique, "" = aucun, sinon identifiant. */
  storedTitle: string | null;
  storedBadge: string | null;
  /** Titre et badge réellement affichés à côté du pseudo. */
  title: RewardTitle | null;
  badge: RewardBadge | null;
};

/** Titres et badges d'un compte, avec le choix affiché à côté du pseudo. */
export async function getAccountRewards(
  accountId: string,
  ownerId?: string | null,
): Promise<AccountRewards> {
  const owner = ownerId ?? `u_${accountId}`;
  const [prefs, account] = await Promise.all([
    getPrefs(owner),
    db.account.findUnique({
      where: { id: accountId },
      select: { shownTitle: true, shownBadge: true },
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
  const storedTitle = account?.shownTitle ?? null;
  const storedBadge = account?.shownBadge ?? null;
  return {
    ...state,
    storedTitle,
    storedBadge,
    title: selectedTitle(state.titles, storedTitle, state.defaultTitleId),
    badge: selectedBadge(state.badges, storedBadge, state.defaultBadgeId),
  };
}
