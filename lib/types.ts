export type MediaKind = "film" | "tv";

/** Format interne unique, produit par Letterboxd, TV Time, Trakt et la démo. */
export type RawTitle = {
  title: string;
  year: number | null;
  /** Note sur 10 (films : étoiles x2). */
  rating: number | null;
  watchedAt?: string | null;
  sourceId?: string | null;
  poster?: string | null;
  /** Coup de cœur (like Letterboxd). */
  favorite?: boolean;
};

export type ScrapedProfile = {
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  filmsCount: number | null;
  titles: RawTitle[];
  /** false si une page de l'historique n'a pas pu être lue. */
  historyComplete?: boolean;
};

export type EnrichedTitle = RawTitle & {
  tmdbId: number;
  poster: string | null;
  genres: string[];
  countryCode: string | null;
  countryName: string | null;
  /** Réalisateur (film) ou créateur (série), quand TMDB le donne. */
  director?: string | null;
  /** Nombre de séances supplémentaires après la première (vu 2 fois = 1). */
  rewatchCount?: number;
  /** Film vu au cinéma. */
  cinema?: boolean;
  /** Souvenir de séance (texte libre court). */
  cinemaNote?: string | null;
};

export type Provider = {
  code: string;
  name: string;
  type: "flatrate" | "free" | "ads";
  logo?: string | null;
};

export type SuggestionView = {
  id: string;
  tmdbId: number;
  mediaKind: MediaKind;
  title: string;
  year: number | null;
  poster: string | null;
  overview: string | null;
  genres: string[];
  countryCode: string | null;
  countryName: string | null;
  /** Réalisateur (film) ou créateur (série), quand TMDB le donne. */
  director?: string | null;
  /** Identifiant TMDB du réalisateur ou du créateur, pour le lien vers sa fiche. */
  directorId?: number | null;
  providers: Provider[];
  score: number;
  reason: string;
  common: string;
  seedTitle: string | null;
  seedRating: number | null;
  voteAverage: number;
  popularity: number;
  tmdbLink: string | null;
  /** Le titre est dans la watchlist du propriétaire. */
  inWatchlist?: boolean;
  /** Titre de la démo (identifiant TMDB fictif, sans fiche réelle). */
  demo?: boolean;
};

export type ProfileView = {
  id: string;
  kind: MediaKind;
  source: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  fetchedAt: Date | string;
  totalCount: number | null;
  historyRead: number;
  historyComplete: boolean;
  /** Des notes ont changé depuis le dernier calcul des recommandations. */
  prefsDirty: boolean;
  lastError: string | null;
  entries: EnrichedTitle[];
  watchlist: { tmdbId: number; title: string; year: number | null }[];
};
