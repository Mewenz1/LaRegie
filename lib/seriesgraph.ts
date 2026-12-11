import { cacheGet, cacheSet } from "./cache";

/**
 * Note communautaire Series Graph (séries), sur 10.
 * API officielle : https://api.seriesgraph.com/v1
 * Clé gratuite : https://seriesgraph.com/developers
 * Sans clé, les fonctions renvoient une table vide : le calcul garde TMDB seule.
 */

const API = "https://api.seriesgraph.com/v1";
const CACHE_TTL = 1000 * 60 * 60 * 12; // 12 h, limite de cache de l'API
const MAX_IDS = 50;

export type SeriesGraphRating = { rating: number; count: number };

type BatchItem = {
  show?: { tmdb_id?: number };
  community?: { rating?: number; votes?: number };
  tmdb_id?: number;
  rating?: number;
  votes?: number;
};

function apiKey(): string | null {
  return process.env.SERIES_GRAPH_API_KEY?.trim() || null;
}

export function hasSeriesGraphKey(): boolean {
  return Boolean(apiKey());
}

/** La réponse de lot peut être un tableau ou un objet avec une liste. */
function items(json: unknown): BatchItem[] {
  if (Array.isArray(json)) return json as BatchItem[];
  if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    for (const key of ["shows", "results", "data", "ratings"]) {
      if (Array.isArray(obj[key])) return obj[key] as BatchItem[];
    }
  }
  return [];
}

function read(item: BatchItem): { id: number; value: SeriesGraphRating } | null {
  const id = item.show?.tmdb_id ?? item.tmdb_id;
  const rating = item.community?.rating ?? item.rating;
  const votes = item.community?.votes ?? item.votes ?? 0;
  if (typeof id !== "number" || !Number.isFinite(id) || id <= 0) return null;
  if (typeof rating !== "number" || !Number.isFinite(rating) || rating <= 0) return null;
  return { id, value: { rating: Math.min(10, rating), count: Math.max(0, votes) } };
}

/**
 * Notes Series Graph pour une liste de séries TMDB.
 * Jusqu'à 50 identifiants par requête ; les réponses sont mises en cache 12 h.
 */
export async function seriesGraphRatings(ids: number[]): Promise<Map<number, SeriesGraphRating>> {
  const out = new Map<number, SeriesGraphRating>();
  const key = apiKey();
  if (!key) return out;

  // Les identifiants >= 900000 sont ceux de la démo : aucune page Series Graph.
  const unique = [...new Set(ids)].filter((id) => id > 0 && id < 900000);
  const toFetch: number[] = [];
  for (const id of unique) {
    const cached = await cacheGet<SeriesGraphRating>(`seriesgraph:${id}`, CACHE_TTL);
    if (cached) out.set(id, cached);
    else toFetch.push(id);
  }

  for (let i = 0; i < toFetch.length; i += MAX_IDS) {
    const chunk = toFetch.slice(i, i + MAX_IDS);
    try {
      const res = await fetch(`${API}/shows?ids=${chunk.join(",")}`, {
        headers: { "X-API-Key": key, Accept: "application/json" },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      for (const item of items(json)) {
        const parsed = read(item);
        if (!parsed) continue;
        out.set(parsed.id, parsed.value);
        await cacheSet(`seriesgraph:${parsed.id}`, parsed.value);
      }
    } catch {
      // Pas de note Series Graph : le calcul continue avec TMDB seule.
    }
  }
  return out;
}
