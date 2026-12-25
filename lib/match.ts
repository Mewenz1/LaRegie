import { letterboxdRating } from "./letterboxd-rating";
import { buildAffinities, scoreCandidate, type Affinities, type Candidate } from "./recommend";
import { seriesGraphRatings, type SeriesGraphRating } from "./seriesgraph";
import { getTitle, type TmdbTitle } from "./tmdb";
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

/**
 * Score de correspondance (1–99) d'un titre pour un profil, d'après ses entrées notées.
 * Version synchrone, sans note externe (Letterboxd / Series Graph).
 */
export function matchScore(candidate: Candidate, entries: EnrichedTitle[]): number {
  return scoreCandidate({ ...candidate, seeds: [] }, buildAffinities(entries)).score;
}

/** Score canonique d'un candidat déjà complet (fiche TMDB + note externe). */
export function canonicalScore(candidate: Candidate, affinities: Affinities): number {
  return scoreCandidate({ ...candidate, seeds: [] }, affinities).score;
}

/**
 * Complète un candidat avec la note externe complète :
 * Letterboxd pour les films, Series Graph pour les séries.
 * Les deux passent par leur cache (30 jours pour Letterboxd, 12 h pour Series Graph).
 */
export async function attachCanonicalRatings(candidate: Candidate, kind: MediaKind): Promise<Candidate> {
  if (kind === "film") {
    candidate.letterboxd = await letterboxdRating(candidate.tmdbId).catch(() => null);
  } else {
    const ratings = await seriesGraphRatings([candidate.tmdbId]).catch(() => new Map<number, SeriesGraphRating>());
    candidate.seriesGraph = ratings.get(candidate.tmdbId) ?? null;
  }
  return candidate;
}

/** Candidat canonique d'un titre : fiche TMDB complète + note externe complète. */
export async function canonicalCandidate(kind: MediaKind, detail: TmdbTitle): Promise<Candidate> {
  return attachCanonicalRatings(matchCandidate(kind, detail), kind);
}

/**
 * Candidats canoniques pour plusieurs fiches TMDB.
 * Films : Letterboxd (une requête polie à la fois, cache 30 jours).
 * Séries : Series Graph en un seul lot (cache 12 h).
 */
export async function canonicalCandidates(
  kind: MediaKind,
  details: TmdbTitle[],
): Promise<Map<number, Candidate>> {
  const out = new Map<number, Candidate>();
  const list = details.filter((d) => Number.isInteger(d.tmdbId) && d.tmdbId > 0);
  if (list.length === 0) return out;
  if (kind === "tv") {
    const ratings = await seriesGraphRatings(list.map((d) => d.tmdbId)).catch(
      () => new Map<number, SeriesGraphRating>(),
    );
    for (const detail of list) {
      const candidate = matchCandidate(kind, detail);
      candidate.seriesGraph = ratings.get(detail.tmdbId) ?? null;
      out.set(detail.tmdbId, candidate);
    }
    return out;
  }
  await Promise.all(
    list.map(async (detail) => {
      out.set(detail.tmdbId, await canonicalCandidate(kind, detail));
    }),
  );
  return out;
}

/** Charge les fiches TMDB d'une liste d'identifiants (six requêtes à la fois). */
export async function loadDetails(kind: MediaKind, ids: number[], chunkSize = 6): Promise<TmdbTitle[]> {
  const unique = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
  const out: TmdbTitle[] = [];
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const found = await Promise.all(chunk.map((id) => getTitle(kind, id).catch(() => null)));
    for (const detail of found) if (detail) out.push(detail);
  }
  return out;
}

/**
 * Scores canoniques pour une liste de fiches TMDB : même fiche, mêmes notes
 * Letterboxd / Series Graph et mêmes affinités que partout ailleurs.
 */
export async function scoreTitles(
  kind: MediaKind,
  details: TmdbTitle[],
  entries: EnrichedTitle[],
  affinities?: Affinities,
): Promise<Map<number, number>> {
  const aff = affinities ?? buildAffinities(entries);
  const candidates = await canonicalCandidates(kind, details);
  const scores = new Map<number, number>();
  for (const [tmdbId, candidate] of candidates) {
    scores.set(tmdbId, canonicalScore(candidate, aff));
  }
  return scores;
}

/** Scores canoniques pour une liste d'identifiants TMDB (fiches chargées ici). */
export async function scoreTitleIds(
  kind: MediaKind,
  ids: number[],
  entries: EnrichedTitle[],
  affinities?: Affinities,
): Promise<Map<number, number>> {
  const details = await loadDetails(kind, ids);
  return scoreTitles(kind, details, entries, affinities);
}

/** Score canonique d'un seul titre (fiche déjà chargée). */
export async function scoreTitle(
  kind: MediaKind,
  detail: TmdbTitle,
  entries: EnrichedTitle[],
  affinities?: Affinities,
): Promise<number> {
  const aff = affinities ?? buildAffinities(entries);
  const candidate = await canonicalCandidate(kind, detail);
  return canonicalScore(candidate, aff);
}
