import { describe, expect, test } from "bun:test";
import { CONTINENTS, continentForCode, continentFromSlug } from "../lib/countries";
import { excludeGenres, isInContinent } from "../lib/collections";

describe("continents", () => {
  test("les slugs d'URL se résolvent", () => {
    expect(continentFromSlug("europe")?.name).toBe("Europe");
    expect(continentFromSlug("asie")?.name).toBe("Asie");
    expect(continentFromSlug("amerique-du-sud")?.name).toBe("Amérique");
    expect(continentFromSlug("atlantide")).toBeNull();
  });

  test("un code pays appartient à un continent", () => {
    expect(continentForCode("fr")?.slug).toBe("europe");
    expect(continentForCode("KR")?.slug).toBe("asie");
    expect(continentForCode("BR")?.slug).toBe("amerique");
    expect(continentForCode("AU")?.slug).toBe("oceanie");
    expect(continentForCode("ZZ")).toBeNull();
  });

  test("aucun code n'est dans deux continents", () => {
    const seen = new Set<string>();
    for (const continent of CONTINENTS) {
      for (const code of continent.codes) {
        expect(seen.has(code)).toBe(false);
        seen.add(code);
      }
    }
  });
});

describe("filtres de collection", () => {
  test("exclut les genres demandés", () => {
    const items = [
      { title: "A", genres: ["Animation", "Comédie"] },
      { title: "B", genres: ["Drame"] },
    ];
    expect(excludeGenres(items, ["animation"]).map((i) => i.title)).toEqual(["B"]);
    expect(excludeGenres(items, []).map((i) => i.title)).toEqual(["A", "B"]);
  });

  test("reconnaît un continent par code ou par nom", () => {
    const europe = new Set(CONTINENTS.find((c) => c.slug === "europe")!.codes);
    expect(isInContinent({ countryCode: "FR", countryName: null }, europe)).toBe(true);
    expect(isInContinent({ countryCode: null, countryName: "Japon" }, europe)).toBe(false);
    const asie = new Set(CONTINENTS.find((c) => c.slug === "asie")!.codes);
    expect(isInContinent({ countryCode: null, countryName: "Corée du Sud" }, asie)).toBe(true);
  });
});
