import { describe, expect, test } from "bun:test";
import {
  formatWatchDay,
  formatWatchMonth,
  groupByWatchDay,
  isIsoDate,
  monthKeyOf,
  monthsOf,
  todayIso,
  undatedEntries,
  watchDateKey,
} from "../lib/agenda";

const entry = (tmdbId: number, watchedAt: string | null) => ({
  tmdbId,
  title: `Titre ${tmdbId}`,
  year: 2000,
  rating: null,
  poster: null,
  watchedAt,
});

describe("dates de visionnage", () => {
  test("watchDateKey garde seulement une date valide", () => {
    expect(watchDateKey("2026-12-23")).toBe("2026-12-23");
    expect(watchDateKey("2026-12-23T20:15:00.000Z")).toBe("2026-12-23");
    expect(watchDateKey("2026-02-30")).toBeNull();
    expect(watchDateKey("23/12/2026")).toBeNull();
    expect(watchDateKey("")).toBeNull();
    expect(watchDateKey(null)).toBeNull();
  });

  test("isIsoDate accepte seulement AAAA-MM-JJ", () => {
    expect(isIsoDate("2026-12-23")).toBe(true);
    expect(isIsoDate("2026-12-23T00:00:00Z")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-1")).toBe(false);
  });

  test("todayIso utilise l'heure locale", () => {
    expect(todayIso(new Date(2026, 11, 23, 10, 0))).toBe("2026-12-23");
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("agenda par jour", () => {
  test("groupe par jour, du plus récent au plus ancien, sans les titres sans date", () => {
    const days = groupByWatchDay([
      entry(1, "2026-12-23"),
      entry(2, "2026-12-22"),
      entry(3, "2026-12-23T18:00:00Z"),
      entry(4, null),
      entry(5, "pas une date"),
    ]);
    expect(days.map((d) => d.date)).toEqual(["2026-12-23", "2026-12-22"]);
    expect(days[0].entries.map((e) => e.tmdbId)).toEqual([1, 3]);
    expect(days[1].entries.map((e) => e.tmdbId)).toEqual([2]);
    expect(undatedEntries([entry(4, null), entry(1, "2026-12-23"), entry(5, "x")]).map((e) => e.tmdbId)).toEqual([
      4, 5,
    ]);
  });

  test("mois présents, du plus récent au plus ancien", () => {
    const days = groupByWatchDay([
      entry(1, "2025-01-10"),
      entry(2, "2026-12-22"),
      entry(3, "2026-01-05"),
      entry(4, "2026-12-01"),
    ]);
    expect(monthKeyOf("2026-12-23")).toBe("2026-12");
    expect(monthsOf(days)).toEqual(["2026-12", "2026-01", "2025-01"]);
  });

  test("libellés en français", () => {
    expect(formatWatchDay("2026-12-23")).toBe("mercredi 23 décembre 2026");
    expect(formatWatchMonth("2026-12")).toBe("Décembre 2026");
    expect(formatWatchMonth("2025-01")).toBe("Janvier 2025");
  });
});
