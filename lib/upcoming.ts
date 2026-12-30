import { loadSeriesProgress } from "./series-progress-data";
import { todayParis } from "./series-progress";
import { getTitle, hasTmdbKey } from "./tmdb";
import type { EnrichedTitle, ProfileView } from "./types";

/** Prochaine saison à sortir d'une série, avec sa date de début. */
export type UpcomingSeasonItem = {
  entry: EnrichedTitle;
  season: number;
  airDate: string;
};

export type UpcomingGroups = {
  vus: UpcomingSeasonItem[];
  enCours: UpcomingSeasonItem[];
  arret: UpcomingSeasonItem[];
};

/**
 * Prochaines saisons non encore diffusées, regroupées par page du compte :
 * séries vues, séries en cours et séries à l'arrêt.
 */
export async function loadUpcoming(profile: ProfileView, today?: string): Promise<UpcomingGroups> {
  const empty: UpcomingGroups = { vus: [], enCours: [], arret: [] };
  if (profile.kind !== "tv" || !hasTmdbKey()) return empty;
  const day = today ?? todayParis();
  const { items, stopped, inProgressIds } = await loadSeriesProgress(profile, day);
  const vusEntries = profile.entries.filter((e) => !inProgressIds.has(e.tmdbId));
  const enCoursEntries = items.map((i) => i.entry);
  const arretEntries = stopped.map((i) => i.entry);
  const ids = [
    ...new Set([
      ...vusEntries.map((e) => e.tmdbId),
      ...enCoursEntries.map((e) => e.tmdbId),
      ...arretEntries.map((e) => e.tmdbId),
    ]),
  ];

  const nextBy = new Map<number, { season: number; airDate: string }>();
  for (let i = 0; i < ids.length; i += 8) {
    const chunk = ids.slice(i, i + 8);
    const details = await Promise.all(chunk.map((id) => getTitle("tv", id).catch(() => null)));
    details.forEach((detail, index) => {
      if (!detail) return;
      const future = detail.seasonList
        .filter((s) => s.number >= 1 && s.airDate != null && s.airDate > day)
        .sort((a, b) => a.number - b.number);
      const next = future[0];
      if (next?.airDate) nextBy.set(chunk[index], { season: next.number, airDate: next.airDate });
    });
  }

  const build = (entries: EnrichedTitle[]): UpcomingSeasonItem[] =>
    entries
      .map((entry) => {
        const next = nextBy.get(entry.tmdbId);
        return next ? { entry, season: next.season, airDate: next.airDate } : null;
      })
      .filter((x): x is UpcomingSeasonItem => x != null)
      .sort((a, b) => a.airDate.localeCompare(b.airDate) || a.entry.title.localeCompare(b.entry.title, "fr"));

  return { vus: build(vusEntries), enCours: build(enCoursEntries), arret: build(arretEntries) };
}
