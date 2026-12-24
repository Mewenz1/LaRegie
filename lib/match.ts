import { buildAffinities, scoreCandidate, type Candidate } from "./recommend";
import type { TmdbTitle } from "./tmdb";
import type { EnrichedTitle, MediaKind } from "./types";

/**
 * Candidat de recommandation à partir de la fiche TMDB d'un titre.
 * Sans graines : le score ne dépend que du profil et du titre.
 */
export function matchCandidate(kind: MediaKind, detail: TmdbTitle): Candidate {
  return {
    tmdbId: detail.tmdbId,
    title: detail.title,
    year: detail.year,
    genres: detail.genres,
    countryName: detail.countryName,
    director: detail.director,
    kind,
    voteAverage: detail.voteAverage,
    voteCount: detail.voteCount,
    popularity: detail.popularity,
    seeds: [],
  };
}

/** Score de correspondance (1–99) d'un titre pour un profil, d'après ses entrées notées. */
export function matchScore(candidate: Candidate, entries: EnrichedTitle[]): number {
  return scoreCandidate({ ...candidate, seeds: [] }, buildAffinities(entries)).score;
}
