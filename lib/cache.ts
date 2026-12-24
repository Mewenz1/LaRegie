import { db } from "./db";

const DEFAULT_TTL = 1000 * 60 * 60 * 24 * 7; // 7 jours pour les réponses TMDB

// Cache mémoire du serveur (LRU simple) : évite un aller-retour vers la base
// à chaque lecture d'une réponse TMDB déjà en cache.
const memory = new Map<string, { value: unknown; createdAt: number }>();
const MAX_MEMORY_ENTRIES = 500;

function remember(key: string, value: unknown, createdAt: number) {
  if (memory.has(key)) memory.delete(key);
  memory.set(key, { value, createdAt });
  if (memory.size > MAX_MEMORY_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
}

export async function cacheGet<T>(key: string, ttlMs = DEFAULT_TTL): Promise<T | null> {
  const now = Date.now();
  const hit = memory.get(key);
  if (hit) {
    if (now - hit.createdAt > ttlMs) return null;
    memory.delete(key);
    memory.set(key, hit);
    return hit.value as T;
  }
  const row = await db.tmdbCache.findUnique({ where: { key } }).catch(() => null);
  if (!row) return null;
  const createdAt = row.createdAt.getTime();
  if (now - createdAt > ttlMs) return null;
  let value: unknown;
  try {
    value = JSON.parse(row.body) as unknown;
  } catch {
    return null;
  }
  remember(key, value, createdAt);
  return value as T;
}

export async function cacheSet(key: string, value: unknown) {
  const body = JSON.stringify(value);
  remember(key, value, Date.now());
  await db.tmdbCache.upsert({
    where: { key },
    create: { key, body },
    update: { body, createdAt: new Date() },
  });
}
