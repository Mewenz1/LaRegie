import { describe, expect, test } from "bun:test";
import { buildExclusions, filterWatched, isWatched, normalizeTitle, type WatchedKey } from "../lib/exclusion";
import { rankCandidates } from "../lib/recommend";
import type { EnrichedTitle } from "../lib/types";

const watched: WatchedKey[] = [
  { tmdbId: 101, title: "Portrait de la jeune fille en feu", year: 2019 },
  { tmdbId: 202, title: "Parasite", year: 2019 },
  { tmdbId: 303, title: "Un prophète", year: 2009 },
];

describe("liste d'exclusion des titres vus", () => {
  test("trois films vus utilisés comme graines ne ressortent jamais", () => {
    // Les trois graines sont aussi candidates : elles doivent toutes être retirées.
    const candidates = [
      { tmdbId: 101, title: "Portrait de la jeune fille en feu", year: 2019 },
      { tmdbId: 202, title: "Parasite", year: 2019 },
      { tmdbId: 303, title: "Un prophète", year: 2009 },
      { tmdbId: 404, title: "Une autre histoire", year: 2021 },
    ];
    const { items, removed } = filterWatched(candidates, buildExclusions(watched));
    expect(removed).toBe(3);
    expect(items.map((i) => i.title)).toEqual(["Une autre histoire"]);
    for (const seen of watched) {
      expect(items.some((i) => i.title === seen.title)).toBe(false);
    }
  });

  test("le moteur écarte les graines vues, même avec un autre identifiant TMDB", () => {
    const exclusions = buildExclusions(watched);
    const entries: EnrichedTitle[] = watched.map((w, i) => ({
      tmdbId: 100 + i,
      title: w.title,
      year: w.year,
      rating: 9,
      poster: null,
      genres: ["Drame"],
      countryCode: "FR",
      countryName: "France",
    }));
    const seed = { title: "Parasite", rating: 10, genres: ["Drame"], countryName: "France" };
    const base = { genres: ["Drame"], countryName: "France", voteAverage: 8, voteCount: 500, seeds: [seed] };
    const ranked = rankCandidates(
      [
        { ...base, tmdbId: 100, title: "Portrait de la jeune fille en feu", year: 2019 },
        { ...base, tmdbId: 999, title: "Parasite", year: 2019 },
        { ...base, tmdbId: 303, title: "Un prophète", year: 2009 },
        { ...base, tmdbId: 404, title: "Une autre histoire", year: 2021 },
      ],
      entries,
      { watched: exclusions.ids, watchlist: new Set() },
    );
    const { items } = filterWatched(ranked, exclusions);
    expect(items.map((i) => i.title)).toEqual(["Une autre histoire"]);
    for (const seen of watched) expect(items.some((i) => i.title === seen.title)).toBe(false);
  });

  test("la clé de secours titre + année attrape un identifiant TMDB différent", () => {
    const exclusions = buildExclusions([{ title: "The Thing", year: 1982 }]);
    expect(isWatched({ tmdbId: 999, title: "the thing", year: 1983 }, exclusions)).toBe(true);
    expect(isWatched({ tmdbId: 999, title: "Thing", year: 1982 }, exclusions)).toBe(false);
    expect(isWatched({ tmdbId: 999, title: "The Thing", year: 2011 }, exclusions)).toBe(false);
  });

  test("normalise les accents, la ponctuation et la casse", () => {
    expect(normalizeTitle("Amélie  (2001)")).toBe("amelie 2001");
    expect(normalizeTitle("L'Armée du crime")).toBe("l armee du crime");
  });

  test("l'année inconnue d'un côté laisse le titre décider", () => {
    const exclusions = buildExclusions([{ title: "Dune", year: null }]);
    expect(isWatched({ tmdbId: 1, title: "Dune", year: 2021 }, exclusions)).toBe(true);
  });
});
