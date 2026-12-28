import { describe, expect, test } from "bun:test";
import {
  TITLE_MILESTONES,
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

describe("titres évolutifs", () => {
  test("aucun titre sans série de mois", () => {
    const r = buildRewards(base);
    expect(r.titles.every((t) => !t.earned)).toBe(true);
    expect(r.defaultTitleId).toBeNull();
    expect(selectedTitle(r.titles, null, r.defaultTitleId)).toBeNull();
  });

  test("le titre cinéma suit la série et garde le plus haut palier atteint", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(7).map((d, i) => film(i + 1, d)),
    });
    expect(r.filmStreak.current).toBe(7);
    const earned = r.titles.filter((t) => t.media === "film" && t.earned).map((t) => t.months);
    expect(earned).toEqual([3, 6]);
    expect(r.titles.find((t) => t.id === "film-6")?.label).toBe("Habitué du samedi soir");
    expect(r.titles.find((t) => t.id === "film-12")?.earned).toBe(false);
    expect(r.defaultTitleId).toBe("film-6");
    expect(selectedTitle(r.titles, null, r.defaultTitleId)?.label).toBe("Habitué du samedi soir");
  });

  test("les titres séries existent aussi, jusqu'à 60 mois", () => {
    expect(TITLE_MILESTONES).toEqual([3, 6, 12, 18, 24, 36, 48, 60]);
    const r = buildRewards({
      ...base,
      tvSeasons: monthsBack(13).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.tvStreak.current).toBe(13);
    expect(r.titles.find((t) => t.id === "tv-12")?.label).toBe("Marathonien du canapé");
    expect(r.titles.find((t) => t.id === "tv-12")?.earned).toBe(true);
    expect(r.titles.find((t) => t.id === "tv-18")?.earned).toBe(false);
    expect(r.defaultTitleId).toBe("tv-12");
  });

  test("choix : titre obtenu, autonomique, aucun, ou repli si le titre n'est plus obtenu", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(4).map((d, i) => film(i + 1, d)),
      tvSeasons: monthsBack(6).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.defaultTitleId).toBe("tv-6");
    expect(selectedTitle(r.titles, "film-3", r.defaultTitleId)?.id).toBe("film-3");
    expect(selectedTitle(r.titles, "", r.defaultTitleId)).toBeNull();
    expect(selectedTitle(r.titles, "film-12", r.defaultTitleId)?.id).toBe("tv-6");
  });
});

describe("badges", () => {
  test("objectif annuel atteint seulement avec un objectif rempli", () => {
    const entries = [film(1, "2026-03-01"), film(2, "2026-04-01"), film(3, "2025-12-01")];
    const withGoal = buildRewards({ ...base, filmEntries: entries, cinemaGoal: 2 });
    expect(withGoal.badges.find((b) => b.id === "goal")?.earned).toBe(true);
    const missed = buildRewards({ ...base, filmEntries: entries, cinemaGoal: 3 });
    expect(missed.badges.find((b) => b.id === "goal")?.earned).toBe(false);
    const noGoal = buildRewards({ ...base, filmEntries: entries, cinemaGoal: null });
    expect(noGoal.badges.find((b) => b.id === "goal")?.earned).toBe(false);
  });

  test("double série et record d'un an", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(12).map((d, i) => film(i + 1, d)),
      tvSeasons: monthsBack(3).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.badges.find((b) => b.id === "double-3")?.earned).toBe(true);
    expect(r.badges.find((b) => b.id === "record-12")?.earned).toBe(true);
  });

  test("volume : 50 et 100 séances au cinéma, 50 séries suivies", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => film(i + 1, "2026-01-10"));
    const r50 = buildRewards({ ...base, filmEntries: fifty, tvCount: 50 });
    expect(r50.badges.find((b) => b.id === "cinema-50")?.earned).toBe(true);
    expect(r50.badges.find((b) => b.id === "cinema-100")?.earned).toBe(false);
    expect(r50.badges.find((b) => b.id === "tv-50")?.earned).toBe(true);
    const hundred = Array.from({ length: 100 }, (_, i) => film(i + 1, "2026-01-10"));
    const r100 = buildRewards({ ...base, filmEntries: hundred });
    expect(r100.badges.find((b) => b.id === "cinema-100")?.earned).toBe(true);
    expect(r100.badges.find((b) => b.id === "tv-50")?.earned).toBe(false);
  });

  test("mois chargé : 3 séances au cinéma dans le même mois", () => {
    const rows = [film(1, "2026-03-01"), film(2, "2026-03-08"), film(3, "2026-03-15"), film(4, "2026-04-01")];
    const r = buildRewards({ ...base, filmEntries: rows });
    expect(r.badges.find((b) => b.id === "mois-charge")?.earned).toBe(true);
    const two = buildRewards({ ...base, filmEntries: rows.slice(0, 2) });
    expect(two.badges.find((b) => b.id === "mois-charge")?.earned).toBe(false);
  });

  test("deux ans d'affilée et 10 saisons datées", () => {
    const r = buildRewards({
      ...base,
      tvSeasons: monthsBack(24).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.badges.find((b) => b.id === "record-12")?.earned).toBe(true);
    expect(r.badges.find((b) => b.id === "record-24")?.earned).toBe(true);
    expect(r.badges.find((b) => b.id === "saisons-10")?.earned).toBe(true);
    const nine = buildRewards({ ...base, tvSeasons: monthsBack(9).map((watchedAt) => ({ watchedAt })) });
    expect(nine.badges.find((b) => b.id === "saisons-10")?.earned).toBe(false);
    expect(nine.badges.find((b) => b.id === "record-12")?.earned).toBe(false);
  });

  test("10 séances au cinéma débloque le premier palier de volume", () => {
    const ten = Array.from({ length: 10 }, (_, i) => film(i + 1, "2026-01-10"));
    const r = buildRewards({ ...base, filmEntries: ten });
    expect(r.badges.find((b) => b.id === "cinema-10")?.earned).toBe(true);
    expect(r.badges.find((b) => b.id === "cinema-50")?.earned).toBe(false);
  });

  test("badge par défaut et choix enregistré", () => {
    const r = buildRewards({
      ...base,
      filmEntries: monthsBack(3).map((d, i) => film(i + 1, d)),
      tvSeasons: monthsBack(3).map((watchedAt) => ({ watchedAt })),
    });
    expect(r.defaultBadgeId).toBe("double-3");
    expect(selectedBadge(r.badges, null, r.defaultBadgeId)?.id).toBe("double-3");
    expect(selectedBadge(r.badges, "", r.defaultBadgeId)).toBeNull();
    expect(selectedBadge(r.badges, "goal", r.defaultBadgeId)?.id).toBe("double-3");
  });
});
