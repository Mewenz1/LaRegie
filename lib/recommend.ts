import type { EnrichedTitle, MediaKind } from "./types";

/**
 * Moteur de recommandation — fonctions pures, testables sans réseau.
 *
 * Score de correspondance (0–100), en deux temps.
 *
 * FILMS — les composantes sont relatives à la moyenne des notes du profil
 * (0,5 = niveau habituel de la personne, 1 = 1,5 point/10 au-dessus, 0 = 1,5
 * point/10 en dessous). Un profil sévère et un profil généreux obtiennent
 * donc les mêmes pourcentages pour un même écart de goût.
 *
 * 1. Signal pondéré, chaque composante entre 0 et 1, centrée sur 0,5 :
 *   30 % goût             (moyenne des notes du profil pour les genres du candidat,
 *                          comparée à la moyenne du profil ; 0,4 si aucun genre connu)
 *   25 % affinité de genre (60 % meilleur genre, 40 % moyenne des genres ;
 *                          genre inconnu = 0,3)
 *   25 % affinité de pays  (note moyenne du pays, lissée vers la moyenne du profil
 *                          quand le pays a peu de films, puis comparée à cette moyenne)
 *   20 % qualité          (50 % note TMDB, 50 % note Letterboxd ; chacune est une
 *                          moyenne bayésienne : le nombre de votes la rend fiable)
 *
 * Phase B — quand au moins 5 entrées ont un réalisateur :
 *   25 % goût · 20 % genre · 20 % pays · 15 % réalisateur · 20 % qualité
 *   (réalisateur : moyenne de ses films comparée à la moyenne du profil ;
 *   réalisateur inconnu = 0,3)
 *
 * 2. Conversion en pourcentage : courbe logistique centrée sur 0,44
 *    (50 % = seuil de recommandation, le goût moyen du profil vaut environ
 *    62 %, le haut de liste approche 85 %). Un titre à contre-courant descend
 *    sous 40 %.
 *
 * SÉRIES — le réalisateur (créateur) ne compte pas. Le goût, les genres, la
 * qualité et la popularité comptent : 30 % goût · 22 % genres · 9 % pays ·
 * 27 % qualité (note TMDB + note communautaire Series Graph) · 12 % popularité
 * TMDB. Comme pour les films, le goût et le pays sont relatifs à la moyenne
 * des notes du profil : un profil sévère et un profil généreux obtiennent des
 * pourcentages comparables. La popularité (échelle logarithmique, 100 = 1)
 * fait remonter les séries connues et écarte les séries confidentielles.
 * Conversion par courbe logistique centrée sur 0,62 (50 % = seuil de
 * recommandation, le haut de liste approche 95 %).
 *
 * Les notes de Letterboxd pèsent déjà dans le goût (genreNote), donc le consensus
 * des graines ne fait plus partie de la somme. Il sert seulement au texte de
 * raison et au départage de deux scores égaux.
 */

export type Affinities = {
  genres: Map<string, number>;
  countries: Map<string, number>;
  /** Affinité de réalisateur, pondérée par la note (même règle que les genres). */
  directors: Map<string, number>;
  /** Note moyenne du profil pour chaque réalisateur, lissée vers la moyenne du profil. */
  directorNote: Map<string, number>;
  /** Note moyenne du profil sur 10 pour chaque genre (étoiles x2). */
  genreNote: Map<string, number>;
  /** Note moyenne du profil sur 10 pour chaque pays, ramenée vers la moyenne du profil. */
  countryNote: Map<string, number>;
  /** Note moyenne de tout le profil sur 10. */
  profileNote: number;
  maxGenre: number;
  maxDirector: number;
  /** Nombre d'entrées avec un réalisateur : sous 5, on garde les poids de la phase A. */
  directorCount: number;
};

export function buildAffinities(entries: EnrichedTitle[]): Affinities {
  const genres = new Map<string, number>();
  const countries = new Map<string, number>();
  const directors = new Map<string, number>();
  const noteSum = new Map<string, number>();
  const noteCount = new Map<string, number>();
  const countryNoteSum = new Map<string, number>();
  const countryNoteCount = new Map<string, number>();
  const directorNoteSum = new Map<string, number>();
  const directorNoteCount = new Map<string, number>();
  let noteTotal = 0;
  let noteEntries = 0;
  let directorCount = 0;
  for (const entry of entries) {
    // Un titre vu sans note ne compte pas dans les recommandations.
    if (entry.rating == null) continue;
    // Les titres les mieux notés pèsent plus lourd dans l'affinité.
    const weight = Math.max(0.4, entry.rating / 10);
    noteTotal += entry.rating;
    noteEntries++;
    for (const genre of entry.genres) {
      genres.set(genre, (genres.get(genre) ?? 0) + weight);
      noteSum.set(genre, (noteSum.get(genre) ?? 0) + entry.rating);
      noteCount.set(genre, (noteCount.get(genre) ?? 0) + 1);
    }
    if (entry.countryName) {
      countries.set(entry.countryName, (countries.get(entry.countryName) ?? 0) + weight);
      countryNoteSum.set(entry.countryName, (countryNoteSum.get(entry.countryName) ?? 0) + entry.rating);
      countryNoteCount.set(entry.countryName, (countryNoteCount.get(entry.countryName) ?? 0) + 1);
    }
    if (entry.director) {
      directors.set(entry.director, (directors.get(entry.director) ?? 0) + weight);
      directorNoteSum.set(entry.director, (directorNoteSum.get(entry.director) ?? 0) + entry.rating);
      directorNoteCount.set(entry.director, (directorNoteCount.get(entry.director) ?? 0) + 1);
      directorCount++;
    }
  }
  const genreNote = new Map<string, number>();
  for (const [genre, sum] of noteSum) genreNote.set(genre, sum / (noteCount.get(genre) ?? 1));

  // Moyenne par pays, ramenée vers la moyenne du profil quand le pays a peu de films :
  // un pays vu une seule fois ne devient pas le meilleur pays du profil.
  const COUNTRY_PRIOR_FILMS = 5;
  const profileNote = noteEntries ? noteTotal / noteEntries : 7;
  const countryNote = new Map<string, number>();
  for (const name of countries.keys()) {
    const count = countryNoteCount.get(name) ?? 0;
    const sum = countryNoteSum.get(name) ?? 0;
    countryNote.set(name, (sum + COUNTRY_PRIOR_FILMS * profileNote) / (count + COUNTRY_PRIOR_FILMS));
  }

  // Moyenne par réalisateur, lissée vers la moyenne du profil (poids d'un film).
  const directorNote = new Map<string, number>();
  for (const name of directors.keys()) {
    const count = directorNoteCount.get(name) ?? 0;
    const sum = directorNoteSum.get(name) ?? 0;
    directorNote.set(name, (sum + profileNote) / (count + 1));
  }

  return {
    genres,
    countries,
    directors,
    directorNote,
    genreNote,
    countryNote,
    profileNote,
    maxGenre: Math.max(1, ...genres.values()),
    maxDirector: Math.max(1, ...directors.values()),
    directorCount,
  };
}

export type SeedLink = {
  title: string;
  rating: number;
  genres: string[];
  countryName: string | null;
  /** Graine ajoutée sans note : le texte ne parle pas d'étoiles. */
  unrated?: boolean;
};

export type Candidate = {
  tmdbId: number;
  title: string;
  year: number | null;
  genres: string[];
  countryName: string | null;
  director?: string | null;
  directorId?: number | null;
  voteAverage: number;
  voteCount: number;
  /** Note moyenne Letterboxd sur 5, quand la page existe. */
  letterboxd?: { rating: number; count: number } | null;
  /** Note communautaire Series Graph sur 10, quand elle existe (séries). */
  seriesGraph?: { rating: number; count: number } | null;
  /** Popularité TMDB (séries) : les séries connues passent devant les inconnues. */
  popularity?: number;
  seeds: SeedLink[];
  kind?: MediaKind;
};

/** En dessous, une série n'a pas assez de votes pour être conseillée. */
export const TV_MIN_VOTES = 100;
/** En dessous, une série est trop peu connue sur TMDB pour être conseillée. */
export const TV_MIN_POPULARITY = 8;

export type Scored = Candidate & {
  score: number;
  reason: string;
  common: string;
  bestSeed: SeedLink | null;
};

export function formatRating(rating: number, kind: MediaKind): string {
  // Les films s'affichent en étoiles par demi-pas (8,5/10 -> 4,5★).
  const n = kind === "film" ? Math.round(rating) / 2 : rating;
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}

/**
 * Affinité de genre : 60 % du meilleur genre, 40 % de la moyenne.
 * Un troisième genre inconnu ne divise donc plus tout le score.
 */
function genreAffinity(genres: string[], affinities: Affinities): number {
  if (genres.length === 0) return 0.25;
  const scores = genres.map((g) => Math.min(1, (affinities.genres.get(g) ?? 0) / affinities.maxGenre));
  const best = Math.max(...scores);
  if (best === 0) return 0;
  const mean = scores.reduce((acc, s) => acc + s, 0) / scores.length;
  return Math.min(1, best * 0.6 + mean * 0.4);
}

/**
 * Affinité de pays : moyenne des notes du pays, comparée à la moyenne du profil.
 * Un petit pays très aimé passe donc devant un gros pays moyen.
 */
function countryAffinity(countryName: string | null, affinities: Affinities): number {
  // Titre sans pays : petite valeur neutre, pour ne pas le punir.
  if (!countryName) return 0.15;
  const note = affinities.countryNote.get(countryName);
  // Pays jamais vu dans le profil : neutre, comme un genre inconnu.
  if (note == null) return 0.4;
  return relativeNote(note, affinities);
}

/** Nombre de votes du film moyen, et note moyenne TMDB, pour la moyenne bayésienne. */
const QUALITY_PRIOR_VOTES = 750;
const QUALITY_PRIOR_NOTE = 6.9;
/** Même idée pour Letterboxd : note moyenne 3,3/5, poids de 2 000 notes. */
const LETTERBOXD_PRIOR_COUNT = 2000;
const LETTERBOXD_PRIOR_NOTE = 3.3;
/** Series Graph : note communautaire sur 10, moyenne 7,5, poids de 200 votes. */
const SERIES_GRAPH_PRIOR_COUNT = 200;
const SERIES_GRAPH_PRIOR_NOTE = 7.5;

/** Moyenne bayésienne : la note compte, le nombre de votes la rend fiable. */
function bayesian(note: number, count: number, priorNote: number, priorCount: number): number {
  return (count * note + priorCount * priorNote) / (count + priorCount);
}

/**
 * Qualité : moitié TMDB, moitié deuxième note, chacune sur 10 et lissée.
 * Films : Letterboxd (sur 5, ramenée sur 10). Séries : Series Graph (sur 10).
 * Une note de 9 avec 60 votes ne bat plus une note de 8 avec 50 000 votes.
 * Sans deuxième note, on garde la note TMDB seule.
 */
function quality(
  voteAverage: number,
  voteCount: number,
  letterboxd?: { rating: number; count: number } | null,
  seriesGraph?: { rating: number; count: number } | null,
): number {
  const note = Math.min(10, Math.max(0, voteAverage));
  const tmdb = bayesian(note, Math.max(0, voteCount), QUALITY_PRIOR_NOTE, QUALITY_PRIOR_VOTES);
  if (seriesGraph && seriesGraph.rating > 0) {
    const sg = bayesian(
      Math.min(10, Math.max(0, seriesGraph.rating)),
      Math.max(0, seriesGraph.count),
      SERIES_GRAPH_PRIOR_NOTE,
      SERIES_GRAPH_PRIOR_COUNT,
    );
    return Math.min(1, Math.max(0, (tmdb * 0.5 + sg * 0.5) / 10));
  }
  if (!letterboxd || !(letterboxd.count >= 0) || !(letterboxd.rating > 0)) {
    return Math.min(1, Math.max(0, tmdb / 10));
  }
  const lbNote = Math.min(10, Math.max(0, letterboxd.rating * 2));
  const lb = bayesian(lbNote, Math.max(0, letterboxd.count), LETTERBOXD_PRIOR_NOTE * 2, LETTERBOXD_PRIOR_COUNT);
  return Math.min(1, Math.max(0, (tmdb * 0.5 + lb * 0.5) / 10));
}

/**
 * Popularité TMDB sur 0–1 : 100 de popularité = 1, 10 = 0,7 environ, 1 = 0,3.
 * Sans valeur, on reste neutre (0,5).
 */
function popularityFactor(popularity?: number): number {
  if (popularity == null) return 0.5;
  return Math.min(1, Math.max(0, Math.log10(1 + Math.max(0, popularity)) / Math.log10(101)));
}

/** Score minimum affiché : sous 50 %, un titre n'est pas une recommandation. */
export const MIN_SCORE = 50;

/** Séries : 0,62 -> 50 %, 0,70 -> 83 %, 1 -> 99 %. */
const SCORE_CENTER = 0.62;
const SCORE_SLOPE = 20;

export function toPercent(raw: number): number {
  const pct = 100 / (1 + Math.exp(-SCORE_SLOPE * (raw - SCORE_CENTER)));
  return Math.round(Math.min(99, Math.max(1, pct)));
}

/** Films : 50 % = seuil de recommandation, goût moyen du profil vers 62 %, 1 = 99 %. */
const FILM_CENTER = 0.44;
const FILM_SLOPE = 8;

export function filmPercent(raw: number): number {
  const pct = 100 / (1 + Math.exp(-FILM_SLOPE * (raw - FILM_CENTER)));
  return Math.round(Math.min(99, Math.max(1, pct)));
}

/** Écart de note (sur 10) qui amène de 0,5 à 1 ou 0. */
const FILM_SPREAD = 1.5;

/** Compare une note à la moyenne du profil : 0,5 au niveau habituel, 1 à +1,5 point/10. */
function relativeNote(note: number, affinities: Affinities): number {
  return Math.min(1, Math.max(0, 0.5 + (note - affinities.profileNote) / FILM_SPREAD));
}

/** Ancien nom, gardé pour les films. */
const filmRelative = relativeNote;

/** Goût film : notes des genres du candidat comparées à la moyenne du profil. */
function filmTaste(candidate: Candidate, affinities: Affinities): number {
  const notes = candidate.genres
    .map((genre) => affinities.genreNote.get(genre))
    .filter((note): note is number => note != null);
  if (notes.length === 0) return 0.4;
  const mean = notes.reduce((acc, note) => acc + note, 0) / notes.length;
  return filmRelative(mean, affinities);
}

/** Affinité de genre film : 60 % meilleur genre, 40 % moyenne ; genre inconnu = 0,3. */
function filmGenreAffinity(genres: string[], affinities: Affinities): number {
  if (genres.length === 0) return 0.3;
  const scores = genres.map((genre) => {
    const note = affinities.genreNote.get(genre);
    return note == null ? 0.3 : filmRelative(note, affinities);
  });
  const best = Math.max(...scores);
  const mean = scores.reduce((acc, s) => acc + s, 0) / scores.length;
  return Math.min(1, best * 0.6 + mean * 0.4);
}

/** Affinité de pays film : note du pays comparée à la moyenne du profil. */
function filmCountryAffinity(countryName: string | null, affinities: Affinities): number {
  if (!countryName) return 0.35;
  const note = affinities.countryNote.get(countryName);
  if (note == null) return 0.4;
  return filmRelative(note, affinities);
}

/** Affinité de réalisateur film : moyenne de ses films comparée à la moyenne du profil. */
function filmDirectorAffinity(director: string | null | undefined, affinities: Affinities): number {
  if (!director) return 0.3;
  const note = affinities.directorNote.get(director);
  if (note == null) return 0.3;
  return filmRelative(note, affinities);
}

/** Qualité film : note lissée TMDB + Letterboxd, autour de 7,2/10 = 0,5. */
function filmQuality(candidate: Candidate): number {
  const q = quality(candidate.voteAverage, candidate.voteCount, candidate.letterboxd, null);
  return Math.min(1, Math.max(0, 0.5 + (q - 0.72) / 0.24));
}

function consensus(seeds: SeedLink[]): number {
  const weight = seeds.reduce((acc, s) => acc + Math.max(0.4, Math.min(1, s.rating / 10)), 0);
  return Math.min(1, weight / 2.5);
}

/**
 * Goût : moyenne des notes du profil sur les genres du candidat,
 * comparée à la moyenne du profil (0,5 au niveau habituel).
 * Aucun genre connu : 0,4 (neutre).
 */
export function taste(candidate: Candidate, affinities: Affinities): number {
  const notes = candidate.genres
    .map((genre) => affinities.genreNote.get(genre))
    .filter((note): note is number => note != null);
  if (notes.length === 0) return 0.4;
  const mean = notes.reduce((acc, note) => acc + note, 0) / notes.length;
  return relativeNote(mean, affinities);
}

export type ScorePartKey = "taste" | "genres" | "countries" | "director" | "quality" | "popularity";

export type ScorePart = {
  key: ScorePartKey;
  label: string;
  /** Part dans le score total (0 à 1). */
  weight: number;
  /** Valeur de la composante (0 à 1). */
  value: number;
  /** Explication courte et chiffrée. */
  detail: string;
};

export type ScoreBreakdown = { score: number; parts: ScorePart[] };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const fmt1 = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt0 = (n: number) => Math.round(n).toLocaleString("fr-FR");

function qualityDetail(candidate: Candidate): string {
  const tmdb = `TMDB ${fmt1(candidate.voteAverage)}/10 (${fmt0(candidate.voteCount)} votes)`;
  if ((candidate.kind ?? "film") === "tv") {
    return candidate.seriesGraph && candidate.seriesGraph.rating > 0
      ? `${tmdb} · Series Graph ${fmt1(candidate.seriesGraph.rating)}/10`
      : `${tmdb} · sans note Series Graph`;
  }
  return candidate.letterboxd && candidate.letterboxd.rating > 0
    ? `${tmdb} · Letterboxd ${fmt1(candidate.letterboxd.rating)}/5 (${fmt0(candidate.letterboxd.count)} notes)`
    : `${tmdb} · sans note Letterboxd`;
}

/** Détail chiffré du score : mêmes composantes et mêmes poids que scoreCandidate. */
export function scoreBreakdown(candidate: Candidate, affinities: Affinities): ScoreBreakdown {
  const kind = candidate.kind ?? "film";
  const parts: ScorePart[] = [];
  let score: number;
  if (kind === "tv") {
    const t = clamp01(taste(candidate, affinities));
    const g = clamp01(genreAffinity(candidate.genres, affinities));
    const c = clamp01(countryAffinity(candidate.countryName, affinities));
    const q = clamp01(quality(candidate.voteAverage, candidate.voteCount, candidate.letterboxd, candidate.seriesGraph));
    const p = clamp01(popularityFactor(candidate.popularity));
    const raw = 0.3 * t + 0.22 * g + 0.09 * c + 0.27 * q + 0.12 * p;
    score = toPercent(raw);
    const knownGenres = candidate.genres.filter((genre) => affinities.genreNote.has(genre));
    parts.push(
      { key: "taste", label: "Ton goût", weight: 0.3, value: t, detail: knownGenres.length ? `Genres notés : ${knownGenres.join(", ")}` : "Aucun genre connu dans ton historique" },
      { key: "genres", label: "Genres", weight: 0.22, value: g, detail: candidate.genres.length ? candidate.genres.join(", ") : "Genres inconnus" },
      { key: "countries", label: "Pays", weight: 0.09, value: c, detail: candidate.countryName ? `Pays : ${candidate.countryName}` : "Pays inconnu" },
      { key: "quality", label: "Qualité", weight: 0.27, value: q, detail: qualityDetail(candidate) },
      { key: "popularity", label: "Popularité TMDB", weight: 0.12, value: p, detail: `Popularité ${fmt1(candidate.popularity ?? 0)}` },
    );
  } else {
    const withDirector = affinities.directorCount >= 5;
    const t = clamp01(filmTaste(candidate, affinities));
    const g = clamp01(filmGenreAffinity(candidate.genres, affinities));
    const c = clamp01(filmCountryAffinity(candidate.countryName, affinities));
    const q = clamp01(filmQuality(candidate));
    const d = withDirector ? clamp01(filmDirectorAffinity(candidate.director, affinities)) : 0;
    const raw = withDirector
      ? 0.25 * t + 0.2 * g + 0.2 * c + 0.15 * d + 0.2 * q
      : 0.3 * t + 0.25 * g + 0.25 * c + 0.2 * q;
    score = filmPercent(raw);
    const knownGenres = candidate.genres.filter((genre) => affinities.genreNote.has(genre));
    const directorNote = candidate.director ? affinities.directorNote.get(candidate.director) : undefined;
    parts.push(
      { key: "taste", label: "Ton goût", weight: withDirector ? 0.25 : 0.3, value: t, detail: knownGenres.length ? `Genres notés : ${knownGenres.join(", ")}` : "Aucun genre connu dans ton historique" },
      { key: "genres", label: "Genres", weight: withDirector ? 0.2 : 0.25, value: g, detail: candidate.genres.length ? candidate.genres.join(", ") : "Genres inconnus" },
      { key: "countries", label: "Pays", weight: withDirector ? 0.2 : 0.25, value: c, detail: candidate.countryName ? `Pays : ${candidate.countryName}` : "Pays inconnu" },
    );
    if (withDirector) {
      parts.push({
        key: "director",
        label: "Réalisateur",
        weight: 0.15,
        value: d,
        detail: candidate.director
          ? `Réalisateur : ${candidate.director}${directorNote != null ? ` (ta moyenne ${fmt1(directorNote)}/10)` : ""}`
          : "Réalisateur inconnu",
      });
    }
    parts.push({ key: "quality", label: "Qualité", weight: 0.2, value: q, detail: qualityDetail(candidate) });
  }
  return { score, parts };
}

export function scoreCandidate(candidate: Candidate, affinities: Affinities): Scored {
  const { score } = scoreBreakdown(candidate, affinities);
  const bestSeed = [...candidate.seeds].sort((a, b) => b.rating - a.rating)[0] ?? null;
  return {
    ...candidate,
    score,
    bestSeed,
    reason: buildReason(bestSeed, candidate, candidate.kind ?? "film"),
    common: buildCommon(bestSeed, candidate, affinities),
  };
}

/** « Parce que tu as mis 5★ à Portrait de la jeune fille en feu (Drame, Portugal) » */
export function buildReason(seed: SeedLink | null, candidate: Candidate, kind: MediaKind = "film"): string {
  if (!seed) return `Sélection proche de tes goûts (${candidate.genres.slice(0, 2).join(", ") || "cinéma"})`;
  const where = [seed.genres[0], seed.countryName].filter(Boolean).join(", ");
  if (seed.unrated) return `Comme ${seed.title}${where ? ` (${where})` : ""}, que tu viens d'ajouter`;
  const note = kind === "film" ? `${formatRating(seed.rating, "film")}★` : `${formatRating(seed.rating, "tv")}/10`;
  return `Parce que tu as mis ${note} à ${seed.title}${where ? ` (${where})` : ""}`;
}

export const COMMON_PHRASES: Record<string, string> = {
  Drame: "Le même goût des récits intimes qui prennent leur temps.",
  Horreur: "Une tension qui monte sans effets gratuits.",
  Thriller: "Le même plaisir d'un suspense qui ne lâche pas.",
  "Science-fiction": "Une science-fiction à idées, pas seulement à effets.",
  Comédie: "L'humour comme manière de dire le réel.",
  Animation: "Une animation qui prend ses images au sérieux.",
  Documentaire: "Le réel filmé avec un vrai point de vue.",
  Romance: "Des histoires d'amour qui résistent au cliché.",
  Crime: "Le crime comme radiographie d'une société.",
  Mystère: "Un mystère qui se regarde autant qu'il se résout.",
  Guerre: "La guerre vue à hauteur d'humain.",
  Western: "Un genre classique, revisité avec ses propres codes.",
  Fantastique: "Le fantastique comme langage du réel.",
  Histoire: "Une période racontée par ceux qui la vivent.",
  Famille: "Un film qui parle à tous les âges.",
  Musique: "La musique au centre, jamais décorative.",
  Aventure: "Le goût du large et des trajectoires imprévues.",
  Action: "Une mise en scène qui fait corps avec l'action.",
};

export function buildCommon(seed: SeedLink | null, candidate: Candidate, affinities: Affinities): string {
  if (!seed) return "Un titre qui revient souvent dans des listes proches de tes goûts.";
  const shared = candidate.genres.find((g) => seed.genres.includes(g) && affinities.genres.has(g));
  const phrase = shared ? COMMON_PHRASES[shared] : undefined;
  const country =
    seed.countryName && candidate.countryName && seed.countryName === candidate.countryName
      ? ` Même ancrage : ${candidate.countryName}.`
      : "";
  if (phrase) return phrase + country;
  if (candidate.genres.length) return `Proche de ${seed.title} : ${candidate.genres.slice(0, 2).join(" et ")}.`;
  return `Proche de ${seed.title}.`;
}

export function rankCandidates(
  candidates: Candidate[],
  entries: EnrichedTitle[],
  opts: { watched: Set<number>; watchlist: Set<number>; includeWatchlist?: boolean; minVotes?: number },
): Scored[] {
  const affinities = buildAffinities(entries);
  const minVotes = opts.minVotes ?? 20;
  return candidates
    .filter((c) => !opts.watched.has(c.tmdbId))
    .filter((c) => opts.includeWatchlist || !opts.watchlist.has(c.tmdbId))
    .filter((c) => c.voteCount >= (c.kind === "tv" ? Math.max(minVotes, TV_MIN_VOTES) : minVotes))
    .filter((c) => c.kind !== "tv" || (c.popularity ?? 0) >= TV_MIN_POPULARITY)
    .map((c) => scoreCandidate(c, affinities))
    // Le consensus ne classe plus, mais départage deux scores égaux.
    .sort((a, b) => b.score - a.score || consensus(b.seeds) - consensus(a.seeds));
}

/* ----------------- Fragment de refus / notes du profil ----------------- */

export type Stats = {
  count: number;
  rated: number;
  average: number | null;
  /** Coups de cœur : titres marqués d'un cœur (comme les likes Letterboxd). */
  favorites: number;
  /** Nombre de titres par note, de 0,5 à 5 étoiles (par pas de 0,5). */
  ratings: { stars: number; count: number }[];
  genres: { name: string; count: number }[];
  countries: { name: string; count: number }[];
  decades: { name: string; count: number }[];
};

export function computeStats(entries: EnrichedTitle[]): Stats {
  const rated = entries.filter((e) => e.rating != null);
  const genres = new Map<string, number>();
  const countries = new Map<string, number>();
  const decades = new Map<string, number>();
  for (const e of entries) {
    for (const g of e.genres) genres.set(g, (genres.get(g) ?? 0) + 1);
    if (e.countryName) countries.set(e.countryName, (countries.get(e.countryName) ?? 0) + 1);
    if (e.year) {
      const decade = `${Math.floor(e.year / 10) * 10}s`;
      decades.set(decade, (decades.get(decade) ?? 0) + 1);
    }
  }
  const sort = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([name, count]) => ({ name, count }));

  const buckets = new Map<number, number>();
  for (const e of rated) {
    const raw = e.rating ?? 0;
    if (raw <= 0) continue;
    const stars = Math.min(5, Math.max(0.5, Math.round(raw) / 2));
    buckets.set(stars, (buckets.get(stars) ?? 0) + 1);
  }
  const ratings = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((stars) => ({
    stars,
    count: buckets.get(stars) ?? 0,
  }));

  return {
    count: entries.length,
    rated: rated.length,
    average: rated.length ? rated.reduce((a, e) => a + (e.rating ?? 0), 0) / rated.length : null,
    favorites: entries.filter((e) => e.favorite).length,
    ratings,
    genres: sort(genres).slice(0, 8),
    countries: sort(countries).slice(0, 8),
    decades: sort(decades).slice(0, 6),
  };
}
