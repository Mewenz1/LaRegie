/** Noms français des pays de production (codes ISO 3166-1 alpha-2). */

import { slugify } from "./slug";

export const COUNTRY_FR: Record<string, string> = {
  FR: "France",
  US: "États-Unis",
  GB: "Royaume-Uni",
  KR: "Corée du Sud",
  JP: "Japon",
  IT: "Italie",
  ES: "Espagne",
  DE: "Allemagne",
  BE: "Belgique",
  CA: "Canada",
  CN: "Chine",
  HK: "Hong Kong",
  TW: "Taïwan",
  IN: "Inde",
  BR: "Brésil",
  MX: "Mexique",
  AR: "Argentine",
  CL: "Chili",
  CO: "Colombie",
  SE: "Suède",
  NO: "Norvège",
  DK: "Danemark",
  FI: "Finlande",
  NL: "Pays-Bas",
  IE: "Irlande",
  PT: "Portugal",
  PL: "Pologne",
  CZ: "Tchéquie",
  AT: "Autriche",
  CH: "Suisse",
  GR: "Grèce",
  TR: "Turquie",
  RU: "Russie",
  UA: "Ukraine",
  RO: "Roumanie",
  HU: "Hongrie",
  BG: "Bulgarie",
  RS: "Serbie",
  HR: "Croatie",
  SI: "Slovénie",
  SK: "Slovaquie",
  EE: "Estonie",
  LV: "Lettonie",
  LT: "Lituanie",
  IS: "Islande",
  AU: "Australie",
  NZ: "Nouvelle-Zélande",
  ZA: "Afrique du Sud",
  NG: "Nigéria",
  SN: "Sénégal",
  MA: "Maroc",
  TN: "Tunisie",
  DZ: "Algérie",
  EG: "Égypte",
  IL: "Israël",
  LB: "Liban",
  IR: "Iran",
  IQ: "Irak",
  SA: "Arabie saoudite",
  PK: "Pakistan",
  BD: "Bangladesh",
  TH: "Thaïlande",
  VN: "Viêt Nam",
  ID: "Indonésie",
  MY: "Malaisie",
  SG: "Singapour",
  PH: "Philippines",
  KH: "Cambodge",
  LA: "Laos",
  MN: "Mongolie",
  KZ: "Kazakhstan",
  CU: "Cuba",
  PR: "Porto Rico",
  PE: "Pérou",
  UY: "Uruguay",
  VE: "Venezuela",
  EC: "Équateur",
  BO: "Bolivie",
  PY: "Paraguay",
  GE: "Géorgie",
  AM: "Arménie",
  AZ: "Azerbaïdjan",
  JO: "Jordanie",
  QA: "Qatar",
  AE: "Émirats arabes unis",
  MT: "Malte",
  LU: "Luxembourg",
  CY: "Chypre",
};

export function countryName(code: string | null | undefined, fallback?: string | null): string {
  if (!code) return fallback || "Pays inconnu";
  return COUNTRY_FR[code.toUpperCase()] ?? fallback ?? code;
}

/** Slug d'URL -> code ISO. « coree-du-sud » -> « KR ». */
const CODE_BY_SLUG = new Map(Object.entries(COUNTRY_FR).map(([code, name]) => [slugify(name), code]));

/** Quelques variantes d'usage courant, en plus des noms français. */
const SLUG_ALIASES: Record<string, string> = {
  usa: "US",
  "etats-unis-d-amerique": "US",
  uk: "GB",
  "grande-bretagne": "GB",
  "coree-sud": "KR",
  "coree-du-nord": "KP",
};

export function countryCodeFromSlug(slug: string): string | null {
  return SLUG_ALIASES[slug] ?? CODE_BY_SLUG.get(slug) ?? null;
}

export function countryCodeFromName(name: string | null | undefined): string | null {
  if (!name) return null;
  return countryCodeFromSlug(slugify(name));
}

export type CountryOption = { code: string; name: string; slug: string };

/** Codes retirés de la navigation (le nom reste connu pour l'affichage des fiches). */
const HIDDEN_CODES = new Set(["IL"]);

/** Tous les pays de la liste, triés par nom français (pas seulement ceux des suggestions). */
export const ALL_COUNTRIES: CountryOption[] = Object.entries(COUNTRY_FR)
  .filter(([code]) => !HIDDEN_CODES.has(code))
  .map(([code, name]) => ({ code, name, slug: slugify(name) }))
  .sort((a, b) => a.name.localeCompare(b.name, "fr"));

/* ----------------------------- Continents ----------------------------- */

/**
 * Regroupement des pays de production par continent (codes ISO 3166-1).
 * « Amérique » couvre le Nord et le Sud : c'est le mot employé dans l'interface.
 */
export type Continent = { slug: string; name: string; codes: string[] };

export const CONTINENTS: Continent[] = [
  {
    slug: "afrique",
    name: "Afrique",
    codes: [
      "DZ", "EG", "MA", "NG", "SN", "TN", "ZA", "BF", "CM", "CI", "ET", "GH", "KE", "ML", "MZ", "RW", "TD", "TZ", "UG", "ZM",
      "NA", "BW", "AO", "CD", "MG", "MU", "NE", "SO", "SD", "ZW", "GM", "GN", "SL", "LR", "TG", "BJ", "GA", "CG", "CF", "MR",
      "CV", "BI", "MW", "LS", "SZ", "DJ", "ER",
    ],
  },
  {
    slug: "amerique",
    name: "Amérique",
    codes: [
      "US", "CA", "MX", "CU", "PE", "UY", "VE", "EC", "BO", "PY", "AR", "BR", "CL", "CO", "DO", "GT", "CR", "PA", "PR",
      "SV", "JM", "TT", "HT", "NI", "HN", "BS", "BB", "BZ", "GD",
    ],
  },
  {
    slug: "asie",
    name: "Asie",
    codes: [
      "CN", "HK", "TW", "IN", "JP", "KR", "IL", "LB", "IR", "IQ", "SA", "PK", "BD", "TH", "VN", "ID", "MY", "SG", "PH",
      "KH", "LA", "MN", "KZ", "GE", "AM", "AZ", "JO", "QA", "AE", "NP", "LK", "MM", "KW", "OM", "BN", "SY", "YE", "AF", "UZ",
      "KG", "TJ", "TM", "BT", "MV", "KP", "PS", "BH",
    ],
  },
  {
    slug: "europe",
    name: "Europe",
    codes: [
      "FR", "GB", "IT", "ES", "DE", "BE", "NL", "IE", "PT", "PL", "CZ", "AT", "CH", "GR", "TR", "RU", "UA", "RO", "HU",
      "BG", "RS", "HR", "SI", "SK", "EE", "LV", "LT", "IS", "SE", "NO", "DK", "FI", "MT", "LU", "CY", "MD", "AL", "BA", "MK",
      "ME", "BY",
    ],
  },
  {
    slug: "oceanie",
    name: "Océanie",
    codes: ["AU", "NZ", "FJ", "PG", "WS", "TO", "NC", "PF"],
  },
];

const CONTINENT_BY_SLUG = new Map(CONTINENTS.map((c) => [c.slug, c]));

/** Variantes acceptées dans l'URL. */
const CONTINENT_ALIASES: Record<string, string> = {
  "amerique-du-nord": "amerique",
  "amerique-du-sud": "amerique",
  "amerique-latine": "amerique",
  "moyen-orient": "asie",
  "oceanie-pacifique": "oceanie",
  pacifique: "oceanie",
};

export function continentFromSlug(slug: string): Continent | null {
  const key = CONTINENT_ALIASES[slug] ?? slug;
  return CONTINENT_BY_SLUG.get(key) ?? null;
}

export function continentForCode(code: string | null | undefined): Continent | null {
  if (!code) return null;
  const iso = code.toUpperCase();
  return CONTINENTS.find((c) => c.codes.includes(iso)) ?? null;
}

export function continentCodes(continent: Continent): Set<string> {
  return new Set(continent.codes);
}
