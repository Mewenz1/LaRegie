import { describe, expect, test } from "bun:test";
import {
  TITLE_MILESTONES,
  bestBadgeId,
  bestTitleId,
  buildRewards,
  selectedBadge,
  selectedTitle,
  type RewardsInput,
} from "../lib/badges";

const film = (tmdbId: number, watchedAt: string, cinema = true) => ({
  tmdbId,
  watchedAt,
  cinema,
});

/** Mois consécutifs avant décembre 2026 : 2026-12, 2026-11, … */
function monthsBack(count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const date = new Date(2026, 11 - i, 10);
    out.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-10`);
  }
  return out;
}

const base: RewardsInput = {
  filmEntries: [],
  tvSeasons: [],
  tvCount: 0,
  cinemaGoal: null,
  now: new Date(2026, 11, 27),
};

describe("titres évolutifs séparés films / séries", () => {
  test("aucun titre sans série de mois", () => {
    const r = buildRewards(base);
    expect(r.titles.every((t) => !t.earned)).toBe(true);
    expect(bestTitleId(r.titles, "film")).toBeNull();
    expect(bestTitleId(r.titles, "tv")).toBeNull();
    expect(selectedTitle(r.titles, null, bestTitleId(r.titles, "film"))).toBeNull();
  });

  test("le titre films suit la série cinéma et garde le plus haut palier atteint", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(7).map((d, i) => film(i + 1, d)),
    });
    expect(r.filmStreak.current).toBe(7);
    const earned = r.titles.filter((t) => t.media === "film" && t.earned).map((t) => t.months);
    expect(earned).toEqual([3, 6]);
    expect(r.titles.find((t) => t.id === "film-6")?.label).toBe("Habitué du samedi soir");
    expect(r.titles.find((t) => t.id === "film-12")?.earned).toBe(false);
    expect(bestTitleId(r.titles, "film")).toBe("film-6");
    expect(bestTitleId(r.titles, "tv")).toBeNull();
  });

  test("le titre séries est indépendant du titre films, jusqu'à 60 mois", () => {
    expect(TITLE_MILESTONES).toEqual([3, 6, 12, 18, 24, 36, 48, 60]);
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(4).map((d, i) => film(i + 1, d)),
      tvSeasons: monthsBack(13).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.tvStreak.current).toBe(13);
    expect(bestTitleId(r.titles, "film")).toBe("film-3");
    expect(bestTitleId(r.titles, "tv")).toBe("tv-12");
    expect(r.titles.find((t) => t.id === "tv-12")?.label).toBe("Marathonien du canapé");
    expect(r.titles.find((t) => t.id === "tv-18")?.earned).toBe(false);
  });

  test("une série de 7 mois terminée garde son titre", () => {
    const past = Array.from({ length: 7 }, (_, i) => {
      const month = String(i + 1).padStart(2, "0");
      return film(i + 1, `2025-${month}-10`);
    });
    const r = buildRewards({ ...base, filmEntries: past });
    expect(r.filmStreak.current).toBe(0);
    expect(r.filmStreak.best).toBe(7);
    const earned = r.titles.filter((t) => t.media === "film" && t.earned).map((t) => t.months);
    expect(earned).toEqual([3, 6]);
    expect(bestTitleId(r.titles, "film")).toBe("film-6");
  });

  test("choix : titre obtenu, aucun, ou repli dans le même espace si le titre n'est plus obtenu", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(4).map((d, i) => film(i + 1, d)),
      tvSeasons: monthsBack(6).map((watchedAt) => ({ watchedAt })),
    });
    const filmTitles = r.titles.filter((t) => t.media === "film");
    const tvTitles = r.titles.filter((t) => t.media === "tv");
    const filmDefault = bestTitleId(filmTitles, "film");
    expect(filmDefault).toBe("film-3");
    expect(selectedTitle(filmTitles, "film-3", filmDefault)?.id).toBe("film-3");
    expect(selectedTitle(filmTitles, "", filmDefault)).toBeNull();
    expect(selectedTitle(filmTitles, "film-12", filmDefault)?.id).toBe("film-3");
    expect(selectedTitle(filmTitles, "tv-6", filmDefault)?.id).toBe("film-3");
    expect(bestTitleId(tvTitles, "tv")).toBe("tv-6");
  });
});

describe("badges séparés films / séries", () => {
  test("chaque badge appartient à un seul espace", () => {
    const r = buildRewards(base);
    expect(r.badges.filter((b) => b.media === "film").map((b) => b.id)).toEqual([
      "goal",
      "mois-charge",
      "record-12",
      "record-24",
      "cinema-10",
      "cinema-50",
      "cinema-100",
    ]);
    expect(r.badges.filter((b) => b.media === "tv").map((b) => b.id)).toEqual([
      "tv-12",
      "tv-24",
      "saisons-10",
      "series-10",
      "tv-50",
    ]);
  });

  test("objectif annuel atteint seulement avec un objectif rempli", () => {
    const entries = [film(1, "2026-03-01"), film(2, "2026-04-01"), film(3, "2025-12-01")];
    const withGoal = buildRewards({ ...base, filmEntries: entries, cinemaGoal: 2 });
    expect(withGoal.badges.find((b) => b.id === "goal")?.earned).toBe(true);
    const missed = buildRewards({ ...base, filmEntries: entries, cinemaGoal: 3 });
    expect(missed.badges.find((b) => b.id === "goal")?.earned).toBe(false);
    const noGoal = buildRewards({ ...base, filmEntries: entries, cinemaGoal: null });
    expect(noGoal.badges.find((b) => b.id === "goal")?.earned).toBe(false);
  });

  test("records d'un an et de deux ans : séparés films et séries", () => {
    const filmOnly = buildRewards({
      ...base,
      filmEntries: monthsBack(24).map((d, i) => film(i + 1, d)),
    });
    expect(filmOnly.badges.find((b) => b.id === "record-12")?.earned).toBe(true);
    expect(filmOnly.badges.find((b) => b.id === "record-24")?.earned).toBe(true);
    expect(filmOnly.badges.find((b) => b.id === "tv-12")?.earned).toBe(false);
    expect(filmOnly.badges.find((b) => b.id === "tv-24")?.earned).toBe(false);

    const tvOnly = buildRewards({
      ...base,
      tvSeasons: monthsBack(24).map((watchedAt) => ({ watchedAt })),
    });
    expect(tvOnly.badges.find((b) => b.id === "tv-12")?.earned).toBe(true);
    expect(tvOnly.badges.find((b) => b.id === "tv-24")?.earned).toBe(true);
    expect(tvOnly.badges.find((b) => b.id === "record-12")?.earned).toBe(false);
    expect(tvOnly.badges.find((b) => b.id === "record-24")?.earned).toBe(false);
  });

  test("volume films : 10, 50 et 100 séances au cinéma", () => {
    const ten = Array.from({ length: 10 }, (_, i) => film(i + 1, "2026-01-10"));
    const r10 = buildRewards({ ...base, filmEntries: ten });
    expect(r10.badges.find((b) => b.id === "cinema-10")?.earned).toBe(true);
    expect(r10.badges.find((b) => b.id === "cinema-50")?.earned).toBe(false);

    const fifty = Array.from({ length: 50 }, (_, i) => film(i + 1, "2026-01-10"));
    const r50 = buildRewards({ ...base, filmEntries: fifty });
    expect(r50.badges.find((b) => b.id === "cinema-50")?.earned).toBe(true);
    expect(r50.badges.find((b) => b.id === "cinema-100")?.earned).toBe(false);

    const hundred = Array.from({ length: 100 }, (_, i) => film(i + 1, "2026-01-10"));
    const r100 = buildRewards({ ...base, filmEntries: hundred });
    expect(r100.badges.find((b) => b.id === "cinema-100")?.earned).toBe(true);
  });

  test("volume séries : 10 et 50 séries suivies, 10 saisons datées", () => {
    const tenSeries = buildRewards({ ...base, tvCount: 10 });
    expect(tenSeries.badges.find((b) => b.id === "series-10")?.earned).toBe(true);
    expect(tenSeries.badges.find((b) => b.id === "tv-50")?.earned).toBe(false);

    const fiftySeries = buildRewards({ ...base, tvCount: 50 });
    expect(fiftySeries.badges.find((b) => b.id === "series-10")?.earned).toBe(true);
    expect(fiftySeries.badges.find((b) => b.id === "tv-50")?.earned).toBe(true);

    const seasons = buildRewards({
      ...base,
      tvSeasons: monthsBack(10).map((watchedAt) => ({ watchedAt })),
    });
    expect(seasons.badges.find((b) => b.id === "saisons-10")?.earned).toBe(true);
    const nine = buildRewards({
      ...base,
      tvSeasons: monthsBack(9).map((watchedAt) => ({ watchedAt })),
    });
    expect(nine.badges.find((b) => b.id === "saisons-10")?.earned).toBe(false);
  });

  test("mois chargé : 3 séances au cinéma dans le même mois", () => {
    const rows = [film(1, "2026-03-01"), film(2, "2026-03-08"), film(3, "2026-03-15"), film(4, "2026-04-01")];
    const r = buildRewards({ ...base, filmEntries: rows });
    expect(r.badges.find((b) => b.id === "mois-charge")?.earned).toBe(true);
    const two = buildRewards({ ...base, filmEntries: rows.slice(0, 2) });
    expect(two.badges.find((b) => b.id === "mois-charge")?.earned).toBe(false);
  });

  test("badge par défaut et choix enregistré, par espace", () => {
    const r = buildRewards({
      ...base,
      filmEntries: [
        ...monthsBack(3).map((d, i) => film(i + 1, d)),
        ...Array.from({ length: 10 }, (_, i) => film(100 + i, "2026-12-01")),
      ],
      tvSeasons: monthsBack(10).map((watchedAt) => ({ watchedAt })),
    });
    const filmBadges = r.badges.filter((b) => b.media === "film");
    const tvBadges = r.badges.filter((b) => b.media === "tv");
    expect(bestBadgeId(filmBadges, "film")).toBe("mois-charge");
    expect(bestBadgeId(tvBadges, "tv")).toBe("saisons-10");
    expect(selectedBadge(filmBadges, null, bestBadgeId(filmBadges, "film"))?.id).toBe("mois-charge");
    expect(selectedBadge(filmBadges, "", bestBadgeId(filmBadges, "film"))).toBeNull();
    expect(selectedBadge(filmBadges, "goal", bestBadgeId(filmBadges, "film"))?.id).toBe("mois-charge");
    expect(selectedBadge(filmBadges, "saisons-10", bestBadgeId(filmBadges, "film"))?.id).toBe("mois-charge");
  });
});
