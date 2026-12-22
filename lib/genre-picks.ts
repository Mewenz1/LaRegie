import { countryName } from "./countries";
import { db } from "./db";
import { buildExclusions, isWatched, parseWatchedKeys, type Exclusions } from "./exclusion";
import { getPrefs } from "./prefs";
import { parseFrProviders } from "./providers";
import { buildAffinities, COMMON_PHRASES, TV_MIN_POPULARITY, TV_MIN_VOTES, scoreCandidate, type Affinities, type Candidate } from "./recommend";
import { discoverByGenre, genreCatalog, getTitle, hasTmdbKey, watchProvidersFr } from "./tmdb";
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
};

export type GenrePicksResult = {
  /** Genres aimés (note > 5), avec leur note. */
  liked: { option: GenreOption; note: number }[];
  /** Genres à éviter (note < 5), avec leur note. */
  avoided: { option: GenreOption; note: number }[];
  items: SuggestionView[];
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
  return {
    ratedStars,
    ratedIds,
    ratedCount,
    exclusions,
    affinities: entries.length > 0 && !needsRefresh ? buildAffinities(entries) : null,
    needsRefresh,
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

export async function loadGenrePicks(
  kind: MediaKind,
  genreNotes: GenreNote[],
  notes?: {
    ratedIds?: Set<number>;
    excludedIds?: Set<number>;
    affinities?: Affinities | null;
    exclusions?: Exclusions;
  },
): Promise<GenrePicksResult> {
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

  if (liked.length === 0) return { liked, avoided, items: [] };
  if (!hasTmdbKey()) {
    return {
      liked,
      avoided,
      items: [],
      notice: "Aucune clé TMDB n'est configurée : impossible de chercher des titres par genre pour l'instant.",
    };
  }

  const likedIds = new Map(liked.map((l) => [l.option.id, (l.note - 5) / 5])); // 0,1 à 1
  const avoidedIds = new Set(avoided.map((a) => a.option.id));
  const affinities = notes?.affinities ?? null;
  const exclusions = notes?.exclusions ?? buildExclusions([]);
  // Plus de pages quand des titres sont déjà vus, exclus ou reclassés.
  const hasHistory = (notes?.ratedIds?.size ?? 0) > 1 || exclusions.count > 1;
  const pages = affinities || hasHistory || (notes?.excludedIds?.size ?? 0) > 0 ? 3 : PAGES;
  const genreNames = new Map(catalog.map((g) => [g.id, g.name]));

  // Un appel par genre aimé, les genres les plus aimés d'abord : chaque genre
  // choisi apporte ses titres, et les genres les mieux notés pèsent plus au classement.
  const topLiked = [...liked].sort((a, b) => b.note - a.note).slice(0, 6);
  const batches = await Promise.all(
    topLiked.map((l) => discoverByGenre(kind, l.option.id, pages).catch(() => [])),
  );
  const listById = new Map<number, (typeof batches)[number][number]>();
  for (const batch of batches) for (const c of batch) if (!listById.has(c.tmdbId)) listById.set(c.tmdbId, c);
  const list = [...listById.values()];

  const ranked = list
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
    .filter((entry) => entry.match.matched.length > 0)
    .map((entry) => {
      // Le choix des genres pèse toujours en premier (60 % genre aimé, 40 % qualité).
      const genreScore = genrePickScore(entry.match.part, entry.candidate.voteAverage, entry.candidate.voteCount);
      let score = genreScore;
      // Les notes du compte ajustent ensuite le classement sans effacer le choix des genres.
      if (affinities) {
        const names = entry.candidate.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
        const candidate: Candidate = {
          tmdbId: entry.candidate.tmdbId,
          title: entry.candidate.title,
          year: entry.candidate.year,
          genres: names,
          countryName: entry.candidate.countryCode ? countryName(entry.candidate.countryCode) : null,
          director: null,
          kind,
          voteAverage: entry.candidate.voteAverage,
          voteCount: entry.candidate.voteCount,
          popularity: entry.candidate.popularity,
          seeds: [],
        };
        const affinityScore = scoreCandidate(candidate, affinities).score;
        score = Math.round(genreScore * 0.65 + affinityScore * 0.35);
      }
      return { ...entry, score };
    })
    .sort((a, b) => b.score - a.score || b.candidate.voteCount - a.candidate.voteCount)
    .slice(0, GENRE_PICK_LIMIT);

  const providerMap = new Map<number, Provider[]>();
  const detailMap = new Map<number, { director: string | null; countryCode: string | null; countryName: string | null }>();
  for (let i = 0; i < ranked.length; i += PROVIDER_CHUNK) {
    const chunk = ranked.slice(i, i + PROVIDER_CHUNK);
    await Promise.all(
      chunk.map(async ({ candidate }) => {
        const [raw, detail] = await Promise.all([
          watchProvidersFr(kind, candidate.tmdbId).catch(() => null),
          getTitle(kind, candidate.tmdbId).catch(() => null),
        ]);
        providerMap.set(candidate.tmdbId, parseFrProviders(raw));
        detailMap.set(candidate.tmdbId, {
          director: detail?.director ?? null,
          countryCode: detail?.countryCode ?? candidate.countryCode,
          countryName: detail?.countryName ?? (candidate.countryCode ? countryName(candidate.countryCode) : null),
        });
      }),
    );
  }

  const items: SuggestionView[] = ranked.map(({ candidate: c, match, score }) => {
    const names = c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
    const likedColors = liked.filter((l) => match.matched.includes(l.option.id));
    const primary = likedColors[0]?.option.name ?? names[0] ?? "";
    const detail = detailMap.get(c.tmdbId);
    return {
      id: `genre-${kind}-${c.tmdbId}`,
      tmdbId: c.tmdbId,
      mediaKind: kind,
      title: c.title,
      year: c.year,
      poster: c.poster,
      overview: c.overview,
      genres: names,
      countryCode: detail?.countryCode ?? null,
      countryName: detail?.countryName ?? null,
      director: detail?.director ?? null,
      providers: providerMap.get(c.tmdbId) ?? [],
      score,
      // Pas de phrase « Parce que tu as noté… » sur les cartes : réalisateur et pays à la place.
      reason: "",
      common: COMMON_PHRASES[primary] ?? `Un titre ${primary ? `${primary.toLowerCase()} ` : ""}bien noté par les spectateurs.`,
      seedTitle: null,
      seedRating: null,
      voteAverage: c.voteAverage,
      popularity: c.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${c.tmdbId}`,
    };
  });

  return { liked, avoided, items };
}
