import { describe, expect, test } from "bun:test";
import { buildAffinities, computeStats, filmPercent, rankCandidates, scoreCandidate, taste, toPercent } from "../lib/recommend";
import type { EnrichedTitle } from "../lib/types";

const entries: EnrichedTitle[] = [
  {
    tmdbId: 1,
    title: "Portrait de la jeune fille en feu",
    year: 2019,
    rating: 10,
    poster: null,
    genres: ["Drame", "Romance"],
    countryCode: "FR",
    countryName: "France",
  },
  {
    tmdbId: 2,
    title: "Parasite",
    year: 2019,
    rating: 9,
    poster: null,
    genres: ["Thriller", "Drame", "Comédie"],
    countryCode: "KR",
    countryName: "Corée du Sud",
  },
];

const seed = (rating: number, genres: string[], countryName: string) => ({
  title: "Portrait de la jeune fille en feu",
  rating,
  genres,
  countryName,
});

describe("moteur de recommandation", () => {
  test("affinités pondérées par la note", () => {
    const aff = buildAffinities(entries);
    expect(aff.genres.get("Drame")).toBeCloseTo(1.9);
    expect(aff.countries.get("France")).toBeCloseTo(1);
  });

  test("goût : moyenne des notes du profil par genre", () => {
    const aff = buildAffinities(entries);
    // Drame : Portrait 10/10 et Parasite 9/10.
    expect(aff.genreNote.get("Drame")).toBeCloseTo(9.5);
    expect(aff.genreNote.get("Romance")).toBeCloseTo(10);
    const candidat = {
      tmdbId: 30,
      title: "Moyen",
      year: 2020,
      genres: ["Drame", "Romance"],
      countryName: "France",
      voteAverage: 7,
      voteCount: 500,
      seeds: [],
    };
    // Séries : goût relatif à la moyenne du profil (0,5 au niveau habituel).
    expect(taste(candidat, aff)).toBeCloseTo(0.67, 2);
    expect(taste({ ...candidat, genres: ["Thriller"] }, aff)).toBeCloseTo(0.17, 2);
    expect(taste({ ...candidat, genres: ["Inconnu"] }, aff)).toBeCloseTo(0.4);
  });

  test("un profil sévère et un profil généreux donnent le même score pour un même écart de goût", () => {
    const profil = (aime: number, aimeMoins: number) =>
      buildAffinities([
        {
          tmdbId: 1,
          title: "Aimé",
          year: 2020,
          rating: aime,
          poster: null,
          genres: ["Drame"],
          countryCode: "FR",
          countryName: "France",
        },
        {
          tmdbId: 2,
          title: "Moins aimé",
          year: 2021,
          rating: aimeMoins,
          poster: null,
          genres: ["Comédie"],
          countryCode: "FR",
          countryName: "France",
        },
      ]);
    const candidat = (genre: string) => ({
      tmdbId: 50,
      title: "Candidat",
      year: 2021,
      genres: [genre],
      countryName: "Japon",
      voteAverage: 7,
      voteCount: 500,
      seeds: [],
    });
    // Profil sévère : 7/10 et 5,5/10 (moyenne 6,25). Profil généreux : 9/10 et 7,5/10 (moyenne 8,25).
    const severe = profil(7, 5.5);
    const genereux = profil(9, 7.5);
    expect(scoreCandidate(candidat("Drame"), severe).score).toBe(scoreCandidate(candidat("Drame"), genereux).score);
    expect(scoreCandidate(candidat("Drame"), severe).score).toBeGreaterThan(
      scoreCandidate(candidat("Comédie"), severe).score,
    );
    expect(scoreCandidate(candidat("Comédie"), genereux).score).toBeLessThan(
      scoreCandidate(candidat("Drame"), genereux).score,
    );
  });

  test("phase B : le réalisateur du profil ajoute des points", () => {
    const profil: EnrichedTitle[] = Array.from({ length: 5 }, (_, i) => ({
      tmdbId: 100 + i,
      title: `Film ${i}`,
      year: 2000 + i,
      rating: 9,
      poster: null,
      genres: ["Drame"],
      countryCode: "FR",
      countryName: "France",
      director: "Claire Denis",
    }));
    const aff = buildAffinities(profil);
    expect(aff.directorCount).toBe(5);
    const base = {
      tmdbId: 300,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      countryName: "Japon",
      voteAverage: 7,
      voteCount: 500,
      seeds: [],
    };
    const connu = scoreCandidate({ ...base, director: "Claire Denis" }, aff);
    const autre = scoreCandidate({ ...base, director: "Autre" }, aff);
    expect(connu.score).toBeGreaterThan(autre.score);
  });

  test("phase B : repli sur les poids de la phase A sous 5 réalisateurs", () => {
    const profil: EnrichedTitle[] = Array.from({ length: 4 }, (_, i) => ({
      tmdbId: 200 + i,
      title: `Film ${i}`,
      year: 2000 + i,
      rating: 9,
      poster: null,
      genres: ["Drame"],
      countryCode: "FR",
      countryName: "France",
      director: "Claire Denis",
    }));
    const aff = buildAffinities(profil);
    expect(aff.directorCount).toBe(4);
    const base = {
      tmdbId: 400,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      countryName: "Japon",
      voteAverage: 7,
      voteCount: 500,
      seeds: [],
    };
    // Le réalisateur n'entre pas dans le score : les deux valeurs sont égales.
    expect(scoreCandidate({ ...base, director: "Claire Denis" }, aff).score).toBe(
      scoreCandidate({ ...base, director: null }, aff).score,
    );
  });

  test("un candidat du pays du profil gagne des points", () => {
    const aff = buildAffinities(entries);
    const base = {
      tmdbId: 60,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      voteAverage: 7.5,
      voteCount: 800,
      seeds: [],
    };
    const france = scoreCandidate({ ...base, countryName: "France" }, aff);
    const japon = scoreCandidate({ ...base, countryName: "Japon" }, aff);
    expect(france.score).toBeGreaterThan(japon.score);
    expect(france.score - japon.score).toBeGreaterThanOrEqual(3);
  });

  test("un pays peu fourni mais bien noté passe devant un gros pays moyen", () => {
    const profil: EnrichedTitle[] = [
      ...Array.from({ length: 20 }, (_, i) => ({
        tmdbId: 500 + i,
        title: `US ${i}`,
        year: 2000,
        rating: 6,
        poster: null,
        genres: ["Drame"],
        countryCode: "US",
        countryName: "États-Unis",
      })),
      ...Array.from({ length: 3 }, (_, i) => ({
        tmdbId: 600 + i,
        title: `HK ${i}`,
        year: 2000,
        rating: 9,
        poster: null,
        genres: ["Drame"],
        countryCode: "HK",
        countryName: "Hong Kong",
      })),
    ];
    const aff = buildAffinities(profil);
    // Le volume ne compte plus : 20 films US à 6/10 valent moins que 3 films HK à 9/10.
    expect(aff.countryNote.get("Hong Kong")!).toBeGreaterThan(aff.countryNote.get("États-Unis")!);
    const base = {
      tmdbId: 700,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      voteAverage: 7.5,
      voteCount: 800,
      seeds: [],
    };
    const hk = scoreCandidate({ ...base, countryName: "Hong Kong" }, aff);
    const us = scoreCandidate({ ...base, countryName: "États-Unis" }, aff);
    expect(hk.score).toBeGreaterThan(us.score);
  });

  test("le score est converti en pourcentage lisible", () => {
    // Séries : courbe logistique, seuil de recommandation : 50 %.
    expect(toPercent(0.62)).toBe(50);
    expect(toPercent(0.7)).toBe(83);
    expect(toPercent(1)).toBe(99);
    expect(toPercent(0)).toBe(1);
    // La courbe garde l'ordre du signal pondéré et étale les scores.
    expect(toPercent(0.67)).toBeGreaterThan(toPercent(0.62));
    expect(toPercent(0.67) - toPercent(0.62)).toBeGreaterThan(10);
    // Films : courbe logistique, 50 % = seuil de recommandation, goût moyen vers 62 %.
    expect(filmPercent(0.44)).toBe(50);
    expect(filmPercent(0.5)).toBe(62);
    expect(filmPercent(0.8)).toBe(95);
    expect(filmPercent(1)).toBe(99);
    expect(filmPercent(0)).toBe(3);
    expect(filmPercent(0.7)).toBeGreaterThan(filmPercent(0.6));
  });

  test("un genre aimé n'est plus dilué par les genres inconnus", () => {
    const aff = buildAffinities(entries);
    const base = {
      year: 2020,
      countryName: "France",
      voteAverage: 7.5,
      voteCount: 800,
      seeds: [],
    };
    const pur = scoreCandidate({ ...base, tmdbId: 70, title: "Pur", genres: ["Drame"] }, aff);
    const dilue = scoreCandidate(
      { ...base, tmdbId: 71, title: "Dilué", genres: ["Drame", "Inconnu A", "Inconnu B"] },
      aff,
    );
    expect(dilue.score).toBeGreaterThanOrEqual(pur.score - 10);
  });

  test("le score favorise un candidat proche des graines", () => {
    const aff = buildAffinities(entries);
    const proche = scoreCandidate(
      {
        tmdbId: 10,
        title: "Proche",
        year: 2020,
        genres: ["Drame"],
        countryName: "France",
        voteAverage: 8,
        voteCount: 1200,
        seeds: [seed(10, ["Drame", "Romance"], "France")],
      },
      aff,
    );
    const loin = scoreCandidate(
      {
        tmdbId: 11,
        title: "Loin",
        year: 2020,
        genres: ["Action"],
        countryName: "États-Unis",
        voteAverage: 8,
        voteCount: 1200,
        seeds: [seed(10, ["Drame"], "France")],
      },
      aff,
    );
    expect(proche.score).toBeGreaterThan(loin.score);
    expect(proche.reason).toContain("5★");
    expect(proche.reason).toContain("Portrait de la jeune fille en feu");
  });

  test("exclut les titres vus, la watchlist et les notes faibles", () => {
    const aff = buildAffinities(entries);
    const base = {
      year: 2019,
      genres: ["Drame"],
      countryName: "France",
      voteAverage: 8,
      voteCount: 500,
      seeds: [seed(10, ["Drame"], "France")],
    };
    const ranked = rankCandidates(
      [
        { ...base, tmdbId: 1, title: "Déjà vu" },
        { ...base, tmdbId: 2, title: "Watchlist" },
        { ...base, tmdbId: 3, title: "Trop peu de votes", voteCount: 5 },
        { ...base, tmdbId: 4, title: "Bon candidat" },
      ],
      entries,
      { watched: new Set([1]), watchlist: new Set([2]) },
    );
    expect(ranked.map((r) => r.title)).toEqual(["Bon candidat"]);
    expect(aff.genres.size).toBeGreaterThan(0);
  });

  test("la note Letterboxd entre dans la note de qualité", () => {
    const aff = buildAffinities(entries);
    const base = {
      tmdbId: 80,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      countryName: "France",
      voteAverage: 7,
      voteCount: 900,
      seeds: [],
    };
    const aime = scoreCandidate({ ...base, letterboxd: { rating: 4.4, count: 90000 } }, aff);
    const moyen = scoreCandidate({ ...base, letterboxd: { rating: 2.6, count: 90000 } }, aff);
    const sans = scoreCandidate(base, aff);
    expect(aime.score).toBeGreaterThan(moyen.score);
    // Sans note Letterboxd, la note TMDB seule s'applique (pas de pénalité).
    expect(sans.score).toBeGreaterThanOrEqual(moyen.score);
    expect(sans.score).toBeLessThan(aime.score);
  });

  test("Letterboxd : une note sur peu de votes est lissée", () => {
    const aff = buildAffinities(entries);
    const base = {
      tmdbId: 81,
      title: "Candidat",
      year: 2020,
      genres: ["Drame"],
      countryName: "France",
      voteAverage: 7,
      voteCount: 900,
      seeds: [],
    };
    // 5/5 sur 3 notes ne doit pas battre 4,0/5 sur 300 000 notes.
    const rare = scoreCandidate({ ...base, letterboxd: { rating: 5, count: 3 } }, aff);
    const solide = scoreCandidate({ ...base, letterboxd: { rating: 4, count: 300000 } }, aff);
    expect(solide.score).toBeGreaterThan(rare.score);
  });

  test("stats du profil", () => {
    const stats = computeStats(entries);
    expect(stats.count).toBe(2);
    expect(stats.average).toBe(9.5);
    expect(stats.genres[0]).toEqual({ name: "Drame", count: 2 });
    expect(stats.countries.map((c) => c.name)).toContain("Corée du Sud");
  });
});
