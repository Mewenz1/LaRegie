import { describe, expect, test } from "bun:test";
import {
  cleanImportWarning,
  parseFavourites,
  parseList,
  profileDisplayName,
  profileOwnerName,
  sanitizeFavourites,
  sanitizeList,
} from "../lib/profile";

describe("profil : avertissements d'import", () => {
  test("retire l'ancienne phrase des titres non reconnus", () => {
    expect(cleanImportWarning("3 titres non reconnus par TMDB. Import partiel.")).toBe("Import partiel.");
    expect(cleanImportWarning("1 titre non reconnu par TMDB.")).toBeNull();
    expect(cleanImportWarning("  Séries  manquantes :  2  ")).toBe("Séries manquantes : 2");
  });

  test("texte vide ou absent", () => {
    expect(cleanImportWarning(null)).toBeNull();
    expect(cleanImportWarning("")).toBeNull();
    expect(cleanImportWarning("   ")).toBeNull();
  });
});

describe("profil : favoris et liste de recommandations", () => {
  test("garde au plus 3 favoris valides, sans doublon", () => {
    const items = sanitizeFavourites([
      { tmdbId: 1, title: " Un ", year: 2001, poster: " /p.jpg " },
      { tmdbId: "1", title: "Doublon", year: 2002 },
      { tmdbId: 0, title: "Invalide", year: 2003 },
      { tmdbId: 2.5, title: "Invalide", year: 2003 },
      { tmdbId: 3, title: "Deux", year: "2004.9", poster: "  " },
      { tmdbId: 4, title: "Trois", year: "mauvais" },
      { tmdbId: 5, title: "Quatre", year: 2005 },
    ]);
    expect(items.map((i) => i.title)).toEqual(["Un", "Deux", "Trois"]);
    expect(items[0]).toEqual({ tmdbId: 1, title: "Un", year: 2001, poster: "/p.jpg" });
    expect(items[1]).toEqual({ tmdbId: 3, title: "Deux", year: 2004, poster: null });
    expect(items[2].year).toBeNull();
  });

  test("liste limitée à 10 titres et titre coupé à 200 caractères", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ tmdbId: i + 1, title: `Titre ${i + 1}`, year: 2000 }));
    const list = sanitizeList([{ tmdbId: 99, title: "x".repeat(250), year: 2000 }, ...many]);
    expect(list).toHaveLength(10);
    expect(list[0].title).toHaveLength(200);
  });

  test("lecture JSON tolérante", () => {
    expect(parseFavourites(null)).toEqual([]);
    expect(parseFavourites("pas du json")).toEqual([]);
    expect(parseList('[{"tmdbId":7,"title":"Film"}]')).toEqual([{ tmdbId: 7, title: "Film", year: null, poster: null }]);
  });
});

describe("profil : nom affiché", () => {
  test("pseudo, source notes et identifiants techniques", () => {
    expect(profileDisplayName({ displayName: " Camille ", username: "x", source: "letterboxd" })).toBe("Camille");
    expect(profileDisplayName({ displayName: null, username: "u_123", source: "notes" })).toBe("Mes notes");
    expect(profileDisplayName({ displayName: null, username: "g_abcdef", source: "letterboxd", kind: "film" })).toBe(
      "Mes films",
    );
    expect(profileDisplayName({ displayName: null, username: "g_abcdef", source: "letterboxd", kind: "tv" })).toBe(
      "Mes séries",
    );
    expect(profileDisplayName({ displayName: null, username: "g_abcdef", source: "letterboxd" })).toBe("Mes notes");
    expect(profileDisplayName({ displayName: null, username: "camille", source: "letterboxd" })).toBe("@camille");
  });

  test("profil possédé : pseudo du compte pour « notes », jamais « Mes notes »", () => {
    expect(profileOwnerName({ displayName: null, username: "u_1", source: "notes" }, "film", "Léa")).toBe("Léa");
    expect(profileOwnerName({ displayName: null, username: "u_1", source: "notes" }, "film", null)).toBe("Anonyme");
    expect(profileOwnerName({ displayName: "Camille", username: "camille", source: "demo" }, "film", "Léa")).toBe(
      "Camille",
    );
  });
});
