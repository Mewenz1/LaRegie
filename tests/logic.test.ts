import { describe, expect, test } from "bun:test";
import { hashPassword, isValidEmail, normalizeEmail, verifyPassword } from "../lib/account";
import { byContinent, byCountry, byGenre, countryCounts, genreCounts, hrefWith, parseExclude, parseSort } from "../lib/results";
import { ALL_COUNTRIES, countryCodeFromSlug, countryName } from "../lib/countries";
import { analyzeTitle, formatNote10, formatRuntime, formatSeriesLength } from "../lib/film-analysis";
import { GENRES_COOKIE, parseSavedGenreNotes } from "../lib/genre-prefs";
import { genrePart, genrePickScore } from "../lib/genre-picks";
import { cleanImportWarning, profileDisplayName, profileOwnerName, sanitizeFavourites, sanitizeList } from "../lib/profile";
import { frWatchLink, knownProviderCode, parseFrProviders, platformLabel, providerLabelForType } from "../lib/providers";
import { buildCommon, buildReason, computeStats, formatRating } from "../lib/recommend";
import { countrySlug, genreSlug, slugify } from "../lib/slug";
import { applyPlatformFilter, sortSuggestions, weightsDescription } from "../lib/results";
import type { EnrichedTitle, SuggestionView } from "../lib/types";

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

const entry = (patch: Partial<EnrichedTitle> & { tmdbId: number; title: string; rating: number | null }): EnrichedTitle => ({
  year: 2020,
  poster: null,
  genres: ["Drame"],
  countryCode: "FR",
  countryName: "France",
  ...patch,
});

describe("analyse d'une fiche (calculs)", () => {
  test("formate les notes sur 10", () => {
    expect(formatNote10(8.5)).toBe("8,5/10");
    expect(formatNote10(10)).toBe("10/10");
    expect(formatNote10(7)).toBe("7/10");
    expect(formatNote10(8.46)).toBe("8,5/10");
  });

  test("formate une durée en heures et minutes", () => {
    expect(formatRuntime(112)).toBe("1 h 52");
    expect(formatRuntime(120)).toBe("2 h");
    expect(formatRuntime(45)).toBe("45 min");
  });

  test("formate le nombre de saisons et d'épisodes", () => {
    expect(formatSeriesLength(8, 177)).toBe("8 saisons · 177 épisodes");
    expect(formatSeriesLength(1, 1)).toBe("1 saison · 1 épisode");
    expect(formatSeriesLength(null, 10)).toBe("10 épisodes");
    expect(formatSeriesLength(null, null)).toBe("");
  });

  test("verdicts : coup de cœur, au-dessus, dans ou sous la moyenne", () => {
    const entries = [
      entry({ tmdbId: 1, title: "A", rating: 10, genres: ["Drame", "Romance"], countryName: "France" }),
      entry({ tmdbId: 2, title: "B", rating: 6, genres: ["Action"], countryName: "États-Unis", countryCode: "US" }),
    ];
    const top = analyzeTitle(entries[0], entries);
    expect(top.verdict).toBe("Coup de cœur");
    expect(top.paragraphs[0]).toContain("Tu lui as mis 10/10");
    expect(top.paragraphs[0]).toContain("Ta moyenne est de 8/10");
    expect(top.paragraphs[0]).toContain("passe devant 50 % de tes notes");
    expect(top.facts.find((f) => f.label === "Ta note")?.value).toBe("10/10");

    const low = analyzeTitle(entries[1], entries);
    expect(low.verdict).toBe("Sous ta moyenne");
    expect(low.paragraphs[0]).toContain("les moins notés");
    expect(low.paragraphs[1]).toContain("Genres : Action (1 film)");
  });

  test("verdicts intermédiaires et titre non vu ou non noté", () => {
    const entries = [
      entry({ tmdbId: 1, title: "A", rating: 10 }),
      entry({ tmdbId: 2, title: "B", rating: 8 }),
      entry({ tmdbId: 3, title: "C", rating: 6 }),
    ];
    const above = analyzeTitle(entry({ tmdbId: 4, title: "D", rating: 9 }), entries);
    expect(above.verdict).toBe("Au-dessus de ta moyenne");
    const mid = analyzeTitle(entry({ tmdbId: 2, title: "B", rating: 8 }), entries);
    expect(mid.verdict).toBe("Dans ta moyenne");
    const unseen = analyzeTitle(entry({ tmdbId: 99, title: "Inconnu", rating: null }), entries);
    expect(unseen.verdict).toBe("Non vu, non noté");
    expect(unseen.paragraphs[0]).toContain("Tu n'as pas vu ce film");
    const seenUnrated = analyzeTitle(entry({ tmdbId: 5, title: "E", rating: null }), [
      ...entries,
      entry({ tmdbId: 5, title: "E", rating: null }),
    ]);
    expect(seenUnrated.verdict).toBe("Vu, non noté");
    expect(seenUnrated.paragraphs[0]).toContain("Tu n'as pas noté ce film");
  });

  test("compare la note au public TMDB", () => {
    const entries = [entry({ tmdbId: 1, title: "A", rating: 9 })];
    const generous = analyzeTitle(entries[0], entries, { voteAverage: 7, voteCount: 100 });
    expect(generous.paragraphs[2]).toContain("Tu es plus généreux que le public (+2)");
    const severe = analyzeTitle(entry({ tmdbId: 2, title: "B", rating: 6 }), entries, { voteAverage: 7, voteCount: 100 });
    expect(severe.paragraphs[2]).toContain("Tu es plus sévère que le public (−1)");
    const close = analyzeTitle(entry({ tmdbId: 3, title: "C", rating: 7.2 }), entries, { voteAverage: 7, voteCount: 100 });
    expect(close.paragraphs[2]).toBe("TMDB lui donne 7/10 sur 100 votes. Tu es proche du public.");
    const few = analyzeTitle(entries[0], entries, { voteAverage: 7, voteCount: 5 });
    expect(few.paragraphs[2]).toContain("TMDB n'a pas assez de votes");
    expect(few.facts.find((f) => f.label === "Note TMDB")?.value).toBe("—");
  });
});

describe("score par genre (sans compte)", () => {
  test("genrePart : 60 % du genre le mieux noté, 40 % de la moyenne", () => {
    const weights = new Map([
      [1, 1],
      [2, 0.4],
    ]);
    const both = genrePart([1, 2], weights);
    expect(both.matched).toEqual([1, 2]);
    expect(both.part).toBeCloseTo(0.6 * 1 + 0.4 * 0.7);
    expect(genrePart([2], weights).part).toBeCloseTo(0.4);
    expect(genrePart([3], weights)).toEqual({ part: 0, matched: [] });
  });

  test("genrePickScore : nul sans genre aimé, entre 50 et 99 sinon", () => {
    expect(genrePickScore(0, 9, 10000)).toBe(0);
    const good = genrePickScore(1, 8, 10000);
    const average = genrePickScore(0.5, 7, 500);
    expect(good).toBeGreaterThanOrEqual(50);
    expect(good).toBeLessThanOrEqual(99);
    expect(good).toBeGreaterThan(average);
  });

  test("genrePickScore : un même genre mieux noté passe devant", () => {
    expect(genrePickScore(0.8, 8, 1000)).toBeGreaterThan(genrePickScore(0.4, 8, 1000));
    expect(genrePickScore(0.8, 8, 1000)).toBeGreaterThan(genrePickScore(0.8, 6, 1000));
  });

  test("genrePickScore : la note est lissée par le nombre de votes", () => {
    expect(genrePickScore(1, 8, 50000)).toBeGreaterThan(genrePickScore(1, 8, 50));
    expect(genrePickScore(1, 9.5, 10)).toBeLessThan(genrePickScore(1, 8.5, 50000));
  });
});

describe("filtres et tri des listes", () => {
  const items = [
    view({ tmdbId: 1, title: "B", score: 70, voteAverage: 8.2, year: 2010, popularity: 50, providers: [{ code: "netflix", name: "Netflix", type: "flatrate" }] }),
    view({ tmdbId: 2, title: "A", score: 90, voteAverage: 7.1, year: 2020, popularity: 10, providers: [{ code: "prime", name: "Prime Video", type: "flatrate" }] }),
    view({ tmdbId: 3, title: "C", score: 80, voteAverage: 7.9, year: 2015, popularity: 80, providers: [] }),
  ];

  test("filtre plateformes : toutes, seulement, masquer", () => {
    const prefs = (mode: "all" | "only" | "hide", platforms: string[]) => ({
      mode,
      platforms,
      filmProfileId: null,
      tvProfileId: null,
      includeWatchlist: false,
    });
    expect(applyPlatformFilter(items, prefs("all", [])).map((i) => i.tmdbId)).toEqual([1, 2, 3]);
    expect(applyPlatformFilter(items, prefs("only", ["netflix"])).map((i) => i.tmdbId)).toEqual([1]);
    expect(applyPlatformFilter(items, prefs("only", ["netflix", "prime"])).map((i) => i.tmdbId)).toEqual([1, 2]);
    expect(applyPlatformFilter(items, prefs("hide", ["netflix"])).map((i) => i.tmdbId)).toEqual([2, 3]);
  });

  test("trie par score, note TMDB, année ou popularité", () => {
    expect(sortSuggestions(items, "score").map((i) => i.tmdbId)).toEqual([2, 3, 1]);
    expect(sortSuggestions(items, "note").map((i) => i.tmdbId)).toEqual([1, 3, 2]);
    expect(sortSuggestions(items, "annee").map((i) => i.tmdbId)).toEqual([2, 3, 1]);
    expect(sortSuggestions(items, "popularite").map((i) => i.tmdbId)).toEqual([3, 1, 2]);
  });

  test("lit les paramètres d'URL (tri et genres exclus)", () => {
    expect(parseSort("note")).toBe("note");
    expect(parseSort("annee")).toBe("annee");
    expect(parseSort("popularite")).toBe("popularite");
    expect(parseSort("inconnu")).toBe("score");
    expect(parseExclude("Animation, comedie,Animation")).toEqual(["animation", "comedie"]);
    expect(parseExclude("a,b,c,d")).toHaveLength(3);
    expect(parseExclude(undefined)).toEqual([]);
    expect(hrefWith("/films", { sort: "note", exclude: "animation" })).toBe("/films?tri=note&sans=animation");
    expect(hrefWith("/films")).toBe("/films");
  });

  test("compte les genres et les pays", () => {
    const list = [
      view({ tmdbId: 1, title: "A", score: 80, genres: ["Drame", "Thriller"], countryName: "France" }),
      view({ tmdbId: 2, title: "B", score: 70, genres: ["Drame"], countryName: "Corée du Sud" }),
      view({ tmdbId: 3, title: "C", score: 60, genres: ["Drame", "Comédie"], countryName: null }),
    ];
    expect(genreCounts(list)).toEqual([
      { name: "Drame", slug: "drame", count: 3 },
      { name: "Comédie", slug: "comedie", count: 1 },
      { name: "Thriller", slug: "thriller", count: 1 },
    ]);
    expect(countryCounts(list)).toEqual([
      { name: "Corée du Sud", slug: "coree-du-sud", count: 1 },
      { name: "France", slug: "france", count: 1 },
    ]);
  });

  test("filtre par genre, pays ou continent", () => {
    const list = [
      view({ tmdbId: 1, title: "FR", score: 80, genres: ["Drame", "Animation"], countryName: "France" }),
      view({ tmdbId: 2, title: "KR", score: 70, genres: ["Thriller"], countryName: "Corée du Sud" }),
    ];
    expect(byGenre(list, "animation").map((i) => i.title)).toEqual(["FR"]);
    expect(byCountry(list, "coree-du-sud").map((i) => i.title)).toEqual(["KR"]);
    expect(byContinent(list, "asie").map((i) => i.title)).toEqual(["KR"]);
    expect(byContinent(list, "europe").map((i) => i.title)).toEqual(["FR"]);
    expect(byContinent(list, "atlantide")).toEqual([]);
  });

  test("texte des poids selon l'espace et les données", () => {
    expect(weightsDescription("film", false, false)).toBe("goût 30 % · genres 25 % · pays 25 % · qualité TMDB + Letterboxd 20 %");
    expect(weightsDescription("film", true, false)).toBe(
      "goût 25 % · genres 20 % · pays 20 % · réalisateur 15 % · qualité TMDB + Letterboxd 20 %",
    );
    expect(weightsDescription("tv", false, true)).toBe(
      "goût 30 % · genres 22 % · pays 9 % · note TMDB + Series Graph 27 % · popularité TMDB 12 %",
    );
    expect(weightsDescription("tv", false, false)).toBe(
      "goût 30 % · genres 22 % · pays 9 % · note TMDB 27 % · popularité TMDB 12 %",
    );
  });
});

describe("pays, plateformes et textes", () => {
  test("slugs et noms de pays", () => {
    expect(slugify("L'Armée du crime")).toBe("l-armee-du-crime");
    expect(genreSlug("Science-fiction")).toBe("science-fiction");
    expect(countrySlug("États-Unis")).toBe("etats-unis");
    expect(countryName("KR")).toBe("Corée du Sud");
    expect(countryName(null, "Inconnu")).toBe("Inconnu");
    expect(countryCodeFromSlug("coree-du-sud")).toBe("KR");
    expect(countryCodeFromSlug("usa")).toBe("US");
    expect(ALL_COUNTRIES.some((c) => c.code === "IL")).toBe(false);
    expect(ALL_COUNTRIES.some((c) => c.code === "FR")).toBe(true);
  });

  test("plateformes françaises : noms, variantes et filtrage", () => {
    expect(platformLabel("netflix")).toBe("Netflix");
    expect(platformLabel("inconnu", "Autre")).toBe("Autre");
    expect(knownProviderCode("Paramount+ Amazon Channel", 999)).toBe("paramount");
    expect(knownProviderCode("Netflix basic with Ads", 999)).toBe("netflix");
    expect(knownProviderCode("SFR Play", 999)).toBeNull();
    const parsed = parseFrProviders({
      results: {
        FR: {
          flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg" }],
          free: [{ provider_id: 999, provider_name: "Arte", logo_path: null }],
          ads: [{ provider_id: 8, provider_name: "Netflix basic with Ads", logo_path: null }],
        },
        US: { flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg" }] },
      },
    });
    expect(parsed.map((p) => `${p.code}:${p.type}`)).toEqual(["netflix:flatrate", "arte:free"]);
    expect(parsed[0].logo).toBe("https://image.tmdb.org/t/p/w92/n.jpg");
    expect(parsed[1].name).toBe("Arte");
    expect(parseFrProviders(null)).toEqual([]);
    expect(providerLabelForType("flatrate")).toBe("Abonnement");
    expect(providerLabelForType("free")).toBe("Gratuit");
    expect(providerLabelForType("ads")).toBe("Avec pub");
    expect(frWatchLink({ results: { FR: { link: "https://www.themoviedb.org/movie/1/watch" } } })).toBe(
      "https://www.themoviedb.org/movie/1/watch",
    );
    expect(frWatchLink(null)).toBeNull();
  });
});

describe("compte, profil et préférences", () => {
  test("valide l'e-mail et le mot de passe", () => {
    expect(isValidEmail("toi@exemple.fr")).toBe(true);
    expect(isValidEmail("toi@exemple")).toBe(false);
    expect(isValidEmail("toi exemple.fr")).toBe(false);
    expect(normalizeEmail("  Toi@Exemple.FR ")).toBe("toi@exemple.fr");
    const hash = hashPassword("motdepasse1");
    expect(hash).toMatch(/^scrypt\$[a-f0-9]+\$[a-f0-9]+$/);
    expect(hash).not.toContain("motdepasse1");
    expect(verifyPassword("motdepasse1", hash)).toBe(true);
    expect(verifyPassword("mauvais", hash)).toBe(false);
    expect(verifyPassword("motdepasse1", "texte")).toBe(false);
  });

  test("nettoie les avertissements d'import", () => {
    expect(cleanImportWarning("3 titres non reconnus par TMDB. Import partiel.")).toBe("Import partiel.");
    expect(cleanImportWarning("1 titre non reconnu par TMDB.")).toBeNull();
    expect(cleanImportWarning(null)).toBeNull();
  });

  test("limite les favoris à 3 et la liste à 10, sans doublon", () => {
    const raw = Array.from({ length: 15 }, (_, i) => ({
      tmdbId: i + 1,
      title: `Titre ${i + 1}`,
      year: 2000 + i,
      poster: null,
    }));
    const favs = sanitizeFavourites([...raw, { ...raw[0], title: "Doublon" }]);
    expect(favs).toHaveLength(3);
    expect(favs.map((f) => f.tmdbId)).toEqual([1, 2, 3]);
    expect(sanitizeList(raw)).toHaveLength(10);
    expect(sanitizeFavourites([{ tmdbId: 0, title: "Non" }, { tmdbId: 5, title: "" }, null])).toEqual([]);
    expect(sanitizeFavourites("pas une liste")).toEqual([]);
    const withBadYear = sanitizeFavourites([{ tmdbId: 9, title: "  Film  ", year: -2, poster: "" }]);
    expect(withBadYear).toEqual([{ tmdbId: 9, title: "Film", year: null, poster: null }]);
  });

  test("noms de profil affichés", () => {
    expect(profileDisplayName({ displayName: "Camille", username: "camille", source: "letterboxd" })).toBe("Camille");
    expect(profileDisplayName({ displayName: "Mes notes", username: "u_x", source: "notes" })).toBe("Mes notes");
    expect(profileDisplayName({ displayName: null, username: "g_abcdef", source: "letterboxd", kind: "tv" })).toBe("Mes séries");
    expect(profileDisplayName({ displayName: null, username: "u_abcdef", source: "letterboxd", kind: "film" })).toBe("Mes films");
    expect(profileDisplayName({ displayName: null, username: "camille", source: "letterboxd" })).toBe("@camille");
    expect(profileOwnerName({ displayName: "Mes notes", username: "u_x", source: "notes" }, "film", "Testeur")).toBe("Testeur");
    expect(profileOwnerName({ displayName: "Mes notes", username: "u_x", source: "notes" }, "film", null)).toBe("Anonyme");
    expect(profileOwnerName({ displayName: "Camille", username: "camille", source: "letterboxd" }, "film", "Testeur")).toBe(
      "Camille",
    );
  });

  test("préférences de genres : borne, arrondit et retire les neutres", () => {
    const parsed = parseSavedGenreNotes(
      JSON.stringify({ film: { drame: 9, comedie: 5, action: 12, inconnu: "x" }, tv: { drame: -3 } }),
    );
    expect(parsed).toEqual({ film: { drame: 9, action: 10 }, tv: { drame: 0 } });
    expect(parseSavedGenreNotes("pas du json")).toEqual({});
    expect(parseSavedGenreNotes(undefined)).toEqual({});
    expect(GENRES_COOKIE).toBe("regie_genres");
  });
});

describe("recommandations : raisons, consensus et statistiques", () => {
  test("raison et point commun d'un candidat", () => {
    const affinities = {
      genres: new Map([["Drame", 1]]),
      countries: new Map(),
      directors: new Map(),
      genreNote: new Map([["Drame", 9]]),
      countryNote: new Map(),
      profileNote: 8,
      maxGenre: 1,
      maxDirector: 1,
      directorCount: 0,
    };
    const candidate = {
      tmdbId: 1,
      title: "Candidat",
      year: 2020,
      genres: ["Drame", "Romance"],
      countryName: "France",
      voteAverage: 7,
      voteCount: 500,
      seeds: [],
    };
    const seed = { title: "Parasite", rating: 10, genres: ["Drame", "Thriller"], countryName: "France" };
    expect(buildReason(seed, candidate, "film")).toBe(
      "Parce que tu as mis 5★ à Parasite (Drame, France)",
    );
    expect(buildReason(seed, candidate, "tv")).toBe("Parce que tu as mis 10/10 à Parasite (Drame, France)");
    expect(buildReason({ ...seed, unrated: true }, candidate, "film")).toBe(
      "Comme Parasite (Drame, France), que tu viens d'ajouter",
    );
    expect(buildReason(null, candidate, "film")).toBe("Sélection proche de tes goûts (Drame, Romance)");
    expect(buildCommon(seed, candidate, affinities)).toBe(
      "Le même goût des récits intimes qui prennent leur temps. Même ancrage : France.",
    );
    expect(buildCommon(null, candidate, affinities)).toBe(
      "Un titre qui revient souvent dans des listes proches de tes goûts.",
    );
  });

  test("note affichée : films en demi-étoiles, séries sur 10", () => {
    expect(formatRating(8.5, "film")).toBe("4,5");
    expect(formatRating(9, "film")).toBe("4,5");
    expect(formatRating(8.5, "tv")).toBe("8,5");
  });

  test("statistiques du profil : notes, coups de cœur, décennies", () => {
    const entries = [
      entry({ tmdbId: 1, title: "A", rating: 10, year: 2019, genres: ["Drame"], countryName: "France" }),
      entry({ tmdbId: 2, title: "B", rating: 10, year: 2021, genres: ["Drame", "Thriller"], countryName: "Corée du Sud" }),
      entry({ tmdbId: 3, title: "C", rating: 7, year: 2012, genres: ["Comédie"], countryName: "France" }),
      entry({ tmdbId: 4, title: "D", rating: null, year: 1999, genres: ["Action"], countryName: null, countryCode: null }),
    ];
    const stats = computeStats(entries);
    expect(stats.count).toBe(4);
    expect(stats.rated).toBe(3);
    expect(stats.average).toBeCloseTo(9);
    expect(stats.favorites).toBe(2);
    expect(stats.ratings.find((r) => r.stars === 5)?.count).toBe(2);
    expect(stats.ratings.find((r) => r.stars === 3.5)?.count).toBe(1);
    expect(stats.ratings.reduce((n, r) => n + r.count, 0)).toBe(3);
    expect(stats.genres[0]).toEqual({ name: "Drame", count: 2 });
    expect(stats.decades.map((d) => d.name)).toEqual(["2010s", "1990s", "2020s"]);
    expect(stats.countries.find((c) => c.name === "France")?.count).toBe(2);
  });
});
