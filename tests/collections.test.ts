import { describe, expect, test } from "bun:test";
import { COLLECTION_LIMIT, mergeCollection } from "../lib/collections";
import { buildExclusions } from "../lib/exclusion";
import type { SuggestionView } from "../lib/types";

function view(patch: Partial<SuggestionView> & { tmdbId: number; title: string; score: number }): SuggestionView {
  return {
    id: `id-${patch.tmdbId}`,
    mediaKind: "film",
    year: 2000,
    poster: null,
    overview: null,
    genres: ["Drame"],
    countryCode: null,
    countryName: "France",
    providers: [],
    reason: "",
    common: "",
    seedTitle: null,
    seedRating: null,
    voteAverage: 7,
    popularity: 10,
    tmdbLink: null,
    ...patch,
  };
}

const exclusions = buildExclusions([
  { tmdbId: 2, title: "Parasite", year: 2019 },
  { tmdbId: null, title: "Oldboy", year: 2003 },
]);

describe("fusion des pages genre et pays", () => {
  test("garde l'ordre du score et coupe à 30", () => {
    const stored = [view({ tmdbId: 1, title: "Stocké A", score: 90 })];
    const extras = Array.from({ length: 40 }, (_, i) =>
      view({ tmdbId: 100 + i, title: `Extra ${i}`, score: 60 - i }),
    );
    const items = mergeCollection(stored, extras, { exclusions, limit: COLLECTION_LIMIT });
    expect(items).toHaveLength(30);
    expect(items[0].title).toBe("Stocké A");
    expect(items[1].title).toBe("Extra 0");
    expect(items[29].title).toBe("Extra 28");
  });

  test("retire les titres vus par identifiant TMDB ou par titre + année", () => {
    const items = mergeCollection(
      [view({ tmdbId: 2, title: "Parasite", year: 2019, score: 99 })],
      [
        view({ tmdbId: 999, title: "Oldboy", year: 2004, score: 80 }),
        view({ tmdbId: 1000, title: "Oldboy", year: 2011, score: 70 }),
        view({ tmdbId: 1001, title: "Nouveau", year: 2020, score: 50 }),
      ],
      { exclusions },
    );
    expect(items.map((i) => i.title)).toEqual(["Oldboy", "Nouveau"]);
    expect(items[0].year).toBe(2011);
  });

  test("retire la watchlist sauf si elle est incluse", () => {
    const extras = [view({ tmdbId: 7, title: "Watchlist", score: 70 }), view({ tmdbId: 8, title: "Autre", score: 60 })];
    const excluded = mergeCollection([], extras, { exclusions, watchlistIds: new Set([7]) });
    expect(excluded.map((i) => i.title)).toEqual(["Autre"]);
    const included = mergeCollection([], extras, { exclusions, watchlistIds: new Set() });
    expect(included.map((i) => i.title)).toEqual(["Watchlist", "Autre"]);
  });

  test("aucun doublon d'identifiant ni de titre + année", () => {
    const stored = [view({ tmdbId: 5, title: "Dune", year: 2021, score: 90 })];
    const extras = [
      view({ tmdbId: 5, title: "Dune", year: 2021, score: 95 }),
      view({ tmdbId: 555, title: "dune", year: 2021, score: 88 }),
      view({ tmdbId: 556, title: "Dune", year: 1984, score: 40 }),
    ];
    const items = mergeCollection(stored, extras, { exclusions });
    expect(items).toHaveLength(2);
    expect(items[0].tmdbId).toBe(5);
    expect(items[1].year).toBe(1984);
  });

  test("les suggestions enregistrées restent en tête quand le score est plus haut", () => {
    const stored = Array.from({ length: 3 }, (_, i) => view({ tmdbId: 10 + i, title: `Stocké ${i}`, score: 80 - i }));
    const extras = Array.from({ length: 3 }, (_, i) => view({ tmdbId: 20 + i, title: `Extra ${i}`, score: 70 - i }));
    const items = mergeCollection(stored, extras, { exclusions });
    expect(items.map((i) => i.title)).toEqual(["Stocké 0", "Stocké 1", "Stocké 2", "Extra 0", "Extra 1", "Extra 2"]);
  });
});
