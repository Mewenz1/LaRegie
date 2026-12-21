/**
 * Liste d'exclusion des titres déjà vus.
 *
 * Un titre est exclu par son identifiant TMDB quand on l'a,
 * sinon par « titre normalisé + année » (écart maximum : 1 an).
 * Fonctions pures : utilisées par le moteur et par l'affichage.
 */

export type WatchedKey = {
  tmdbId?: number | null;
  title: string;
  year: number | null;
};

export type Exclusions = {
  ids: Set<number>;
  /** Clé de titre -> années connues (null si l'année est inconnue). */
  titles: Map<string, (number | null)[]>;
  count: number;
};

/** Lit la liste JSON des titres vus ; renvoie [] si le texte est vide ou invalide. */
export function parseWatchedKeys(raw: string | null | undefined): WatchedKey[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as WatchedKey[]) : [];
  } catch {
    return [];
  }
}

export function normalizeTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildExclusions(keys: WatchedKey[]): Exclusions {
  const ids = new Set<number>();
  const titles = new Map<string, (number | null)[]>();
  for (const key of keys) {
    if (typeof key.tmdbId === "number" && key.tmdbId > 0) ids.add(key.tmdbId);
    const title = normalizeTitle(key.title);
    if (!title) continue;
    const years = titles.get(title) ?? [];
    if (!years.includes(key.year)) years.push(key.year);
    titles.set(title, years);
  }
  return { ids, titles, count: keys.length };
}

export type CandidateKey = {
  tmdbId: number;
  title: string;
  year: number | null;
};

/** Vrai si le candidat est déjà dans l'historique. */
export function isWatched(candidate: CandidateKey, exclusions: Exclusions): boolean {
  if (exclusions.ids.has(candidate.tmdbId)) return true;
  const years = exclusions.titles.get(normalizeTitle(candidate.title));
  if (!years) return false;
  // Année inconnue d'un côté : le titre suffit, par prudence.
  return years.some(
    (year) => year == null || candidate.year == null || Math.abs(year - candidate.year) <= 1,
  );
}

/** Retire les titres vus et compte les retraits. */
export function filterWatched<T extends CandidateKey>(
  items: T[],
  exclusions: Exclusions,
): { items: T[]; removed: number } {
  const kept = items.filter((item) => !isWatched(item, exclusions));
  return { items: kept, removed: items.length - kept.length };
}
