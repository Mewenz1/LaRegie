import { unzipSync } from "fflate";
import { parseCsvRows } from "./csv";
import type { RawTitle } from "./types";

/**
 * Import TV Time : export CSV ou ZIP (l'export contient plusieurs CSV).
 * Le format exact varie selon les exports : on détecte les colonnes par nom
 * (series_name, show_name, tv_show_name, name…) et on agrège les épisodes
 * d'une même série en un seul titre.
 */

const NAME_KEYS = ["series_name", "show_name", "tv_show_name", "series", "show", "name", "title"];
const RATING_KEYS = ["rating", "vote", "rate", "note"];
const YEAR_KEYS = ["year", "release_year", "first_air_year"];

function findColumn(header: string[], keys: string[]): number {
  const normalized = header.map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ""));
  for (const key of keys) {
    const idx = normalized.indexOf(key);
    if (idx >= 0) return idx;
  }
  for (const key of keys) {
    const idx = normalized.findIndex((h) => h.includes(key));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseTvTimeCsv(text: string): RawTitle[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const header = rows[0];
  const nameIdx = findColumn(header, NAME_KEYS);
  if (nameIdx < 0) return [];
  const ratingIdx = findColumn(header, RATING_KEYS);
  const yearIdx = findColumn(header, YEAR_KEYS);

  const byName = new Map<string, RawTitle>();
  for (const row of rows.slice(1)) {
    const rawName = (row[nameIdx] ?? "").trim();
    if (!rawName) continue;
    // Ignore les exports d'épisodes sans nom de série exploitable.
    const key = rawName.toLowerCase();
    let rating = ratingIdx >= 0 ? Number((row[ratingIdx] ?? "").replace(",", ".")) : NaN;
    if (!Number.isFinite(rating) || rating <= 0) rating = NaN;
    // TV Time note sur 5 (parfois sur 10) : on ramène sur 10.
    const onTen = Number.isFinite(rating) ? (rating <= 5 ? rating * 2 : rating) : null;
    const year = yearIdx >= 0 ? Number((row[yearIdx] ?? "").slice(0, 4)) : NaN;
    const prev = byName.get(key);
    byName.set(key, {
      title: prev?.title ?? rawName,
      year: Number.isFinite(year) ? year : (prev?.year ?? null),
      rating: Math.max(prev?.rating ?? 0, onTen ?? 0) || null,
      sourceId: key,
    });
  }
  return [...byName.values()];
}

/** Accepte un .csv direct ou un .zip (on prend tous les CSV du ZIP). */
export function parseTvTimeFile(fileName: string, bytes: Uint8Array): RawTitle[] {
  if (fileName.toLowerCase().endsWith(".zip")) {
    const files = unzipSync(bytes);
    const titles = new Map<string, RawTitle>();
    for (const [name, content] of Object.entries(files)) {
      if (!name.toLowerCase().endsWith(".csv")) continue;
      const text = new TextDecoder("utf-8").decode(content);
      for (const t of parseTvTimeCsv(text)) {
        const key = (t.sourceId ?? t.title).toLowerCase();
        const prev = titles.get(key);
        titles.set(key, {
          title: prev?.title ?? t.title,
          year: prev?.year ?? t.year,
          rating: Math.max(prev?.rating ?? 0, t.rating ?? 0) || null,
          sourceId: t.sourceId,
        });
      }
    }
    return [...titles.values()];
  }
  return parseTvTimeCsv(new TextDecoder("utf-8").decode(bytes));
}
