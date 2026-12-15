import { countryName } from "./countries";
import { db } from "./db";
import { parseFrProviders } from "./providers";
import { buildAffinities, COMMON_PHRASES, scoreCandidate, type Affinities, type Candidate } from "./recommend";
import { discoverByGenres, genreCatalog, hasTmdbKey, watchProvidersFr } from "./tmdb";
import type { MediaKind, Provider, SuggestionView } from "./types";

/**
 * Mode sans compte : propositions faites à partir des genres choisis.
 * Aucun profil, aucun historique : on demande à TMDB les titres de chaque
 * genre, on garde les mieux notés, puis on ajoute les disponibilités en France.
 */

/** Nombre de titres proposés au maximum. */
export const GENRE_PICK_LIMIT = 30;
/** En dessous, un titre n'a pas assez de votes pour être conseillé. */
const MIN_VOTES = 50;
const PAGES = 3;
const PROVIDER_CHUNK = 6;
/** Même lissage que la note de qualité du moteur (lib/recommend.ts). */
const QUALITY_PRIOR_VOTES = 750;
const QUALITY_PRIOR_NOTE = 6.9;

export type GenreOption = { id: number; name: string; slug: string };

/** Contexte de notes d'un invité (ou d'un compte) pour ce type de titre. */
export type NotesContext = {
  /** Note en étoiles (1 à 5) par identifiant TMDB. */
  ratedStars: Record<number, number>;
  /** Titres déjà notés, à retirer des propositions. */
  ratedIds: Set<number>;
  /** Affinités issues des notes, pour reclasser les propositions. */
  affinities: Affinities | null;
};

function parseGenres(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Notes déjà données par le propriétaire pour ce type (aucune note : contexte vide). */
export async function loadNotesContext(kind: MediaKind, ownerId: string): Promise<NotesContext> {
  const profile = await db.profile.findUnique({
    where: { kind_source_username: { kind, source: "notes", username: ownerId } },
    include: {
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
    },
  });
  const ratedStars: Record<number, number> = {};
  const ratedIds = new Set<number>();
  if (!profile) return { ratedStars, ratedIds, affinities: null };
  const entries = profile.entries.map((e) => ({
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
  for (const e of entries) {
    ratedIds.add(e.tmdbId);
    if (e.rating != null) ratedStars[e.tmdbId] = Math.round(e.rating / 2);
  }
  return { ratedStars, ratedIds, affinities: entries.length ? buildAffinities(entries) : null };
}

export type GenrePicksResult = {
  /** Genres reconnus parmi ceux demandés. */
  selected: GenreOption[];
  /** Genres exclus reconnus. */
  excluded: GenreOption[];
  items: SuggestionView[];
  /** Message à afficher quand TMDB manque ou ne répond pas. */
  notice?: string;
};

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
 * Note de 50 à 99 : 60 % de genres choisis retrouvés, 40 % de qualité TMDB
 * (moyenne lissée par le nombre de votes). Sert au classement et à l'anneau.
 */
export function genrePickScore(matched: number, total: number, voteAverage: number, voteCount: number): number {
  if (total <= 0 || matched <= 0) return 0;
  const genrePart = Math.min(1, matched / total);
  const note = Math.min(10, Math.max(0, voteAverage));
  const votes = Math.max(0, voteCount);
  const bayes = (votes * note + QUALITY_PRIOR_VOTES * QUALITY_PRIOR_NOTE) / (votes + QUALITY_PRIOR_VOTES);
  const qualityPart = Math.min(1, Math.max(0, (bayes - 5) / 4));
  return Math.round(50 + 49 * (0.6 * genrePart + 0.4 * qualityPart));
}

export async function loadGenrePicks(
  kind: MediaKind,
  slugs: string[],
  excludeSlugs: string[] = [],
  notes?: { ratedIds?: Set<number>; affinities?: Affinities | null },
): Promise<GenrePicksResult> {
  const catalog = await genreCatalog(kind).catch(() => []);
  const bySlug = new Map(catalog.map((g) => [g.slug, g]));
  const wanted = [...new Set(slugs.map((s) => s.trim()).filter(Boolean))];
  const selected = wanted.map((s) => bySlug.get(s)).filter((g): g is GenreOption => Boolean(g));
  const excluded = [...new Set(excludeSlugs.map((s) => s.trim()).filter(Boolean))]
    .map((s) => bySlug.get(s))
    .filter((g): g is GenreOption => Boolean(g));
  // Un genre exclu ne sert jamais de genre choisi.
  const excludedIds = new Set(excluded.map((g) => g.id));
  const kept = selected.filter((g) => !excludedIds.has(g.id));
  if (kept.length === 0) return { selected: kept, excluded, items: [] };
  if (!hasTmdbKey()) {
    return {
      selected: kept,
      excluded,
      items: [],
      notice: "Aucune clé TMDB n'est configurée : impossible de chercher des titres par genre pour l'instant.",
    };
  }

  const selectedIds = new Set(kept.map((g) => g.id));
  const affinities = notes?.affinities ?? null;
  // Un peu plus de pages quand des titres sont déjà notés ou reclassés.
  const pages = affinities || (notes?.ratedIds?.size ?? 0) > 0 ? 4 : PAGES;
  const list = await discoverByGenres(kind, [...selectedIds], pages).catch(() => []);
  const genreNames = new Map(catalog.map((g) => [g.id, g.name]));

  // Un titre peut couvrir plusieurs genres choisis : on note combien il en couvre.
  const ranked = list
    // Un titre qui porte un genre exclu est écarté.
    .filter((c) => !c.genreIds.some((id) => excludedIds.has(id)))
    // Un titre déjà noté n'est plus proposé.
    .filter((c) => !notes?.ratedIds?.has(c.tmdbId))
    // Mêmes critères que le reste du site : affiche, synopsis, votes suffisants.
    .filter((c) => c.poster && c.overview && c.voteCount >= MIN_VOTES)
    .map((candidate) => {
      const matched = new Set(
        kept.filter((g) => candidate.genreIds.includes(g.id)).map((g) => g.slug),
      );
      return { candidate, matched };
    })
    .filter((entry) => entry.matched.size > 0)
    .map((entry) => {
      let score = genrePickScore(
        entry.matched.size,
        kept.length,
        entry.candidate.voteAverage,
        entry.candidate.voteCount,
      );
      // Avec des notes : même moteur que les imports, les genres aimés remontent.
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
          seeds: [],
        };
        score = scoreCandidate(candidate, affinities).score;
      }
      return { ...entry, score };
    })
    .sort((a, b) => b.score - a.score || b.candidate.voteCount - a.candidate.voteCount)
    .slice(0, GENRE_PICK_LIMIT);

  const providerMap = new Map<number, Provider[]>();
  for (let i = 0; i < ranked.length; i += PROVIDER_CHUNK) {
    const chunk = ranked.slice(i, i + PROVIDER_CHUNK);
    await Promise.all(
      chunk.map(async ({ candidate }) => {
        const raw = await watchProvidersFr(kind, candidate.tmdbId).catch(() => null);
        providerMap.set(candidate.tmdbId, parseFrProviders(raw));
      }),
    );
  }

  const items: SuggestionView[] = ranked.map(({ candidate: c, matched, score }) => {
    const names = c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
    const matchedNames = kept.filter((g) => matched.has(g.slug)).map((g) => g.name);
    const primary = matchedNames[0] ?? names[0] ?? "";
    return {
      id: `genre-${kind}-${c.tmdbId}`,
      tmdbId: c.tmdbId,
      mediaKind: kind,
      title: c.title,
      year: c.year,
      poster: c.poster,
      overview: c.overview,
      genres: names,
      countryCode: c.countryCode,
      countryName: c.countryCode ? countryName(c.countryCode) : null,
      director: null,
      providers: providerMap.get(c.tmdbId) ?? [],
      score,
      reason: `Parce que tu as choisi ${matchedNames.join(", ")}.`,
      common: COMMON_PHRASES[primary] ?? `Un titre ${primary ? `${primary.toLowerCase()} ` : ""}bien noté par les spectateurs.`,
      seedTitle: null,
      seedRating: null,
      voteAverage: c.voteAverage,
      popularity: c.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${c.tmdbId}`,
    };
  });

  return { selected: kept, excluded, items };
}
