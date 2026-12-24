import { describe, expect, test } from "bun:test";
import {
  agendaYearOptions,
  filterAgenda,
  formatWatchDay,
  formatWatchMonth,
  formatWatchWeek,
  groupByWatchDay,
  groupByWatchWeek,
  isIsoDate,
  parseAgendaSort,
  monthKeyOf,
  monthsOf,
  monthsOfWeeks,
  sortAgenda,
  todayIso,
  undatedEntries,
  watchDateKey,
  watchYears,
  weekInMonth,
  weekStartOf,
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

const season = (tmdbId: number, title: string, seasonNumber: number, watchedAt: string | null) => ({
  tmdbId,
  title,
  year: 2000,
  poster: null,
  season: seasonNumber,
  rating: null,
  watchedAt,
});

describe("agenda séries par semaine", () => {
  test("semaine du lundi au dimanche", () => {
    expect(weekStartOf("2026-12-23")).toBe("2026-12-21"); // mercredi -> lundi
    expect(weekStartOf("2026-12-21")).toBe("2026-12-21"); // lundi
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21"); // dimanche
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28");
    expect(weekStartOf("pas une date")).toBeNull();
  });

  test("groupe par semaine, de la plus récente à la plus ancienne, jour le plus petit en bas", () => {
    const weeks = groupByWatchWeek([
      season(2, "The Office", 1, "2026-12-22"),
      season(1, "Dexter", 2, "2026-12-23"),
      season(1, "Dexter", 1, "2026-12-21"),
      season(3, "Sans date", 1, null),
      season(4, "Vieux", 1, "2026-12-13"),
    ]);
    expect(weeks.map((w) => w.start)).toEqual(["2026-12-21", "2026-12-07"]);
    expect(weeks[0].end).toBe("2026-12-27");
    expect(weeks[0].entries.map((e) => `${e.title} S${e.season}`)).toEqual([
      "Dexter S2",
      "The Office S1",
      "Dexter S1",
    ]);
    expect(weeks[1].entries.map((e) => e.title)).toEqual(["Vieux"]);
  });

  test("libellé de semaine", () => {
    expect(formatWatchWeek("2026-12-21")).toBe("Semaine du 21 au 27 décembre");
    expect(formatWatchWeek("2026-11-30")).toBe("Semaine du 30 novembre au 6 décembre");
    expect(formatWatchWeek("2026-12-28")).toBe("Semaine du 28 décembre 2026 au 3 janvier 2027");
  });

  test("semaines d'un mois et mois présents", () => {
    expect(weekInMonth("2026-12-21", "2026-12-27", "2026-12")).toBe(true);
    expect(weekInMonth("2026-11-30", "2026-12-06", "2026-12")).toBe(true);
    expect(weekInMonth("2026-11-30", "2026-12-06", "2026-11")).toBe(true);
    expect(weekInMonth("2026-12-21", "2026-12-27", "2027-01")).toBe(false);
    const weeks = [
      { start: "2026-12-21", end: "2026-12-27" },
      { start: "2026-11-30", end: "2026-12-06" },
      { start: "2025-01-06", end: "2025-01-12" },
    ];
    expect(monthsOfWeeks(weeks)).toEqual(["2026-12", "2026-11", "2025-01"]);
  });
});

const rated = (tmdbId: number, watchedAt: string | null, rating: number | null) => ({
  tmdbId,
  title: `Titre ${tmdbId}`,
  year: 2000,
  rating,
  poster: null,
  watchedAt,
});

describe("agenda : tri et filtres", () => {
  const rows = [
    rated(1, "2026-12-23", 8),
    rated(2, "2026-12-22", 10),
    rated(3, "2025-06-01", 8),
    rated(4, "2026-01-15", null),
    rated(5, "2024-03-10", 4),
  ];

  test("parseAgendaSort garde un choix valide, sinon la date récente d'abord", () => {
    expect(parseAgendaSort("rating-asc")).toBe("rating-asc");
    expect(parseAgendaSort("date-asc")).toBe("date-asc");
    expect(parseAgendaSort("autre")).toBe("date-desc");
    expect(parseAgendaSort(null)).toBe("date-desc");
  });

  test("années proposées : celles des titres plus l'année en cours", () => {
    expect(watchYears(rows)).toEqual([2026, 2025, 2024]);
    expect(agendaYearOptions(rows, new Date(2027, 0, 3))).toEqual([2027, 2026, 2025, 2024]);
  });

  test("filtre par année de visionnage et par note exacte en étoiles", () => {
    expect(filterAgenda(rows, { year: 2026 }).map((e) => e.tmdbId)).toEqual([1, 2, 4]);
    expect(filterAgenda(rows, { stars: 4 }).map((e) => e.tmdbId)).toEqual([1, 3]);
    expect(filterAgenda(rows, { year: 2026, stars: 4 }).map((e) => e.tmdbId)).toEqual([1]);
    expect(filterAgenda(rows, {}).map((e) => e.tmdbId)).toEqual([1, 2, 3, 4, 5]);
  });

  test("tri par date, croissant et décroissant", () => {
    expect(sortAgenda(rows, "date-desc").map((e) => e.tmdbId)).toEqual([1, 2, 4, 3, 5]);
    expect(sortAgenda(rows, "date-asc").map((e) => e.tmdbId)).toEqual([5, 3, 4, 2, 1]);
  });

  test("tri par note, sans note en fin de liste", () => {
    expect(sortAgenda(rows, "rating-desc").map((e) => e.tmdbId)).toEqual([2, 1, 3, 5, 4]);
    expect(sortAgenda(rows, "rating-asc").map((e) => e.tmdbId)).toEqual([5, 1, 3, 2, 4]);
  });
});

