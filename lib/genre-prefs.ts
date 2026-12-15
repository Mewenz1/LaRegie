import type { MediaKind } from "./types";

/**
 * Choix des genres notés sur 10, gardés dans un cookie pour les retrouver
 * en changeant de page (et en revenant sur /sans-compte).
 */
export const GENRES_COOKIE = "regie_genres";
export const GENRES_MAX_AGE = 60 * 60 * 24 * 365; // 1 an

export type SavedGenreNotes = Partial<Record<MediaKind, Record<string, number>>>;

export function parseSavedGenreNotes(raw: string | undefined): SavedGenreNotes {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    const out: SavedGenreNotes = {};
    for (const kind of ["film", "tv"] as const) {
      const part = (value as Record<string, unknown>)[kind];
      if (!part || typeof part !== "object") continue;
      const notes: Record<string, number> = {};
      for (const [slug, note] of Object.entries(part as Record<string, unknown>)) {
        if (typeof slug !== "string" || !slug) continue;
        const n = Number(note);
        if (!Number.isFinite(n)) continue;
        const clamped = Math.min(10, Math.max(0, Math.round(n)));
        if (clamped !== 5) notes[slug] = clamped;
      }
      if (Object.keys(notes).length > 0) out[kind] = notes;
    }
    return out;
  } catch {
    return {};
  }
}
