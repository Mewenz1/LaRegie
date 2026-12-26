import { COUNTRY_FR, countryCodeFromName } from "./countries";
import type { EnrichedTitle } from "./types";

export type RatingBucket = { stars: number; count: number };
export type GenreStat = { name: string; count: number; average: number | null };
export type DirectorStat = { name: string; count: number; average: number | null };
export type CountryStat = { name: string; count: number; share: number };
export type DecadeStat = { name: string; count: number };
export type WatchYear = { year: number; count: number; average: number | null };
export type WatchMonth = { month: number; count: number };
export type TitleRef = { tmdbId: number; title: string; year: number };

export type WatchedStats = {
  count: number;
  rated: number;
  unrated: number;
  /** Note moyenne sur 10, ou null si aucun titre n'est noté. */
  average: number | null;
  /** Coups de cœur : titres notés 5 étoiles (10/10). */
  favorites: number;
  ratings: RatingBucket[];
  genres: GenreStat[];
  directors: DirectorStat[];
  countries: CountryStat[];
  /** Codes ISO de tous les pays vus, pour la carte du monde. */
  countryCodes: string[];
  decades: DecadeStat[];
  /** Dates de visionnage (imports) : titres datés, années et mois. */
  dated: number;
  watchYears: WatchYear[];
  watchMonths: WatchMonth[];
  oldest: TitleRef | null;
  newest: TitleRef | null;
};

export const STAR_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

/** Note en étoiles (0,5 à 5 par pas de 0,5) à partir de la note stockée sur 10. */
export function starsOfRating(rating: number | null | undefined): number | null {
  if (rating == null || rating <= 0) return null;
  return Math.min(5, Math.max(0.5, Math.round(rating) / 2));
}

function averageOf(entries: EnrichedTitle[]): number | null {
  const rated = entries.filter((e) => e.rating != null && e.rating > 0);
  if (rated.length === 0) return null;
  return rated.reduce((sum, e) => sum + (e.rating ?? 0), 0) / rated.length;
}

function byCount<T extends { name: string; count: number }>(a: T, b: T) {
  return b.count - a.count || a.name.localeCompare(b.name, "fr");
}

/** Statistiques des titres vus, sans appel réseau : tout vient des titres importés. */
export function computeWatchedStats(entries: EnrichedTitle[]): WatchedStats {
  const rated = entries.filter((e) => starsOfRating(e.rating) != null);

  const buckets = new Map<number, number>();
  for (const e of rated) {
    const stars = starsOfRating(e.rating);
    if (stars == null) continue;
    buckets.set(stars, (buckets.get(stars) ?? 0) + 1);
  }
  const ratings = STAR_STEPS.map((stars) => ({ stars, count: buckets.get(stars) ?? 0 }));

  const genreMap = new Map<string, EnrichedTitle[]>();
  const directorMap = new Map<string, EnrichedTitle[]>();
  const countryMap = new Map<string, number>();
  const countryCodeSet = new Set<string>();
  const decadeMap = new Map<number, number>();
  const yearMap = new Map<number, EnrichedTitle[]>();
  const monthMap = new Map<number, number>();
  let dated = 0;
  let oldest: TitleRef | null = null;
  let newest: TitleRef | null = null;

  for (const e of entries) {
    for (const g of new Set(e.genres.map((x) => x.trim()))) {
      if (!g) continue;
      genreMap.set(g, [...(genreMap.get(g) ?? []), e]);
    }
    const director = e.director?.trim();
    if (director) {
      directorMap.set(director, [...(directorMap.get(director) ?? []), e]);
    }
    if (e.countryName) {
      const name = e.countryName.trim();
      if (name) countryMap.set(name, (countryMap.get(name) ?? 0) + 1);
    }
    const countryCode = e.countryCode?.toUpperCase() ?? countryCodeFromName(e.countryName);
    if (countryCode && COUNTRY_FR[countryCode]) countryCodeSet.add(countryCode);
    if (e.year) {
      const decade = Math.floor(e.year / 10) * 10;
      decadeMap.set(decade, (decadeMap.get(decade) ?? 0) + 1);
      const ref: TitleRef = { tmdbId: e.tmdbId, title: e.title, year: e.year };
      if (!oldest || e.year < oldest.year) oldest = ref;
      if (!newest || e.year > newest.year) newest = ref;
    }
    const m = e.watchedAt ? /^(\d{4})-(\d{2})/.exec(e.watchedAt) : null;
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12) {
        dated += 1;
        yearMap.set(year, [...(yearMap.get(year) ?? []), e]);
        monthMap.set(month, (monthMap.get(month) ?? 0) + 1);
      }
    }
  }

  const genres: GenreStat[] = [...genreMap.entries()]
    .map(([name, list]) => ({ name, count: list.length, average: averageOf(list) }))
    .sort(byCount)
    .slice(0, 10);

  const directors: DirectorStat[] = [...directorMap.entries()]
    .map(([name, list]) => ({ name, count: list.length, average: averageOf(list) }))
    .sort(byCount)
    .slice(0, 10);

  const total = entries.length;
  const countries: CountryStat[] = [...countryMap.entries()]
    .map(([name, count]) => ({ name, count, share: total > 0 ? count / total : 0 }))
    .sort(byCount)
    .slice(0, 10);

  const decades: DecadeStat[] = [...decadeMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([decade, count]) => ({ name: `${decade}s`, count }));

  const watchYears: WatchYear[] = [...yearMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, list]) => ({ year, count: list.length, average: averageOf(list) }));

  const watchMonths: WatchMonth[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    count: monthMap.get(i + 1) ?? 0,
  }));

  return {
    count: total,
    rated: rated.length,
    unrated: total - rated.length,
    average: averageOf(entries),
    favorites: ratings[ratings.length - 1]?.count ?? 0,
    ratings,
    genres,
    directors,
    countries,
    countryCodes: [...countryCodeSet].sort(),
    decades,
    dated,
    watchYears,
    watchMonths,
    oldest,
    newest,
  };
}
