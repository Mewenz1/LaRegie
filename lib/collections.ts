import { countryCodeFromName } from "./countries";
import { isWatched, normalizeTitle, type Exclusions } from "./exclusion";
import { genreSlug } from "./slug";
import type { SuggestionView } from "./types";

/**
 * Pages genre / pays : au plus 30 titres.
 * Les 60 suggestions du profil peuvent ne pas suffire ; on complète avec
 * des candidats TMDB (lib/tmdb.ts), sans jamais dépasser cette limite.
 */
export const COLLECTION_LIMIT = 30;

export type MergeOptions = {
  exclusions: Exclusions;
  /** Identifiants de la watchlist, sauf si « Inclure ma watchlist » est actif. */
  watchlistIds?: Set<number>;
  limit?: number;
};

function titleKey(item: { title: string; year: number | null }) {
  return `${normalizeTitle(item.title)}|${item.year ?? ""}`;
}

/**
 * Fusionne les suggestions enregistrées et les candidats supplémentaires :
 * - retire les titres déjà vus et la watchlist ;
 * - retire les doublons (identifiant TMDB, puis titre normalisé + année) ;
 * - trie par score de correspondance et coupe à `limit` (30 par défaut).
 * Fonction pure : aucun accès réseau ni base de données.
 */
export function mergeCollection(
  stored: SuggestionView[],
  extras: SuggestionView[],
  { exclusions, watchlistIds = new Set<number>(), limit = COLLECTION_LIMIT }: MergeOptions,
): SuggestionView[] {
  const kept: SuggestionView[] = [];
  const ids = new Set<number>();
  const titles = new Set<string>();

  for (const item of [...stored, ...extras]) {
    if (isWatched(item, exclusions)) continue;
    if (watchlistIds.has(item.tmdbId)) continue;
    if (ids.has(item.tmdbId)) continue;
    const key = titleKey(item);
    if (titles.has(key)) continue;
    ids.add(item.tmdbId);
    titles.add(key);
    kept.push(item);
  }

  kept.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "fr"));
  return kept.slice(0, Math.max(0, limit));
}

/** Retire les titres qui portent un des genres exclus (slugs d'URL). */
export function excludeGenres<T extends { genres: string[] }>(items: T[], slugs: string[]): T[] {
  if (slugs.length === 0) return items;
  const banned = new Set(slugs);
  return items.filter((item) => !item.genres.some((genre) => banned.has(genreSlug(genre))));
}

/** Vrai si le titre a un pays d'origine dans la liste (codes ISO du continent). */
export function isInContinent(
  item: { countryCode: string | null; countryName: string | null },
  codes: Set<string>,
): boolean {
  if (item.countryCode && codes.has(item.countryCode.toUpperCase())) return true;
  const code = countryCodeFromName(item.countryName);
  return Boolean(code && codes.has(code));
}
