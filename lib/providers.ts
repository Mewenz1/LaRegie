import type { Provider } from "./types";

/**
 * Plateformes disponibles en France.
 * La liste réelle vient de TMDB (watch/providers/movie?watch_region=FR),
 * cette liste sert de repli (sans clé TMDB) et de libellés connus.
 */
export const FR_PLATFORMS: { code: string; name: string; id?: number }[] = [
  { code: "netflix", name: "Netflix", id: 8 },
  { code: "prime", name: "Prime Video", id: 119 },
  { code: "disney", name: "Disney+", id: 337 },
  { code: "max", name: "Max", id: 1899 },
  { code: "canal", name: "Canal+", id: 381 },
  { code: "appletv", name: "Apple TV+", id: 350 },
  { code: "paramount", name: "Paramount+", id: 531 },
  { code: "arte", name: "Arte", id: 234 },
  { code: "francetv", name: "France.tv", id: 236 },
  { code: "mubi", name: "MUBI", id: 11 },
  { code: "ocs", name: "OCS", id: 56 },
  { code: "universal", name: "Universal+", id: 415 },
  { code: "filmo", name: "Filmo TV", id: 196 },
  { code: "tvnz", name: "TVNZ", id: 82 },
];

const LABELS = new Map(FR_PLATFORMS.map((p) => [p.code, p.name]));

export function platformLabel(code: string, fallback?: string): string {
  return LABELS.get(code) ?? fallback ?? code;
}

export function platformCodeFromTmdb(name: string, tmdbId: number): string {
  const known = FR_PLATFORMS.find((p) => p.id === tmdbId || p.name.toLowerCase() === name.toLowerCase());
  if (known) return known.code;
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
}

/**
 * Ramène les variantes TMDB (« Paramount+ Amazon Channel », « SFR Play »…)
 * vers les plateformes connues. Renvoie null pour les chaînes secondaires.
 */
export function knownProviderCode(name: string, tmdbId: number): string | null {
  const rules: [RegExp, string][] = [
    [/netflix/i, "netflix"],
    [/prime video|amazon prime/i, "prime"],
    [/disney/i, "disney"],
    [/paramount/i, "paramount"],
    [/canal\s*\+?/i, "canal"],
    [/apple tv/i, "appletv"],
    [/\bmubi\b/i, "mubi"],
    [/\barte\b/i, "arte"],
    [/france\.?\s*tv/i, "francetv"],
    [/\bocs\b/i, "ocs"],
    [/universal/i, "universal"],
    [/filmo/i, "filmo"],
    [/\bmax\b|hbo/i, "max"],
  ];
  for (const [pattern, code] of rules) if (pattern.test(name)) return code;
  const direct = platformCodeFromTmdb(name, tmdbId);
  return FR_PLATFORMS.some((p) => p.code === direct) ? direct : null;
}

export type RawProviders = {
  results?: Record<
    string,
    {
      link?: string;
      flatrate?: { provider_id: number; provider_name: string; logo_path: string | null }[];
      free?: { provider_id: number; provider_name: string; logo_path: string | null }[];
      ads?: { provider_id: number; provider_name: string; logo_path: string | null }[];
    }
  >;
};

/** Garde la région FR et uniquement flatrate / free / ads. */
export function parseFrProviders(raw: RawProviders | null | undefined): Provider[] {
  const fr = raw?.results?.FR;
  if (!fr) return [];
  const out: Provider[] = [];
  for (const type of ["flatrate", "free", "ads"] as const) {
    for (const p of fr[type] ?? []) {
      const code = knownProviderCode(p.provider_name, p.provider_id);
      if (!code || out.some((o) => o.code === code)) continue;
      out.push({
        code,
        name: platformLabel(code, p.provider_name),
        type,
        logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null,
      });
    }
  }
  return out;
}

export function providerLabelForType(type: Provider["type"]): string {
  if (type === "flatrate") return "Abonnement";
  if (type === "free") return "Gratuit";
  return "Avec pub";
}

/** Lien TMDB de la fiche « où regarder » en France. */
export function frWatchLink(raw: RawProviders | null | undefined): string | null {
  return raw?.results?.FR?.link ?? null;
}
