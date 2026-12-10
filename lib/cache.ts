import { db } from "./db";

const DEFAULT_TTL = 1000 * 60 * 60 * 24 * 7; // 7 jours pour les réponses TMDB

export async function cacheGet<T>(key: string, ttlMs = DEFAULT_TTL): Promise<T | null> {
  const row = await db.tmdbCache.findUnique({ where: { key } });
  if (!row) return null;
  if (Date.now() - row.createdAt.getTime() > ttlMs) return null;
  try {
    return JSON.parse(row.body) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown) {
  const body = JSON.stringify(value);
  await db.tmdbCache.upsert({
    where: { key },
    create: { key, body },
    update: { body, createdAt: new Date() },
  });
}
