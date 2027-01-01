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

/**
 * Lit plusieurs clés en cache avec une seule requête par lot (400 clés au plus).
 * Les entrées expirées ou illisibles sont ignorées. Ne remplit pas le cache mémoire.
 */
export async function cacheGetMany<T>(keys: string[], ttlMs = DEFAULT_TTL): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  if (keys.length === 0) return out;
  const now = Date.now();
  for (let i = 0; i < keys.length; i += 400) {
    const chunk = keys.slice(i, i + 400);
    const rows = await db.tmdbCache
      .findMany({ where: { key: { in: chunk } }, select: { key: true, body: true, createdAt: true } })
      .catch(() => [] as { key: string; body: string; createdAt: Date }[]);
    for (const row of rows) {
      if (now - row.createdAt.getTime() > ttlMs) continue;
      try {
        out.set(row.key, JSON.parse(row.body) as T);
      } catch {
        // Ligne illisible : ignorée.
      }
    }
  }
  return out;
}

/** Écrit plusieurs clés en cache, par lots (une transaction par lot de 100). */
export async function cacheSetMany(entries: { key: string; value: unknown }[]): Promise<void> {
  if (entries.length === 0) return;
  const now = new Date();
  for (let i = 0; i < entries.length; i += 100) {
    const ops = entries.slice(i, i + 100).map(({ key, value }) => {
      const body = JSON.stringify(value);
      return db.tmdbCache.upsert({
        where: { key },
        create: { key, body, createdAt: now },
        update: { body, createdAt: now },
      });
    });
    try {
      await db.$transaction(ops);
    } catch {
      // Transaction refusée (base sans transaction par lot) : écriture une par une.
      for (const op of ops) await op.catch(() => undefined);
    }
  }
}
