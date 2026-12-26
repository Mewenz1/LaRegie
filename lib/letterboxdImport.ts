import { unzipSync } from "fflate";
import { parseCsvRows } from "./csv";
import { normalizeTitle } from "./exclusion";
import type { RawTitle } from "./types";

/**
 * Import de l'export Letterboxd (CSV ou ZIP) :
 * watched.csv = tout l'historique, ratings.csv + reviews.csv + diary.csv = notes.
 * watchlist.csv n'est PAS un film vu : on l'ignore.
 * profile.csv donne le nom du compte (colonne « Username »).
 */

const WATCHED_FILES = new Set(["watched.csv", "diary.csv"]);
const NOTE_FILES = new Set(["ratings.csv", "reviews.csv", "diary.csv"]);
const PROFILE_FILE = "profile.csv";

function column(header: string[], keys: string[]): number {
  const normalized = header.map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ""));
  for (const key of keys) {
    const idx = normalized.indexOf(key);
    if (idx >= 0) return idx;
  }
  return -1;
}

function rowsOf(text: string) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return null;
  const header = rows[0];
  const nameIdx = column(header, ["name", "title"]);
  if (nameIdx < 0) return null;
  return {
    rows: rows.slice(1),
    nameIdx,
    yearIdx: column(header, ["year"]),
    ratingIdx: column(header, ["rating"]),
    watchedIdx: column(header, ["watched date", "watched"]),
  };
}

/** Nom du compte Letterboxd lu dans profile.csv (une seule ligne de données). */
function profileUsername(text: string): string | null {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return null;
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ""));
  const idx = header.indexOf("username");
  if (idx < 0) return null;
  const value = (rows[1][idx] ?? "").trim().replace(/^@/, "");
  return value || null;
}

function toRating(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value.replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  // Letterboxd note sur 5 (demi-étoiles) : on ramène sur 10.
  return n <= 5 ? n * 2 : n;
}

export type LetterboxdImport = {
  titles: RawTitle[];
  /** true si watched.csv (le fichier qui contient tout) a été lu. */
  complete: boolean;
  /** Nom du compte Letterboxd, si profile.csv est dans le ZIP. */
  username: string | null;
  /** Noms des CSV trouvés dans le fichier, pour un message d'erreur utile. */
  files: string[];
};

export function parseLetterboxdFile(fileName: string, bytes: Uint8Array): LetterboxdImport {
  const files = new Map<string, string>();
  const found: string[] = [];
  const likedKeys = new Set<string>();
  let username: string | null = null;
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".zip")) {
    let unzipped: Record<string, Uint8Array>;
    try {
      unzipped = unzipSync(bytes);
    } catch {
      throw new Error(
        "Ce fichier ZIP ne peut pas être lu. Réexporte-le depuis Letterboxd (Settings, Import & Export), puis réessaie avec le ZIP d'origine.",
      );
    }
    for (const [name, content] of Object.entries(unzipped)) {
      const base = name.split("/").pop()?.toLowerCase() ?? "";
      if (!base.endsWith(".csv")) continue;
      found.push(base);
      if (base === PROFILE_FILE) {
        username = profileUsername(new TextDecoder("utf-8").decode(content));
        continue;
      }
      // Coups de cœur Letterboxd : likes/films.csv.
      if (base === "films.csv" && /(^|\/)likes\//i.test(name)) {
        const likes = rowsOf(new TextDecoder("utf-8").decode(content));
        if (likes) {
          for (const row of likes.rows) {
            const title = (row[likes.nameIdx] ?? "").trim();
            if (!title) continue;
            const year = likes.yearIdx >= 0 ? Number((row[likes.yearIdx] ?? "").slice(0, 4)) : NaN;
            likedKeys.add(`${normalizeTitle(title)}|${Number.isFinite(year) ? year : ""}`);
          }
        }
        continue;
      }
      if (!WATCHED_FILES.has(base) && !NOTE_FILES.has(base)) continue;
      files.set(base, new TextDecoder("utf-8").decode(content));
    }
  } else {
    const base = lower.split(/[\\/]/).pop() ?? "import.csv";
    const name = base.endsWith(".csv") ? base : "watched.csv";
    found.push(name);
    files.set(name, new TextDecoder("utf-8").decode(bytes));
  }

  const byKey = new Map<string, RawTitle>();
  let complete = false;

  for (const [name, text] of files) {
    const parsed = rowsOf(text);
    if (!parsed) continue;
    const isWatched = WATCHED_FILES.has(name);
    if (name === "watched.csv" && parsed.nameIdx >= 0) complete = true;
    for (const row of parsed.rows) {
      const title = (row[parsed.nameIdx] ?? "").trim();
      if (!title) continue;
      const year = parsed.yearIdx >= 0 ? Number((row[parsed.yearIdx] ?? "").slice(0, 4)) : NaN;
      const rating = NOTE_FILES.has(name) && parsed.ratingIdx >= 0 ? toRating(row[parsed.ratingIdx]) : null;
      const rawDate = parsed.watchedIdx >= 0 ? (row[parsed.watchedIdx] ?? "").trim() : "";
      const watchedAt = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : null;
      const key = `${normalizeTitle(title)}|${Number.isFinite(year) ? year : ""}`;
      const prev = byKey.get(key);
      if (prev) {
        if (rating != null && (prev.rating ?? 0) < rating) prev.rating = rating;
        if (watchedAt && (!prev.watchedAt || watchedAt > prev.watchedAt)) prev.watchedAt = watchedAt;
        continue;
      }
      byKey.set(key, {
        title,
        year: Number.isFinite(year) ? year : null,
        rating,
        watchedAt,
        sourceId: key,
      });
      // Un fichier unique sans colonne de note est traité comme un historique complet.
      if (!lower.endsWith(".zip") && !isWatched && parsed.ratingIdx < 0) complete = true;
    }
  }

  if (lower.endsWith(".zip") && !files.has("watched.csv")) complete = false;
  for (const [key, t] of byKey) {
    if (likedKeys.has(key)) t.favorite = true;
  }

  return { titles: [...byKey.values()], complete, username, files: found };
}
