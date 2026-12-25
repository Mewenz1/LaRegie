import { describe, expect, test } from "bun:test";
import { computeWatchedStats, starsOfRating } from "../lib/stats";
import type { EnrichedTitle } from "../lib/types";

function entry(partial: Partial<EnrichedTitle> & { tmdbId: number; title: string }): EnrichedTitle {
  return {
    year: null,
    rating: null,
    poster: null,
    genres: [],
    countryCode: null,
    countryName: null,
    ...partial,
  };
}

describe("statistiques des titres vus", () => {
  test("note en étoiles : demi-pas, bornes 0,5 et 5", () => {
    expect(starsOfRating(null)).toBeNull();
    expect(starsOfRating(0)).toBeNull();
    expect(starsOfRating(1)).toBe(0.5);
    expect(starsOfRating(7)).toBe(3.5);
    expect(starsOfRating(7.3)).toBe(3.5);
    expect(starsOfRating(10)).toBe(5);
    expect(starsOfRating(12)).toBe(5);
  });

  test("répartition des notes, moyenne et coups de cœur", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 10 }),
      entry({ tmdbId: 2, title: "B", rating: 8 }),
      entry({ tmdbId: 3, title: "C", rating: 8 }),
      entry({ tmdbId: 4, title: "D" }),
    ]);
    expect(stats.count).toBe(4);
    expect(stats.rated).toBe(3);
    expect(stats.unrated).toBe(1);
    expect(stats.average).toBeCloseTo(26 / 3);
    expect(stats.favorites).toBe(1);
    expect(stats.ratings.find((r) => r.stars === 4)?.count).toBe(2);
    expect(stats.ratings.find((r) => r.stars === 5)?.count).toBe(1);
    expect(stats.ratings.find((r) => r.stars === 0.5)?.count).toBe(0);
  });

  test("genres, réalisateurs, pays, décennies et extrémités", () => {
    const stats = computeWatchedStats([
      entry({
        tmdbId: 1,
        title: "Old",
        year: 1979,
        rating: 8,
        genres: ["Drame", "Drame"],
        director: "Alice",
        countryName: "France",
      }),
      entry({
        tmdbId: 2,
        title: "New",
        year: 2021,
        rating: 10,
        genres: ["Drame"],
        director: "Alice",
        countryName: "France",
      }),
      entry({ tmdbId: 3, title: "Other", year: 2005, genres: ["Action"], director: "Bob", countryName: "Japon" }),
      entry({ tmdbId: 4, title: "NoYear" }),
    ]);
    expect(stats.genres.find((g) => g.name === "Drame")).toEqual({ name: "Drame", count: 2, average: 9 });
    expect(stats.directors[0]).toEqual({ name: "Alice", count: 2, average: 9 });
    expect(stats.countries.find((c) => c.name === "France")).toEqual({ name: "France", count: 2, share: 0.5 });
    expect(stats.decades).toEqual([
      { name: "1970s", count: 1 },
      { name: "2000s", count: 1 },
      { name: "2020s", count: 1 },
    ]);
    expect(stats.oldest?.title).toBe("Old");
    expect(stats.newest?.title).toBe("New");
  });

  test("année et mois de visionnage, dates ignorées si invalides", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 8, watchedAt: "2024-05-12" }),
      entry({ tmdbId: 2, title: "B", rating: 10, watchedAt: "2024-05-20" }),
      entry({ tmdbId: 3, title: "C", year: 2000, rating: 6, watchedAt: "2023-01-03" }),
      entry({ tmdbId: 4, title: "D", watchedAt: "n'importe quoi" }),
    ]);
    expect(stats.dated).toBe(3);
    expect(stats.watchYears).toEqual([
      { year: 2023, count: 1, average: 6 },
      { year: 2024, count: 2, average: 9 },
    ]);
    expect(stats.watchMonths).toHaveLength(12);
    expect(stats.watchMonths[0]).toEqual({ month: 1, count: 1 });
    expect(stats.watchMonths[4]).toEqual({ month: 5, count: 2 });
  });
});
