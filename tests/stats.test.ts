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

  test("profil de note : note la plus fréquente, parts et verdict", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 10 }),
      entry({ tmdbId: 2, title: "B", rating: 8 }),
      entry({ tmdbId: 3, title: "C", rating: 6 }),
      entry({ tmdbId: 4, title: "D", rating: 2 }),
      entry({ tmdbId: 5, title: "E" }),
    ]);
    expect(stats.ratingProfile.verdict).toBe("equilibre");
    expect(stats.ratingProfile.averageStars).toBeCloseTo(3.25);
    expect(stats.ratingProfile.modeStars).toBe(5);
    expect(stats.ratingProfile.modeCount).toBe(1);
    expect(stats.ratingProfile.favoriteShare).toBeCloseTo(0.25);
    expect(stats.ratingProfile.lowShare).toBeCloseTo(0.25);

    const generous = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 10 }),
      entry({ tmdbId: 2, title: "B", rating: 8 }),
    ]);
    expect(generous.ratingProfile.verdict).toBe("genereux");

    const severe = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 4 }),
      entry({ tmdbId: 2, title: "B", rating: 4 }),
    ]);
    expect(severe.ratingProfile.verdict).toBe("severe");

    const empty = computeWatchedStats([]);
    expect(empty.ratingProfile.verdict).toBeNull();
    expect(empty.ratingProfile.modeStars).toBeNull();
  });

  test("goûts par genre et réalisateurs fétiches", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", rating: 10, genres: ["Drame"], director: "Alice" }),
      entry({ tmdbId: 2, title: "B", rating: 8, genres: ["Drame"], director: "Alice" }),
      entry({ tmdbId: 3, title: "C", rating: 10, genres: ["Drame"], director: "Alice" }),
      entry({ tmdbId: 4, title: "D", rating: 4, genres: ["Action"], director: "Bob" }),
      entry({ tmdbId: 5, title: "E", rating: 6, genres: ["Action"], director: "Bob" }),
      entry({ tmdbId: 6, title: "F", rating: 6, genres: ["Comédie"], director: "Carol" }),
      entry({ tmdbId: 7, title: "G", rating: 8, genres: ["Comédie"], director: "Dave" }),
      entry({ tmdbId: 8, title: "H", rating: 3, genres: ["Horreur"], director: "Eve" }),
      entry({ tmdbId: 9, title: "I", rating: 3, genres: ["Horreur"], director: "Eve" }),
    ]);
    expect(stats.genreTastes.loved.map((g) => g.name)).toEqual(["Drame", "Comédie", "Action"]);
    expect(stats.genreTastes.loved[0]).toEqual({ name: "Drame", count: 3, average: 28 / 3 });
    expect(stats.genreTastes.disliked.map((g) => g.name)).toEqual(["Horreur"]);
    expect(stats.directorFavorites.map((d) => d.name)).toEqual(["Alice", "Bob", "Eve"]);
    expect(stats.directorFavorites[0]).toEqual({ name: "Alice", count: 3, average: 28 / 3 });
  });

  test("portrait en phrases : films et séries", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", year: 1994, rating: 10, genres: ["Drame"], director: "Alice", countryName: "France" }),
      entry({ tmdbId: 2, title: "B", year: 1996, rating: 8, genres: ["Drame"], director: "Alice", countryName: "France" }),
      entry({ tmdbId: 3, title: "C", year: 2001, rating: 10, genres: ["Drame"], director: "Alice", countryName: "France" }),
      entry({ tmdbId: 4, title: "D", year: 2010, rating: 4, genres: ["Action"], director: "Bob", countryName: "Japon" }),
      entry({ tmdbId: 5, title: "E", year: 2012, rating: 6, genres: ["Action"], director: "Bob", countryName: "Japon" }),
      entry({ tmdbId: 6, title: "F", year: 1990, rating: 6, genres: ["Comédie"], director: "Carol", countryName: "France" }),
      entry({ tmdbId: 7, title: "G", year: 1991, rating: 8, genres: ["Comédie"], director: "Dave", countryName: "France" }),
      entry({ tmdbId: 8, title: "H", year: 1980, rating: 3, genres: ["Horreur"], director: "Eve", countryName: "Espagne" }),
      entry({ tmdbId: 9, title: "I", year: 1982, rating: 3, genres: ["Horreur"], director: "Eve", countryName: "Espagne" }),
    ]);
    expect(stats.portrait).toEqual([
      "9 films dans ton historique, dont 9 notés (moyenne 3,2 / 5).",
      "Tu notes de façon équilibrée : ta note la plus fréquente est 5 étoiles.",
      "Ton genre le plus vu est Drame (3 films, 4,7 / 5 en moyenne, au-dessus de ta moyenne).",
      "Ton réalisateur le plus vu est Alice (3 films, 4,7 / 5 en moyenne).",
      "Tes films viennent surtout des années 1990 (4 titres).",
      "Tes films viennent surtout de France (56 %).",
    ]);

    const series = computeWatchedStats(
      [
        entry({ tmdbId: 1, title: "A", rating: 10, genres: ["Drame"], director: "Alice" }),
        entry({ tmdbId: 2, title: "B", rating: 8, genres: ["Drame"], director: "Alice" }),
      ],
      "tv",
    );
    expect(series.portrait[0]).toStartWith("2 séries dans ton historique");
    expect(series.portrait.some((s) => s.includes("Ton créateur le plus vu est Alice"))).toBe(true);
    expect(computeWatchedStats([]).portrait).toEqual([]);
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
