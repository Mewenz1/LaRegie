import { describe, expect, test } from "bun:test";
import { genrePart, genrePickScore } from "../lib/genre-picks";

describe("propositions par genre : calculs", () => {
  test("part de genre : aucun genre aimé présent vaut 0", () => {
    const weights = new Map([[1, 0.6]]);
    expect(genrePart([2, 3], weights)).toEqual({ part: 0, matched: [] });
  });

  test("part de genre : 60 % du genre aimé le plus fort, 40 % de la moyenne", () => {
    const weights = new Map([
      [1, 1],
      [2, 0.5],
    ]);
    // max 1, moyenne 0,75 -> 0,6 + 0,3 = 0,9
    const result = genrePart([1, 2, 3], weights);
    expect(result.matched).toEqual([1, 2]);
    expect(result.part).toBeCloseTo(0.9);
  });

  test("part de genre : plafonnée à 1", () => {
    const weights = new Map([
      [1, 1],
      [2, 1],
    ]);
    expect(genrePart([1, 2], weights).part).toBeCloseTo(1);
  });

  test("score de genre : 0 sans genre aimé", () => {
    expect(genrePickScore(0, 9, 5000)).toBe(0);
  });

  test("score de genre : 60 % genres aimés + 40 % qualité TMDB lissée, entre 50 et 99", () => {
    // part 1, note 8, 500 votes : Bayes = (500*8 + 750*6,9) / 1250 = 7,34 -> 91.
    expect(genrePickScore(1, 8, 500)).toBe(91);
    expect(genrePickScore(1, 10, 1_000_000)).toBe(99);
    // part 0,2, note 5, 0 vote : Bayes = 6,9 -> qualité 0,475 -> 50 + 49 * (0,12 + 0,19) = 65.
    expect(genrePickScore(0.2, 5, 0)).toBe(65);
  });

  test("le score augmente avec la part de genre et avec la qualité", () => {
    expect(genrePickScore(0.8, 7, 500)).toBeGreaterThan(genrePickScore(0.4, 7, 500));
    expect(genrePickScore(0.8, 8.5, 500)).toBeGreaterThan(genrePickScore(0.8, 7, 500));
    expect(genrePickScore(0.8, 8, 500)).toBeGreaterThan(genrePickScore(0.8, 8, 20));
  });
});
