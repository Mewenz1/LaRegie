import { COUNTRY_FR, countryCodeFromName } from "./countries";
import type { EnrichedTitle, MediaKind } from "./types";

export type RatingBucket = { stars: number; count: number };
export type GenreStat = { name: string; count: number; average: number | null };
export type DirectorStat = {
  name: string;
  count: number;
  average: number | null;
  /** Identifiant et photo TMDB, quand les données complémentaires sont fournies. */
  id?: number | null;
  photo?: string | null;
};
export type ActorStat = {
  id: number | null;
  name: string;
  count: number;
  average: number | null;
  photo: string | null;
};
export type CountryStat = { name: string; count: number; share: number };
export type DecadeStat = { name: string; count: number };
export type WatchYear = { year: number; count: number; average: number | null };
export type WatchMonth = { month: number; count: number };
export type TitleRef = { tmdbId: number; title: string; year: number };
/** Saison vue (séries) et épisode coché, pour les statistiques de séries. */
export type SeriesWatching = {
  seasons: { tmdbId: number; season: number; watchedAt?: string | null; rating?: number | null }[];
  episodes: { tmdbId: number; season: number; episode: number }[];
  /** Séries vues en entier, sans saison enregistrée : toutes leurs saisons comptent. */
  completeIds?: number[];
  /** Séries marquées « En cours » ou « À l'arrêt » sur la page Mes séries. */
  active?: { tmdbId: number; state: "watching" | "stopped" }[];
};

/** Avancement d'une série : saisons et épisodes vus, épisodes restants. */
export type SeriesProgress = {
  tmdbId: number;
  title: string;
  poster: string | null;
  rating: number | null;
  watchedSeasons: number;
  totalSeasons: number | null;
  watchedEpisodes: number;
  totalEpisodes: number | null;
  /** « done » : série vue en entier (ou sans suivi en cours). */
  state: "watching" | "stopped" | "done";
  remainingEpisodes: number | null;
  /** Temps passé devant les épisodes vus (minutes), ou null si la durée manque. */
  watchMinutes: number | null;
};

/** Coups de cœur : part des titres et genres / pays les plus représentés. */
export type FavoriteStats = {
  share: number | null;
  genres: { name: string; count: number }[];
  countries: { name: string; count: number }[];
  /** Coups de cœur les mieux notés, pour la bande d'affiches. */
  top: { tmdbId: number; title: string; poster: string | null; rating: number | null }[];
};

/** Reprises : titres vus au moins deux fois et visionnages en plus. */
export type RewatchStats = {
  titles: number;
  extraViews: number;
};

/** Rythme de visionnage d'après les dates : jour, week-end, mois, régularité. */
export type RhythmStats = {
  /** Titres datés au jour près (AAAA-MM-JJ). */
  datedDays: number;
  /** Nombre de titres par jour, du lundi (0) au dimanche (6). */
  weekdays: number[];
  /** Part des titres vus le samedi ou le dimanche. */
  weekendShare: number | null;
  /** Jour le plus fréquent (0 = lundi), ou null. */
  topWeekday: number | null;
  topWeekdayCount: number;
  /** Mois le plus fréquent, toutes années confondues. */
  topMonth: { month: number; count: number } | null;
  /** Mois différents avec au moins un titre daté. */
  activeMonths: number;
  /** Plus longue suite de mois consécutifs avec au moins un titre daté. */
  longestMonthStreak: number;
  /** Titres par mois (12 valeurs, janvier à décembre) pour chaque année datée, de la plus récente à la plus ancienne. */
  years: { year: number; months: number[] }[];
};

/** Note donnée à une saison de série. */
export type SeasonRating = {
  tmdbId: number;
  title: string;
  season: number;
  rating: number;
  poster: string | null;
};

export type SeasonRatingStats = {
  count: number;
  average: number | null;
  best: SeasonRating[];
  worst: SeasonRating[];
  /** Note moyenne par numéro de saison (S1, S2…). */
  byNumber: { season: number; count: number; average: number }[];
};

/** Données TMDB facultatives d'un titre, pour les stats (photos, acteurs, popularité...). */
export type TitleExtra = {
  tmdbId: number;
  popularity: number;
  voteAverage: number;
  voteCount: number;
  runtime: number | null;
  episodes: number | null;
  /** Nombre de saisons (séries). */
  seasons: number | null;
  /** Nombre d'épisodes de chaque saison (séries), pour compter les épisodes vus. */
  seasonEpisodes?: { number: number; episodes: number | null }[];
  /** Date de sortie en salle en France (films), ou null. */
  theatricalDate?: string | null;
  /** Durée moyenne d'un épisode en minutes (séries), ou null. */
  episodeRuntime?: number | null;
  directorId: number | null;
  directorPhoto: string | null;
  cast: { id: number; name: string; photo: string | null }[];
};

export type TitleHighlight = {
  ref: TitleRef;
  poster: string | null;
  rating: number | null;
  voteAverage: number | null;
  voteCount: number;
  popularity: number | null;
  watchedAt: string | null;
  runtime: number | null;
  episodes: number | null;
  /** Nombre de saisons (séries). */
  seasons: number | null;
  /** Nombre total de visionnages (1 + séances supplémentaires). */
  views: number;
};

export type StatsHighlights = {
  mostPopular: TitleHighlight | null;
  bestRated: TitleHighlight | null;
  worstRated: TitleHighlight | null;
  oldest: TitleHighlight | null;
  newest: TitleHighlight | null;
  lastWatched: TitleHighlight | null;
  /** Titre revu le plus de fois (au moins 2 visionnages). */
  mostRewatched: TitleHighlight | null;
  longest: TitleHighlight | null;
  /** Série avec le plus de saisons (page séries). */
  mostSeasons: TitleHighlight | null;
};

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

/** Film vu peu après sa sortie en salle (dans les 4 mois). */
export type RecentRelease = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  rating: number | null;
  /** Jour de visionnage « AAAA-MM-JJ ». */
  watchedAt: string;
  /** Date de sortie en salle en France « AAAA-MM-JJ ». */
  theatricalDate: string;
};

export type WatchedStats = {
  count: number;
  rated: number;
  unrated: number;
  /** Note moyenne sur 10, ou null si aucun titre n'est noté. */
  average: number | null;
  /** Coups de cœur : titres marqués d'un cœur (comme les likes Letterboxd). */
  favorites: number;
  /** Films vus dans les 4 mois après leur sortie en salle en France. */
  recentReleases: RecentRelease[];
  /** Heures totales de films vus (durée TMDB × nombre de visionnages), arrondies. */
  watchHours: number;
  /** Nombre total de saisons de séries vues (saisons TMDB × nombre de visionnages). */
  watchSeasons: number;
  /** Saisons réellement vues (saisons enregistrées sur les séries de la page). */
  watchedSeasons: number;
  /** Épisodes vus : saisons entières vues + épisodes cochés. */
  watchedEpisodes: number;
  /** Séries de la page dont toutes les saisons sont vues. */
  finishedSeries: number;
  /** Séries marquées « En cours » / « À l'arrêt ». */
  watchingSeries: number;
  stoppedSeries: number;
  /** Épisodes restants pour finir les séries en cours. */
  episodesRemaining: number;
  /** Avancement de chaque série, du plus d'épisodes vus au moins. */
  seriesProgress: SeriesProgress[];
  /** Notes données aux saisons (page séries). */
  seasonRatings: SeasonRatingStats;
  /** Temps de visionnage par année : heures de films (ou de séries) datées. */
  watchHoursByYear: { year: number; hours: number }[];
  /** Coups de cœur : part et genres / pays. */
  favoriteStats: FavoriteStats;
  /** Titres revus au moins une fois. */
  rewatched: RewatchStats;
  /** Rythme : jour, week-end, mois, régularité. */
  rhythm: RhythmStats;
  ratings: RatingBucket[];
  genres: GenreStat[];
  directors: DirectorStat[];
  countries: CountryStat[];
  /** Codes ISO de tous les pays vus, pour la carte du monde. */
  countryCodes: string[];
  /** Nombre de titres vus par code pays (carte du monde). */
  countryCounts: Record<string, number>;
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
  /** Acteurs les plus vus (données TMDB si disponibles). */
  actors: ActorStat[];
  /** Records du profil : plus populaire, mieux et moins bien noté, etc. */
  highlights: StatsHighlights;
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
  // Le plus haut : note moyenne tenue par le nombre de titres vus (un genre vu 3 fois ne passe pas devant un genre vu 40 fois).
  const weighted = (g: GenreStat) => (g.average ?? 0) * g.count;
  const loved = [...all]
    .sort(
      (a, b) =>
        weighted(b) - weighted(a) || b.count - a.count || a.name.localeCompare(b.name, "fr"),
    )
    .slice(0, 3);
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

function highlightOf(e: EnrichedTitle, extra?: TitleExtra): TitleHighlight {
  return {
    ref: { tmdbId: e.tmdbId, title: e.title, year: e.year ?? 0 },
    poster: e.poster ?? null,
    rating: e.rating ?? null,
    voteAverage: extra?.voteAverage ?? null,
    voteCount: extra?.voteCount ?? 0,
    popularity: extra?.popularity ?? null,
    watchedAt: e.watchedAt ?? null,
    runtime: extra?.runtime ?? null,
    episodes: extra?.episodes ?? null,
    seasons: extra?.seasons ?? null,
    views: 1 + (e.rewatchCount ?? 0),
  };
}

function pickBest(entries: EnrichedTitle[], score: (e: EnrichedTitle) => number | null, tie: (a: EnrichedTitle, b: EnrichedTitle) => number): EnrichedTitle | null {
  let best: EnrichedTitle | null = null;
  let bestScore: number | null = null;
  for (const e of entries) {
    const s = score(e);
    if (s == null) continue;
    if (best == null || bestScore == null || s > bestScore || (s === bestScore && tie(e, best) < 0)) {
      best = e;
      bestScore = s;
    }
  }
  return best;
}

function buildHighlights(entries: EnrichedTitle[], kind: MediaKind, extras?: Map<number, TitleExtra>): StatsHighlights {
  const extraOf = (e: EnrichedTitle) => extras?.get(e.tmdbId);
  const mostPopular = pickBest(
    entries,
    (e) => {
      const p = extraOf(e)?.popularity;
      return p != null && p > 0 ? p : null;
    },
    (a, b) => a.title.localeCompare(b.title, "fr"),
  );
  // Mieux et moins bien notés : d'après la note publique TMDB, pas la note du profil.
  const tmdbScore = (e: EnrichedTitle) => {
    const extra = extraOf(e);
    return extra && extra.voteCount > 0 && extra.voteAverage > 0 ? extra.voteAverage : null;
  };
  const bestRated = pickBest(entries, tmdbScore, (a, b) => {
    const diff = (extraOf(b)?.voteCount ?? 0) - (extraOf(a)?.voteCount ?? 0);
    return diff || a.title.localeCompare(b.title, "fr");
  });
  let worstRated: EnrichedTitle | null = null;
  let worstScore: number | null = null;
  for (const e of entries) {
    const score = tmdbScore(e);
    if (score == null) continue;
    if (worstRated == null || worstScore == null || score < worstScore) {
      worstRated = e;
      worstScore = score;
    }
  }
  let oldest: EnrichedTitle | null = null;
  let newest: EnrichedTitle | null = null;
  for (const e of entries) {
    if (!e.year) continue;
    if (!oldest || e.year < (oldest.year ?? Infinity)) oldest = e;
    if (!newest || e.year > (newest.year ?? -Infinity)) newest = e;
  }
  const lastWatched = pickBest(
    entries,
    (e) => {
      const m = e.watchedAt ? /^(\d{4})-(\d{2})-(\d{2})/.exec(e.watchedAt) : null;
      return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : null;
    },
    () => 0,
  );
  const mostRewatched = pickBest(
    entries,
    (e) => {
      const extra = e.rewatchCount ?? 0;
      return extra > 0 ? extra : null;
    },
    (a, b) => a.title.localeCompare(b.title, "fr"),
  );
  const longest = pickBest(
    entries,
    (e) => {
      const extra = extraOf(e);
      if (!extra) return null;
      const value = kind === "film" ? extra.runtime : extra.episodes;
      return value != null && value > 0 ? value : null;
    },
    (a, b) => a.title.localeCompare(b.title, "fr"),
  );
  const mostSeasons = pickBest(
    entries,
    (e) => {
      const value = extraOf(e)?.seasons;
      return value != null && value > 0 ? value : null;
    },
    (a, b) => a.title.localeCompare(b.title, "fr"),
  );
  return {
    mostPopular: mostPopular ? highlightOf(mostPopular, extraOf(mostPopular)) : null,
    bestRated: bestRated ? highlightOf(bestRated, extraOf(bestRated)) : null,
    worstRated: worstRated ? highlightOf(worstRated, extraOf(worstRated)) : null,
    oldest: oldest ? highlightOf(oldest, extraOf(oldest)) : null,
    newest: newest ? highlightOf(newest, extraOf(newest)) : null,
    lastWatched: lastWatched ? highlightOf(lastWatched, extraOf(lastWatched)) : null,
    mostRewatched: mostRewatched ? highlightOf(mostRewatched, extraOf(mostRewatched)) : null,
    longest: longest ? highlightOf(longest, extraOf(longest)) : null,
    mostSeasons: mostSeasons ? highlightOf(mostSeasons, extraOf(mostSeasons)) : null,
  };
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

  if (!isFilm && stats.watchedEpisodes > 0) {
    let s = `Tu as vu ${num(stats.watchedEpisodes)} épisode${pl(stats.watchedEpisodes)}`;
    if (stats.watchedSeasons > 0) s += ` sur ${num(stats.watchedSeasons)} saison${pl(stats.watchedSeasons)}`;
    if (stats.finishedSeries > 0) s += `, et terminé ${num(stats.finishedSeries)} série${pl(stats.finishedSeries)}`;
    out.push(`${s}.`);
  }

  if (!isFilm && stats.watchingSeries > 0) {
    let s = `Tu suis ${num(stats.watchingSeries)} série${pl(stats.watchingSeries)} en cours`;
    if (stats.episodesRemaining > 0) {
      s += `, avec ${num(stats.episodesRemaining)} épisode${pl(stats.episodesRemaining)} restant${pl(stats.episodesRemaining)}`;
    }
    out.push(`${s}.`);
  }

  const topActor = stats.actors[0];
  if (topActor) {
    let s = `Ton acteur le plus vu est ${topActor.name} (${num(topActor.count)} ${noun}${pl(topActor.count)}`;
    if (topActor.average != null) s += `, ${stars(topActor.average)} en moyenne`;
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

/** Titres dont la date de visionnage tombe dans l'année donnée. */
export function watchedInYear(entries: EnrichedTitle[], year: number): EnrichedTitle[] {
  const prefix = `${year}-`;
  return entries.filter((e) => typeof e.watchedAt === "string" && e.watchedAt.startsWith(prefix));
}

export type YearComparison = {
  count: number;
  total: number;
  /** Part des titres de l'année dans tout l'historique daté et non daté. */
  countShare: number;
  /** Écart de note moyenne en étoiles (année moins global), ou null. */
  averageDiffStars: number | null;
  sentences: string[];
};

/** Compare les statistiques d'une année à celles de tout l'historique. */
export function compareYearToGlobal(
  yearStats: WatchedStats,
  globalStats: WatchedStats,
  year: number,
  kind: MediaKind = "film",
): YearComparison {
  const noun = kind === "film" ? "film" : "série";
  const pl = (n: number) => (n > 1 ? "s" : "");
  const num = (n: number) => n.toLocaleString("fr-FR");
  const stars = (avg: number) => `${(avg / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
  const pct = (share: number) => `${Math.round(share * 100).toLocaleString("fr-FR")} %`;
  const total = globalStats.count;
  const count = yearStats.count;
  const countShare = total > 0 ? count / total : 0;
  const sentences: string[] = [];

  const averageDiffStars =
    yearStats.average != null && globalStats.average != null
      ? (yearStats.average - globalStats.average) / 2
      : null;

  if (count > 0) {
    sentences.push(
      `${num(count)} ${noun}${pl(count)} vu${pl(count)} en ${year}, soit ${pct(countShare)} de ton historique (${num(total)} ${noun}${pl(total)}).`,
    );
  }
  if (averageDiffStars != null && globalStats.average != null) {
    const rounded = Math.round(averageDiffStars * 10) / 10;
    if (Math.abs(rounded) < 0.05) {
      sentences.push(
        `Ta note moyenne en ${year} est la même que sur tout ton historique (${stars(globalStats.average)}).`,
      );
    } else {
      const abs = Math.abs(rounded).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
      sentences.push(
        `Ta note moyenne en ${year} est ${rounded > 0 ? "plus haute" : "plus basse"} de ${abs} / 5 par rapport à tout ton historique (${stars(globalStats.average)}).`,
      );
    }
  } else if (yearStats.average != null) {
    sentences.push(`Ta note moyenne en ${year} est de ${stars(yearStats.average)}.`);
  } else if (count > 0) {
    sentences.push(`Aucun ${noun} noté en ${year}.`);
  }
  const topYearGenre = yearStats.genres[0];
  const topGlobalGenre = globalStats.genres[0];
  if (topYearGenre) {
    let s = `Ton genre le plus vu en ${year} est ${topYearGenre.name} (${num(topYearGenre.count)} ${noun}${pl(topYearGenre.count)})`;
    if (topGlobalGenre) {
      s +=
        topGlobalGenre.name === topYearGenre.name
          ? ", comme sur tout ton historique."
          : `, contre ${topGlobalGenre.name} sur tout ton historique.`;
    } else {
      s += ".";
    }
    sentences.push(s);
  }
  return { count, total, countShare, averageDiffStars, sentences };
}

export type YearOverYear = {
  /** Nombre de titres l'année précédente. */
  previousCount: number;
  /** Note moyenne de l'année précédente, ou null. */
  previousAverage: number | null;
  /** Écart de nombre de titres (année moins année précédente). */
  countDiff: number;
  /** Écart de note moyenne en étoiles (année moins année précédente), ou null. */
  averageDiffStars: number | null;
  sentences: string[];
};

/** Compare les statistiques d'une année à celles de l'année précédente. */
export function compareYearToPrevious(
  yearStats: WatchedStats,
  prevStats: WatchedStats,
  year: number,
  kind: MediaKind = "film",
): YearOverYear {
  const noun = kind === "film" ? "film" : "série";
  const pl = (n: number) => (n > 1 ? "s" : "");
  const num = (n: number) => n.toLocaleString("fr-FR");
  const stars = (avg: number) => `${(avg / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
  const previous = year - 1;
  const count = yearStats.count;
  const previousCount = prevStats.count;
  const countDiff = count - previousCount;
  const averageDiffStars =
    yearStats.average != null && prevStats.average != null
      ? (yearStats.average - prevStats.average) / 2
      : null;
  const sentences: string[] = [];

  const previousAverage = prevStats.average;
  if (previousCount === 0 && count === 0) {
    return { previousCount, previousAverage, countDiff, averageDiffStars, sentences };
  }
  if (previousCount === 0) {
    sentences.push(`Aucun ${noun} en ${previous} : pas de comparaison possible pour ${year}.`);
    return { previousCount, previousAverage, countDiff, averageDiffStars, sentences };
  }

  if (count === 0) {
    sentences.push(`Aucun ${noun} vu en ${year}, contre ${num(previousCount)} en ${previous}.`);
  } else if (countDiff === 0) {
    sentences.push(`Tu as vu autant de ${noun}${pl(count)} en ${year} qu'en ${previous} (${num(count)}).`);
  } else {
    sentences.push(
      `Tu as vu ${num(Math.abs(countDiff))} ${noun}${pl(Math.abs(countDiff))} ${countDiff > 0 ? "de plus" : "de moins"} en ${year} qu'en ${previous} (${num(count)} contre ${num(previousCount)}).`,
    );
  }

  if (averageDiffStars != null && prevStats.average != null) {
    const rounded = Math.round(averageDiffStars * 10) / 10;
    if (Math.abs(rounded) < 0.05) {
      sentences.push(
        `Ta note moyenne en ${year} est la même qu'en ${previous} (${stars(prevStats.average)}).`,
      );
    } else {
      const abs = Math.abs(rounded).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
      sentences.push(
        `Ta note moyenne en ${year} est ${rounded > 0 ? "plus haute" : "plus basse"} de ${abs} / 5 par rapport à ${previous} (${stars(yearStats.average ?? 0)} contre ${stars(prevStats.average)}).`,
      );
    }
  }

  const topGenre = yearStats.genres[0];
  const prevGenre = prevStats.genres[0];
  if (topGenre) {
    if (prevGenre) {
      sentences.push(
        prevGenre.name === topGenre.name
          ? `Ton genre le plus vu reste ${topGenre.name} (${num(topGenre.count)} ${noun}${pl(topGenre.count)}).`
          : `Ton genre le plus vu passe de ${prevGenre.name} à ${topGenre.name} (${num(topGenre.count)} ${noun}${pl(topGenre.count)}).`,
      );
    } else {
      sentences.push(`Ton genre le plus vu en ${year} est ${topGenre.name} (${num(topGenre.count)} ${noun}${pl(topGenre.count)}).`);
    }
  }
  return { previousCount, previousAverage, countDiff, averageDiffStars, sentences };
}

/** Année « AAAA » d'une date de visionnage, ou null. */
function watchYearOf(value?: string | null): number | null {
  const m = value ? /^(\d{4})-/.exec(value) : null;
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1900 && y <= 2100 ? y : null;
}

/**
 * Statistiques des titres vus. Tout vient des titres importés, plus des données
 * TMDB facultatives (`extras`) pour les photos, les acteurs et la popularité.
 */
export function computeWatchedStats(
  entries: EnrichedTitle[],
  kind: MediaKind = "film",
  extras?: Map<number, TitleExtra>,
  series?: SeriesWatching,
): WatchedStats {
  const extraOf = (e: EnrichedTitle) => extras?.get(e.tmdbId);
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
  const directorMeta = new Map<string, { id: number | null; photo: string | null }>();
  const actorMap = new Map<string, { id: number | null; photo: string | null; entries: EnrichedTitle[] }>();
  const countryMap = new Map<string, number>();
  const countryCodeSet = new Set<string>();
  const countryCodeMap = new Map<string, number>();
  const decadeMap = new Map<number, number>();
  const yearMap = new Map<number, EnrichedTitle[]>();
  const monthMap = new Map<number, number>();
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const monthKeys = new Set<number>();
  const monthByYear = new Map<number, number[]>();
  const minutesByYear = new Map<number, number>();
  let datedDays = 0;
  let dated = 0;
  let runtimeMinutes = 0;
  let seasonsCount = 0;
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
      const extra = extraOf(e);
      if (extra && !directorMeta.has(director)) {
        directorMeta.set(director, { id: extra.directorId, photo: extra.directorPhoto });
      }
    }
    const extra = extraOf(e);
    const views = 1 + (e.rewatchCount ?? 0);
    if (kind === "film") {
      if (extra?.runtime) {
        runtimeMinutes += extra.runtime * views;
        const wy = watchYearOf(e.watchedAt);
        if (wy != null) minutesByYear.set(wy, (minutesByYear.get(wy) ?? 0) + extra.runtime * views);
      }
    } else if (extra?.seasons) {
      seasonsCount += extra.seasons * views;
    }
    if (extra) {
      const seen = new Set<string>();
      for (const c of extra.cast) {
        const name = c.name.trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const cur = actorMap.get(name) ?? { id: c.id, photo: c.photo, entries: [] };
        if (!cur.photo && c.photo) cur.photo = c.photo;
        cur.entries.push(e);
        actorMap.set(name, cur);
      }
    }
    if (e.countryName) {
      const name = e.countryName.trim();
      if (name) countryMap.set(name, (countryMap.get(name) ?? 0) + 1);
    }
    const countryCode = e.countryCode?.toUpperCase() ?? countryCodeFromName(e.countryName);
    if (countryCode && COUNTRY_FR[countryCode]) {
      countryCodeSet.add(countryCode);
      countryCodeMap.set(countryCode, (countryCodeMap.get(countryCode) ?? 0) + 1);
    }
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
        monthKeys.add(year * 12 + (month - 1));
        const monthsOfYear = monthByYear.get(year) ?? Array.from({ length: 12 }, () => 0);
        monthsOfYear[month - 1] += 1;
        monthByYear.set(year, monthsOfYear);
        const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(e.watchedAt ?? "");
        if (d) {
          const date = new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3])));
          if (!Number.isNaN(date.getTime())) {
            datedDays += 1;
            weekdayCounts[(date.getUTCDay() + 6) % 7] += 1;
          }
        }
      }
    }
  }

  const genres: GenreStat[] = [...genreMap.entries()]
    .map(([name, list]) => ({ name, count: list.length, average: averageOf(list) }))
    .sort(byCount)
    .slice(0, 10);

  const withDirectorMeta = (d: DirectorStat): DirectorStat => {
    const meta = directorMeta.get(d.name);
    return meta ? { ...d, id: meta.id, photo: meta.photo } : d;
  };
  const directors: DirectorStat[] = [...directorMap.entries()]
    .map(([name, list]) => ({ name, count: list.length, average: averageOf(list) }))
    .sort(byCount)
    .slice(0, 12)
    .map(withDirectorMeta);

  const actors: ActorStat[] = [...actorMap.entries()]
    .map(([name, v]) => ({
      id: v.id,
      name,
      count: v.entries.length,
      average: averageOf(v.entries),
      photo: v.photo,
    }))
    .sort(
      (a, b) =>
        b.count - a.count || (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name, "fr"),
    )
    .slice(0, 12);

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

  const recentReleases: RecentRelease[] = [];
  if (kind === "film") {
    for (const e of entries) {
      const theatricalDate = extraOf(e)?.theatricalDate ?? null;
      const m = e.watchedAt ? /^(\d{4})-(\d{2})-(\d{2})/.exec(e.watchedAt) : null;
      if (!theatricalDate || !m) continue;
      const watchedAt = `${m[1]}-${m[2]}-${m[3]}`;
      const days = (Date.parse(`${watchedAt}T00:00:00Z`) - Date.parse(`${theatricalDate}T00:00:00Z`)) / 86400000;
      if (!Number.isFinite(days) || days < 0 || days > 120) continue;
      recentReleases.push({
        tmdbId: e.tmdbId,
        title: e.title,
        year: e.year ?? null,
        poster: e.poster ?? null,
        rating: e.rating ?? null,
        watchedAt,
        theatricalDate,
      });
    }
    recentReleases.sort((a, b) => b.watchedAt.localeCompare(a.watchedAt) || a.title.localeCompare(b.title, "fr"));
  }

  // Séries : saisons enregistrées, épisodes des saisons vues et épisodes cochés.
  let watchedSeasons = 0;
  let watchedEpisodes = 0;
  let finishedSeries = 0;
  let watchingSeries = 0;
  let stoppedSeries = 0;
  let episodesRemaining = 0;
  const seriesProgress: SeriesProgress[] = [];
  let seasonRatings: SeasonRatingStats = { count: 0, average: null, best: [], worst: [], byNumber: [] };
  if (kind === "tv" && series) {
    const activeState = new Map((series.active ?? []).map((a) => [a.tmdbId, a.state]));
    const idSet = new Set(entries.map((e) => e.tmdbId));
    const seasonsBySeries = new Map<number, Set<number>>();
    for (const row of series.seasons) {
      if (!idSet.has(row.tmdbId) || row.season < 1) continue;
      const set = seasonsBySeries.get(row.tmdbId) ?? new Set<number>();
      set.add(row.season);
      seasonsBySeries.set(row.tmdbId, set);
    }
    const seenBySeries = new Map<number, Set<string>>();
    for (const row of series.episodes) {
      if (!idSet.has(row.tmdbId) || row.season < 1 || row.episode < 1) continue;
      const set = seenBySeries.get(row.tmdbId) ?? new Set<string>();
      set.add(`${row.season}-${row.episode}`);
      seenBySeries.set(row.tmdbId, set);
    }
    const complete = new Set(series.completeIds ?? []);
    for (const e of entries) {
      const watched = seasonsBySeries.get(e.tmdbId) ?? new Set<number>();
      const extra = extraOf(e);
      const counts = new Map<number, number | null>();
      for (const s of extra?.seasonEpisodes ?? []) counts.set(s.number, s.episodes);
      const totalSeasons = extra?.seasons ?? (counts.size > 0 ? counts.size : null);
      let seasons: number[] = [...watched];
      // Série vue en entier sans détail de saison : toutes ses saisons sont comptées.
      const whole = watched.size === 0 && complete.has(e.tmdbId);
      if (whole) seasons = Array.from({ length: totalSeasons ?? 0 }, (_, i) => i + 1);
      watchedSeasons += seasons.length;
      let episodes = 0;
      for (const s of seasons) {
        const n = counts.get(s);
        if (n != null) episodes += n;
      }
      // Nombre total d'épisodes TMDB si le détail par saison manque.
      if (whole && episodes === 0 && extra?.episodes) episodes = extra.episodes;
      if (!whole) {
        for (const key of seenBySeries.get(e.tmdbId) ?? []) {
          const [s, ep] = key.split("-").map(Number);
          if (watched.has(s)) continue;
          const total = counts.get(s) ?? null;
          if (total != null && ep > total) continue;
          episodes += 1;
        }
      }
      watchedEpisodes += episodes;
      const finished =
        (totalSeasons != null && totalSeasons > 0 && watched.size >= totalSeasons) ||
        (whole && totalSeasons != null && totalSeasons > 0);
      if (finished) finishedSeries += 1;
      // Avancement de la série et temps passé devant.
      const totalEpisodes =
        extra?.episodes ??
        (counts.size > 0 ? [...counts.values()].reduce<number>((sum, n) => sum + (n ?? 0), 0) : null);
      if (extra?.episodeRuntime && episodes > 0) {
        runtimeMinutes += episodes * extra.episodeRuntime;
        const wy = watchYearOf(e.watchedAt);
        if (wy != null) minutesByYear.set(wy, (minutesByYear.get(wy) ?? 0) + episodes * extra.episodeRuntime);
      }
      const state: SeriesProgress["state"] = activeState.get(e.tmdbId) ?? "done";
      if (state === "watching") watchingSeries += 1;
      if (state === "stopped") stoppedSeries += 1;
      const remainingEpisodes =
        totalEpisodes != null && totalEpisodes >= episodes ? totalEpisodes - episodes : null;
      if (state === "watching" && remainingEpisodes != null) episodesRemaining += remainingEpisodes;
      const watchMinutes = extra?.episodeRuntime && episodes > 0 ? episodes * extra.episodeRuntime : null;
      seriesProgress.push({
        tmdbId: e.tmdbId,
        title: e.title,
        poster: e.poster ?? null,
        rating: e.rating ?? null,
        watchedSeasons: seasons.length,
        totalSeasons: totalSeasons,
        watchedEpisodes: episodes,
        totalEpisodes,
        state,
        remainingEpisodes,
        watchMinutes,
      });
    }
    seriesProgress.sort(
      (a, b) =>
        b.watchedEpisodes - a.watchedEpisodes ||
        (b.totalEpisodes ?? 0) - (a.totalEpisodes ?? 0) ||
        a.title.localeCompare(b.title, "fr"),
    );

    // Notes données aux saisons (page séries).
    const entryById = new Map(entries.map((e) => [e.tmdbId, e]));
    const ratedSeasons: SeasonRating[] = [];
    for (const row of series.seasons) {
      if (row.rating == null || row.rating <= 0 || row.season < 1) continue;
      const entry = entryById.get(row.tmdbId);
      if (!entry) continue;
      ratedSeasons.push({
        tmdbId: row.tmdbId,
        title: entry.title,
        season: row.season,
        rating: row.rating,
        poster: entry.poster ?? null,
      });
    }
    if (ratedSeasons.length > 0) {
      const average = ratedSeasons.reduce((sum, s) => sum + s.rating, 0) / ratedSeasons.length;
      const best = [...ratedSeasons]
        .sort((a, b) => b.rating - a.rating || a.season - b.season || a.title.localeCompare(b.title, "fr"))
        .slice(0, 5);
      const bestKeys = new Set(best.map((s) => `${s.tmdbId}-${s.season}`));
      const worst = [...ratedSeasons]
        .filter((s) => !bestKeys.has(`${s.tmdbId}-${s.season}`))
        .sort((a, b) => a.rating - b.rating || a.season - b.season || a.title.localeCompare(b.title, "fr"))
        .slice(0, 3);
      const numberMap = new Map<number, { count: number; sum: number }>();
      for (const s of ratedSeasons) {
        const cur = numberMap.get(s.season) ?? { count: 0, sum: 0 };
        cur.count += 1;
        cur.sum += s.rating;
        numberMap.set(s.season, cur);
      }
      const byNumber = [...numberMap.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([season, v]) => ({ season, count: v.count, average: v.sum / v.count }));
      seasonRatings = { count: ratedSeasons.length, average, best, worst, byNumber };
    }
  }

  // Coups de cœur : part, genres et pays des titres marqués d'un cœur.
  const favoritesList = entries.filter((e) => e.favorite);
  const favGenres = new Map<string, number>();
  const favCountries = new Map<string, number>();
  for (const e of favoritesList) {
    for (const g of new Set(e.genres.map((x) => x.trim()))) {
      if (g) favGenres.set(g, (favGenres.get(g) ?? 0) + 1);
    }
    const country = e.countryName?.trim();
    if (country) favCountries.set(country, (favCountries.get(country) ?? 0) + 1);
  }
  const topEntries = (map: Map<string, number>, limit: number) =>
    [...map.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort(byCount)
      .slice(0, limit);
  const favoriteStats: FavoriteStats = {
    share: total > 0 ? favoritesList.length / total : null,
    genres: topEntries(favGenres, 3),
    countries: topEntries(favCountries, 3),
    top: [...favoritesList]
      .sort(
        (a, b) =>
          (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title, "fr"),
      )
      .slice(0, 8)
      .map((e) => ({ tmdbId: e.tmdbId, title: e.title, poster: e.poster ?? null, rating: e.rating ?? null })),
  };
  const rewatchedList = entries.filter((e) => (e.rewatchCount ?? 0) > 0);
  const rewatched: RewatchStats = {
    titles: rewatchedList.length,
    extraViews: rewatchedList.reduce((sum, e) => sum + (e.rewatchCount ?? 0), 0),
  };

  // Rythme : jour, week-end, mois, régularité.
  const dayTotal = weekdayCounts.reduce((sum, n) => sum + n, 0);
  let topWeekday: number | null = null;
  for (let i = 0; i < 7; i++) {
    if (weekdayCounts[i] === 0) continue;
    if (topWeekday == null || weekdayCounts[i] > weekdayCounts[topWeekday]) topWeekday = i;
  }
  let topMonth: { month: number; count: number } | null = null;
  for (const m of monthMap.entries()) {
    if (m[1] <= 0) continue;
    if (topMonth == null || m[1] > topMonth.count) topMonth = { month: m[0], count: m[1] };
  }
  const sortedMonthKeys = [...monthKeys].sort((a, b) => a - b);
  let longestMonthStreak = 0;
  let streak = 0;
  let previousKey: number | null = null;
  for (const key of sortedMonthKeys) {
    streak = previousKey != null && key === previousKey + 1 ? streak + 1 : 1;
    if (streak > longestMonthStreak) longestMonthStreak = streak;
    previousKey = key;
  }
  const rhythm: RhythmStats = {
    datedDays,
    weekdays: weekdayCounts,
    weekendShare: dayTotal > 0 ? (weekdayCounts[5] + weekdayCounts[6]) / dayTotal : null,
    topWeekday,
    topWeekdayCount: topWeekday != null ? weekdayCounts[topWeekday] : 0,
    topMonth,
    activeMonths: sortedMonthKeys.length,
    longestMonthStreak,
    years: [...monthByYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, months]) => ({ year, months })),
  };
  const watchHoursByYear = [...minutesByYear.entries()]
    .filter(([, minutes]) => minutes > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([year, minutes]) => ({ year, hours: Math.round(minutes / 60) }));

  const average = averageOf(entries);
  const stats: WatchedStats = {
    count: total,
    rated: rated.length,
    unrated: total - rated.length,
    average,
    favorites: entries.filter((e) => e.favorite).length,
    recentReleases: recentReleases.slice(0, 8),
    watchHours: Math.round(runtimeMinutes / 60),
    watchSeasons: seasonsCount,
    watchedSeasons,
    watchedEpisodes,
    finishedSeries,
    watchingSeries,
    stoppedSeries,
    episodesRemaining,
    seriesProgress,
    seasonRatings,
    favoriteStats,
    rewatched,
    rhythm,
    watchHoursByYear,
    ratings,
    genres,
    directors,
    countries,
    countryCodes: [...countryCodeSet].sort(),
    countryCounts: Object.fromEntries(countryCodeMap),
    decades,
    dated,
    watchYears,
    watchMonths,
    oldest,
    newest,
    ratingProfile: buildRatingProfile(ratings, rated.length, average),
    genreTastes: buildGenreTastes(entries, average),
    directorFavorites: buildDirectorFavorites(directorMap).map(withDirectorMeta),
    actors,
    highlights: buildHighlights(entries, kind, extras),
    portrait: [],
  };
  stats.portrait = buildPortrait(stats, kind);
  return stats;
}
