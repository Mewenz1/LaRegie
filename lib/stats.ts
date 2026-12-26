import { COUNTRY_FR, countryCodeFromName } from "./countries";
import type { EnrichedTitle, MediaKind } from "./types";

export type RatingBucket = { stars: number; count: number };
export type GenreStat = { name: string; count: number; average: number | null };
export type DirectorStat = { name: string; count: number; average: number | null };
export type CountryStat = { name: string; count: number; share: number };
export type DecadeStat = { name: string; count: number };
export type WatchYear = { year: number; count: number; average: number | null };
export type WatchMonth = { month: number; count: number };
export type TitleRef = { tmdbId: number; title: string; year: number };

export type RatingVerdict = "genereux" | "equilibre" | "severe";

export type RatingProfile = {
  /** Note moyenne en étoiles (sur 5). */
  averageStars: number | null;
  /** Note la plus fréquente (0,5 à 5), ou null si aucune note. */
  modeStars: number | null;
  modeCount: number;
  /** Part des notes à 5 étoiles. */
  favoriteShare: number;
  /** Part des notes à 2 étoiles ou moins. */
  lowShare: number;
  verdict: RatingVerdict | null;
};

export type GenreTastes = {
  /** Genres les mieux notés (au moins 2 titres notés), du plus haut au plus bas. */
  loved: GenreStat[];
  /** Genres notés sous ta moyenne, du plus bas au moins bas. */
  disliked: GenreStat[];
};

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
  /** Analyse du profil, calculée sans appel réseau. */
  ratingProfile: RatingProfile;
  genreTastes: GenreTastes;
  /** Réalisateurs (ou créateurs) vus au moins 2 fois, du plus vu au moins vu. */
  directorFavorites: DirectorStat[];
  /** Portrait du profil en quelques phrases. */
  portrait: string[];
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

function buildRatingProfile(ratings: RatingBucket[], ratedCount: number, average: number | null): RatingProfile {
  if (ratedCount === 0 || average == null) {
    return { averageStars: null, modeStars: null, modeCount: 0, favoriteShare: 0, lowShare: 0, verdict: null };
  }
  const averageStars = average / 2;
  let mode = ratings[0];
  for (const r of ratings) {
    // À égalité, on garde la note la plus haute.
    if (r.count >= mode.count) mode = r;
  }
  const favoriteCount = ratings.find((r) => r.stars === 5)?.count ?? 0;
  const lowCount = ratings.filter((r) => r.stars <= 2).reduce((sum, r) => sum + r.count, 0);
  const verdict: RatingVerdict = averageStars >= 3.5 ? "genereux" : averageStars < 2.5 ? "severe" : "equilibre";
  return {
    averageStars,
    modeStars: mode.count > 0 ? mode.stars : null,
    modeCount: mode.count,
    favoriteShare: favoriteCount / ratedCount,
    lowShare: lowCount / ratedCount,
    verdict,
  };
}

/** Genres avec au moins 2 titres notés, comparés par note moyenne. */
function buildGenreTastes(entries: EnrichedTitle[], overallAverage: number | null): GenreTastes {
  const map = new Map<string, { count: number; ratings: number[] }>();
  for (const e of entries) {
    for (const g of new Set(e.genres.map((x) => x.trim()))) {
      if (!g) continue;
      const cur = map.get(g) ?? { count: 0, ratings: [] };
      cur.count += 1;
      if (starsOfRating(e.rating) != null && e.rating != null) cur.ratings.push(e.rating);
      map.set(g, cur);
    }
  }
  const all: GenreStat[] = [...map.entries()]
    .filter(([, v]) => v.ratings.length >= 2)
    .map(([name, v]) => ({
      name,
      count: v.count,
      average: v.ratings.reduce((sum, r) => sum + r, 0) / v.ratings.length,
    }));
  const byAverageDesc = (a: GenreStat, b: GenreStat) =>
    (b.average ?? 0) - (a.average ?? 0) || b.count - a.count || a.name.localeCompare(b.name, "fr");
  const loved = [...all].sort(byAverageDesc).slice(0, 3);
  const lovedNames = new Set(loved.map((g) => g.name));
  const disliked =
    overallAverage == null
      ? []
      : all
          .filter((g) => !lovedNames.has(g.name) && (g.average ?? 0) < overallAverage)
          .sort((a, b) => (a.average ?? 0) - (b.average ?? 0) || b.count - a.count || a.name.localeCompare(b.name, "fr"))
          .slice(0, 2);
  return { loved, disliked };
}

function buildDirectorFavorites(directorMap: Map<string, EnrichedTitle[]>): DirectorStat[] {
  return [...directorMap.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([name, list]) => ({ name, count: list.length, average: averageOf(list) }))
    .sort((a, b) => b.count - a.count || (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name, "fr"))
    .slice(0, 8);
}

function buildPortrait(stats: WatchedStats, kind: MediaKind): string[] {
  const out: string[] = [];
  if (stats.count === 0) return out;
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const pl = (n: number) => (n > 1 ? "s" : "");
  const num = (n: number) => n.toLocaleString("fr-FR");
  const stars = (avg: number) => `${(avg / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
  const pct = (share: number) => `${Math.round(share * 100).toLocaleString("fr-FR")} %`;

  let first = `${num(stats.count)} ${noun}${pl(stats.count)} dans ton historique`;
  if (stats.rated > 0 && stats.average != null) {
    first += `, dont ${num(stats.rated)} noté${pl(stats.rated)} (moyenne ${stars(stats.average)})`;
  }
  out.push(`${first}.`);

  const rp = stats.ratingProfile;
  if (rp.verdict === "genereux") {
    out.push(`Tu notes généreusement : ${pct(rp.favoriteShare)} de tes notes sont des 5 étoiles.`);
  } else if (rp.verdict === "severe") {
    out.push(`Tu es plutôt sévère : ${pct(rp.lowShare)} de tes notes sont à 2 étoiles ou moins.`);
  } else if (rp.verdict === "equilibre" && rp.modeStars != null) {
    const starLabel = `${rp.modeStars.toLocaleString("fr-FR")} étoile${rp.modeStars > 1 ? "s" : ""}`;
    out.push(`Tu notes de façon équilibrée : ta note la plus fréquente est ${starLabel}.`);
  }

  const topGenre = stats.genres[0];
  if (topGenre) {
    let s = `Ton genre le plus vu est ${topGenre.name} (${num(topGenre.count)} ${noun}${pl(topGenre.count)}`;
    if (topGenre.average != null) {
      s += `, ${stars(topGenre.average)} en moyenne`;
      if (stats.average != null && topGenre.average >= stats.average + 0.5) {
        s += ", au-dessus de ta moyenne";
      }
    }
    out.push(`${s}).`);
  }

  const topDirector = stats.directorFavorites[0];
  if (topDirector) {
    const role = isFilm ? "réalisateur" : "créateur";
    let s = `Ton ${role} le plus vu est ${topDirector.name} (${num(topDirector.count)} ${noun}${pl(topDirector.count)}`;
    if (topDirector.average != null) s += `, ${stars(topDirector.average)} en moyenne`;
    out.push(`${s}).`);
  }

  if (stats.decades.length > 0) {
    const topDecade = [...stats.decades].sort((a, b) => b.count - a.count)[0];
    if (topDecade && topDecade.count >= 2) {
      out.push(
        `Tes ${noun}s viennent surtout des années ${topDecade.name.replace(/s$/, "")} (${num(topDecade.count)} titres).`,
      );
    }
  }

  const topCountry = stats.countries[0];
  if (topCountry && topCountry.share >= 0.25) {
    out.push(`Tes ${noun}s viennent surtout de ${topCountry.name} (${pct(topCountry.share)}).`);
  }

  return out;
}

/** Statistiques des titres vus, sans appel réseau : tout vient des titres importés. */
export function computeWatchedStats(entries: EnrichedTitle[], kind: MediaKind = "film"): WatchedStats {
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

  const average = averageOf(entries);
  const stats: WatchedStats = {
    count: total,
    rated: rated.length,
    unrated: total - rated.length,
    average,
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
    ratingProfile: buildRatingProfile(ratings, rated.length, average),
    genreTastes: buildGenreTastes(entries, average),
    directorFavorites: buildDirectorFavorites(directorMap),
    portrait: [],
  };
  stats.portrait = buildPortrait(stats, kind);
  return stats;
}
