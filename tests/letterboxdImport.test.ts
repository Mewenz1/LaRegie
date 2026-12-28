import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { parseDiaryCsv, parseLetterboxdFile, planDiaryImport, type DiaryResolver } from "../lib/letterboxdImport";

const watched = `Date,Name,Year,Letterboxd URI
2024-01-01,Parasite,2019,https://boxd.it/1
2024-01-02,Un prophète,2009,https://boxd.it/2
2024-01-03,Sans note,2021,https://boxd.it/3
`;
const ratings = `Date,Name,Year,Letterboxd URI,Rating
2024-01-01,Parasite,2019,https://boxd.it/1,5
2024-01-02,Un prophète,2009,https://boxd.it/2,3.5
`;
const reviews = `Date,Name,Year,Letterboxd URI,Rating,Review
2024-01-03,Sans note,2021,https://boxd.it/3,,Pas mal
`;
const watchlist = `Date,Name,Year,Letterboxd URI
2024-02-01,À voir,2022,https://boxd.it/9
`;

describe("import Letterboxd CSV/ZIP", () => {
  test("lit tout l'historique, y compris les films sans note", () => {
    const zip = zipSync({
      "letterboxd/watched.csv": strToU8(watched),
      "letterboxd/ratings.csv": strToU8(ratings),
      "letterboxd/reviews.csv": strToU8(reviews),
      "letterboxd/watchlist.csv": strToU8(watchlist),
    });
    const result = parseLetterboxdFile("export.zip", zip);
    expect(result.complete).toBe(true);
    expect(result.titles.map((t) => t.title).sort()).toEqual(["Parasite", "Sans note", "Un prophète"]);
    expect(result.titles.find((t) => t.title === "Parasite")?.rating).toBe(10);
    expect(result.titles.find((t) => t.title === "Un prophète")?.rating).toBe(7);
    expect(result.titles.find((t) => t.title === "Sans note")?.rating).toBeNull();
    expect(result.titles.some((t) => t.title === "À voir")).toBe(false);
  });

  test("lit le nom du compte dans profile.csv", () => {
    const profile = `Date Joined,Username,Given Name,Family Name,Email Address,Location,Website,Bio,Pronoun,Favorite Films\n2019-04-02,mewenzz,,,,,,,\n`;
    const zip = zipSync({
      "letterboxd/watched.csv": strToU8(watched),
      "letterboxd/profile.csv": strToU8(profile),
    });
    const result = parseLetterboxdFile("export.zip", zip);
    expect(result.username).toBe("mewenzz");
    expect(result.files).toContain("profile.csv");
  });

  test("sans profile.csv, aucun nom de compte", () => {
    const zip = zipSync({ "watched.csv": strToU8(watched) });
    expect(parseLetterboxdFile("export.zip", zip).username).toBeNull();
  });

  test("un ZIP sans watched.csv est marqué incomplet", () => {
    const zip = zipSync({ "ratings.csv": strToU8(ratings) });
    const result = parseLetterboxdFile("export.zip", zip);
    expect(result.complete).toBe(false);
    expect(result.titles.length).toBe(2);
    expect(result.files).toContain("ratings.csv");
  });

  test("un watched.csv seul est complet", () => {
    const result = parseLetterboxdFile("watched.csv", strToU8(watched));
    expect(result.complete).toBe(true);
    expect(result.titles).toHaveLength(3);
  });

  test("un watchlist.csv seul remplit seulement la watchlist", () => {
    const result = parseLetterboxdFile("watchlist.csv", strToU8(watchlist));
    expect(result.titles).toEqual([]);
    expect(result.watchlist.map((t) => t.title)).toEqual(["À voir"]);
    expect(result.complete).toBe(false);
  });

  test("watchlist.csv remplit la watchlist, pas l'historique", () => {
    const zip = zipSync({
      "letterboxd/watched.csv": strToU8(watched),
      "letterboxd/watchlist.csv": strToU8(watchlist),
    });
    const result = parseLetterboxdFile("export.zip", zip);
    expect(result.watchlist.map((t) => t.title)).toEqual(["À voir"]);
    expect(result.watchlist[0].year).toBe(2022);
    expect(result.titles.some((t) => t.title === "À voir")).toBe(false);
  });
});

const diary = `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
2026-12-20,Parasite,2019,https://boxd.it/1,5,,,2026-12-18
2026-11-02,Un prophète,2009,https://boxd.it/2,4,,,2026-11-01
`;

describe("diary Letterboxd pour l'agenda", () => {
  test("lit les séances datées de diary.csv, avec leur note sur 10", () => {
    expect(parseDiaryCsv(diary)).toEqual([
      { title: "Parasite", year: 2019, date: "2026-12-18", rating: 10 },
      { title: "Un prophète", year: 2009, date: "2026-11-01", rating: 8 },
    ]);
  });

  test("note absente dans diary.csv : rating null", () => {
    const text = `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-12-20,Parasite,2019,https://boxd.it/1,,,,2026-12-20\n`;
    expect(parseDiaryCsv(text)).toEqual([
      { title: "Parasite", year: 2019, date: "2026-12-20", rating: null },
    ]);
  });

  test("le diary du ZIP donne les jours et les titres", () => {
    const zip = zipSync({
      "letterboxd/watched.csv": strToU8(watched),
      "letterboxd/diary.csv": strToU8(diary),
    });
    const result = parseLetterboxdFile("export.zip", zip);
    expect(result.diary).toHaveLength(2);
    expect(result.diary[0]).toEqual({ title: "Parasite", year: 2019, date: "2026-12-18", rating: 10 });
    expect(result.titles.find((t) => t.title === "Parasite")?.watchedAt).toBe("2026-12-18");
    expect(result.titles.find((t) => t.title === "Parasite")?.rating).toBe(10);
  });

});

describe("ajout du diary à l'agenda", () => {
  const rows = [
    { tmdbId: 1, title: "Parasite", year: 2019, watchedAt: null },
    { tmdbId: 2, title: "Un prophète", year: 2009, watchedAt: "2026-11-01" },
    { tmdbId: 3, title: "Le Voyage de Chihiro", year: 2001, watchedAt: null },
  ];
  const noTmdb: DiaryResolver = async () => null;

  test("date les films sans date et ignore les jours déjà remplis", async () => {
    const plan = await planDiaryImport(rows, [
      { title: "Sans note", year: 2021, date: "2026-10-05", rating: null },
      { title: "Parasite", year: 2019, date: "2026-12-18", rating: null },
      { title: "Un prophète", year: 2009, date: "2026-11-01", rating: null },
      { title: "Le Voyage de Chihiro", year: 2001, date: "2026-10-01", rating: null },
    ], noTmdb);
    expect(plan.updates).toEqual([
      { tmdbId: 1, date: "2026-12-18" },
      { tmdbId: 3, date: "2026-10-01" },
    ]);
    expect(plan.additions).toEqual([]);
    expect(plan.skippedDays).toBe(1);
    expect(plan.skippedDated).toBe(0);
    expect(plan.unknown).toBe(1);
    expect(plan.total).toBe(4);
  });

  test("un jour déjà rempli ne touche à rien et n'ajoute aucun film", async () => {
    let calls = 0;
    const resolve: DiaryResolver = async () => {
      calls += 1;
      return 238;
    };
    const plan = await planDiaryImport(
      [
        { tmdbId: 1, title: "Parasite", year: 2019, watchedAt: "2026-12-01" },
        { tmdbId: 2, title: "Un prophète", year: 2009, watchedAt: null },
      ],
      [
        { title: "Parasite", year: 2019, date: "2026-12-18", rating: null },
        { title: "The Godfather", year: 1972, date: "2026-12-01", rating: null },
        { title: "Un prophète", year: 2009, date: "2026-12-01", rating: null },
      ],
      resolve,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.additions).toEqual([]);
    expect(plan.skippedDays).toBe(2);
    expect(plan.skippedDated).toBe(1);
    expect(calls).toBe(0);
  });

  test("retrouve un film de l'historique par son identifiant TMDB (titre anglais du diary)", async () => {
    const resolve: DiaryResolver = async (title, year) => (title === "Spirited Away" && year === 2001 ? 3 : null);
    const plan = await planDiaryImport(
      rows,
      [{ title: "Spirited Away", year: 2001, date: "2024-06-01", rating: 10 }],
      resolve,
    );
    expect(plan.updates).toEqual([{ tmdbId: 3, date: "2024-06-01" }]);
    expect(plan.additions).toEqual([]);
    expect(plan.skippedDays).toBe(0);
    expect(plan.unknown).toBe(0);
    expect(plan.ratings).toEqual([{ tmdbId: 3, rating: 10 }]);
  });

  test("un film de l'historique déjà daté garde sa date", async () => {
    const resolve: DiaryResolver = async (title) => (title === "Un prophète" ? 2 : null);
    const plan = await planDiaryImport(
      rows,
      [{ title: "Un prophète", year: 2009, date: "2024-06-01", rating: null }],
      resolve,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.additions).toEqual([]);
    expect(plan.skippedDated).toBe(1);
  });

  test("ajoute un film absent de l'historique trouvé sur TMDB, une seule fois", async () => {
    let calls = 0;
    const resolve: DiaryResolver = async (title, year) => {
      calls += 1;
      return title === "The Godfather" && year === 1972 ? 238 : null;
    };
    const plan = await planDiaryImport(
      rows,
      [
        { title: "The Godfather", year: 1972, date: "2024-06-02", rating: 6 },
        { title: "The Godfather", year: 1972, date: "2024-06-09", rating: 10 },
        { title: "Film Bidon XYZ", year: 2019, date: "2024-06-10", rating: 8 },
      ],
      resolve,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.additions).toEqual([{ tmdbId: 238, date: "2024-06-09" }]);
    // La séance la plus récente donne la note ; le film inconnu n'a pas de note.
    expect(plan.ratings).toEqual([{ tmdbId: 238, rating: 10 }]);
    expect(plan.updates).toEqual([]);
    expect(plan.skippedDated).toBe(1);
    expect(plan.unknown).toBe(1);
    expect(calls).toBe(2);
  });

  test("accepte deux nouveaux films le même jour si le jour est libre", async () => {
    const resolve: DiaryResolver = async (title) => (title === "The Godfather" ? 238 : title === "The Matrix" ? 603 : null);
    const plan = await planDiaryImport(
      [rows[0]],
      [
        { title: "The Godfather", year: 1972, date: "2024-06-02", rating: null },
        { title: "The Matrix", year: 1999, date: "2024-06-02", rating: null },
      ],
      resolve,
    );
    expect(plan.additions).toEqual([
      { tmdbId: 238, date: "2024-06-02" },
      { tmdbId: 603, date: "2024-06-02" },
    ]);
    expect(plan.skippedDays).toBe(0);
  });
});
