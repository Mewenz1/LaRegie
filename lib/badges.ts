import {
  cinemaStats,
  cinemaStreak,
  monthKeyOf,
  seriesStreak,
  watchDateKey,
  type CinemaStreak,
} from "./agenda";
import type { MediaKind } from "./types";

/**
 * Titres évolutifs et badges du profil.
 * Un titre se gagne avec la série de mois en cours (cinéma ou séries) ;
 * le plus haut palier atteint remplace le précédent.
 */

export const TITLE_MILESTONES = [3, 6, 12, 18, 24, 36, 48, 60] as const;

export const TITLE_LADDER: Record<MediaKind, Record<number, string>> = {
  film: {
    3: "Apprenti projectionniste",
    6: "Habitué du samedi soir",
    12: "Cinéphile assidu",
    18: "Critique de quartier",
    24: "Légende des salles",
    36: "Icône de la salle",
    48: "Monument du cinéma",
    60: "Mythe vivant",
  },
  tv: {
    3: "Veilleur de saisons",
    6: "Accro aux épisodes",
    12: "Marathonien du canapé",
    18: "Sériephile confirmé",
    24: "Maître des génériques",
    36: "Icône du canapé",
    48: "Monument des séries",
    60: "Mythe du petit écran",
  },
};

export type RewardTitle = {
  id: string;
  media: MediaKind;
  months: number;
  label: string;
  earned: boolean;
};

export type RewardBadge = {
  id: string;
  label: string;
  description: string;
  earned: boolean;
};

export type RewardsState = {
  filmStreak: CinemaStreak;
  tvStreak: CinemaStreak;
  titles: RewardTitle[];
  badges: RewardBadge[];
  /** Titre affiché par défaut : plus haut palier atteint (films puis séries à égalité). */
  defaultTitleId: string | null;
  /** Badge affiché par défaut : premier badge obtenu. */
  defaultBadgeId: string | null;
};

export type RewardsInput = {
  filmEntries: { tmdbId: number; watchedAt?: string | null; cinema?: boolean }[];
  tvSeasons: { watchedAt?: string | null }[];
  tvCount: number;
  cinemaGoal: number | null;
  now?: Date;
};

/** Construit tous les titres et badges, obtenus ou non, à partir des données du compte. */
export function buildRewards(input: RewardsInput): RewardsState {
  const now = input.now ?? new Date();
  const filmStreak = cinemaStreak(input.filmEntries, now);
  const tvStreak = seriesStreak(input.tvSeasons, now);
  const streakOf = (media: MediaKind) => (media === "film" ? filmStreak : tvStreak);

  const titles: RewardTitle[] = (["film", "tv"] as const).flatMap((media) =>
    TITLE_MILESTONES.map((months) => ({
      id: `${media}-${months}`,
      media,
      months,
      label: TITLE_LADDER[media][months],
      earned: streakOf(media).current >= months,
    })),
  );
  // Le titre évolue avec la série en cours : on garde le palier le plus haut atteint.
  let defaultTitleId: string | null = null;
  let defaultMonths = 0;
  for (const t of titles) {
    if (t.earned && t.months > defaultMonths) {
      defaultTitleId = t.id;
      defaultMonths = t.months;
    }
  }

  const seances = input.filmEntries.filter((e) => e.cinema === true).length;
  const year = now.getFullYear();
  const yearSeances =
    cinemaStats(input.filmEntries).years.find((y) => y.year === year)?.seances ?? 0;
  const bestStreak = Math.max(filmStreak.best, tvStreak.best);
  // Séances au cinéma par mois : un mois chargé donne un badge.
  const monthCounts = new Map<string, number>();
  for (const e of input.filmEntries) {
    if (e.cinema !== true) continue;
    const day = watchDateKey(e.watchedAt);
    if (!day) continue;
    const key = monthKeyOf(day);
    monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
  }
  const maxMonthSeances = Math.max(0, ...monthCounts.values());
  const datedSeasons = input.tvSeasons.filter((s) => watchDateKey(s.watchedAt)).length;

  const badges: RewardBadge[] = [
    {
      id: "goal",
      label: "Objectif annuel atteint",
      description: "Ton objectif de séances de l'année est rempli.",
      earned: input.cinemaGoal != null && input.cinemaGoal > 0 && yearSeances >= input.cinemaGoal,
    },
    {
      id: "double-3",
      label: "Double série",
      description: "3 mois d'affilée au cinéma et en séries en même temps.",
      earned: filmStreak.current >= 3 && tvStreak.current >= 3,
    },
    {
      id: "mois-charge",
      label: "Mois chargé",
      description: "3 séances au cinéma dans le même mois.",
      earned: maxMonthSeances >= 3,
    },
    {
      id: "record-12",
      label: "Un an d'affilée",
      description: "12 mois de suite au cinéma ou en séries au moins une fois.",
      earned: bestStreak >= 12,
    },
    {
      id: "record-24",
      label: "Deux ans d'affilée",
      description: "24 mois de suite au cinéma ou en séries au moins une fois.",
      earned: bestStreak >= 24,
    },
    {
      id: "cinema-10",
      label: "10 séances au cinéma",
      description: "10 films vus au cinéma.",
      earned: seances >= 10,
    },
    {
      id: "cinema-50",
      label: "50 séances au cinéma",
      description: "50 films vus au cinéma.",
      earned: seances >= 50,
    },
    {
      id: "cinema-100",
      label: "100 séances au cinéma",
      description: "100 films vus au cinéma.",
      earned: seances >= 100,
    },
    {
      id: "saisons-10",
      label: "10 saisons vues",
      description: "10 saisons datées dans ton agenda.",
      earned: datedSeasons >= 10,
    },
    {
      id: "tv-50",
      label: "50 séries suivies",
      description: "50 séries dans ton historique.",
      earned: input.tvCount >= 50,
    },
  ];
  const defaultBadgeId = badges.find((b) => b.earned)?.id ?? null;

  return { filmStreak, tvStreak, titles, badges, defaultTitleId, defaultBadgeId };
}

/**
 * Récompense affichée selon le choix enregistré.
 * null = automatique (plus haut palier), "" = aucun, sinon l'identifiant choisi
 * s'il est encore obtenu ; sinon on retombe sur le choix automatique.
 */
function selectedEarned<T extends { id: string; earned: boolean }>(
  items: T[],
  stored: string | null | undefined,
  defaultId: string | null,
): T | null {
  if (stored === "") return null;
  if (stored) {
    const hit = items.find((item) => item.id === stored && item.earned);
    if (hit) return hit;
  }
  return items.find((item) => item.id === defaultId && item.earned) ?? null;
}

/** Titre affiché selon le choix enregistré. */
export function selectedTitle(
  titles: RewardTitle[],
  stored: string | null | undefined,
  defaultId: string | null,
): RewardTitle | null {
  return selectedEarned(titles, stored, defaultId);
}

/** Badge affiché selon le choix enregistré. */
export function selectedBadge(
  badges: RewardBadge[],
  stored: string | null | undefined,
  defaultId: string | null,
): RewardBadge | null {
  return selectedEarned(badges, stored, defaultId);
}
