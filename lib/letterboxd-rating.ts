import { cacheGet, cacheSet } from "./cache";
import { FetchError, politeFetchText } from "./fetchPage";

/**
 * Note moyenne Letterboxd d'un film.
 *
 * Letterboxd n'a pas d'API publique : on lit la note dans les données
 * structurées (JSON-LD) de la page du film, une requête à la fois via
 * politeFetchText. Le résultat est gardé 30 jours en base.
 *
 * `letterboxd.com/tmdb/{id}` redirige vers la bonne page, même quand TMDB
 * renvoie un titre français : aucun rapprochement de titre n'est nécessaire.
 */

export type LetterboxdRating = { rating: number; count: number } | null;

const TTL_MS = 1000 * 60 * 60 * 24 * 30;

type Cached = { rating: number | null; count: number };

/** Extrait aggregateRating des blocs JSON-LD de la page. */
export function parseLetterboxdRating(html: string): LetterboxdRating {
  const blocks = html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of blocks) {
    // Letterboxd entoure le JSON de commentaires CDATA : on les retire avant de lire.
    const json = block[1].replace(/\/\*\s*<!\[CDATA\[\s*\*\//gi, "").replace(/\/\*\s*\]\]>\s*\*\//gi, "").trim();
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    const found = findRating(data);
    if (found) return found;
  }
  return null;
}

function findRating(node: unknown): LetterboxdRating {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRating(item);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const obj = node as Record<string, unknown>;

  const aggregate = obj.aggregateRating;
  if (aggregate && typeof aggregate === "object") {
    const raw = aggregate as Record<string, unknown>;
    const value = Number(raw.ratingValue);
    const count = Number(raw.ratingCount);
    const best = Number(raw.bestRating ?? 5) || 5;
    if (Number.isFinite(value) && value > 0 && Number.isFinite(count) && count >= 0) {
      // Ramené sur 5, quelle que soit l'échelle annoncée.
      return { rating: Math.min(5, (value / best) * 5), count };
    }
  }

  for (const value of Object.values(obj)) {
    const found = findRating(value);
    if (found) return found;
  }
  return null;
}

/** Note Letterboxd déjà en cache, sans aucune requête réseau. */
export async function cachedLetterboxdRating(tmdbId: number): Promise<LetterboxdRating> {
  const cached = await cacheGet<Cached>(`letterboxd-rating:${tmdbId}`, TTL_MS);
  if (!cached) return null;
  return cached.rating == null ? null : { rating: cached.rating, count: cached.count };
}

/** Note Letterboxd d'un film, ou null si la page est absente ou illisible. */
export async function letterboxdRating(tmdbId: number): Promise<LetterboxdRating> {
  const key = `letterboxd-rating:${tmdbId}`;
  const cached = await cacheGet<Cached>(key, TTL_MS);
  if (cached) return cached.rating == null ? null : { rating: cached.rating, count: cached.count };

  let out: LetterboxdRating = null;
  let cacheable = true;
  try {
    const html = await politeFetchText(`https://letterboxd.com/tmdb/${tmdbId}/`);
    out = parseLetterboxdRating(html);
  } catch (err) {
    // 404 : le film n'est pas sur Letterboxd, on le retient. Réseau ou blocage :
    // on ne met rien en cache, la prochaine analyse réessaiera.
    if (!(err instanceof FetchError && err.kind === "notfound")) cacheable = false;
  }
  if (cacheable) await cacheSet(key, { rating: out?.rating ?? null, count: out?.count ?? 0 });
  return out;
}
