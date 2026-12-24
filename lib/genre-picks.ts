import { cacheGet, cacheSet } from "./cache";
import { countryName } from "./countries";
import { db } from "./db";
import { buildExclusions, isWatched, parseWatchedKeys, type Exclusions } from "./exclusion";
import { cachedLetterboxdRating, type LetterboxdRating } from "./letterboxd-rating";
import { getPrefs } from "./prefs";
import { parseFrProviders } from "./providers";
import { buildAffinities, COMMON_PHRASES, MIN_SCORE, TV_MIN_POPULARITY, TV_MIN_VOTES, scoreCandidate, type Affinities, type Candidate } from "./recommend";
import { seriesGraphRatings, type SeriesGraphRating } from "./seriesgraph";
import { discoverByGenre, genreCatalog, getTitle, hasTmdbKey, watchProvidersFr, type DiscoverCandidate } from "./tmdb";
import type { EnrichedTitle, MediaKind, Provider, SuggestionView } from "./types";

/**
 * Mode sans compte : propositions faites à partir des genres notés sur 10.
 * 0 = ne veut pas (genre évité), 5 = neutre, 10 = adore (genre préféré).
 * Aucun profil, aucun historique : on demande à TMDB les titres des genres
 * aimés, on garde les mieux notés, puis on ajoute les disponibilités en France.
 */

/** Nombre de titres proposés au maximum. */
export const GENRE_PICK_LIMIT = 60;
/** En dessous, un titre n'a pas assez de votes pour être conseillé. */
const MIN_VOTES = 50;
const PAGES = 2;
const PROVIDER_CHUNK = 6;
/** Même lissage que la note de qualité du moteur (lib/recommend.ts). */
const QUALITY_PRIOR_VOTES = 750;
const QUALITY_PRIOR_NOTE = 6.9;

export type GenreOption = { id: number; name: string; slug: string };

/**
 * Affinités de secours quand il n'y a pas de profil : les genres choisis
 * tiennent le rôle des goûts, avec la même formule de score que la page Recommandations.
 */
function affinitiesFromGenres(liked: { option: GenreOption; note: number }[]): Affinities {
  const genres = new Map<string, number>();
  const genreNote = new Map<string, number>();
  let maxGenre = 1;
  for (const l of liked) {
    const weight = Math.min(1, Math.max(0.1, (l.note - 5) / 5));
    genres.set(l.option.name, weight);
    genreNote.set(l.option.name, l.note);
    maxGenre = Math.max(maxGenre, weight);
  }
  return {
    genres,
    countries: new Map(),
    directors: new Map(),
    genreNote,
    countryNote: new Map(),
    profileNote: 7.5,
    maxGenre,
    maxDirector: 1,
    directorCount: 0,
  };
}

/** Note d'un genre sur 10 (0 = ne veut pas, 5 = neutre, 10 = adore). */
export type GenreNote = { slug: string; note: number };

/** Contexte de notes d'un invité (ou d'un compte) pour ce type de titre. */
export type NotesContext = {
  /** Note en étoiles (0,5 à 5) par identifiant TMDB. */
  ratedStars: Record<number, number>;
  /** Titres déjà vus ou notés, à retirer des propositions. */
  ratedIds: Set<number>;
  /** Nombre de titres notés (étoiles). */
  ratedCount: number;
  /** Titres de l'historique complet (identifiants et titre + année). */
  exclusions: Exclusions;
  /** Affinités issues des notes (null si les préférences restent à actualiser). */
  affinities: Affinities | null;
  /** Vrai si des notes ont changé depuis le dernier calcul des propositions. */
  needsRefresh: boolean;
  /** Signature du profil pour le cache (change quand les notes changent). */
  cacheKey: string;
};

export type GenrePicksResult = {
  /** Genres aimés (note > 5), avec leur note. */
  liked: { option: GenreOption; note: number }[];
  /** Genres à éviter (note < 5), avec leur note. */
  avoided: { option: GenreOption; note: number }[];
  items: SuggestionView[];
  /** Nombre total de titres trouvés (les pages suivantes arrivent au défilement). */
  total: number;
  /** Message à afficher quand TMDB manque ou ne répond pas. */
  notice?: string;
};

function parseGenres(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Contexte du propriétaire pour ce type : son profil actif (import ou notes),
 * comme sur les pages Recommandations et Noter. Sert à retirer les titres déjà
 * vus et à ajuster le classement avec ses notes.
 */
export async function loadNotesContext(kind: MediaKind, ownerId: string): Promise<NotesContext> {
  const prefs = await getPrefs(ownerId);
  const activeId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  const include = {
    entries: {
      select: {
        tmdbId: true,
        title: true,
        year: true,
        rating: true,
        poster: true,
        genres: true,
        countryCode: true,
        countryName: true,
        director: true,
      },
    },
  };
  const active = activeId
    ? await db.profile.findUnique({ where: { id: activeId }, include }).catch(() => null)
    : null;
  const profile =
    active && active.source !== "demo"
      ? active
      : await db.profile.findUnique({
          where: { kind_source_username: { kind, source: "notes", username: ownerId } },
          include,
        });
  const ratedStars: Record<number, number> = {};
  const ratedIds = new Set<number>();
  if (!profile) {
    return {
      ratedStars,
      ratedIds,
      ratedCount: 0,
      exclusions: buildExclusions([]),
      affinities: null,
      needsRefresh: false,
      cacheKey: "guest",
    };
  }
  const entries: EnrichedTitle[] = profile.entries.map((e) => ({
    tmdbId: e.tmdbId,
    title: e.title,
    year: e.year,
    rating: e.rating,
    poster: e.poster,
    genres: parseGenres(e.genres),
    countryCode: e.countryCode,
    countryName: e.countryName,
    director: e.director,
  }));
  let ratedCount = 0;
  for (const e of entries) {
    ratedIds.add(e.tmdbId);
    if (e.rating != null) {
      ratedStars[e.tmdbId] = e.rating / 2;
      ratedCount++;
    }
  }
  // Tout l'historique vu est exclu : identifiants TMDB et titres + année de secours.
  const keys = parseWatchedKeys(profile.watchedKeys);
  const exclusions = buildExclusions(keys.length ? keys : entries);
  const needsRefresh = profile.prefsDirty && entries.length > 0;
  const ratingSig = entries.reduce(
    (acc, e) => (acc * 31 + (e.rating != null ? Math.round(e.rating * 10) : -1) + (e.tmdbId % 9973)) >>> 0,
    7,
  );
  return {
    ratedStars,
    ratedIds,
    ratedCount,
    exclusions,
    affinities: entries.length > 0 && !needsRefresh ? buildAffinities(entries) : null,
    needsRefresh,
    cacheKey: `${profile.id}:${entries.length}:${ratedCount}:${ratingSig}`,
  };
}

/** Notes /10 des genres enregistrées pour ce propriétaire (compte ou invité). */
export async function loadSavedGenreNotes(kind: MediaKind, ownerId: string): Promise<Record<string, number>> {
  const row = await db.prefs
    .findUnique({ where: { id: ownerId }, select: { filmUsername: true, tvUsername: true } })
    .catch(() => null);
  return parseGenreNotesJson(kind === "film" ? row?.filmUsername : row?.tvUsername);
}

/** Enregistre les notes /10 des genres dans la ligne Prefs du propriétaire (liées au compte). */
export async function saveSavedGenreNotes(
  kind: MediaKind,
  ownerId: string,
  notes: Record<string, number>,
): Promise<void> {
  const clean: Record<string, number> = {};
  for (const [slug, value] of Object.entries(notes)) {
    const n = Number(value);
    if (!slug || !Number.isFinite(n)) continue;
    const clamped = Math.min(10, Math.max(0, Math.round(n)));
    if (clamped !== 5) clean[slug] = clamped;
  }
  const data = kind === "film" ? { filmUsername: JSON.stringify(clean) } : { tvUsername: JSON.stringify(clean) };
  await db.prefs.upsert({ where: { id: ownerId }, create: { id: ownerId, ...data }, update: data });
}

function parseGenreNotesJson(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const out: Record<string, number> = {};
    for (const [slug, v] of Object.entries(value as Record<string, unknown>)) {
      const n = Number(v);
      if (!slug || !Number.isFinite(n)) continue;
      const clamped = Math.min(10, Math.max(0, Math.round(n)));
      if (clamped !== 5) out[slug] = clamped;
    }
    return out;
  } catch {
    return {};
  }
}

/** Genres TMDB en français, triés par nom. Liste vide si TMDB ne répond pas. */
export async function genreOptions(kind: MediaKind): Promise<GenreOption[]> {
  try {
    const catalog = await genreCatalog(kind);
    return catalog
      .map(({ id, name, slug }) => ({ id, name, slug }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  } catch {
    return [];
  }
}

/**
 * Part de genre d'un titre : 60 % du genre aimé le plus fort, 40 % de la moyenne
 * des genres aimés présents. Un titre sans genre aimé vaut 0.
 */
export function genrePart(genreIds: number[], weights: Map<number, number>): { part: number; matched: number[] } {
  const matched = genreIds.filter((id) => weights.has(id));
  if (matched.length === 0) return { part: 0, matched };
  const ws = matched.map((id) => weights.get(id) ?? 0);
  const max = Math.max(...ws);
  const mean = ws.reduce((acc, w) => acc + w, 0) / ws.length;
  return { part: Math.min(1, Math.max(0, max * 0.6 + mean * 0.4)), matched };
}

/** Note de 50 à 99 : 60 % de genres aimés retrouvés, 40 % de qualité TMDB lissée. */
export function genrePickScore(part: number, voteAverage: number, voteCount: number): number {
  if (part <= 0) return 0;
  const note = Math.min(10, Math.max(0, voteAverage));
  const votes = Math.max(0, voteCount);
  const bayes = (votes * note + QUALITY_PRIOR_VOTES * QUALITY_PRIOR_NOTE) / (votes + QUALITY_PRIOR_VOTES);
  const qualityPart = Math.min(1, Math.max(0, (bayes - 5) / 4));
  return Math.round(50 + 49 * (0.6 * part + 0.4 * qualityPart));
}

/** Nombre de titres chargés d'abord, puis ajoutés par paquets au défilement. */
export const GENRE_PAGE_SIZE = 20;
const RANK_CACHE_VERSION = "v3";
const RANK_CACHE_TTL = 1000 * 60 * 60 * 6;

type RankedGenreCandidate = {
  candidate: DiscoverCandidate;
  matched: number[];
  score: number;
  names: string[];
  primary: string;
};

export async function loadGenrePicks(
  kind: MediaKind,
  genreNotes: GenreNote[],
  notes?: {
    ratedIds?: Set<number>;
    excludedIds?: Set<number>;
    affinities?: Affinities | null;
    exclusions?: Exclusions;
    cacheKey?: string;
  },
  page?: { offset?: number; limit?: number },
): Promise<GenrePicksResult> {
  const offset = Math.max(0, Math.trunc(page?.offset ?? 0));
  const limit = Math.min(GENRE_PICK_LIMIT, Math.max(1, Math.trunc(page?.limit ?? GENRE_PAGE_SIZE)));
  const catalog = await genreCatalog(kind).catch(() => []);
  const bySlug = new Map(catalog.map((g) => [g.slug, g]));
  const clean = new Map<string, number>();
  for (const entry of genreNotes) {
    const slug = entry.slug.trim().toLowerCase();
    if (!slug || !Number.isFinite(entry.note)) continue;
    clean.set(slug, Math.min(10, Math.max(0, Math.round(entry.note * 10) / 10)));
  }
  const liked = [...clean.entries()]
    .filter(([slug, note]) => note > 5 && bySlug.has(slug))
    .map(([slug, note]) => ({ option: bySlug.get(slug)!, note }));
  const avoided = [...clean.entries()]
    .filter(([slug, note]) => note < 5 && bySlug.has(slug))
    .map(([slug, note]) => ({ option: bySlug.get(slug)!, note }));

  if (liked.length === 0) return { liked, avoided, items: [], total: 0 };
  if (!hasTmdbKey()) {
    return {
      liked,
      avoided,
      items: [],
      total: 0,
      notice: "Aucune clé TMDB n'est configurée : impossible de chercher des titres par genre pour l'instant.",
    };
  }

  const likedIds = new Map(liked.map((l) => [l.option.id, (l.note - 5) / 5])); // 0,1 à 1
  const avoidedIds = new Set(avoided.map((a) => a.option.id));
  // Même moteur et mêmes poids que la page Recommandations (lib/recommend.ts).
  const affinities = notes?.affinities ?? affinitiesFromGenres(liked);
  const exclusions = notes?.exclusions ?? buildExclusions([]);
  // Plus de pages quand des titres sont déjà vus, exclus ou reclassés.
  const hasHistory = (notes?.ratedIds?.size ?? 0) > 1 || exclusions.count > 1;
  const pages = notes?.affinities || hasHistory || (notes?.excludedIds?.size ?? 0) > 0 ? 3 : PAGES;
  const genreNames = new Map(catalog.map((g) => [g.id, g.name]));

  // Le classement complet est calculé une fois puis gardé en cache : les paquets
  // suivants (au défilement) n'ont plus qu'à charger fiches et disponibilités.
  const likesKey = liked.map((l) => `${l.option.id}:${l.note}`).join(",");
  const avoidedKey = [...avoidedIds].sort((a, b) => a - b).join(",");
  const rankKey = `genre-picks:${RANK_CACHE_VERSION}:${kind}:${notes?.cacheKey ?? "guest"}:${likesKey}:${avoidedKey}:${notes?.excludedIds?.size ?? 0}:${affinities.directorCount}`;
  let ranked = await cacheGet<RankedGenreCandidate[]>(rankKey, RANK_CACHE_TTL);

  if (!ranked) {
    // Un appel par genre aimé, les genres les plus aimés d'abord : chaque genre
    // choisi apporte ses titres, et les genres les mieux notés pèsent plus au classement.
    const topLiked = [...liked].sort((a, b) => b.note - a.note).slice(0, 6);
    const batches = await Promise.all(
      topLiked.map((l) => discoverByGenre(kind, l.option.id, pages).catch(() => [])),
    );
    const listById = new Map<number, (typeof batches)[number][number]>();
    for (const batch of batches) for (const c of batch) if (!listById.has(c.tmdbId)) listById.set(c.tmdbId, c);
    const list = [...listById.values()];

    const candidates = list
      // Un titre qui porte un genre évité (note sous 5) est écarté.
      .filter((c) => !c.genreIds.some((id) => avoidedIds.has(id)))
      // Un titre déjà vu (historique du compte), noté ou exclu n'est plus proposé.
      .filter((c) => !notes?.ratedIds?.has(c.tmdbId) && !notes?.excludedIds?.has(c.tmdbId))
      .filter((c) => !isWatched(c, exclusions))
      // Mêmes critères que le reste du site : affiche, synopsis, votes suffisants.
      .filter((c) => c.poster && c.overview && c.voteCount >= (kind === "tv" ? TV_MIN_VOTES : MIN_VOTES))
      // Séries : on écarte les séries trop peu connues sur TMDB.
      .filter((c) => kind !== "tv" || c.popularity >= TV_MIN_POPULARITY)
      .map((candidate) => ({ candidate, match: genrePart(candidate.genreIds, likedIds) }))
      .filter((entry) => entry.match.matched.length > 0);

    // Note de qualité : Letterboxd déjà en cache pour les films, Series Graph pour les séries.
    const ids = candidates.map((e) => e.candidate.tmdbId);
    const letterboxd = new Map<number, LetterboxdRating>();
    if (kind === "film") {
      await Promise.all(
        ids.map(async (id) => {
          const lb = await cachedLetterboxdRating(id);
          if (lb) letterboxd.set(id, lb);
        }),
      );
    }
    const seriesGraph =
      kind === "tv" ? await seriesGraphRatings(ids).catch(() => new Map<number, SeriesGraphRating>()) : null;

    ranked = candidates
      .map((entry) => {
        const c = entry.candidate;
        const names = c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
        const candidate: Candidate = {
          tmdbId: c.tmdbId,
          title: c.title,
          year: c.year,
          genres: names,
          countryName: c.countryCode ? countryName(c.countryCode) : null,
          director: null,
          kind,
          voteAverage: c.voteAverage,
          voteCount: c.voteCount,
          popularity: c.popularity,
          letterboxd: kind === "film" ? letterboxd.get(c.tmdbId) ?? null : null,
          seriesGraph: kind === "tv" ? seriesGraph?.get(c.tmdbId) ?? null : null,
          seeds: [],
        };
        const score = scoreCandidate(candidate, affinities).score;
        const likedColors = liked.filter((l) => entry.match.matched.includes(l.option.id));
        const primary = likedColors[0]?.option.name ?? names[0] ?? "";
        return { candidate: c, matched: entry.match.matched, score, names, primary };
      })
      .filter((r) => r.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score || b.candidate.voteCount - a.candidate.voteCount)
      .slice(0, GENRE_PICK_LIMIT);
    await cacheSet(rankKey, ranked);
  }

  const total = ranked.length;
  const slice = ranked.slice(offset, offset + limit);
  if (slice.length === 0) return { liked, avoided, items: [], total };

  const providerMap = new Map<number, Provider[]>();
  const detailMap = new Map<
    number,
    { director: string | null; directorId: number | null; countryCode: string | null; countryName: string | null }
  >();
  for (let i = 0; i < slice.length; i += PROVIDER_CHUNK) {
    const chunk = slice.slice(i, i + PROVIDER_CHUNK);
    await Promise.all(
      chunk.map(async ({ candidate }) => {
        const [raw, detail] = await Promise.all([
          watchProvidersFr(kind, candidate.tmdbId).catch(() => null),
          getTitle(kind, candidate.tmdbId).catch(() => null),
        ]);
        providerMap.set(candidate.tmdbId, parseFrProviders(raw));
        detailMap.set(candidate.tmdbId, {
          director: detail?.director ?? null,
          directorId: detail?.directorId ?? null,
          countryCode: detail?.countryCode ?? candidate.countryCode,
          countryName: detail?.countryName ?? (candidate.countryCode ? countryName(candidate.countryCode) : null),
        });
      }),
    );
  }

  // Score final : même formule que la page Recommandations, avec le réalisateur de la fiche.
  const sliceIds = slice.map((r) => r.candidate.tmdbId);
  const letterboxd = new Map<number, LetterboxdRating>();
  if (kind === "film") {
    await Promise.all(
      sliceIds.map(async (id) => {
        const lb = await cachedLetterboxdRating(id);
        if (lb) letterboxd.set(id, lb);
      }),
    );
  }
  const seriesGraph =
    kind === "tv" ? await seriesGraphRatings(sliceIds).catch(() => new Map<number, SeriesGraphRating>()) : null;

  const items: SuggestionView[] = slice
    .map((item) => {
      const c = item.candidate;
      const detail = detailMap.get(c.tmdbId);
      const candidate: Candidate = {
        tmdbId: c.tmdbId,
        title: c.title,
        year: c.year,
        genres: item.names,
        countryName: detail?.countryName ?? (c.countryCode ? countryName(c.countryCode) : null),
        director: detail?.director ?? null,
        kind,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        popularity: c.popularity,
        letterboxd: kind === "film" ? letterboxd.get(c.tmdbId) ?? null : null,
        seriesGraph: kind === "tv" ? seriesGraph?.get(c.tmdbId) ?? null : null,
        seeds: [],
      };
      const score = scoreCandidate(candidate, affinities).score;
      return { item, c, detail, score };
    })
    .filter((x) => x.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || b.c.voteCount - a.c.voteCount)
    .map(({ item, c, detail, score }) => ({
      id: `genre-${kind}-${c.tmdbId}`,
      tmdbId: c.tmdbId,
      mediaKind: kind,
      title: c.title,
      year: c.year,
      poster: c.poster,
      overview: c.overview,
      genres: item.names,
      countryCode: detail?.countryCode ?? null,
      countryName: detail?.countryName ?? null,
      director: detail?.director ?? null,
      directorId: detail?.directorId ?? null,
      providers: providerMap.get(c.tmdbId) ?? [],
      score,
      // Pas de phrase « Parce que tu as noté… » sur les cartes : réalisateur et pays à la place.
      reason: "",
      common:
        COMMON_PHRASES[item.primary] ??
        `Un titre ${item.primary ? `${item.primary.toLowerCase()} ` : ""}bien noté par les spectateurs.`,
      seedTitle: null,
      seedRating: null,
      voteAverage: c.voteAverage,
      popularity: c.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${c.tmdbId}`,
    }));

  return { liked, avoided, items, total };
}
