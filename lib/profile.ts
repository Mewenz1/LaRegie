import type { MediaKind } from "./types";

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

/** Au plus 3 favoris, sans doublon. */
export function sanitizeFavourites(value: unknown): FavouriteItem[] {
  if (!Array.isArray(value)) return [];
  const out: FavouriteItem[] = [];
  for (const raw of value) {
    const item = cleanItem(raw);
    if (!item || out.some((o) => o.tmdbId === item.tmdbId)) continue;
    out.push(item);
    if (out.length === 3) break;
  }
  return out;
}

export function parseFavourites(raw: string | null | undefined): FavouriteItem[] {
  if (!raw) return [];
  try {
    return sanitizeFavourites(JSON.parse(raw));
  } catch {
    return [];
  }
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
