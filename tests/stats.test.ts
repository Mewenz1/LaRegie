import { describe, expect, test } from "bun:test";
import {
  compareYearToGlobal,
  compareYearToPrevious,
  computeWatchedStats,
  starsOfRating,
  watchedInYear,
  type TitleExtra,
} from "../lib/stats";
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
      entry({ tmdbId: 1, title: "A", rating: 10, favorite: true }),
      entry({ tmdbId: 2, title: "B", rating: 8, favorite: true }),
      entry({ tmdbId: 3, title: "C", rating: 8 }),
      entry({ tmdbId: 4, title: "D" }),
    ]);
    expect(stats.count).toBe(4);
    expect(stats.rated).toBe(3);
    expect(stats.unrated).toBe(1);
    expect(stats.average).toBeCloseTo(26 / 3);
    // Coups de cœur : choix manuel, pas les 5 étoiles.
    expect(stats.favorites).toBe(2);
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

  test("page d'une année : filtre par date et comparaison avec le global", () => {
    const entries = [
      entry({ tmdbId: 1, title: "A", rating: 10, genres: ["Drame"], watchedAt: "2024-05-12" }),
      entry({ tmdbId: 2, title: "B", rating: 8, genres: ["Drame"], watchedAt: "2024-06-01" }),
      entry({ tmdbId: 3, title: "C", rating: 6, genres: ["Comédie"], watchedAt: "2023-01-03" }),
      entry({ tmdbId: 4, title: "D", genres: ["Action"], watchedAt: "2024" }),
      entry({ tmdbId: 5, title: "E", genres: ["Action"] }),
    ];
    const in2024 = watchedInYear(entries, 2024);
    expect(in2024.map((e) => e.title)).toEqual(["A", "B"]);

    const global = computeWatchedStats(entries);
    const yearStats = computeWatchedStats(in2024);
    const comparison = compareYearToGlobal(yearStats, global, 2024);
    expect(comparison.count).toBe(2);
    expect(comparison.total).toBe(5);
    expect(comparison.countShare).toBeCloseTo(0.4);
    expect(comparison.averageDiffStars).toBeCloseTo(0.5);
    expect(comparison.sentences).toEqual([
      "2 films vus en 2024, soit 40 % de ton historique (5 films).",
      "Ta note moyenne en 2024 est plus haute de 0,5 / 5 par rapport à tout ton historique (4 / 5).",
      "Ton genre le plus vu en 2024 est Drame (2 films), contre Action sur tout ton historique.",
    ]);

    const same = compareYearToGlobal(global, global, 2024, "tv");
    expect(same.averageDiffStars).toBe(0);
    expect(same.sentences[1]).toContain("la même que sur tout ton historique");

    const billed = compareYearToGlobal(computeWatchedStats([]), global, 2025);
    expect(billed.count).toBe(0);
    expect(billed.sentences).toEqual([]);
  });

  test("données TMDB : photos, acteurs et records", () => {
    const entries = [
      entry({ tmdbId: 1, title: "Pop", year: 2000, rating: 6, poster: "p1", director: "Alice", watchedAt: "2024-01-10" }),
      entry({ tmdbId: 2, title: "Best", year: 1990, rating: 10, poster: "p2", director: "Alice", watchedAt: "2024-03-05" }),
      entry({ tmdbId: 3, title: "Worst", year: 2020, rating: 2, director: "Bob", rewatchCount: 2 }),
    ];
    const extra = (partial: Partial<TitleExtra> & { tmdbId: number }): TitleExtra => ({
      popularity: 0,
      voteAverage: 0,
      voteCount: 0,
      runtime: null,
      episodes: null,
      seasons: null,
      directorId: null,
      directorPhoto: null,
      cast: [],
      ...partial,
    });
    const extras = new Map<number, TitleExtra>([
      [
        1,
        extra({
          tmdbId: 1,
          popularity: 500,
          voteAverage: 7.2,
          voteCount: 1000,
          runtime: 120,
          directorId: 10,
          directorPhoto: "alice.jpg",
          cast: [
            { id: 101, name: "Acteur A", photo: "a.jpg" },
            { id: 102, name: "Acteur B", photo: null },
          ],
        }),
      ],
      [
        2,
        extra({
          tmdbId: 2,
          popularity: 100,
          voteAverage: 8.5,
          voteCount: 2000,
          runtime: 180,
          directorId: 10,
          directorPhoto: "alice.jpg",
          cast: [
            { id: 101, name: "Acteur A", photo: "a.jpg" },
            { id: 103, name: "Acteur C", photo: "c.jpg" },
          ],
        }),
      ],
      [
        3,
        extra({
          tmdbId: 3,
          popularity: 50,
          voteAverage: 9.1,
          voteCount: 300,
          runtime: 90,
          directorId: 20,
          directorPhoto: "bob.jpg",
          cast: [{ id: 102, name: "Acteur B", photo: null }],
        }),
      ],
    ]);
    const stats = computeWatchedStats(entries, "film", extras);
    expect(stats.directorFavorites[0]).toMatchObject({ name: "Alice", id: 10, photo: "alice.jpg" });
    expect(stats.actors.map((a) => [a.name, a.count, a.photo])).toEqual([
      ["Acteur A", 2, "a.jpg"],
      ["Acteur B", 2, null],
      ["Acteur C", 1, "c.jpg"],
    ]);
    expect(stats.highlights.mostPopular?.ref.title).toBe("Pop");
    expect(stats.highlights.mostPopular?.voteAverage).toBe(7.2);
    // Mieux et moins bien notés : note TMDB (Worst 9,1 malgré sa note perso de 2).
    expect(stats.highlights.bestRated?.ref.title).toBe("Worst");
    expect(stats.highlights.worstRated?.ref.title).toBe("Pop");
    // Sans données TMDB, pas de titre mieux ou moins bien noté.
    const withoutExtras = computeWatchedStats(entries);
    expect(withoutExtras.highlights.bestRated).toBeNull();
    expect(withoutExtras.highlights.worstRated).toBeNull();
    expect(stats.highlights.oldest?.ref.title).toBe("Best");
    expect(stats.highlights.newest?.ref.title).toBe("Worst");
    expect(stats.highlights.lastWatched?.ref.title).toBe("Best");
    expect(stats.highlights.longest?.ref.title).toBe("Best");
    // Vu 2 fois de plus = 3 visionnages.
    expect(stats.highlights.mostRewatched?.ref.title).toBe("Worst");
    expect(stats.highlights.mostRewatched?.views).toBe(3);
    expect(computeWatchedStats([entry({ tmdbId: 1, title: "A" })]).highlights.mostRewatched).toBeNull();
    // Heures de films : 120 + 180 + 90 × 3 visionnages = 570 min, arrondi à 10 h.
    expect(stats.watchHours).toBe(10);
    // Heures par année : seuls Pop et Best sont datés en 2024 (120 + 180 min = 5 h).
    expect(stats.watchHoursByYear).toEqual([{ year: 2024, hours: 5 }]);
    // Séries : saisons comptées, avec les visionnages supplémentaires.
    const tvExtras = new Map<number, TitleExtra>([
      [1, extra({ tmdbId: 1, seasons: 3 })],
      [2, extra({ tmdbId: 2, seasons: 5 })],
    ]);
    const tvStats = computeWatchedStats(
      [entry({ tmdbId: 1, title: "S1", rewatchCount: 1 }), entry({ tmdbId: 2, title: "S2" })],
      "tv",
      tvExtras,
    );
    expect(tvStats.watchSeasons).toBe(11);

    // Séries : saisons enregistrées, épisodes des saisons vues et épisodes cochés.
    const seriesExtras = new Map<number, TitleExtra>([
      [
        1,
        extra({
          tmdbId: 1,
          seasons: 2,
          seasonEpisodes: [
            { number: 1, episodes: 8 },
            { number: 2, episodes: 8 },
          ],
        }),
      ],
      [
        2,
        extra({
          tmdbId: 2,
          seasons: 3,
          seasonEpisodes: [
            { number: 1, episodes: 10 },
            { number: 2, episodes: 10 },
            { number: 3, episodes: 10 },
          ],
        }),
      ],
    ]);
    const seriesStats = computeWatchedStats(
      [entry({ tmdbId: 1, title: "S1" }), entry({ tmdbId: 2, title: "S2" })],
      "tv",
      seriesExtras,
      {
        seasons: [
          { tmdbId: 1, season: 1 },
          { tmdbId: 1, season: 2 },
          { tmdbId: 2, season: 1 },
        ],
        episodes: [
          { tmdbId: 2, season: 2, episode: 1 },
          { tmdbId: 2, season: 2, episode: 2 },
          { tmdbId: 1, season: 1, episode: 3 },
        ],
      },
    );
    expect(seriesStats.watchedSeasons).toBe(3);
    // Série 1 : 16 épisodes (2 saisons complètes). Série 2 : 10 + 2 épisodes cochés.
    expect(seriesStats.watchedEpisodes).toBe(28);
    // Seule la série 1 a toutes ses saisons vues.
    expect(seriesStats.finishedSeries).toBe(1);
  });

  test("statistiques de séries : avancement, épisodes restants, notes de saisons", () => {
    const extra = (partial: Partial<TitleExtra> & { tmdbId: number }): TitleExtra => ({
      popularity: 0,
      voteAverage: 0,
      voteCount: 0,
      runtime: null,
      episodes: null,
      seasons: null,
      directorId: null,
      directorPhoto: null,
      cast: [],
      ...partial,
    });
    const extras = new Map<number, TitleExtra>([
      [
        1,
        extra({
          tmdbId: 1,
          seasons: 2,
          episodes: 16,
          episodeRuntime: 40,
          seasonEpisodes: [
            { number: 1, episodes: 8 },
            { number: 2, episodes: 8 },
          ],
        }),
      ],
      [
        2,
        extra({
          tmdbId: 2,
          seasons: 3,
          episodes: 30,
          episodeRuntime: 60,
          seasonEpisodes: [
            { number: 1, episodes: 10 },
            { number: 2, episodes: 10 },
            { number: 3, episodes: 10 },
          ],
        }),
      ],
    ]);
    const stats = computeWatchedStats(
      [
        entry({ tmdbId: 1, title: "A", rating: 8 }),
        entry({ tmdbId: 2, title: "B", rating: 10 }),
      ],
      "tv",
      extras,
      {
        seasons: [
          { tmdbId: 1, season: 1, rating: 8 },
          { tmdbId: 2, season: 1, rating: 6 },
          { tmdbId: 2, season: 2, rating: 10 },
        ],
        episodes: [],
        active: [{ tmdbId: 1, state: "watching" }],
      },
    );
    expect(stats.watchedSeasons).toBe(3);
    // A : saison 1 (8 épisodes). B : saisons 1 et 2 (20 épisodes).
    expect(stats.watchedEpisodes).toBe(28);
    expect(stats.finishedSeries).toBe(0);
    expect(stats.watchingSeries).toBe(1);
    expect(stats.stoppedSeries).toBe(0);
    // A : 8 épisodes restants (16 - 8).
    expect(stats.episodesRemaining).toBe(8);
    // B (20 épisodes vus) devant A (8 épisodes vus).
    expect(stats.seriesProgress.map((s) => [s.title, s.watchedEpisodes, s.totalEpisodes, s.state, s.remainingEpisodes])).toEqual([
      ["B", 20, 30, "done", 10],
      ["A", 8, 16, "watching", 8],
    ]);
    // Temps devant les séries : 8 × 40 min + 20 × 60 min = 1520 min, arrondi à 25 h.
    expect(stats.watchHours).toBe(25);
    expect(stats.highlights.mostSeasons?.ref.title).toBe("B");
    expect(stats.highlights.mostSeasons?.seasons).toBe(3);
    // Notes de saisons : 8, 6 et 10 sur 10.
    expect(stats.seasonRatings.count).toBe(3);
    expect(stats.seasonRatings.average).toBeCloseTo(8);
    expect(stats.seasonRatings.best.map((s) => [s.title, s.season, s.rating])).toEqual([
      ["B", 2, 10],
      ["A", 1, 8],
      ["B", 1, 6],
    ]);
    expect(stats.seasonRatings.worst).toEqual([]);
    expect(stats.seasonRatings.byNumber).toEqual([
      { season: 1, count: 2, average: 7 },
      { season: 2, count: 1, average: 10 },
    ]);
    expect(stats.portrait).toContain("Tu suis 1 série en cours, avec 8 épisodes restants.");
  });

  test("films vus au cinéma et sorties récentes", () => {
    const extra = (tmdbId: number, theatricalDate: string | null): TitleExtra => ({
      tmdbId,
      popularity: 0,
      voteAverage: 0,
      voteCount: 0,
      runtime: null,
      episodes: null,
      seasons: null,
      theatricalDate,
      directorId: null,
      directorPhoto: null,
      cast: [],
    });
    const extras = new Map<number, TitleExtra>([
      [1, extra(1, "2024-03-01")],
      [2, extra(2, "2024-01-01")],
    ]);
    const stats = computeWatchedStats(
      [
        entry({ tmdbId: 1, title: "Cinema", cinema: true, watchedAt: "2024-03-20" }),
        entry({ tmdbId: 2, title: "Late", watchedAt: "2024-09-01" }),
        entry({ tmdbId: 3, title: "NoDate", cinema: true }),
      ],
      "film",
      extras,
    );
    // Vu 19 jours après la sortie : récent. Vu 8 mois après : non.
    expect(stats.recentReleases.map((r) => r.title)).toEqual(["Cinema"]);
    expect(stats.recentReleases[0].theatricalDate).toBe("2024-03-01");
    // Les séries n'ont pas de sortie en salle : rien n'est compté.
    expect(computeWatchedStats([entry({ tmdbId: 1, title: "A", cinema: true })], "tv").recentReleases).toEqual([]);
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

  test("rythme : jour préféré, week-end, mois et régularité", () => {
    const stats = computeWatchedStats([
      // 2024-05-12 = dimanche, 2024-05-18 = samedi, 2024-06-03 = lundi.
      entry({ tmdbId: 1, title: "A", watchedAt: "2024-05-12" }),
      entry({ tmdbId: 2, title: "B", watchedAt: "2024-05-18" }),
      entry({ tmdbId: 3, title: "C", watchedAt: "2024-06-03" }),
      // Date sans jour : compte pour les mois, pas pour les jours.
      entry({ tmdbId: 4, title: "D", watchedAt: "2024-07" }),
    ]);
    expect(stats.rhythm.datedDays).toBe(3);
    // Un titre le lundi, un le samedi, un le dimanche.
    expect(stats.rhythm.weekdays[0]).toBe(1);
    expect(stats.rhythm.weekdays[5]).toBe(1);
    expect(stats.rhythm.weekdays[6]).toBe(1);
    expect(stats.rhythm.weekdays[2]).toBe(0);
    // À égalité, le premier jour de la semaine l'emporte.
    expect(stats.rhythm.topWeekday).toBe(0);
    expect(stats.rhythm.topWeekdayCount).toBe(1);
    expect(stats.rhythm.weekendShare).toBeCloseTo(2 / 3);
    // Mai : 2 titres. Juin et juillet : 1 chacun.
    expect(stats.rhythm.topMonth).toEqual({ month: 5, count: 2 });
    expect(stats.rhythm.activeMonths).toBe(3);
    expect(stats.rhythm.longestMonthStreak).toBe(3);
    // Grille par année : mai 2 titres, juin 1, juillet 1.
    expect(stats.rhythm.years).toHaveLength(1);
    expect(stats.rhythm.years[0].year).toBe(2024);
    expect(stats.rhythm.years[0].months[4]).toBe(2);
    expect(stats.rhythm.years[0].months[5]).toBe(1);
    expect(stats.rhythm.years[0].months[6]).toBe(1);
    expect(stats.rhythm.years[0].months[0]).toBe(0);
    const empty = computeWatchedStats([]);
    expect(empty.rhythm.topWeekday).toBeNull();
    expect(empty.rhythm.weekendShare).toBeNull();
    expect(empty.rhythm.topMonth).toBeNull();
    expect(empty.rhythm.longestMonthStreak).toBe(0);
  });

  test("coups de cœur et reprises : part, genres, pays", () => {
    const stats = computeWatchedStats([
      entry({ tmdbId: 1, title: "A", favorite: true, genres: ["Drame"], countryName: "France", rewatchCount: 2 }),
      entry({ tmdbId: 2, title: "B", favorite: true, genres: ["Drame", "Action"], countryName: "Japon" }),
      entry({ tmdbId: 3, title: "C", genres: ["Comédie"], countryName: "France", rewatchCount: 1 }),
      entry({ tmdbId: 4, title: "D" }),
    ]);
    expect(stats.favoriteStats.share).toBeCloseTo(0.5);
    expect(stats.favoriteStats.genres).toEqual([
      { name: "Drame", count: 2 },
      { name: "Action", count: 1 },
    ]);
    expect(stats.favoriteStats.countries.map((c) => [c.name, c.count])).toEqual([
      ["France", 1],
      ["Japon", 1],
    ]);
    expect(stats.rewatched).toEqual({ titles: 2, extraViews: 3 });
    // Bande d'affiches : les coups de cœur, du plus au moins bien noté.
    expect(stats.favoriteStats.top.map((f) => f.title)).toEqual(["A", "B"]);
    expect(stats.favoriteStats.top[0]).toEqual({ tmdbId: 1, title: "A", poster: null, rating: null });
    const empty = computeWatchedStats([]);
    expect(empty.favoriteStats.share).toBeNull();
    expect(empty.rewatched).toEqual({ titles: 0, extraViews: 0 });
  });

  test("comparaison avec l'année précédente", () => {
    const prev = [
      entry({ tmdbId: 1, title: "A", rating: 6, genres: ["Action"], watchedAt: "2023-02-01" }),
      entry({ tmdbId: 2, title: "B", rating: 6, genres: ["Action"], watchedAt: "2023-03-01" }),
      entry({ tmdbId: 3, title: "C", rating: 6, genres: ["Action"], watchedAt: "2023-04-01" }),
    ];
    const year = [
      entry({ tmdbId: 4, title: "D", rating: 10, genres: ["Drame"], watchedAt: "2024-01-01" }),
      entry({ tmdbId: 5, title: "E", rating: 10, genres: ["Drame"], watchedAt: "2024-02-01" }),
    ];
    const comparison = compareYearToPrevious(
      computeWatchedStats(year),
      computeWatchedStats(prev),
      2024,
    );
    expect(comparison.previousCount).toBe(3);
    expect(comparison.previousAverage).toBe(6);
    expect(comparison.countDiff).toBe(-1);
    expect(comparison.averageDiffStars).toBeCloseTo(2);
    expect(comparison.sentences).toEqual([
      "Tu as vu 1 film de moins en 2024 qu'en 2023 (2 contre 3).",
      "Ta note moyenne en 2024 est plus haute de 2 / 5 par rapport à 2023 (5 / 5 contre 3 / 5).",
      "Ton genre le plus vu passe de Action à Drame (2 films).",
    ]);
    // Même nombre et même note.
    const same = compareYearToPrevious(computeWatchedStats(prev), computeWatchedStats(prev), 2023);
    expect(same.sentences[0]).toContain("autant de films");
    expect(same.sentences[1]).toContain("la même qu'en 2022");
    // Aucune donnée l'année précédente.
    const none = compareYearToPrevious(computeWatchedStats(year), computeWatchedStats([]), 2020);
    expect(none.sentences).toEqual(["Aucun film en 2019 : pas de comparaison possible pour 2020."]);
  });

  test("séries : temps passé par série", () => {
    const extra = (partial: Partial<TitleExtra> & { tmdbId: number }): TitleExtra => ({
      popularity: 0,
      voteAverage: 0,
      voteCount: 0,
      runtime: null,
      episodes: null,
      seasons: null,
      directorId: null,
      directorPhoto: null,
      cast: [],
      ...partial,
    });
    const extras = new Map<number, TitleExtra>([
      [1, extra({ tmdbId: 1, seasons: 1, episodes: 10, episodeRuntime: 60, seasonEpisodes: [{ number: 1, episodes: 10 }] })],
      [2, extra({ tmdbId: 2, seasons: 1, episodes: 10, seasonEpisodes: [{ number: 1, episodes: 10 }] })],
    ]);
    const stats = computeWatchedStats(
      [entry({ tmdbId: 1, title: "A" }), entry({ tmdbId: 2, title: "B" })],
      "tv",
      extras,
      {
        seasons: [
          { tmdbId: 1, season: 1 },
          { tmdbId: 2, season: 1 },
        ],
        episodes: [],
      },
    );
    const a = stats.seriesProgress.find((s) => s.title === "A");
    const b = stats.seriesProgress.find((s) => s.title === "B");
    expect(a?.watchMinutes).toBe(600);
    expect(b?.watchMinutes).toBeNull();
  });
});
