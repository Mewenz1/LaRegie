import { politeFetchJson } from "./fetchPage";
import type { RawTitle, ScrapedProfile } from "./types";
import { FetchError } from "./fetchPage";

/**
 * Collecteur Serializd — API JSON non officielle, profil public, sans authentification.
 * Endpoints : /api/user/{user}/information, /watchedpage_v2/{n},
 * /reviewspage_v3/?sort_by=date_added_desc&include_ratings=true
 * Isolé ici : cette API peut casser à tout moment.
 */

const BASE = "https://serializd.com";
const MAX_PAGES = 100;

type Json = unknown;

function walk(node: Json, visit: (obj: Record<string, unknown>) => void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  const obj = node as Record<string, unknown>;
  visit(obj);
  for (const value of Object.values(obj)) walk(value, visit);
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function showOf(obj: Record<string, unknown>): Record<string, unknown> | null {
  for (const key of ["show", "tvShow", "series", "showInfo"]) {
    const v = obj[key];
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  }
  return null;
}

/** Normalise la réponse reviews (notes de séries incluses). Exporté pour tests. */
export function parseSerializdReviews(json: Json): Map<number, RawTitle> {
  const out = new Map<number, RawTitle>();
  walk(json, (obj) => {
    const show = showOf(obj);
    if (!show) return;
    const rating = asNumber(obj.rating) ?? asNumber(obj.score) ?? asNumber(obj.reviewRating);
    if (rating == null) return;
    const name = typeof show.name === "string" ? show.name : typeof show.title === "string" ? show.title : null;
    if (!name) return;
    const id = asNumber(show.id) ?? asNumber(obj.showId) ?? name.length;
    const year = asNumber(String(show.firstAirDate ?? "").slice(0, 4));
    const poster =
      typeof show.posterPath === "string"
        ? `https://image.tmdb.org/t/p/w500${show.posterPath}`
        : typeof show.poster_path === "string"
          ? `https://image.tmdb.org/t/p/w500${show.poster_path}`
          : null;
    const prev = out.get(id);
    // Une note sur 10 ; si Serializd renvoie 5 étoiles, on convertit.
    const onTen = rating <= 5 ? rating * 2 : rating;
    if (!prev || (prev.rating ?? 0) < onTen) {
      out.set(id, { title: name, year: year || null, rating: onTen, sourceId: String(id), poster });
    }
  });
  return out;
}

export function parseSerializdWatched(json: Json): Map<number, RawTitle> {
  const out = new Map<number, RawTitle>();
  walk(json, (obj) => {
    const show = showOf(obj);
    if (!show) return;
    const name = typeof show.name === "string" ? show.name : null;
    if (!name) return;
    const id = asNumber(show.id) ?? name.length;
    if (out.has(id)) return;
    const year = asNumber(String(show.firstAirDate ?? show.first_air_date ?? "").slice(0, 4));
    out.set(id, { title: name, year: year || null, rating: null, sourceId: String(id) });
  });
  return out;
}

export async function fetchSerializdProfile(username: string): Promise<ScrapedProfile> {
  const user = username.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_\-.]{1,40}$/.test(user)) {
    throw new FetchError("notfound", "Nom d'utilisateur Serializd invalide.");
  }

  const info = await politeFetchJson<Record<string, unknown>>(`${BASE}/api/user/${user}/information`).catch((err: unknown) => {
    if (err instanceof FetchError && err.kind === "notfound") {
      throw new FetchError("notfound", "Ce profil Serializd n'existe pas.");
    }
    throw err;
  });

  const displayName = String(info.displayName ?? info.display_name ?? info.username ?? user);
  const avatar = info.avatarPath ?? info.avatar ?? null;
  const avatarUrl =
    typeof avatar === "string" ? (avatar.startsWith("http") ? avatar : `https://media.serializd.com/${avatar.replace(/^\//, "")}`) : null;

  const rated = new Map<number, RawTitle>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const json = await politeFetchJson<Json>(
      `${BASE}/api/user/${user}/reviewspage_v3/?page=${page}&sort_by=date_added_desc&include_ratings=true`,
    ).catch(() => null);
    if (!json) break;
    const before = rated.size;
    for (const [id, t] of parseSerializdReviews(json)) {
      const prev = rated.get(id);
      if (!prev || (prev.rating ?? 0) < (t.rating ?? 0)) rated.set(id, t);
    }
    if (rated.size === before && page > 1) break;
    if (!JSON.stringify(json).includes('"reviews"')) break;
  }

  const watched = new Map<number, RawTitle>();
  let complete = false;
  for (let page = 1; page <= MAX_PAGES; page++) {
    let json: Json;
    try {
      json = await politeFetchJson<Json>(`${BASE}/api/user/${user}/watchedpage_v2/${page}`);
    } catch {
      // Une page qui manque rend l'historique partiel : on ne suggère rien.
      break;
    }
    const before = watched.size;
    for (const [id, t] of parseSerializdWatched(json)) watched.set(id, t);
    if (watched.size === before) {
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
    filmsCount: merged.size || null,
    titles: [...merged.values()],
    historyComplete: complete,
  };
}
