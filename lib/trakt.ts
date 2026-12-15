import { unzipSync } from "fflate";
import { normalizeTitle } from "./exclusion";
import type { RawTitle } from "./types";

/**
 * Import de l'export Trakt (Settings → Data → Raw Export → Export now) :
 * un ZIP de fichiers JSON. On lit l'historique des séries vues
 * (watched-shows.json / watched-history-*.json) et les notes sur 10
 * (ratings-shows.json, ratings-episodes.json).
 */

type Json = Record<string, unknown>;

type ShowRef = { title: string; year: number | null; tmdbId: number | null };

function asRecord(v: unknown): Json | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
}

/** Extrait la série d'une entrée Trakt ({ show: {...} }). */
function showOf(item: Json): ShowRef | null {
  const show = asRecord(item.show);
  if (!show) return null;
  const title = typeof show.title === "string" ? show.title.trim() : "";
  if (!title) return null;
  const yearRaw = Number(show.year);
  const ids = asRecord(show.ids);
  const tmdbRaw = Number(ids?.tmdb);
  return {
    title,
    year: Number.isFinite(yearRaw) && yearRaw > 1870 ? yearRaw : null,
    tmdbId: Number.isInteger(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : null,
  };
}

function ratingOf(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(10, Math.max(1, n));
}

function dateOf(...values: unknown[]): string | null {
  for (const v of values) if (typeof v === "string" && v) return v;
  return null;
}

type Bucket = {
  title: string;
  year: number | null;
  rating: number | null;
  watchedAt: string | null;
  tmdbId: number | null;
};

class ShowCollector {
  private map = new Map<string, Bucket>();

  add(show: ShowRef, rating: number | null, watchedAt: string | null) {
    const key = `${normalizeTitle(show.title)}|${show.year ?? ""}`;
    const prev = this.map.get(key);
    if (!prev) {
      this.map.set(key, { title: show.title, year: show.year, rating, watchedAt, tmdbId: show.tmdbId });
      return;
    }
    if (rating != null && (prev.rating ?? 0) < rating) prev.rating = rating;
    if (watchedAt && (!prev.watchedAt || watchedAt > prev.watchedAt)) prev.watchedAt = watchedAt;
    if (!prev.tmdbId && show.tmdbId) prev.tmdbId = show.tmdbId;
    if (prev.year == null && show.year != null) prev.year = show.year;
  }

  titles(): RawTitle[] {
    return [...this.map.values()].map((b) => ({
      title: b.title,
      year: b.year,
      rating: b.rating,
      watchedAt: b.watchedAt,
      sourceId: b.tmdbId != null ? String(b.tmdbId) : null,
    }));
  }
}

type EntryKind = "watched" | "ratings-show" | "ratings-episode";

function ingestArray(arr: unknown[], collector: ShowCollector, kind: EntryKind) {
  for (const raw of arr) {
    const item = asRecord(raw);
    if (!item) continue;
    const show = showOf(item);
    if (!show) continue;
    if (kind === "watched") {
      collector.add(show, null, dateOf(item.last_watched_at, item.watched_at, item.last_updated_at));
    } else {
      collector.add(show, ratingOf(item.rating), dateOf(item.rated_at, item.watched_at));
    }
  }
}

export type TraktImport = {
  titles: RawTitle[];
  /** true si l'historique complet des séries vues est présent. */
  complete: boolean;
  files: string[];
};

export function parseTraktFile(fileName: string, bytes: Uint8Array): TraktImport {
  const lower = fileName.toLowerCase();
  const collector = new ShowCollector();
  const found: string[] = [];
  let watchedFile = false;

  const decoder = new TextDecoder("utf-8");

  function parseJson(text: string): unknown {
    try {
      return JSON.parse(text.replace(/^\ufeff/, ""));
    } catch {
      return null;
    }
  }

  if (lower.endsWith(".zip")) {
    let unzipped: Record<string, Uint8Array>;
    try {
      unzipped = unzipSync(bytes);
    } catch {
      throw new Error(
        "Ce fichier ZIP Trakt ne peut pas être lu. Télécharge à nouveau le ZIP depuis l'e-mail de Trakt, puis réessaie.",
      );
    }
    for (const [name, content] of Object.entries(unzipped)) {
      const base = name.split("/").pop()?.toLowerCase() ?? "";
      if (!base.endsWith(".json")) continue;
      if (/^(watched-|ratings-)/.test(base)) found.push(base);
      if (/^watched-(shows|history)(-\d+)?\.json$/.test(base)) {
        const data = parseJson(decoder.decode(content));
        if (Array.isArray(data)) {
          watchedFile = true;
          ingestArray(data, collector, "watched");
        }
      } else if (/^ratings-shows(-\d+)?\.json$/.test(base)) {
        const data = parseJson(decoder.decode(content));
        if (Array.isArray(data)) ingestArray(data, collector, "ratings-show");
      } else if (/^ratings-episodes(-\d+)?\.json$/.test(base)) {
        const data = parseJson(decoder.decode(content));
        if (Array.isArray(data)) ingestArray(data, collector, "ratings-episode");
      }
    }
    return { titles: collector.titles(), complete: watchedFile, files: found };
  }

  // Fichier JSON seul (utile pour les petits exports ou un fichier isolé).
  const base = lower.split(/[\\/]/).pop() ?? "trakt.json";
  const data = parseJson(decoder.decode(bytes));
  if (!Array.isArray(data)) {
    throw new Error(
      "Ce fichier JSON Trakt ne peut pas être lu. Utilise le ZIP de l'export Trakt (Settings → Data → Raw Export).",
    );
  }
  if (/ratings/i.test(base)) {
    ingestArray(data, collector, /episodes/i.test(base) ? "ratings-episode" : "ratings-show");
  } else {
    watchedFile = true;
    ingestArray(data, collector, "watched");
    ingestArray(data, collector, "ratings-show");
  }
  return { titles: collector.titles(), complete: watchedFile, files: [base] };
}
