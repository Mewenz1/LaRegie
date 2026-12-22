import { describe, expect, test } from "bun:test";
import {
  applyPlatformFilter,
  basePath,
  byContinent,
  byCountry,
  byGenre,
  countryCounts,
  genreCounts,
  hrefWith,
  kindLabel,
  parseExclude,
  parseSort,
  sortSuggestions,
  weightsDescription,
} from "../lib/results";
import type { PrefsView } from "../lib/prefs";
import type { SuggestionView } from "../lib/types";

function view(patch: Partial<SuggestionView> & { tmdbId: number; title: string }): SuggestionView {
  return {
    id: `id-${patch.tmdbId}`,
    mediaKind: "film",
    year: 2000,
    poster: null,
    overview: null,
    genres: [],
    countryCode: null,
    countryName: null,
    providers: [],
    score: 80,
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

const prefs = (patch: Partial<PrefsView>): PrefsView => ({
  platforms: [],
  mode: "all",
  filmProfileId: null,
  tvProfileId: null,
  includeWatchlist: false,
  ...patch,
});

const items: SuggestionView[] = [
  view({
    tmdbId: 1,
    title: "A",
    score: 80,
    voteAverage: 7.5,
    year: 2010,
    popularity: 50,
    genres: ["Drame", "Thriller"],
    countryName: "Corée du Sud",
    providers: [{ code: "netflix", name: "Netflix", type: "flatrate" }],
  }),
  view({
    tmdbId: 2,
    title: "B",
    score: 92,
    voteAverage: 7.5,
    year: 2020,
    popularity: 10,
    genres: ["Drame"],
    countryName: "France",
    providers: [{ code: "canal", name: "Canal+", type: "flatrate" }],
  }),
  view({
    tmdbId: 3,
    title: "C",
    score: 70,
    voteAverage: 8.2,
    year: null,
    popularity: 90,
    genres: [],
    countryName: null,
    providers: [],
  }),
];

describe("tri des recommandations (affichage mobile)", () => {
  test("score : du plus haut au plus bas", () => {
    expect(sortSuggestions(items, "score").map((i) => i.title)).toEqual(["B", "A", "C"]);
  });

  test("note TMDB : note décroissante, égalité départagée par le score", () => {
    expect(sortSuggestions(items, "note").map((i) => i.title)).toEqual(["C", "B", "A"]);
  });

  test("année : la plus récente d'abord, année inconnue en dernier", () => {
    expect(sortSuggestions(items, "annee").map((i) => i.title)).toEqual(["B", "A", "C"]);
  });

  test("popularité : de la plus forte à la plus faible", () => {
    expect(sortSuggestions(items, "popularite").map((i) => i.title)).toEqual(["C", "A", "B"]);
  });

  test("le tri ne modifie pas la liste d'origine", () => {
    const source = [...items];
    sortSuggestions(source, "note");
    expect(source.map((i) => i.title)).toEqual(["A", "B", "C"]);
  });
});

describe("filtre plateformes", () => {
  test("mode « toutes » : aucune suppression", () => {
    const result = applyPlatformFilter(items, prefs({ mode: "all", platforms: ["netflix"] }));
    expect(result).toHaveLength(3);
  });

  test("mode « uniquement » : garde les titres sur une plateforme choisie", () => {
    const result = applyPlatformFilter(items, prefs({ mode: "only", platforms: ["netflix", "canal"] }));
    expect(result.map((i) => i.title)).toEqual(["A", "B"]);
  });

  test("mode « uniquement » sans plateforme choisie : liste vide", () => {
    expect(applyPlatformFilter(items, prefs({ mode: "only", platforms: [] }))).toEqual([]);
  });

  test("mode « masquer » : retire les titres des plateformes choisies", () => {
    const result = applyPlatformFilter(items, prefs({ mode: "hide", platforms: ["netflix"] }));
    expect(result.map((i) => i.title)).toEqual(["B", "C"]);
  });
});

describe("compteurs et sélections genre, pays, continent", () => {
  test("genres : nombre de titres, puis ordre alphabétique", () => {
    expect(genreCounts(items)).toEqual([
      { name: "Drame", slug: "drame", count: 2 },
      { name: "Thriller", slug: "thriller", count: 1 },
    ]);
  });

  test("pays : pays inconnus ignorés", () => {
    expect(countryCounts(items)).toEqual([
      { name: "Corée du Sud", slug: "coree-du-sud", count: 1 },
      { name: "France", slug: "france", count: 1 },
    ]);
  });

  test("sélection par slug de genre, de pays ou de continent", () => {
    expect(byGenre(items, "drame").map((i) => i.title)).toEqual(["A", "B"]);
    expect(byCountry(items, "coree-du-sud").map((i) => i.title)).toEqual(["A"]);
    // Sans code pays seul, le continent se déduit du pays quand il est connu.
    expect(byContinent(items, "inconnu")).toEqual([]);
  });

  test("genres exclus depuis l'URL : accents, doublons, trois au plus", () => {
    expect(parseExclude("Animation, comédie ,animation")).toEqual(["animation", "comedie"]);
    expect(parseExclude(["drame", "comedie,action"])).toEqual(["drame", "comedie", "action"]);
    expect(parseExclude(undefined)).toEqual([]);
    expect(parseExclude("drame,comedie,action,horreur")).toEqual(["drame", "comedie", "action"]);
  });

  test("liens qui gardent le tri et le genre exclu", () => {
    expect(hrefWith("/films")).toBe("/films");
    expect(hrefWith("/films", { sort: "note", exclude: "animation" })).toBe("/films?tri=note&sans=animation");
    expect(hrefWith("/series", { exclude: "comedie" })).toBe("/series?sans=comedie");
  });

  test("tri lu dans l'URL : valeur inconnue ramenée au score", () => {
    expect(parseSort("note")).toBe("note");
    expect(parseSort("annee")).toBe("annee");
    expect(parseSort(["popularite"])).toBe("popularite");
    expect(parseSort("autre")).toBe("score");
    expect(parseSort(undefined)).toBe("score");
  });
});

describe("libellés et explication des poids", () => {
  test("films : poids avec ou sans réalisateur", () => {
    expect(weightsDescription("film", true, false)).toBe(
      "goût 25 % · genres 20 % · pays 20 % · réalisateur 15 % · qualité TMDB + Letterboxd 20 %",
    );
    expect(weightsDescription("film", false, false)).toBe(
      "goût 30 % · genres 25 % · pays 25 % · qualité TMDB + Letterboxd 20 %",
    );
  });

  test("séries : note TMDB seule ou avec Series Graph", () => {
    expect(weightsDescription("tv", false, false)).toBe(
      "goût 30 % · genres 22 % · pays 9 % · note TMDB 27 % · popularité TMDB 12 %",
    );
    expect(weightsDescription("tv", false, true)).toBe(
      "goût 30 % · genres 22 % · pays 9 % · note TMDB + Series Graph 27 % · popularité TMDB 12 %",
    );
  });

  test("noms d'espace et chemins de base", () => {
    expect(kindLabel("film")).toBe("films");
    expect(kindLabel("tv")).toBe("séries");
    expect(basePath("film")).toBe("/films");
    expect(basePath("tv")).toBe("/series");
  });
});
