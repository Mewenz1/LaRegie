import { politeFetchJson } from "./fetchPage";
import type { RawTitle, ScrapedProfile } from "./types";
import { FetchError } from "./fetchPage";

/**
 * Collecteur Serializd — API JSON non officielle, profil public, sans authentification.
 * L'API vit sur serializd.onrender.com : serializd.com est protégé par un challenge
 * Cloudflare qui refuse les clients non-navigateur. L'en-tête x-requested-with est
 * exigé par l'API. Isolé ici : cette API peut casser à tout moment.
 */

const BASE = "https://serializd.onrender.com/api";
const MAX_PAGES = 100;
/** L'API JSON accepte un rythme plus rapide que le HTML de Letterboxd. */
const GAP_MS = 300;
const HEADERS = {
  "x-requested-with": "serializd_vercel",
  Accept: "application/json, text/plain, */*",
  Referer: "https://www.serializd.com/",
};

type Json = unknown;
type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Les réponses de l'API sont soit un tableau, soit { items: [...] }. */
function itemsOf(json: Json): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (isObj(json) && Array.isArray(json.items)) return json.items;
  return null;
}

function walk(node: Json, visit: (obj: Obj) => void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  const obj = node as Obj;
  visit(obj);
  for (const value of Object.values(obj)) walk(value, visit);
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function yearOf(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const year = Number(v.slice(0, 4));
  return Number.isFinite(year) && year > 1900 ? year : null;
}

function tmdbImage(path: unknown): string | null {
  return typeof path === "string" && path ? `https://image.tmdb.org/t/p/w500${path}` : null;
}

function posterFromSeasons(seasons: unknown): string | null {
  if (!Array.isArray(seasons)) return null;
  for (const season of seasons) {
    if (!isObj(season)) continue;
    const poster = tmdbImage(season.posterPath);
    if (poster) return poster;
  }
  return null;
}

function showOf(obj: Obj): Obj | null {
  for (const key of ["show", "tvShow", "series", "showInfo"]) {
    const v = obj[key];
    if (isObj(v)) return v;
  }
  return null;
}

/** Lit une série, en forme plate (API actuelle) ou imbriquée (ancienne forme). */
function readShow(obj: Obj): { id: number; name: string; year: number | null; poster: string | null } | null {
  const flatId = asNumber(obj.showId);
  const flatName = typeof obj.showName === "string" ? obj.showName : null;
  if (flatId != null && flatName) {
    return {
      id: flatId,
      name: flatName,
      year: yearOf(obj.showPremiereDate) ?? yearOf(obj.premiereDate),
      poster: posterFromSeasons(obj.showSeasons),
    };
  }

  const show = showOf(obj);
  if (!show) return null;
  const name = typeof show.name === "string" ? show.name : typeof show.title === "string" ? show.title : null;
  if (!name) return null;
  const id = asNumber(show.id) ?? asNumber(obj.showId) ?? name.length;
  return {
    id,
    name,
    year: yearOf(show.firstAirDate) ?? yearOf(show.first_air_date) ?? yearOf(show.premiereDate),
    poster: tmdbImage(show.posterPath) ?? tmdbImage(show.poster_path),
  };
}

/** Normalise la réponse reviews (notes de séries incluses). Exporté pour tests. */
export function parseSerializdReviews(json: Json): Map<number, RawTitle> {
  const out = new Map<number, RawTitle>();
  const visit = (obj: Obj) => {
    const show = readShow(obj);
    if (!show) return;
    const rating = asNumber(obj.rating) ?? asNumber(obj.score) ?? asNumber(obj.reviewRating);
    if (rating == null) return;
    const prev = out.get(show.id);
    // Serializd note les séries sur 10.
    if (!prev || (prev.rating ?? 0) < rating) {
      out.set(show.id, { title: show.name, year: show.year, rating, sourceId: String(show.id), poster: show.poster });
    }
  };

  const items = itemsOf(json);
  if (items) {
    for (const item of items) if (isObj(item)) visit(item);
    return out;
  }
  walk(json, visit);
  return out;
}

export function parseSerializdWatched(json: Json): Map<number, RawTitle> {
  const out = new Map<number, RawTitle>();
  const visit = (obj: Obj) => {
    const show = readShow(obj);
    if (!show || out.has(show.id)) return;
    out.set(show.id, { title: show.name, year: show.year, rating: null, sourceId: String(show.id), poster: show.poster });
  };

  const items = itemsOf(json);
  if (items) {
    for (const item of items) if (isObj(item)) visit(item);
    return out;
  }
  walk(json, visit);
  return out;
}

export async function fetchSerializdProfile(username: string): Promise<ScrapedProfile> {
  const user = username.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_\-.]{1,40}$/.test(user)) {
    throw new FetchError("notfound", "Nom d'utilisateur Serializd invalide.");
  }

  const info = await politeFetchJson<Obj>(`${BASE}/user/${encodeURIComponent(user)}/information`, {
    headers: HEADERS,
    minGapMs: GAP_MS,
  }).catch((err: unknown) => {
    if (err instanceof FetchError && err.kind === "notfound") {
      throw new FetchError("notfound", "Ce profil Serializd n'existe pas.");
    }
    throw err;
  });

  if (info.isPrivate === true) {
    throw new FetchError("private", "Ce profil Serializd est privé.");
  }

  const displayName = typeof info.username === "string" ? info.username : user;
  const avatar = info.imagePath ?? info.avatarPath ?? null;
  const avatarUrl =
    typeof avatar === "string" && avatar
      ? avatar.startsWith("http")
        ? avatar
        : `https://media.serializd.com/${avatar.replace(/^\//, "")}`
      : null;

  // Notes : pagination par curseur (nextCursor), 24 titres par page.
  const rated = new Map<number, RawTitle>();
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({ sort_by: "date_added_desc", include_ratings: "true" });
    if (cursor) params.set("cursor", cursor);
    const json = await politeFetchJson<Json>(`${BASE}/user/${encodeURIComponent(user)}/reviewspage_v3?${params}`, {
      headers: HEADERS,
      minGapMs: GAP_MS,
    }).catch(() => null);
    if (!json) break;
    const items = itemsOf(json);
    if (!items || items.length === 0) break;
    for (const [id, t] of parseSerializdReviews(json)) {
      const prev = rated.get(id);
      if (!prev || (prev.rating ?? 0) < (t.rating ?? 0)) rated.set(id, t);
    }
    const next = isObj(json) && typeof json.nextCursor === "string" ? json.nextCursor : null;
    if (!next || next === cursor) break;
    cursor = next;
  }

  // Historique complet : pagination par numéro, totalPages fourni.
  const watched = new Map<number, RawTitle>();
  let complete = false;
  let totalPages = 1;
  for (let page = 1; page <= Math.min(MAX_PAGES, totalPages); page++) {
    let json: Json;
    try {
      json = await politeFetchJson<Json>(`${BASE}/user/${encodeURIComponent(user)}/watchedpage_v2/${page}?sort_by=date_added_desc`, {
        headers: HEADERS,
        minGapMs: GAP_MS,
      });
    } catch {
      // Une page qui manque rend l'historique partiel : on ne suggère rien.
      break;
    }
    const items = itemsOf(json);
    if (!items || items.length === 0) {
      complete = true;
      break;
    }
    for (const [id, t] of parseSerializdWatched(json)) watched.set(id, t);
    const pages = isObj(json) ? asNumber(json.totalPages) : null;
    if (pages != null && pages > 0) totalPages = pages;
    if (page >= totalPages) {
      complete = true;
      break;
    }
  }

  const merged = new Map(watched);
  for (const [id, t] of rated) merged.set(id, { ...merged.get(id), ...t, title: t.title, rating: t.rating });

  if (merged.size === 0 && rated.size === 0) {
    throw new FetchError("changed", "Serializd n'a renvoyé aucun titre. L'API a peut-être changé, réessaie plus tard.");
  }

  return {
    displayName,
    avatarUrl,
    bio: typeof info.bio === "string" ? info.bio : null,
    filmsCount: asNumber(info.showWatchedCount) ?? (merged.size || null),
    titles: [...merged.values()],
    historyComplete: complete,
  };
}
