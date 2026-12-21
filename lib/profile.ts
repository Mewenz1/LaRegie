import type { MediaKind } from "./types";

/**
 * Retire des avertissements importés l'ancienne phrase « N titres non reconnus
 * par TMDB. », pour ne plus l'afficher sur les pages du site.
 */
export function cleanImportWarning(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/\b\d+\s+titres?\s+non\s+reconnu(?:s)?\s+par\s+TMDB\.?\s*/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || null;
}

export type FavouriteItem = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
};

function cleanItem(raw: unknown): FavouriteItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const tmdbId = Number(item.tmdbId);
  const title = typeof item.title === "string" ? item.title.trim() : "";
  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !title) return null;
  const yearRaw = Number(item.year);
  const year = Number.isFinite(yearRaw) && yearRaw > 0 ? Math.trunc(yearRaw) : null;
  const poster = typeof item.poster === "string" && item.poster.trim() ? item.poster.trim() : null;
  return { tmdbId, title: title.slice(0, 200), year, poster };
}

function sanitizeItems(value: unknown, max: number): FavouriteItem[] {
  if (!Array.isArray(value)) return [];
  const out: FavouriteItem[] = [];
  for (const raw of value) {
    const item = cleanItem(raw);
    if (!item || out.some((o) => o.tmdbId === item.tmdbId)) continue;
    out.push(item);
    if (out.length === max) break;
  }
  return out;
}

/** Au plus 3 favoris, sans doublon. */
export function sanitizeFavourites(value: unknown): FavouriteItem[] {
  return sanitizeItems(value, 3);
}

/** Au plus 10 titres dans la liste de recommandations du profil. */
export function sanitizeList(value: unknown): FavouriteItem[] {
  return sanitizeItems(value, 10);
}

function parseItems(raw: string | null | undefined, sanitize: (value: unknown) => FavouriteItem[]): FavouriteItem[] {
  if (!raw) return [];
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function parseFavourites(raw: string | null | undefined): FavouriteItem[] {
  return parseItems(raw, sanitizeFavourites);
}

export function parseList(raw: string | null | undefined): FavouriteItem[] {
  return parseItems(raw, sanitizeList);
}

/** Nom lisible d'un profil : jamais l'identifiant technique @g_… ou @u_…. */
export function profileDisplayName(profile: {
  displayName: string | null;
  username: string;
  source: string;
  kind?: MediaKind;
}): string {
  const name = profile.displayName?.trim();
  if (name) return name;
  if (profile.source === "notes") return "Mes notes";
  if (/^[gu]_/.test(profile.username)) {
    return profile.kind === "tv" ? "Mes séries" : profile.kind === "film" ? "Mes films" : "Mes notes";
  }
  return `@${profile.username}`;
}

/**
 * Nom du profil affiché à l'écran. Pour le profil « notes », on montre le pseudo
 * du compte connecté (ou « Anonyme » sans compte), jamais « Mes notes ».
 */
export function profileOwnerName(
  profile: { displayName: string | null; username: string; source: string },
  kind: MediaKind | undefined,
  accountName: string | null | undefined,
): string {
  if (profile.source === "notes") return accountName?.trim() || "Anonyme";
  return profileDisplayName({ ...profile, kind });
}
