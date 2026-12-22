import { describe, expect, test } from "bun:test";
import { analyzeTitle, formatNote10, formatRuntime, formatSeriesLength } from "../lib/film-analysis";
import type { EnrichedTitle } from "../lib/types";

function entry(patch: Partial<EnrichedTitle> & { tmdbId: number; title: string }): EnrichedTitle {
  return {
    year: 2020,
    rating: null,
    poster: null,
    genres: [],
    countryCode: null,
    countryName: null,
    ...patch,
  };
}

const profile: EnrichedTitle[] = [
  entry({ tmdbId: 1, title: "Film A", year: 2001, rating: 10, genres: ["Drame"], countryName: "France" }),
  entry({ tmdbId: 2, title: "Film B", year: 2002, rating: 6, genres: ["Drame", "Thriller"], countryName: "France" }),
  entry({ tmdbId: 3, title: "Film C", year: 2003, rating: 8, genres: ["Comédie"], countryName: "Japon" }),
];

describe("analyse de fiche : formats d'affichage", () => {
  test("note sur 10 : entier sans décimale, sinon une décimale à la française", () => {
    expect(formatNote10(8)).toBe("8/10");
    expect(formatNote10(8.5)).toBe("8,5/10");
    expect(formatNote10(7.96)).toBe("8/10");
    expect(formatNote10(7.94)).toBe("7,9/10");
    expect(formatNote10(10)).toBe("10/10");
  });

  test("durée : heures et minutes, minutes seules sous une heure", () => {
    expect(formatRuntime(112)).toBe("1 h 52");
    expect(formatRuntime(60)).toBe("1 h");
    expect(formatRuntime(121.6)).toBe("2 h 02");
    expect(formatRuntime(45)).toBe("45 min");
    expect(formatRuntime(0)).toBe("0 min");
  });

  test("série : saisons et épisodes au singulier ou au pluriel", () => {
    expect(formatSeriesLength(8, 177)).toBe("8 saisons · 177 épisodes");
    expect(formatSeriesLength(1, 1)).toBe("1 saison · 1 épisode");
    expect(formatSeriesLength(null, 12)).toBe("12 épisodes");
    expect(formatSeriesLength(2, null)).toBe("2 saisons");
    expect(formatSeriesLength(null, null)).toBe("");
  });
});

describe("analyse de fiche : verdicts et textes", () => {
  // Moyenne du profil : (10 + 6 + 8) / 3 = 8.
  const current = entry({ tmdbId: 1, title: "Film A", rating: 9.5, genres: ["Drame"], countryName: "France" });

  test("coup de cœur : note à 1,5 point ou plus au-dessus de la moyenne", () => {
    const result = analyzeTitle(current, profile);
    expect(result.verdict).toBe("Coup de cœur");
    expect(result.paragraphs).toHaveLength(3);
    expect(result.paragraphs[0]).toContain("Tu lui as mis 9,5/10");
    expect(result.paragraphs[0]).toContain("Ta moyenne est de 8/10 sur 3 films notés");
  });

  test("au-dessus de la moyenne : entre +0,5 et +1,5", () => {
    const result = analyzeTitle({ ...current, rating: 8.6 }, profile);
    expect(result.verdict).toBe("Au-dessus de ta moyenne");
  });

  test("dans la moyenne : entre −0,5 exclu et +0,5 exclu", () => {
    expect(analyzeTitle({ ...current, rating: 8.4 }, profile).verdict).toBe("Dans ta moyenne");
    expect(analyzeTitle({ ...current, rating: 7.6 }, profile).verdict).toBe("Dans ta moyenne");
    // Pile +0,5 : déjà au-dessus de la moyenne.
    expect(analyzeTitle({ ...current, rating: 8.5 }, profile).verdict).toBe("Au-dessus de ta moyenne");
  });

  test("sous la moyenne : à −0,5 ou moins", () => {
    expect(analyzeTitle({ ...current, rating: 7.5 }, profile).verdict).toBe("Sous ta moyenne");
  });

  test("vu non noté et non vu non noté", () => {
    expect(analyzeTitle({ ...current, rating: null }, profile).verdict).toBe("Vu, non noté");
    const unseen = entry({ tmdbId: 99, title: "Inconnu", genres: ["Drame"], countryName: "France" });
    const result = analyzeTitle(unseen, profile);
    expect(result.verdict).toBe("Non vu, non noté");
    expect(result.paragraphs[0]).toContain("Tu n'as pas vu ce film");
  });

  test("série : la formulation passe au féminin", () => {
    const series = entry({ tmdbId: 1, title: "Série A", rating: 9.5, genres: ["Drame"], countryName: "France" });
    const seriesProfile = profile.map((e) => ({ ...e, rating: e.rating }));
    const result = analyzeTitle(series, seriesProfile, null, "tv");
    expect(result.paragraphs[0]).toContain("Ta moyenne est de 8/10 sur 3 séries notées");
    expect(result.paragraphs[2]).toContain("pour cette série");
    expect(result.facts.find((f) => f.label === "Création")).toBeTruthy();
    expect(result.facts.find((f) => f.label === "Réalisation")).toBeUndefined();
  });

  test("comparaison au public TMDB selon l'écart de note", () => {
    const consensus = { voteAverage: 8, voteCount: 1200 };
    expect(analyzeTitle(current, profile, consensus).paragraphs[2]).toContain("Tu es plus généreux que le public (+1,5)");
    expect(analyzeTitle({ ...current, rating: 6.5 }, profile, consensus).paragraphs[2]).toContain(
      "Tu es plus sévère que le public (−1,5)",
    );
    expect(analyzeTitle({ ...current, rating: 8.2 }, profile, consensus).paragraphs[2]).toContain(
      "Tu es proche du public",
    );
  });

  test("moins de 20 votes TMDB : pas de note du public", () => {
    const result = analyzeTitle(current, profile, { voteAverage: 9, voteCount: 12 });
    expect(result.paragraphs[2]).toContain("TMDB n'a pas assez de votes");
    expect(result.facts.find((f) => f.label === "Note TMDB")?.value).toBe("—");
  });

  test("repères : année, genres, pays, note personnelle et note TMDB", () => {
    const result = analyzeTitle(current, profile, { voteAverage: 7.5, voteCount: 300 });
    expect(result.facts.find((f) => f.label === "Année")?.value).toBe("2020");
    expect(result.facts.find((f) => f.label === "Genres")?.value).toBe("Drame");
    expect(result.facts.find((f) => f.label === "Pays")?.value).toBe("France");
    expect(result.facts.find((f) => f.label === "Ta note")?.value).toBe("9,5/10");
    expect(result.facts.find((f) => f.label === "Note TMDB")?.value).toBe("7,5/10");
  });
});
