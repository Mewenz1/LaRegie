import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { parseLetterboxdFile } from "../lib/letterboxdImport";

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
});
