import { describe, expect, test } from "bun:test";
import { parseCsvRows } from "../lib/csv";
import { buildDemo } from "../lib/demo";
import { parseSavedGenreNotes } from "../lib/genre-prefs";
import { sortByRecency } from "../lib/recent-picks";

describe("lecture CSV", () => {
  test("guillemets, virgules et points-virgules", () => {
    const rows = parseCsvRows('titre;annee\r\n"Un, film";2020\r\n"Guillemet ""double""";2021\r\n\r\n');
    expect(rows).toEqual([
      ["titre", "annee"],
      ["Un, film", "2020"],
      ['Guillemet "double"', "2021"],
    ]);
  });

  test("fichier vide : aucune ligne", () => {
    expect(parseCsvRows("")).toEqual([]);
    expect(parseCsvRows("\r\n  \r\n")).toEqual([]);
  });
});

describe("genres enregistrés (cookie et compte)", () => {
  test("notes 0 à 10, neutre 5 ignoré, valeurs aberrantes corrigées", () => {
    const saved = parseSavedGenreNotes(
      JSON.stringify({
        film: { drame: 9, comedie: 5, action: "12", horreur: -3, inconnu: "abc" },
        tv: { thriller: 7.4 },
        autre: { x: 9 },
      }),
    );
    expect(saved).toEqual({ film: { drame: 9, action: 10, horreur: 0 }, tv: { thriller: 7 } });
  });

  test("cookie absent ou illisible", () => {
    expect(parseSavedGenreNotes(undefined)).toEqual({});
    expect(parseSavedGenreNotes("pas du json")).toEqual({});
    expect(parseSavedGenreNotes("[]")).toEqual({});
  });
});

describe("ordre des titres récents (page Noter)", () => {
  test("un titre daté passe avant un titre sans date, quel que soit l'ordre d'entrée", () => {
    expect(sortByRecency([{ id: "c", watchedAt: null }, { id: "b", watchedAt: "2025-01-10" }]).map((r) => r.id)).toEqual([
      "b",
      "c",
    ]);
    expect(sortByRecency([{ id: "b", watchedAt: "2025-01-10" }, { id: "c", watchedAt: null }]).map((r) => r.id)).toEqual([
      "b",
      "c",
    ]);
  });

  test("date de vision la plus récente d'abord, sinon ordre d'ajout", () => {
    const rows = [
      { id: "a", watchedAt: "2024-05-01" },
      { id: "b", watchedAt: "2025-01-10" },
      { id: "c", watchedAt: null },
      { id: "d", watchedAt: null },
      { id: "e", watchedAt: "2025-01-10" },
    ];
    // Datés d'abord (e et b à égalité de date, le plus récent ajouté d'abord), puis sans date.
    expect(sortByRecency(rows).map((r) => r.id)).toEqual(["e", "b", "a", "d", "c"]);
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("démo intégrée", () => {
  test("films : 26 films vus, suggestions cohérentes et identifiants réservés", () => {
    const demo = buildDemo("film");
    expect(demo.entries).toHaveLength(26);
    expect(demo.suggestions.length).toBeGreaterThan(10);
    expect(demo.entries[0].tmdbId).toBe(900000);
    expect(demo.entries.every((e) => e.genres.length > 0 && e.countryName)).toBe(true);
    expect(new Set(demo.entries.map((e) => e.tmdbId)).size).toBe(demo.entries.length);
    for (const s of demo.suggestions) {
      expect(s.tmdbId).toBeGreaterThanOrEqual(950000);
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
      expect(s.mediaKind).toBe("film");
      expect(s.overview.length).toBeGreaterThan(0);
      expect(s.reason.length).toBeGreaterThan(0);
    }
  });

  test("séries : 16 séries vues, suggestions de type série", () => {
    const demo = buildDemo("tv");
    expect(demo.entries).toHaveLength(16);
    expect(demo.suggestions.length).toBeGreaterThan(10);
    expect(demo.suggestions.every((s) => s.mediaKind === "tv" && s.score >= 0 && s.score <= 100)).toBe(true);
  });

  test("aucun doublon de titre dans les suggestions", () => {
    for (const kind of ["film", "tv"] as const) {
      const titles = buildDemo(kind).suggestions.map((s) => s.title);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });
});
