import { unzipSync } from "fflate";
import { parseCsvRows } from "./csv";
import { normalizeTitle } from "./exclusion";
import { watchDateKey } from "./agenda";
import type { RawTitle } from "./types";

/**
 * Import de l'export Letterboxd (CSV ou ZIP) :
 * watched.csv = tout l'historique, ratings.csv + reviews.csv + diary.csv = notes.
 * diary.csv donne aussi les jours de séance (agenda).
 * watchlist.csv n'est PAS un film vu : il remplit la watchlist.
 * profile.csv donne le nom du compte (colonne « Username »).
 */

const WATCHED_FILES = new Set(["watched.csv", "diary.csv"]);
const NOTE_FILES = new Set(["ratings.csv", "reviews.csv", "diary.csv"]);
const WATCHLIST_FILE = "watchlist.csv";
const PROFILE_FILE = "profile.csv";

function column(header: string[], keys: string[]): number {
  const normalized = header.map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ""));
  for (const key of keys) {
    const idx = normalized.indexOf(key);
    if (idx >= 0) return idx;
  }
  return -1;
}

function rowsOf(text: string, watchedKeys: string[] = ["watched date", "watched"]) {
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
    watchedIdx: column(header, watchedKeys),
  };
}

/** Une séance datée du diary Letterboxd (diary.csv), avec sa note sur 10 si présente. */
export type DiaryCsvEntry = { title: string; year: number | null; date: string; rating: number | null };

function parseWatchlistRows(text: string): RawTitle[] {
  const parsed = rowsOf(text);
  const items: RawTitle[] = [];
  if (!parsed) return items;
  const keys = new Set<string>();
  for (const row of parsed.rows) {
    const title = (row[parsed.nameIdx] ?? "").trim();
    if (!title) continue;
    const year = parsed.yearIdx >= 0 ? Number((row[parsed.yearIdx] ?? "").slice(0, 4)) : NaN;
    const y = Number.isFinite(year) ? year : null;
    const key = `${normalizeTitle(title)}|${y ?? ""}`;
    if (keys.has(key)) continue;
    keys.add(key);
    items.push({ title, year: y, rating: null, watchedAt: null, sourceId: key });
  }
  return items;
}

/** Lit les lignes de diary.csv : titre, année et jour de visionnage « AAAA-MM-JJ ». */
export function parseDiaryCsv(text: string): DiaryCsvEntry[] {
  const parsed = rowsOf(text, ["watched date", "watched", "date"]);
  if (!parsed) return [];
  const entries: DiaryCsvEntry[] = [];
  for (const row of parsed.rows) {
    const title = (row[parsed.nameIdx] ?? "").trim();
    if (!title) continue;
    const year = parsed.yearIdx >= 0 ? Number((row[parsed.yearIdx] ?? "").slice(0, 4)) : NaN;
    const rawDate = parsed.watchedIdx >= 0 ? (row[parsed.watchedIdx] ?? "").trim() : "";
    const date = watchDateKey(rawDate);
    if (!date) continue;
    const rating = parsed.ratingIdx >= 0 ? toRating(row[parsed.ratingIdx]) : null;
    entries.push({ title, year: Number.isFinite(year) ? year : null, date, rating });
  }
  return entries;
}

/** Lit diary.csv depuis un CSV seul ou depuis un ZIP Letterboxd. */
export function parseDiaryFile(fileName: string, bytes: Uint8Array): DiaryCsvEntry[] {
  const lower = fileName.toLowerCase();
  if (!lower.endsWith(".zip")) return parseDiaryCsv(new TextDecoder("utf-8").decode(bytes));
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch {
    throw new Error("Ce fichier ZIP ne peut pas être lu. Réexporte-le depuis Letterboxd (Settings, Import & Export), puis réessaie.");
  }
  for (const [name, content] of Object.entries(unzipped)) {
    const base = name.split("/").pop()?.toLowerCase() ?? "";
    if (base === "diary.csv") return parseDiaryCsv(new TextDecoder("utf-8").decode(content));
  }
  return [];
}

/** Retrouve l'identifiant TMDB d'un titre du diary absent de l'historique (null si inconnu). */
export type DiaryResolver = (title: string, year: number | null) => Promise<number | null>;

export type DiaryImportPlan = {
  /** Films déjà dans l'historique, sans date : à dater. */
  updates: { tmdbId: number; date: string }[];
  /** Films absents de l'historique : à ajouter aux films vus, datés du jour de la séance. */
  additions: { tmdbId: number; date: string }[];
  /** Séances ignorées parce que le jour a déjà une activité dans l'agenda. */
  skippedDays: number;
  /** Séances ignorées parce que le film a déjà une date. */
  skippedDated: number;
  /** Notes du diary, une par film (la séance la plus récente donne la note). */
  ratings: { tmdbId: number; rating: number }[];
  /** Séances dont le film n'a pas été reconnu. */
  unknown: number;
  /** Nombre de séances lues dans le fichier. */
  total: number;
};

/**
 * Prépare l'ajout de diary.csv à l'agenda des films :
 * - un jour qui a déjà un film dans l'agenda est ignoré (rien n'est ajouté) ;
 * - un film déjà vu sans date reçoit le jour de sa séance ;
 * - un film absent de l'historique est retrouvé par `resolve` puis ajouté à la
 *   liste des films à créer, daté du jour de la séance ;
 * - un film déjà daté garde sa date.
 * Pour un même film vu plusieurs fois, la séance la plus récente est gardée.
 */
export async function planDiaryImport<
  T extends { tmdbId: number; title: string; year: number | null; watchedAt?: string | null },
>(entries: T[], diary: DiaryCsvEntry[], resolve: DiaryResolver): Promise<DiaryImportPlan> {
  const occupied = new Set<string>();
  const byId = new Map<number, T>();
  const byTitle = new Map<string, T>();
  for (const e of entries) {
    byId.set(e.tmdbId, e);
    byTitle.set(`${normalizeTitle(e.title)}|${e.year ?? ""}`, e);
    const day = watchDateKey(e.watchedAt);
    if (day) occupied.add(day);
  }
  const findKnown = (title: string, year: number | null): T | null => {
    const key = normalizeTitle(title);
    if (!key) return null;
    for (const delta of [0, -1, 1]) {
      if (year == null && delta !== 0) continue;
      const found = byTitle.get(`${key}|${year == null ? "" : year + delta}`);
      if (found) return found;
    }
    return null;
  };
  const keyOf = (title: string, year: number | null) => `${normalizeTitle(title)}|${year ?? ""}`;

  const ordered = [...diary].sort((a, b) => b.date.localeCompare(a.date));
  const updates = new Map<number, string>();
  const additions = new Map<number, string>();
  const ratings = new Map<number, number>();
  const noteRating = (tmdbId: number, rating: number | null) => {
    if (rating != null && !ratings.has(tmdbId)) ratings.set(tmdbId, rating);
  };
  const handled = new Set<number>();
  const pending: { title: string; year: number | null; day: string; rating: number | null }[] = [];
  let skippedDays = 0;
  let skippedDated = 0;
  let unknown = 0;

  // Première passe, sans recherche : jours déjà remplis et films déjà connus.
  for (const row of ordered) {
    const day = watchDateKey(row.date);
    if (!day) continue;
    const known = findKnown(row.title, row.year);
    if (known) noteRating(known.tmdbId, row.rating);
    if (occupied.has(day)) {
      skippedDays += 1;
      continue;
    }
    if (!known) {
      pending.push({ title: row.title, year: row.year, day, rating: row.rating });
      continue;
    }
    if (watchDateKey(known.watchedAt) || handled.has(known.tmdbId)) {
      skippedDated += 1;
      continue;
    }
    handled.add(known.tmdbId);
    updates.set(known.tmdbId, day);
  }

  // Titres anglais du diary absents de l'historique (souvent en français) :
  // on les retrouve une seule fois chacun, avec un peu de parallélisme.
  const cache = new Map<string, number | null>();
  const uniquePending = new Map<string, { title: string; year: number | null }>();
  for (const p of pending) {
    const key = keyOf(p.title, p.year);
    if (!uniquePending.has(key)) uniquePending.set(key, { title: p.title, year: p.year });
  }
  const lookup = [...uniquePending.entries()];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(8, lookup.length) }, async () => {
    while (cursor < lookup.length) {
      const [key, raw] = lookup[cursor++];
      cache.set(key, await resolve(raw.title, raw.year).catch(() => null));
    }
  });
  await Promise.all(workers);

  for (const row of pending) {
    const tmdbId = cache.get(keyOf(row.title, row.year)) ?? null;
    if (tmdbId == null) {
      unknown += 1;
      continue;
    }
    noteRating(tmdbId, row.rating);
    const known = byId.get(tmdbId);
    if (known) {
      if (watchDateKey(known.watchedAt) || handled.has(tmdbId)) {
        skippedDated += 1;
        continue;
      }
      handled.add(tmdbId);
      updates.set(tmdbId, row.day);
      continue;
    }
    if (handled.has(tmdbId)) {
      skippedDated += 1;
      continue;
    }
    handled.add(tmdbId);
    additions.set(tmdbId, row.day);
  }

  const toList = (map: Map<number, string>) =>
    [...map.entries()].map(([tmdbId, date]) => ({ tmdbId, date })).sort((a, b) => a.tmdbId - b.tmdbId);
  return {
    updates: toList(updates),
    additions: toList(additions),
    ratings: [...ratings.entries()]
      .map(([tmdbId, rating]) => ({ tmdbId, rating }))
      .sort((a, b) => a.tmdbId - b.tmdbId),
    skippedDays,
    skippedDated,
    unknown,
    total: diary.length,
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
  /** Films de watchlist.csv : à ajouter à la watchlist, pas à l'historique. */
  watchlist: RawTitle[];
  /** Séances datées de diary.csv, pour l'agenda. */
  diary: DiaryCsvEntry[];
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
  const watchlist: RawTitle[] = [];
  const diary: DiaryCsvEntry[] = [];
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
      // Watchlist : films à voir plus tard (pas des films vus).
      if (base === WATCHLIST_FILE) {
        watchlist.push(...parseWatchlistRows(new TextDecoder("utf-8").decode(content)));
        continue;
      }
      if (!WATCHED_FILES.has(base) && !NOTE_FILES.has(base)) continue;
      files.set(base, new TextDecoder("utf-8").decode(content));
    }
  } else {
    const base = lower.split(/[\\/]/).pop() ?? "import.csv";
    const name = base.endsWith(".csv") ? base : "watched.csv";
    found.push(name);
    const text = new TextDecoder("utf-8").decode(bytes);
    // watchlist.csv seul : uniquement la watchlist, pas les films vus.
    if (name === WATCHLIST_FILE) watchlist.push(...parseWatchlistRows(text));
    // Un diary.csv seul remplit aussi l'historique daté (films vus) et l'agenda.
    else files.set(name, text);
  }

  const byKey = new Map<string, RawTitle>();
  let complete = false;

  for (const [name, text] of files) {
    const parsed = rowsOf(text, name === "diary.csv" ? ["watched date", "watched", "date"] : ["watched date", "watched"]);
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
      if (name === "diary.csv" && watchedAt) {
        diary.push({ title, year: Number.isFinite(year) ? year : null, date: watchedAt, rating });
      }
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

  return { titles: [...byKey.values()], watchlist, diary, complete, username, files: found };
}
