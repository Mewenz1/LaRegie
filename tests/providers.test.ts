import { describe, expect, test } from "bun:test";
import {
  frWatchLink,
  knownProviderCode,
  parseFrProviders,
  platformCodeFromTmdb,
  platformLabel,
  providerLabelForType,
  type RawProviders,
} from "../lib/providers";

describe("plateformes : codes et libellés", () => {
  test("libellé connu, repli ou code brut", () => {
    expect(platformLabel("netflix")).toBe("Netflix");
    expect(platformLabel("inconnu", "Ma Plateforme")).toBe("Ma Plateforme");
    expect(platformLabel("inconnu")).toBe("inconnu");
  });

  test("code à partir de l'identifiant ou du nom TMDB", () => {
    expect(platformCodeFromTmdb("Netflix", 8)).toBe("netflix");
    expect(platformCodeFromTmdb("Disney Plus", 337)).toBe("disney");
    expect(platformCodeFromTmdb("Arte", 999)).toBe("arte");
    expect(platformCodeFromTmdb("Ma Chaîne Étrange", 999)).toBe("machaineetrange");
  });

  test("variantes ramenées aux plateformes connues", () => {
    expect(knownProviderCode("Paramount+ Amazon Channel", 1)).toBe("paramount");
    expect(knownProviderCode("Netflix Standard with Ads", 1)).toBe("netflix");
    expect(knownProviderCode("HBO Max", 1)).toBe("max");
    expect(knownProviderCode("Prime Video", 1)).toBe("prime");
    expect(knownProviderCode("Apple TV+", 1)).toBe("appletv");
    expect(knownProviderCode("Chaîne inconnue", 12345)).toBeNull();
  });

  test("libellé du type d'offre", () => {
    expect(providerLabelForType("flatrate")).toBe("Abonnement");
    expect(providerLabelForType("free")).toBe("Gratuit");
    expect(providerLabelForType("ads")).toBe("Avec pub");
  });
});

describe("plateformes : lecture des disponibilités France", () => {
  const raw: RawProviders = {
    results: {
      FR: {
        link: "https://www.themoviedb.org/movie/1/watch?locale=FR",
        flatrate: [
          { provider_id: 8, provider_name: "Netflix", logo_path: "/netflix.png" },
          { provider_id: 8, provider_name: "Netflix Standard with Ads", logo_path: "/netflix2.png" },
          { provider_id: 9999, provider_name: "Chaîne inconnue", logo_path: null },
        ],
        free: [{ provider_id: 234, provider_name: "Arte", logo_path: null }],
        ads: [{ provider_id: 119, provider_name: "Prime Video", logo_path: "/prime.png" }],
      },
      US: {
        flatrate: [{ provider_id: 337, provider_name: "Disney+", logo_path: "/disney.png" }],
      },
    },
  };

  test("garde la France, déduplique, ignore les chaînes inconnues et garde l'ordre des types", () => {
    const providers = parseFrProviders(raw);
    expect(providers.map((p) => `${p.code}:${p.type}`)).toEqual(["netflix:flatrate", "arte:free", "prime:ads"]);
    expect(providers[0].name).toBe("Netflix");
    expect(providers[0].logo).toBe("https://image.tmdb.org/t/p/w92/netflix.png");
    expect(providers[1].logo).toBeNull();
  });

  test("aucune région FR ou réponse vide : liste vide", () => {
    expect(parseFrProviders({ results: {} })).toEqual([]);
    expect(parseFrProviders(null)).toEqual([]);
    expect(parseFrProviders(undefined)).toEqual([]);
  });

  test("lien « où regarder » France uniquement", () => {
    expect(frWatchLink(raw)).toBe("https://www.themoviedb.org/movie/1/watch?locale=FR");
    expect(frWatchLink({ results: { US: { link: "https://exemple.test" } } })).toBeNull();
    expect(frWatchLink(null)).toBeNull();
  });
});
