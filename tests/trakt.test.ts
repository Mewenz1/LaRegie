import { describe, expect, test } from "bun:test";
import { zipSync, strToU8 } from "fflate";
import { parseTraktFile } from "../lib/trakt";

const watched = JSON.stringify([
  { plays: 3, last_watched_at: "2024-02-01T10:00:00.000Z", show: { title: "The Sopranos", year: 1999, ids: { trakt: 1, tmdb: 1396 } } },
  { plays: 1, show: { title: "Dark", year: 2017, ids: { tmdb: 70523 } } },
]);
const ratingsShows = JSON.stringify([
  { rated_at: "2024-01-01T10:00:00.000Z", rating: 10, type: "show", show: { title: "The Sopranos", year: 1999, ids: { tmdb: 1396 } } },
  { rated_at: "2024-03-01T10:00:00.000Z", rating: 8, type: "show", show: { title: "Dark", year: 2017, ids: { tmdb: 70523 } } },
]);
const ratingsEpisodes = JSON.stringify([
  { rating: 9, type: "episode", episode: { season: 1, number: 1 }, show: { title: "Dark", year: 2017, ids: { tmdb: 70523 } } },
]);

describe("import Trakt", () => {
  test("lit le ZIP JSON : séries vues et notes sur 10", () => {
    const zip = zipSync({
      "watched-shows.json": strToU8(watched),
      "ratings-shows.json": strToU8(ratingsShows),
      "ratings-episodes.json": strToU8(ratingsEpisodes),
      "watched-movies.json": strToU8("[]"),
    });
    const parsed = parseTraktFile("trakt-export.zip", zip);
    expect(parsed.complete).toBe(true);
    expect(parsed.titles).toHaveLength(2);
    expect(parsed.titles[0]).toMatchObject({
      title: "The Sopranos",
      year: 1999,
      rating: 10,
      sourceId: "1396",
      watchedAt: "2024-02-01T10:00:00.000Z",
    });
    expect(parsed.titles[1]).toMatchObject({ title: "Dark", rating: 9, sourceId: "70523" });
  });

  test("signale un export sans historique (notes seules)", () => {
    const zip = zipSync({ "ratings-shows.json": strToU8(ratingsShows) });
    const parsed = parseTraktFile("ratings.zip", zip);
    expect(parsed.complete).toBe(false);
    expect(parsed.titles).toHaveLength(2);
  });

  test("fichier illisible : message clair", () => {
    expect(() => parseTraktFile("trakt.zip", strToU8("pas un zip"))).toThrow(/ZIP Trakt/);
  });
});
