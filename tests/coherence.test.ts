import { describe, expect, mock, test } from "bun:test";
import type { EnrichedTitle, MediaKind } from "../lib/types";
import type { TmdbTitle } from "../lib/tmdb";

/**
 * Cohérence du score canonique entre tous les points d'entrée du site.
 * TMDB, Letterboxd et Series Graph sont simulés : aucun accès réseau ni base.
 */

const cacheStore = new Map<string, unknown>();

const tmdbTitles = new Map<string, TmdbTitle>();
const letterboxdRatings = new Map<number, { rating: number; count: number }>();
const seriesGraphRatings = new Map<number, { rating: number; count: number }>();

function title(kind: MediaKind, tmdbId: number, patch: Partial<TmdbTitle> = {}): TmdbTitle {
  return {
    tmdbId,
    title: `Titre simulé ${tmdbId}`,
    year: 2020,
    poster: null,
    overview: null,
    genres: ["Drame"],
    countryCode: "FR",
    countryName: "France",
    countries: ["France"],
    voteAverage: 7.8,
    voteCount: 4200,
    popularity: 45,
    director: kind === "film" ? "Cinéaste Test" : "Créateur Test",
    directorId: 77,
    creators: [{ name: kind === "film" ? "Cinéaste Test" : "Créateur Test", id: 77, photo: null }],
    cast: [],
    runtime: kind === "film" ? 112 : null,
    seasons: kind === "tv" ? 2 : null,
    seasonList: [],
    episodes: kind === "tv" ? 16 : null,
    nextEpisode: null,
    ...patch,
  };
}

const filmA = title("film", 500001);
const filmB = title("film", 500002, {
  title: "Titre simulé 500002",
  genres: ["Drame", "Thriller"],
  countryName: "Corée du Sud",
  countryCode: "KR",
  director: "Autre Cinéaste",
  voteAverage: 8.4,
  voteCount: 12000,
  popularity: 80,
});
const tvA = title("tv", 600001, { genres: ["Drame", "Mystère"], countryName: "États-Unis", countryCode: "US" });
const tvB = title("tv", 600002, {
  genres: ["Drame"],
  countryName: "France",
  countryCode: "FR",
  voteAverage: 7.1,
  voteCount: 800,
  popularity: 20,
});

for (const kind of ["film", "tv"] as const) {
  for (const t of [filmA, filmB, tvA, tvB]) {
    if ((kind === "tv") !== (t.tmdbId >= 600000)) continue;
    tmdbTitles.set(`${kind}:${t.tmdbId}`, t);
  }
}
letterboxdRatings.set(filmA.tmdbId, { rating: 4.1, count: 8500 });
letterboxdRatings.set(filmB.tmdbId, { rating: 4.4, count: 15000 });
seriesGraphRatings.set(tvA.tmdbId, { rating: 8.7, count: 900 });
seriesGraphRatings.set(tvB.tmdbId, { rating: 7.6, count: 150 });

// Les modules simulés gardent tous leurs exports réels (Bun ne restaure pas
// mock.module entre deux fichiers de test).
const actualCache = await import("../lib/cache");
const actualTmdb = await import("../lib/tmdb");
const actualLetterboxd = await import("../lib/letterboxd-rating");
const actualSeriesGraph = await import("../lib/seriesgraph");

mock.module("../lib/cache", () => ({
  ...actualCache,
  cacheGet: async (key: string) => (cacheStore.has(key) ? cacheStore.get(key) : null),
  cacheSet: async (key: string, value: unknown) => {
    cacheStore.set(key, value);
  },
}));

mock.module("../lib/tmdb", () => ({
  ...actualTmdb,
  getTitle: async (kind: MediaKind, tmdbId: number) => {
    const found = tmdbTitles.get(`${kind}:${tmdbId}`);
    if (!found) throw new Error(`Titre simulé absent : ${kind} ${tmdbId}`);
    return found;
  },
}));

mock.module("../lib/letterboxd-rating", () => ({
  ...actualLetterboxd,
  letterboxdRating: async (tmdbId: number) => letterboxdRatings.get(tmdbId) ?? null,
  cachedLetterboxdRating: async (tmdbId: number) => letterboxdRatings.get(tmdbId) ?? null,
}));

mock.module("../lib/seriesgraph", () => ({
  ...actualSeriesGraph,
  seriesGraphRatings: async (ids: number[]) => {
    const out = new Map<number, { rating: number; count: number }>();
    for (const id of ids) {
      const found = seriesGraphRatings.get(id);
      if (found) out.set(id, found);
    }
    return out;
  },
}));

const match = await import("../lib/match");
const { buildAffinities, scoreCandidate } = await import("../lib/recommend");
const scoreCache = await import("../lib/score-cache");

const entries: EnrichedTitle[] = [
  { tmdbId: 1, title: "Vu 1", year: 2018, rating: 10, poster: null, genres: ["Drame", "Thriller"], countryCode: "KR", countryName: "Corée du Sud", director: "Cinéaste Test" },
  { tmdbId: 2, title: "Vu 2", year: 2019, rating: 9, poster: null, genres: ["Drame"], countryCode: "FR", countryName: "France", director: "Cinéaste Test" },
  { tmdbId: 3, title: "Vu 3", year: 2017, rating: 8, poster: null, genres: ["Drame", "Mystère"], countryCode: "US", countryName: "États-Unis", director: "Autre Cinéaste" },
  { tmdbId: 4, title: "Vu 4", year: 2016, rating: 7, poster: null, genres: ["Drame"], countryCode: "FR", countryName: "France", director: "Cinéaste Test" },
  { tmdbId: 5, title: "Vu 5", year: 2015, rating: 8, poster: null, genres: ["Thriller"], countryCode: "KR", countryName: "Corée du Sud", director: "Autre Cinéaste" },
];

const affinities = buildAffinities(entries);
const profileId = "profil-coherence";

describe("cohérence du score canonique (fiche, watchlist, reco, collections, filmographie, Noter, Par genre)", () => {
  test("films : fiche, watchlist, listes et lot donnent exactement le même pourcentage", async () => {
    const ficheA = await match.scoreTitle("film", filmA, entries);
    const ficheDetailA = await match.scoreTitleWithBreakdown("film", filmA, entries);
    expect(ficheDetailA.score).toBe(ficheA);

    const ficheB = await match.scoreTitle("film", filmB, entries);

    // Watchlist, filmographie (/api/match/batch) et cache de profil.
    const cachedFiche = await scoreCache.getTitleScoreCached("film", profileId, entries, filmA);
    expect(cachedFiche).toBe(ficheA);
    const breakdownCached = await scoreCache.getTitleBreakdownCached("film", profileId, entries, filmB);
    expect(breakdownCached.score).toBe(ficheB);
    const batch = await scoreCache.getCanonicalScores("film", profileId, entries, [filmA.tmdbId, filmB.tmdbId]);
    expect(batch.get(filmA.tmdbId)).toBe(ficheA);
    expect(batch.get(filmB.tmdbId)).toBe(ficheB);

    // Reco, collections, Noter, Par genre : candidats canoniques + moteur.
    const canonical = await match.canonicalCandidates("film", [filmA, filmB]);
    const canonA = canonical.get(filmA.tmdbId)!;
    const canonB = canonical.get(filmB.tmdbId)!;
    expect(canonA.letterboxd).toEqual(letterboxdRatings.get(filmA.tmdbId));
    expect(scoreCandidate({ ...canonA, seeds: [] }, affinities).score).toBe(ficheA);
    expect(scoreCandidate({ ...canonB, seeds: [] }, affinities).score).toBe(ficheB);
    expect(match.canonicalScore(canonA, affinities)).toBe(ficheA);
    expect(match.canonicalScore(canonB, affinities)).toBe(ficheB);

    // Variantes par identifiants (scoreTitleIds, utilisé par les rescoring de listes).
    const byIds = await match.scoreTitleIds("film", [filmA.tmdbId, filmB.tmdbId], entries);
    expect(byIds.get(filmA.tmdbId)).toBe(ficheA);
    expect(byIds.get(filmB.tmdbId)).toBe(ficheB);
    const byTitles = await match.scoreTitles("film", [filmA, filmB], entries);
    expect(byTitles.get(filmA.tmdbId)).toBe(ficheA);
    expect(byTitles.get(filmB.tmdbId)).toBe(ficheB);

    // Le cache de lecture de liste (watchlist, reco) relit le même score sans réseau.
    const cachedList = await scoreCache.getCachedScores("film", profileId, entries, [filmA.tmdbId, filmB.tmdbId]);
    expect(cachedList.get(filmA.tmdbId)).toBe(ficheA);
    expect(cachedList.get(filmB.tmdbId)).toBe(ficheB);
  });

  test("séries : fiche, watchlist, listes et lot donnent exactement le même pourcentage", async () => {
    const ficheA = await match.scoreTitle("tv", tvA, entries);
    const ficheB = await match.scoreTitle("tv", tvB, entries);

    const canonical = await match.canonicalCandidates("tv", [tvA, tvB]);
    const canonA = canonical.get(tvA.tmdbId)!;
    const canonB = canonical.get(tvB.tmdbId)!;
    expect(canonA.seriesGraph).toEqual(seriesGraphRatings.get(tvA.tmdbId));
    expect(scoreCandidate({ ...canonA, seeds: [] }, affinities).score).toBe(ficheA);
    expect(scoreCandidate({ ...canonB, seeds: [] }, affinities).score).toBe(ficheB);

    const byIds = await match.scoreTitleIds("tv", [tvA.tmdbId, tvB.tmdbId], entries);
    expect(byIds.get(tvA.tmdbId)).toBe(ficheA);
    expect(byIds.get(tvB.tmdbId)).toBe(ficheB);

    const cached = await scoreCache.getTitleScoreCached("tv", profileId, entries, tvA);
    expect(cached).toBe(ficheA);
    const breakdown = await scoreCache.getTitleBreakdownCached("tv", profileId, entries, tvB);
    expect(breakdown.score).toBe(ficheB);
    const batch = await scoreCache.getCanonicalScores("tv", profileId, entries, [tvA.tmdbId, tvB.tmdbId]);
    expect(batch.get(tvA.tmdbId)).toBe(ficheA);
    expect(batch.get(tvB.tmdbId)).toBe(ficheB);
  });

  test("le détail du calcul reprend les poids et se somme au score affiché", async () => {
    const breakdown = await match.scoreTitleWithBreakdown("film", filmA, entries);
    const weightSum = breakdown.parts.reduce((acc, part) => acc + part.weight, 0);
    expect(weightSum).toBeCloseTo(1, 5);
    expect(breakdown.parts.every((part) => part.value >= 0 && part.value <= 1)).toBe(true);
    expect(breakdown.parts.some((part) => part.detail.includes("Letterboxd"))).toBe(true);

    const tvBreakdown = await match.scoreTitleWithBreakdown("tv", tvA, entries);
    expect(tvBreakdown.parts.reduce((acc, part) => acc + part.weight, 0)).toBeCloseTo(1, 5);
    expect(tvBreakdown.parts.some((part) => part.detail.includes("Series Graph"))).toBe(true);
  });
});
