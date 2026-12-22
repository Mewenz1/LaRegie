import { describe, expect, test } from "bun:test";
import {
  ALL_COUNTRIES,
  CONTINENTS,
  continentCodes,
  continentForCode,
  continentFromSlug,
  countryCodeFromName,
  countryCodeFromSlug,
  countryName,
} from "../lib/countries";
import { countrySlug, genreSlug, slugify } from "../lib/slug";

describe("slugs et pays", () => {
  test("slug : accents retirés, apostrophes et espaces en tirets", () => {
    expect(slugify("Corée du Sud")).toBe("coree-du-sud");
    expect(slugify("L'Île d'amour")).toBe("l-ile-d-amour");
    expect(slugify("  États-Unis  ")).toBe("etats-unis");
    expect(genreSlug("Science-fiction")).toBe("science-fiction");
    expect(countrySlug("États-Unis")).toBe("etats-unis");
  });

  test("nom de pays à partir du code, avec repli", () => {
    expect(countryName("KR")).toBe("Corée du Sud");
    expect(countryName("fr")).toBe("France");
    expect(countryName("ZZ")).toBe("ZZ");
    expect(countryName("ZZ", "Pays mystère")).toBe("Pays mystère");
    expect(countryName(null)).toBe("Pays inconnu");
    expect(countryName(undefined, "Repli")).toBe("Repli");
  });

  test("code de pays à partir d'un slug ou d'un nom, avec variantes", () => {
    expect(countryCodeFromSlug("coree-du-sud")).toBe("KR");
    expect(countryCodeFromSlug("usa")).toBe("US");
    expect(countryCodeFromSlug("uk")).toBe("GB");
    expect(countryCodeFromSlug("etats-unis-d-amerique")).toBe("US");
    expect(countryCodeFromSlug("inconnu")).toBeNull();
    expect(countryCodeFromName("États-Unis")).toBe("US");
    expect(countryCodeFromName(null)).toBeNull();
  });

  test("liste des pays : triée par nom français, sauf codes retirés", () => {
    expect(ALL_COUNTRIES.some((c) => c.code === "IL")).toBe(false);
    expect(ALL_COUNTRIES.find((c) => c.code === "FR")).toEqual({ code: "FR", name: "France", slug: "france" });
    const names = ALL_COUNTRIES.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "fr")));
  });

  test("continents : slug, variantes et code pays", () => {
    expect(CONTINENTS).toHaveLength(5);
    expect(continentFromSlug("asie")?.name).toBe("Asie");
    expect(continentFromSlug("amerique-du-nord")?.slug).toBe("amerique");
    expect(continentFromSlug("moyen-orient")?.slug).toBe("asie");
    expect(continentFromSlug("pacifique")?.slug).toBe("oceanie");
    expect(continentFromSlug("inconnu")).toBeNull();
    expect(continentForCode("fr")?.slug).toBe("europe");
    expect(continentForCode("JP")?.slug).toBe("asie");
    expect(continentForCode(null)).toBeNull();
    expect(continentCodes(continentFromSlug("europe")!).has("FR")).toBe(true);
  });
});
