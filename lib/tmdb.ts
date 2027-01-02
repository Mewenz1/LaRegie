import { cacheGet, cacheGetMany, cacheSet, cacheSetMany } from "./cache";
import { countryName } from "./countries";
import { normalizeTitle } from "./exclusion";
import { FR_PLATFORMS, platformCodeFromTmdb } from "./providers";
import { genreSlug } from "./slug";
import type { TitleExtra } from "./stats";
import type { EnrichedTitle, MediaKind, RawTitle } from "./types";

/**
 * Client TMDB — uniquement côté serveur (routes API et composants serveur).
 * La clé n'est jamais envoyée au navigateur. Toutes les réponses sont mises en cache en base.
 */

const BASE = "https://api.themoviedb.org/3";
export const IMG = "https://image.tmdb.org/t/p";

export class TmdbError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TmdbError";
  }
}

export function hasTmdbKey() {
  return Boolean(process.env.TMDB_API_KEY?.trim());
}

function apiKey(): string {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) {
    throw new TmdbError(
      "Aucune clé TMDB n'est configurée. Ajoute TMDB_API_KEY dans .env, puis relance le serveur. En attendant, tu peux utiliser la démo.",
    );
  }
  return key;
}

async function tmdbGet<T>(path: string, params: Record<string, string | number | undefined> = {}, ttlMs?: number): Promise<T> {
  const key = apiKey();
  const search = new URLSearchParams({ language: "fr-FR" });
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") search.set(k, String(v));

  const cacheKey = `${path}?${search.toString()}`;
  const cached = await cacheGet<T>(cacheKey, ttlMs);
  if (cached) return cached;

  const url = `${BASE}${path}?${search.toString()}&api_key=${encodeURIComponent(key)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new TmdbError("TMDB ne répond pas. Vérifie ta connexion et réessaie.");
  }

  if (res.status === 401) throw new TmdbError("La clé TMDB est invalide. Vérifie TMDB_API_KEY dans .env.");
  if (res.status === 429) throw new TmdbError("TMDB limite les requêtes (429). Réessaie dans une minute.");
  if (!res.ok) throw new TmdbError(`TMDB a répondu ${res.status}. Réessaie plus tard.`);

  const json = (await res.json()) as T;
  await cacheSet(cacheKey, json);
  return json;
}

type TmdbGenre = { id: number; name: string };

export async function genreMap(kind: MediaKind): Promise<Map<number, string>> {
  const path = kind === "film" ? "/genre/movie/list" : "/genre/tv/list";
  const data = await tmdbGet<{ genres: TmdbGenre[] }>(path, {}, 1000 * 60 * 60 * 24 * 30);
  return new Map(data.genres.map((g) => [g.id, g.name]));
}

type SearchResult = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  original_language?: string;
  origin_country?: string[];
};

function resultYear(r: SearchResult): number | null {
  return Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4)) || null;
}

function titleScore(name: string, wanted: string): number {
  if (!name || !wanted) return 0;
  if (name === wanted) return 6;
  if (name.startsWith(wanted) || wanted.startsWith(name)) return 3;
  if (name.includes(wanted) || wanted.includes(name)) return 2;
  return 0;
}

/**
 * Résultats de recherche classés. Le titre localisé ET le titre original sont
 * comparés : en `fr-FR`, TMDB renvoie « Le Parrain » pour « The Godfather ».
 * Une année seule ne suffit jamais à accepter un titre.
 */
async function searchCandidates(kind: MediaKind, title: string, year: number | null) {
  const path = kind === "film" ? "/search/movie" : "/search/tv";
  const params: Record<string, string | number> = { query: title, include_adult: "false" };
  if (year) {
    if (kind === "film") params.year = year;
    else params.first_air_date_year = year;
  }
  // TMDB cherche dans la langue demandée : en français, « Monster » (2023) de
  // Kore-eda s'appelle « L'Innocence » et n'apparaît pas. Les titres Letterboxd
  // sont en anglais : on interroge aussi en anglais, puis on fusionne en
  // gardant la fiche française quand le film est dans les deux listes.
  const [fr, en] = await Promise.all([
    tmdbGet<{ results: SearchResult[] }>(path, { ...params, language: "fr-FR" }, 1000 * 60 * 60 * 24 * 30).catch(
      () => ({ results: [] as SearchResult[] }),
    ),
    tmdbGet<{ results: SearchResult[] }>(path, { ...params, language: "en-US" }, 1000 * 60 * 60 * 24 * 30).catch(
      () => ({ results: [] as SearchResult[] }),
    ),
  ]);
  // Pour un même film : on garde la fiche française pour l'affichage, mais on
  // compare le titre cherché à tous les titres (français, anglais, original).
  const merged = new Map<number, { result: SearchResult; names: string[] }>();
  const collect = (r: SearchResult): string[] =>
    [r.title, r.name, r.original_title, r.original_name].filter((t): t is string => Boolean(t));
  for (const r of en.results ?? []) merged.set(r.id, { result: r, names: collect(r) });
  for (const r of fr.results ?? []) {
    const prev = merged.get(r.id);
    if (prev) prev.names.push(...collect(r));
    else merged.set(r.id, { result: r, names: collect(r) });
  }
  const wanted = normalizeTitle(title);
  return [...merged.values()]
    .map(({ result: r, names }) => {
      const nameScore = Math.max(...names.map((n) => titleScore(normalizeTitle(n), wanted)), 0);
      let score = nameScore;
      const y = resultYear(r);
      if (year && y) {
        const delta = Math.abs(year - y);
        if (delta === 0) score += 4;
        else if (delta === 1) score += 2;
        else if (!nameScore) score -= 4;
      }
      score += Math.min((r.popularity ?? 0) / 100, 1);
      return { result: r, nameScore, score };
    })
    .sort((a, b) => b.score - a.score);
}

type AlternativeTitles = {
  titles?: { title: string }[]; // films
  results?: { title: string }[]; // séries
};

/**
 * Titres TMDB d'une fiche : localisé anglais (les titres Letterboxd sont en
 * anglais), original et alternatifs. Exemple : « The Conformist » n'existe
 * qu'en anglais sur TMDB, la fiche française dit « Le Conformiste ».
 */
async function allTitles(kind: MediaKind, id: number): Promise<string[]> {
  const path = kind === "film" ? `/movie/${id}` : `/tv/${id}`;
  const data = await tmdbGet<DetailResponse & { alternative_titles?: AlternativeTitles }>(
    path,
    { append_to_response: "alternative_titles", language: "en-US" },
    1000 * 60 * 60 * 24 * 7,
  );
  return [
    data.title ?? data.name ?? "",
    data.original_title ?? data.original_name ?? "",
    ...(data.alternative_titles?.titles ?? []).map((t) => t.title),
    ...(data.alternative_titles?.results ?? []).map((t) => t.title),
  ].filter(Boolean);
}

type DetailResponse = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  genres?: TmdbGenre[];
  production_countries?: { iso_3166_1: string; name: string }[];
  origin_country?: string[];
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  created_by?: { id?: number; name: string; profile_path?: string | null }[];
  credits?: {
    cast?: { id?: number; name?: string; character?: string; profile_path?: string | null }[];
    crew?: { id?: number; job: string; name: string; profile_path?: string | null }[];
  };
  runtime?: number | null;
  episode_run_time?: number[] | null;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  status?: string | null;
  seasons?: { season_number?: number | null; air_date?: string | null; episode_count?: number | null }[] | null;
  next_episode_to_air?: {
    air_date?: string | null;
    season_number?: number | null;
    episode_number?: number | null;
    name?: string | null;
  } | null;
  /** Dates de sortie par pays (films, avec append_to_response=release_dates). */
  release_dates?: {
    results?: { iso_3166_1?: string; release_dates?: { type?: number; release_date?: string }[] }[];
  };
};

export type TmdbSeason = {
  number: number;
  year: number | null;
  /** Date de diffusion du premier épisode « AAAA-MM-JJ » (null si inconnue). */
  airDate: string | null;
  episodes: number | null;
};

export type NextEpisode = {
  /** Date de diffusion au format AAAA-MM-JJ. */
  airDate: string;
  season: number | null;
  episode: number | null;
  name: string | null;
};

/** Personne du casting (acteur, réalisateur ou créateur), pour les fiches personnes. */
export type TmdbPersonCredit = {
  id: number;
  name: string;
  /** Rôle joué (distribution), ou null pour le réalisateur ou le créateur. */
  character: string | null;
  /** Photo de profil en 185 px, ou null. */
  photo: string | null;
};

/** Réalisateur (film) ou créateur (série). */
export type TmdbCreator = {
  id: number | null;
  name: string;
  photo: string | null;
};

const CAST_LIMIT = 12;

export type TmdbTitle = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  overview: string | null;
  genres: string[];
  countryCode: string | null;
  countryName: string | null;
  countries: string[];
  voteAverage: number;
  voteCount: number;
  popularity: number;
  /** Réalisateur (film, équipe « Director ») ou créateur (série, created_by). */
  director: string | null;
  /** Identifiant TMDB du réalisateur (films) ou du premier créateur (séries). */
  directorId: number | null;
  /** Réalisateurs (film) ou créateurs (série), dans l'ordre TMDB. */
  creators: TmdbCreator[];
  /** Acteurs principaux (12 au maximum). */
  cast: TmdbPersonCredit[];
  /** Durée du film en minutes (null pour une série ou si TMDB ne la donne pas). */
  runtime: number | null;
  /** Durée moyenne d'un épisode en minutes (séries), ou null. */
  episodeRuntime?: number | null;
  /** Nombre de saisons d'une série (null pour un film). */
  seasons: number | null;
  /** Liste des saisons numérotées (sans les spéciaux), pour la note par saison. */
  seasonList: TmdbSeason[];
  /** Nombre d'épisodes d'une série (null pour un film). */
  episodes: number | null;
  /** Prochain épisode d'une série (null si aucun, ou pour un film). */
  nextEpisode: NextEpisode | null;
  /** Statut TMDB d'une série : « Returning Series », « Ended », « Canceled »… (null pour un film). */
  status?: string | null;
  /** Date de sortie en salle en France « AAAA-MM-JJ » (films), ou null. */
  theatricalDate?: string | null;
};

/** Date de sortie en salle (types TMDB 2 et 3) : France d'abord, sinon la première date mondiale. */
function theatricalDateOf(d: DetailResponse): string | null {
  const dates: { country: string; date: string }[] = [];
  for (const r of d.release_dates?.results ?? []) {
    const country = r.iso_3166_1 ?? "";
    for (const rd of r.release_dates ?? []) {
      if ((rd.type !== 2 && rd.type !== 3) || !rd.release_date) continue;
      const date = rd.release_date.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.push({ country, date });
    }
  }
  if (!dates.length) return null;
  const fr = dates.filter((x) => x.country === "FR").sort((a, b) => a.date.localeCompare(b.date));
  if (fr.length) return fr[0].date;
  return dates.sort((a, b) => a.date.localeCompare(b.date))[0].date;
}

function seasonListOf(d: DetailResponse, seasonCount: number): TmdbSeason[] {
  const fromTmdb = (d.seasons ?? [])
    .filter((s) => (s.season_number ?? 0) >= 1 && (s.episode_count ?? 0) > 0)
    .map((s) => ({
      number: s.season_number as number,
      year: Number((s.air_date ?? "").slice(0, 4)) || null,
      airDate: /^\d{4}-\d{2}-\d{2}$/.test(s.air_date ?? "") ? (s.air_date as string) : null,
      episodes: (s.episode_count ?? 0) > 0 ? (s.episode_count as number) : null,
    }));
  if (fromTmdb.length) return fromTmdb.sort((a, b) => a.number - b.number);
  return Array.from({ length: Math.max(0, seasonCount) }, (_, i) => ({
    number: i + 1,
    year: null,
    airDate: null,
    episodes: null,
  }));
}

function normalizeDetail(d: DetailResponse, kind: MediaKind): TmdbTitle {
  const codes = [
    ...(d.production_countries ?? []).map((c) => c.iso_3166_1),
    ...(kind === "tv" ? (d.origin_country ?? []) : []),
  ];
  const uniqueCodes = [...new Set(codes.filter(Boolean))];
  const names = uniqueCodes.map((code) => countryName(code));
  const date = d.release_date ?? d.first_air_date ?? "";
  // Réalisateurs d'un film (équipe « Director ») ou créateurs d'une série, sans doublon.
  const creatorMap = new Map<string, TmdbCreator>();
  if (kind === "film") {
    for (const c of d.credits?.crew ?? []) {
      if (c.job !== "Director" || !c.name) continue;
      const key = c.id != null ? String(c.id) : c.name;
      if (!creatorMap.has(key)) {
        creatorMap.set(key, {
          id: c.id ?? null,
          name: c.name,
          photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null,
        });
      }
    }
  } else {
    for (const c of d.created_by ?? []) {
      if (!c.name) continue;
      const key = c.id != null ? String(c.id) : c.name;
      if (!creatorMap.has(key)) {
        creatorMap.set(key, {
          id: c.id ?? null,
          name: c.name,
          photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null,
        });
      }
    }
  }
  const creators = [...creatorMap.values()];
  const cast: TmdbPersonCredit[] = [];
  for (const c of d.credits?.cast ?? []) {
    if (!c.id || !c.name) continue;
    cast.push({
      id: c.id,
      name: c.name,
      character: c.character?.trim() || null,
      photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null,
    });
    if (cast.length >= CAST_LIMIT) break;
  }
  return {
    tmdbId: d.id,
    title: d.title ?? d.name ?? "Sans titre",
    year: Number(date.slice(0, 4)) || null,
    poster: d.poster_path ? `${IMG}/w500${d.poster_path}` : null,
    overview: d.overview?.trim() || null,
    genres: (d.genres ?? []).map((g) => g.name),
    countryCode: uniqueCodes[0] ?? null,
    countryName: names[0] ?? null,
    countries: names,
    voteAverage: d.vote_average ?? 0,
    voteCount: d.vote_count ?? 0,
    popularity: d.popularity ?? 0,
    director: creators[0]?.name ?? null,
    directorId: creators[0]?.id ?? null,
    creators,
    cast,
    runtime: kind === "film" && (d.runtime ?? 0) > 0 ? (d.runtime as number) : null,
    episodeRuntime:
      kind === "tv" ? ((d.episode_run_time ?? []).find((n) => typeof n === "number" && n > 0) ?? null) : null,
    seasons: kind === "tv" && (d.number_of_seasons ?? 0) > 0 ? (d.number_of_seasons as number) : null,
    seasonList: kind === "tv" ? seasonListOf(d, d.number_of_seasons ?? 0) : [],
    episodes: kind === "tv" && (d.number_of_episodes ?? 0) > 0 ? (d.number_of_episodes as number) : null,
    nextEpisode:
      kind === "tv" && d.next_episode_to_air?.air_date
        ? {
            airDate: d.next_episode_to_air.air_date,
            season: d.next_episode_to_air.season_number ?? null,
            episode: d.next_episode_to_air.episode_number ?? null,
            name: d.next_episode_to_air.name?.trim() || null,
          }
        : null,
    theatricalDate: kind === "film" ? theatricalDateOf(d) : null,
    status: kind === "tv" ? (d.status ?? null) : null,
  };
}

export async function getTitle(kind: MediaKind, id: number): Promise<TmdbTitle> {
  const path = kind === "film" ? `/movie/${id}` : `/tv/${id}`;
  // credits : réalisateur (films), distribution (films et séries). Les séries donnent aussi created_by.
  // release_dates (films) : date de sortie en salle en France.
  const params = { append_to_response: kind === "film" ? "credits,release_dates" : "credits" };
  // Série : cache d'un jour, pour que la date du prochain épisode reste fraîche.
  const ttl = kind === "tv" ? 1000 * 60 * 60 * 24 : 1000 * 60 * 60 * 24 * 7;
  const data = await tmdbGet<DetailResponse>(path, params, ttl);
  return normalizeDetail(data, kind);
}

/** Un épisode d'une saison : numéro, titre, date, note TMDB et image. */
export type TmdbEpisode = {
  number: number;
  name: string;
  overview: string | null;
  airDate: string | null;
  still: string | null;
  voteAverage: number;
  voteCount: number;
  runtime: number | null;
};

type SeasonDetailResponse = {
  episodes?: {
    episode_number?: number | null;
    name?: string | null;
    overview?: string | null;
    air_date?: string | null;
    still_path?: string | null;
    vote_average?: number | null;
    vote_count?: number | null;
    runtime?: number | null;
  }[];
};

/** Épisodes d'une saison d'une série, triés par numéro (cache TMDB). */
export async function getSeasonEpisodes(tmdbId: number, season: number): Promise<TmdbEpisode[]> {
  const data = await tmdbGet<SeasonDetailResponse>(
    `/tv/${tmdbId}/season/${season}`,
    {},
    1000 * 60 * 60 * 24,
  );
  return (data.episodes ?? [])
    .filter((e): e is typeof e & { episode_number: number } => Number.isInteger(e.episode_number))
    .map((e) => ({
      number: e.episode_number,
      name: e.name?.trim() || `Épisode ${e.episode_number}`,
      overview: e.overview?.trim() || null,
      airDate: /^\d{4}-\d{2}-\d{2}$/.test(e.air_date ?? "") ? (e.air_date as string) : null,
      still: e.still_path ? `${IMG}/w300${e.still_path}` : null,
      voteAverage: e.vote_average ?? 0,
      voteCount: e.vote_count ?? 0,
      runtime: (e.runtime ?? 0) > 0 ? (e.runtime as number) : null,
    }))
    .sort((a, b) => a.number - b.number);
}

/** Clé du cache TMDB d'une fiche détaillée (même clé que tmdbGet). */
function detailCacheKey(kind: MediaKind, id: number): string {
  const search = new URLSearchParams({ language: "fr-FR" });
  search.set("append_to_response", kind === "film" ? "credits,release_dates" : "credits");
  return `${kind === "film" ? "/movie/" : "/tv/"}${id}?${search.toString()}`;
}

/** Durée de vie du cache : une semaine pour un film, un jour pour une série (comme getTitle). */
function statsExtrasTtl(kind: MediaKind): number {
  return kind === "tv" ? 1000 * 60 * 60 * 24 : 1000 * 60 * 60 * 24 * 7;
}

/** Petite ligne de cache propre aux statistiques (quelques centaines d'octets). */
function statsExtraKey(kind: MediaKind, id: number): string {
  return `stats-extra:v2:${kind}:${id}`;
}

// Cache mémoire des données de statistiques : évite toute requête à la base
// pour les titres déjà vus, même avec un très gros historique.
const extraMemory = new Map<string, { extra: TitleExtra; createdAt: number }>();
const MAX_EXTRA_MEMORY = 4000;

function rememberExtra(key: string, extra: TitleExtra, createdAt: number) {
  if (extraMemory.has(key)) extraMemory.delete(key);
  extraMemory.set(key, { extra, createdAt });
  if (extraMemory.size > MAX_EXTRA_MEMORY) {
    const oldest = extraMemory.keys().next().value;
    if (oldest !== undefined) extraMemory.delete(oldest);
  }
}

/** Temps maximal passé à attendre TMDB pour les fiches absentes du cache. */
const EXTRAS_FETCH_BUDGET_MS = 2500;

function extraFromTitle(kind: MediaKind, id: number, d: TmdbTitle): TitleExtra {
  const director = d.creators.find((c) => c.name === d.director) ?? d.creators[0] ?? null;
  return {
    tmdbId: id,
    popularity: d.popularity,
    voteAverage: d.voteAverage,
    voteCount: d.voteCount,
    runtime: d.runtime,
    episodes: d.episodes,
    seasons: d.seasons,
    seasonEpisodes: d.seasonList.map((s) => ({ number: s.number, episodes: s.episodes })),
    theatricalDate: d.theatricalDate ?? null,
    episodeRuntime: d.episodeRuntime ?? null,
    directorId: d.directorId ?? director?.id ?? null,
    directorPhoto: director?.photo ?? null,
    cast: d.cast.slice(0, 5).map((c) => ({ id: c.id, name: c.name, photo: c.photo })),
  };
}

/**
 * Données TMDB pour les statistiques : popularité, note publique, durée,
 * photo du réalisateur et acteurs principaux (5).
 *
 * Gros historique : les données de stats sont gardées dans une petite ligne
 * de cache par titre, lue en une seule requête (et en mémoire sur le serveur),
 * au lieu de relire chaque fiche TMDB complète une par une.
 */
export async function titleStatsExtras(kind: MediaKind, tmdbIds: number[]): Promise<Map<number, TitleExtra>> {
  const out = new Map<number, TitleExtra>();
  const unique = [...new Set(tmdbIds)];
  if (!hasTmdbKey() || unique.length === 0) return out;
  const ttl = statsExtrasTtl(kind);
  const now = Date.now();

  // 1. Mémoire du serveur : aucune requête.
  const missing: number[] = [];
  for (const id of unique) {
    const key = statsExtraKey(kind, id);
    const hit = extraMemory.get(key);
    if (hit && now - hit.createdAt <= ttl) out.set(id, hit.extra);
    else missing.push(id);
  }
  if (missing.length === 0) return out;

  let toWrite: { key: string; value: TitleExtra }[] = [];

  // 2. Petites lignes de stats : une seule lecture par lot.
  const keys = missing.map((id) => statsExtraKey(kind, id));
  const compact = await cacheGetMany<TitleExtra>(keys, ttl);
  let absent: number[] = [];
  for (let i = 0; i < missing.length; i++) {
    const hit = compact.get(keys[i]);
    if (hit) {
      out.set(missing[i], hit);
      rememberExtra(keys[i], hit, now);
    } else {
      absent.push(missing[i]);
    }
  }

  // 3. Fiches TMDB déjà en cache (grosses lignes) : une lecture par lot, une seule fois.
  if (absent.length > 0) {
    const detailKeys = absent.map((id) => detailCacheKey(kind, id));
    const details = await cacheGetMany<DetailResponse>(detailKeys, ttl);
    const rest: number[] = [];
    for (let i = 0; i < absent.length; i++) {
      const raw = details.get(detailKeys[i]);
      if (!raw) {
        rest.push(absent[i]);
        continue;
      }
      try {
        const extra = extraFromTitle(kind, absent[i], normalizeDetail(raw, kind));
        const key = statsExtraKey(kind, absent[i]);
        out.set(absent[i], extra);
        rememberExtra(key, extra, now);
        toWrite.push({ key, value: extra });
      } catch {
        rest.push(absent[i]);
      }
    }
    absent = rest;
  }

  // Enregistre tout de suite les lignes tirées des fiches déjà en cache.
  if (toWrite.length > 0) {
    await cacheSetMany(toWrite);
    toWrite = [];
  }

  // 4. Fiches absentes du cache : TMDB, sans dépasser le temps accordé.
  if (absent.length > 0) {
    const startedAt = Date.now();
    await limitMap(absent, 12, async (id) => {
      if (Date.now() - startedAt > EXTRAS_FETCH_BUDGET_MS) return;
      try {
        const d = await getTitle(kind, id);
        const extra = extraFromTitle(kind, id, d);
        const key = statsExtraKey(kind, id);
        out.set(id, extra);
        rememberExtra(key, extra, now);
        toWrite.push({ key, value: extra });
      } catch {
        // TMDB indisponible pour ce titre : les stats restent calculées sans lui.
      }
    });
  }

  // 5. Enregistre les petites lignes pour les prochaines visites.
  if (toWrite.length > 0) await cacheSetMany(toWrite);
  return out;
}

/**
 * Recherche + fiche détaillée. Renvoie null si aucun bon match.
 * Un résultat trouvé seulement par l'année n'est accepté que si l'un de ses
 * titres TMDB (localisé, original, alternatif) correspond au titre cherché.
 * Sans cette vérification, « A Cop » (1972) recevait l'identifiant du « Parrain ».
 */
export async function matchTitle(kind: MediaKind, raw: RawTitle): Promise<TmdbTitle | null> {
  // Identifiant TMDB fourni par l'export (Trakt) : fiche directe, sans recherche par titre.
  if (raw.sourceId && /^\d+$/.test(raw.sourceId)) {
    try {
      const direct = await getTitle(kind, Number(raw.sourceId));
      if (!raw.year || direct.year == null || Math.abs(raw.year - direct.year) <= 2) return direct;
    } catch {
      // Identifiant absent de TMDB : on retombe sur la recherche par titre.
    }
  }
  const candidates = await searchCandidates(kind, raw.title, raw.year);
  if (!candidates.length) return null;

  let chosen = candidates.find((c) => c.nameScore > 0)?.result ?? null;

  if (!chosen) {
    const wanted = normalizeTitle(raw.title);
    for (const c of candidates.slice(0, 3)) {
      const y = resultYear(c.result);
      if (raw.year && y && Math.abs(raw.year - y) > 2) continue;
      let names: string[] = [];
      try {
        names = await allTitles(kind, c.result.id);
      } catch {
        continue;
      }
      if (names.some((n) => normalizeTitle(n) === wanted)) {
        chosen = c.result;
        break;
      }
    }
  }

  if (!chosen) return null;
  const detail = await getTitle(kind, chosen.id);
  return {
    ...detail,
    poster: detail.poster ?? (chosen.poster_path ? `${IMG}/w500${chosen.poster_path}` : null),
    overview: detail.overview ?? chosen.overview?.trim() ?? null,
  };
}

async function limitMap<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      out[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

export type EnrichReport = { titles: EnrichedTitle[]; unmatched: number; truncated: boolean };

/**
 * Enrichit les titres bruts avec TMDB (genres FR, pays, affiche, id).
 * Sans plafond par défaut : tout l'historique est enrichi. `max` sert aux
 * listes accessoires (watchlist).
 */
export async function enrichTitles(kind: MediaKind, raws: RawTitle[], max?: number): Promise<EnrichReport> {
  const sorted = [...raws].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const kept = max != null ? sorted.slice(0, max) : sorted;
  let unmatched = 0;
  const results: (EnrichedTitle | null)[] = [];

  const chunks: RawTitle[][] = [];
  for (let i = 0; i < kept.length; i += 8) chunks.push(kept.slice(i, i + 8));

  for (const chunk of chunks) {
    const part = await limitMap(chunk, 4, async (raw) => {
      try {
        const match = await matchTitle(kind, raw);
        if (!match) return null;
        return {
          ...raw,
          tmdbId: match.tmdbId,
          poster: match.poster ?? raw.poster ?? null,
          genres: match.genres,
          countryCode: match.countryCode,
          countryName: match.countryName,
          director: match.director,
        } satisfies EnrichedTitle;
      } catch (err) {
        if (err instanceof TmdbError) throw err;
        return null;
      }
    });
    results.push(...part);
  }

  for (const r of results) if (!r) unmatched++;

  const byId = new Map<number, EnrichedTitle>();
  for (const r of results) if (r) byId.set(r.tmdbId, r);

  return {
    titles: [...byId.values()],
    unmatched,
    truncated: max != null && raws.length > max,
  };
}

type RecsResponse = { results: SearchResult[] };

export type RecCandidate = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  overview: string | null;
  genres: string[];
  voteAverage: number;
  voteCount: number;
  popularity: number;
  seed: { tmdbId: number; title: string; rating: number; genres: string[]; countryName: string | null };
};

type RecItem = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  overview: string | null;
  genres: string[];
  genreIds: number[];
  countryCode: string | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  /** Vrai pour un autre film de la même saga (collection TMDB). */
  inCollection: boolean;
};

type CollectionInfo = { belongs_to_collection?: { id: number } | null };
type CollectionParts = { parts?: SearchResult[] };

/**
 * movie/{id}/recommendations (+ similar), tv/{id}/recommendations.
 * Pour un film, ajoute aussi les autres films de sa saga (collection TMDB) :
 * après Dune 1 et Dune 2, Dune 3 arrive en tête des propositions.
 */
export async function recommendFromSeed(seedTmdbId: number, kind: MediaKind) {
  const base = kind === "film" ? `/movie/${seedTmdbId}` : `/tv/${seedTmdbId}`;
  const endpoints = kind === "film" ? [`${base}/recommendations`, `${base}/similar`] : [`${base}/recommendations`];
  const out: RecItem[] = [];
  const pushResult = (r: SearchResult, inCollection: boolean) => {
    const date = r.release_date ?? r.first_air_date ?? "";
    out.push({
      tmdbId: r.id,
      title: r.title ?? r.name ?? "Sans titre",
      year: Number(date.slice(0, 4)) || null,
      poster: r.poster_path ? `${IMG}/w500${r.poster_path}` : null,
      overview: r.overview?.trim() || null,
      genres: [],
      genreIds: r.genre_ids ?? [],
      countryCode: (r.origin_country ?? [])[0] ?? null,
      voteAverage: r.vote_average ?? 0,
      voteCount: r.vote_count ?? 0,
      popularity: r.popularity ?? 0,
      inCollection,
    });
  };

  if (kind === "film") {
    try {
      const info = await tmdbGet<CollectionInfo>(`/movie/${seedTmdbId}`, {}, 1000 * 60 * 60 * 24 * 7);
      const collectionId = info.belongs_to_collection?.id;
      if (collectionId) {
        const col = await tmdbGet<CollectionParts>(`/collection/${collectionId}`, {}, 1000 * 60 * 60 * 24 * 7);
        for (const part of col.parts ?? []) {
          if (part.id !== seedTmdbId) pushResult(part, true);
        }
      }
    } catch {
      // Saga inconnue : on garde seulement les recommandations TMDB.
    }
  }

  for (const endpoint of endpoints) {
    const data = await tmdbGet<RecsResponse>(endpoint, {}, 1000 * 60 * 60 * 24 * 3).catch(() => ({ results: [] }));
    for (const r of data.results ?? []) pushResult(r, false);
  }
  return out;
}

export type TitleSearchResult = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  voteAverage: number;
  voteCount: number;
};

export type SimilarTitle = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
};

/**
 * Films similaires d'un film : TMDB similar puis recommendations, sans doublon,
 * sans le film lui-même, et sans les identifiants à retirer (déjà vus ou exclus).
 * Seuls les films avec affiche sont gardés, 8 au maximum.
 */
export async function similarFilms(tmdbId: number, excludeIds: Set<number>): Promise<SimilarTitle[]> {
  const endpoints = [`/movie/${tmdbId}/similar`, `/movie/${tmdbId}/recommendations`];
  const lists = await Promise.all(
    endpoints.map((path) =>
      tmdbGet<RecsResponse>(path, {}, 1000 * 60 * 60 * 24 * 3)
        .then((data) => data.results ?? [])
        .catch(() => [] as SearchResult[]),
    ),
  );
  const seen = new Set<number>([tmdbId, ...excludeIds]);
  const out: SimilarTitle[] = [];
  const max = Math.max(...lists.map((l) => l.length));
  // Alterne similaires et recommandations pour garder les plus proches en tête.
  for (let i = 0; i < max && out.length < 8; i++) {
    for (const list of lists) {
      const r = list[i];
      if (!r || !r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      out.push({
        tmdbId: r.id,
        title: r.title ?? r.name ?? "Sans titre",
        year: resultYear(r),
        poster: `${IMG}/w342${r.poster_path}`,
      });
      if (out.length >= 8) break;
    }
  }
  return out;
}

/**
 * Recherche libre de titres (champ « ajouter un film / une série vu »).
 * Cherche en français, en anglais et en titre original : TMDB compare la requête
 * au titre localisé et au titre original. Les deux listes sont fusionnées sans
 * doublon, en gardant le titre français quand le même film apparaît deux fois.
 */
export async function searchTitles(kind: MediaKind, query: string): Promise<TitleSearchResult[]> {
  const q = query.trim().slice(0, 120);
  if (q.length < 2) return [];
  const path = kind === "film" ? "/search/movie" : "/search/tv";
  const languages = ["fr-FR", "en-US"];
  const lists = await Promise.all(
    languages.map((language) =>
      tmdbGet<{ results: SearchResult[] }>(path, { query: q, include_adult: "false", page: 1, language }, 1000 * 60 * 60 * 24 * 7)
        .then((data) => data.results ?? [])
        .catch(() => [] as SearchResult[]),
    ),
  );
  const seen = new Set<number>();
  const out: TitleSearchResult[] = [];
  const max = Math.max(...lists.map((l) => l.length));
  // Alterne les deux langues pour que les résultats anglais remontent aussi.
  for (let i = 0; i < max && out.length < 8; i++) {
    for (const list of lists) {
      const r = list[i];
      if (!r || !r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      out.push({
        tmdbId: r.id,
        title: r.title ?? r.name ?? "Sans titre",
        year: resultYear(r),
        poster: `${IMG}/w342${r.poster_path}`,
        voteAverage: r.vote_average ?? 0,
        voteCount: r.vote_count ?? 0,
      });
      if (out.length >= 8) break;
    }
  }
  return out;
}

/**
 * Genre slug d'URL -> identifiant TMDB + libellé français.
 * La liste des genres est mise en cache 30 jours par tmdbGet.
 */
export async function genreCatalog(kind: MediaKind): Promise<{ id: number; name: string; slug: string }[]> {
  const map = await genreMap(kind);
  return [...map.entries()].map(([id, name]) => ({ id, name, slug: genreSlug(name) }));
}

export type DiscoverCandidate = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  overview: string | null;
  genreIds: number[];
  /** Pays d'origine TMDB (premier code ISO), quand la réponse le donne. */
  countryCode: string | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
};

type DiscoverResponse = { page?: number; results?: SearchResult[] };

/** Une page de /discover, filtrée : 20 votes minimum, tri par note TMDB. */
async function discoverPage(
  kind: MediaKind,
  filter: Record<string, string | number>,
  page: number,
): Promise<DiscoverCandidate[]> {
  const path = kind === "film" ? "/discover/movie" : "/discover/tv";
  const data = await tmdbGet<DiscoverResponse>(
    path,
    {
      include_adult: "false",
      "vote_count.gte": 20,
      sort_by: "vote_average.desc",
      page,
      ...filter,
    },
    1000 * 60 * 60 * 24,
  );
  return (data.results ?? []).map((r) => ({
    tmdbId: r.id,
    title: r.title ?? r.name ?? "Sans titre",
    year: resultYear(r),
    poster: r.poster_path ? `${IMG}/w500${r.poster_path}` : null,
    overview: r.overview?.trim() || null,
    genreIds: r.genre_ids ?? [],
    countryCode: (r.origin_country ?? [])[0] ?? null,
    voteAverage: r.vote_average ?? 0,
    voteCount: r.vote_count ?? 0,
    popularity: r.popularity ?? 0,
  }));
}

/** Pages de découverte pour un genre TMDB (id). Dédupliqué entre les pages. */
export async function discoverByGenre(kind: MediaKind, genreId: number, pages = 2): Promise<DiscoverCandidate[]> {
  const out = new Map<number, DiscoverCandidate>();
  const last = Math.max(1, Math.min(5, pages));
  for (let page = 1; page <= last; page++) {
    const list = await discoverPage(kind, { with_genres: genreId }, page);
    for (const c of list) out.set(c.tmdbId, c);
    if (list.length === 0) break;
  }
  return [...out.values()];
}

/**
 * Découverte par plusieurs genres (mode sans compte) : « | » = union, un titre
 * de n'importe lequel de ces genres. Au moins 300 votes pour éviter les titres
 * confidentiels à 10/10, et tri par note TMDB.
 */
export async function discoverByGenres(kind: MediaKind, genreIds: number[], pages = 3): Promise<DiscoverCandidate[]> {
  const ids = [...new Set(genreIds.filter(Boolean))];
  if (ids.length === 0) return [];
  const out = new Map<number, DiscoverCandidate>();
  // Jusqu'à 12 pages pour remplir 60 propositions après les filtres.
  const last = Math.max(1, Math.min(12, pages));
  for (let page = 1; page <= last; page++) {
    const list = await discoverPage(
      kind,
      { with_genres: ids.join("|"), "vote_count.gte": 300, sort_by: "vote_average.desc" },
      page,
    );
    for (const c of list) out.set(c.tmdbId, c);
    if (list.length === 0) break;
  }
  return [...out.values()];
}

/**
 * Films d'un même réalisateur (identifiant TMDB de la personne), triés par
 * popularité : sert aux propositions de la page Noter.
 */
export async function discoverByDirector(personId: number, pages = 1): Promise<DiscoverCandidate[]> {
  const out = new Map<number, DiscoverCandidate>();
  const last = Math.max(1, Math.min(3, pages));
  for (let page = 1; page <= last; page++) {
    const list = await discoverPage(
      "film",
      { with_crew: personId, "vote_count.gte": 50, sort_by: "popularity.desc" },
      page,
    );
    for (const c of list) out.set(c.tmdbId, c);
    if (list.length === 0) break;
  }
  return [...out.values()];
}

/** Pages de découverte pour un pays d'origine (code ISO 3166-1). */
export async function discoverByCountry(kind: MediaKind, iso: string, pages = 2): Promise<DiscoverCandidate[]> {
  return discoverByCountries(kind, [iso], pages);
}

/**
 * Pages de découverte pour plusieurs pays d'origine (continent).
 * TMDB sépare les codes par « | » : un titre de n'importe lequel de ces pays.
 */
export async function discoverByCountries(kind: MediaKind, isos: string[], pages = 2): Promise<DiscoverCandidate[]> {
  const codes = [...new Set(isos.filter(Boolean))];
  if (codes.length === 0) return [];
  const out = new Map<number, DiscoverCandidate>();
  const last = Math.max(1, Math.min(5, pages));
  for (let page = 1; page <= last; page++) {
    const list = await discoverPage(kind, { with_origin_country: codes.join("|") }, page);
    for (const c of list) out.set(c.tmdbId, c);
    if (list.length === 0) break;
  }
  return [...out.values()];
}

/** Identifiants TMDB des plateformes FR correspondant à ces codes (catalogue FR du type). */
export async function frProviderIds(kind: MediaKind, codes: string[]): Promise<number[]> {
  const wanted = new Set(codes);
  if (!wanted.size) return [];
  const path = kind === "film" ? "/watch/providers/movie" : "/watch/providers/tv";
  const data = await tmdbGet<{ results: { provider_id: number; provider_name: string }[] }>(
    path,
    { watch_region: "FR" },
    1000 * 60 * 60 * 24 * 7,
  );
  const ids = new Set<number>();
  for (const p of data.results ?? []) {
    // Même correspondance que les disponibilités enregistrées : plateformes connues seulement.
    const code = platformCodeFromTmdb(p.provider_name, p.provider_id);
    if (wanted.has(code)) ids.add(p.provider_id);
  }
  return [...ids];
}

/**
 * Découverte des titres disponibles en France sur ces plateformes (ids TMDB).
 * Sert à chercher plus de propositions quand les plateformes choisies sont peu fournies.
 */
export async function discoverByProviders(
  kind: MediaKind,
  providerIds: number[],
  opts: { pages?: number; sortBy?: "popularity.desc" | "vote_average.desc"; minVotes?: number } = {},
): Promise<DiscoverCandidate[]> {
  const ids = [...new Set(providerIds.filter(Boolean))];
  if (!ids.length) return [];
  const out = new Map<number, DiscoverCandidate>();
  const last = Math.max(1, Math.min(5, opts.pages ?? 3));
  for (let page = 1; page <= last; page++) {
    const list = await discoverPage(
      kind,
      {
        with_watch_providers: ids.join("|"),
        watch_region: "FR",
        with_watch_monetization_types: "flatrate|free|ads",
        sort_by: opts.sortBy ?? "popularity.desc",
        "vote_count.gte": opts.minVotes ?? 50,
      },
      page,
    );
    for (const c of list) out.set(c.tmdbId, c);
    if (list.length === 0) break;
  }
  return [...out.values()];
}

export type HomePick = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string;
  voteAverage: number;
};

function toHomePicks(results: SearchResult[] | undefined): HomePick[] {
  const out: HomePick[] = [];
  const seen = new Set<number>();
  for (const r of results ?? []) {
    if (!r.poster_path || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({
      tmdbId: r.id,
      title: r.title ?? r.name ?? "Sans titre",
      year: resultYear(r),
      poster: `${IMG}/w342${r.poster_path}`,
      voteAverage: Math.round((r.vote_average ?? 0) * 10) / 10,
    });
  }
  return out;
}

async function discoverHomePage(
  kind: MediaKind,
  filter: Record<string, string | number>,
  day: string,
  page: number,
): Promise<HomePick[]> {
  const path = kind === "film" ? "/discover/movie" : "/discover/tv";
  const data = await tmdbGet<DiscoverResponse>(
    path,
    { include_adult: "false", sort_by: "vote_average.desc", page, v: day, ...filter },
    1000 * 60 * 60 * 30,
  );
  return toHomePicks(data.results);
}

async function discoverHomePool(
  kind: MediaKind,
  filter: Record<string, string | number>,
  day: string,
): Promise<HomePick[]> {
  const pages = await Promise.all(
    [1, 2].map((page) => discoverHomePage(kind, filter, day, page).catch(() => [])),
  );
  const seen = new Set<number>();
  return pages.flat().filter((item) => {
    if (seen.has(item.tmdbId)) return false;
    seen.add(item.tmdbId);
    return true;
  });
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function daySeed(kind: MediaKind, day: string): number {
  let h = 2166136261;
  const key = `${day}-${kind}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Sélection du jour : nouveautés et titres anciens bien notés, mélangés.
 * Le cache est daté (clé avec le jour) et le mélange change chaque jour.
 */
export async function homePicks(kind: MediaKind): Promise<HomePick[]> {
  const now = new Date();
  const day = now.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const yearsAgo = (years: number) => {
    const d = new Date(now);
    d.setUTCFullYear(d.getUTCFullYear() - years);
    return iso(d);
  };
  const today = iso(now);
  const freshFilter: Record<string, string | number> =
    kind === "film"
      ? {
          "primary_release_date.gte": yearsAgo(2),
          "primary_release_date.lte": today,
          "vote_count.gte": 250,
          "vote_average.gte": 7,
        }
      : {
          "first_air_date.gte": yearsAgo(2),
          "first_air_date.lte": today,
          "vote_count.gte": 100,
          "vote_average.gte": 7,
        };
  const oldFilter: Record<string, string | number> =
    kind === "film"
      ? {
          "primary_release_date.lte": yearsAgo(10),
          "vote_count.gte": 1200,
          "vote_average.gte": 7.5,
        }
      : {
          "first_air_date.lte": yearsAgo(10),
          "vote_count.gte": 300,
          "vote_average.gte": 7.5,
        };
  const [fresh, old] = await Promise.all([
    discoverHomePool(kind, freshFilter, day).catch(() => []),
    discoverHomePool(kind, oldFilter, day).catch(() => []),
  ]);
  const seed = daySeed(kind, day);
  const freshShuffled = seededShuffle(fresh, seed);
  const oldShuffled = seededShuffle(old, seed ^ 0x9e3779b9);
  const pools = seed % 2 === 0 ? [freshShuffled, oldShuffled] : [oldShuffled, freshShuffled];
  const mixed: HomePick[] = [];
  const seen = new Set<number>();
  const maxLen = Math.max(freshShuffled.length, oldShuffled.length);
  for (let i = 0; i < maxLen && mixed.length < 20; i++) {
    for (const pool of pools) {
      const item = pool[i];
      if (!item || seen.has(item.tmdbId)) continue;
      seen.add(item.tmdbId);
      mixed.push(item);
      if (mixed.length >= 20) break;
    }
  }
  return mixed;
}

/**
 * Films actuellement à l'affiche en France (TMDB /movie/now_playing, région FR).
 * Cache de 6 heures : la liste des séances change en cours de semaine.
 */
export async function nowPlaying(): Promise<HomePick[]> {
  const data = await tmdbGet<DiscoverResponse>(
    "/movie/now_playing",
    { region: "FR", page: 1, include_adult: "false" },
    1000 * 60 * 60 * 6,
  );
  return toHomePicks(data.results).slice(0, 20);
}

/** Photos et affiches d'un titre, pour la fiche détail. */
export type TitleImages = { backdrops: string[]; posters: string[] };

type ImageEntry = { file_path?: string | null; width?: number; height?: number; vote_average?: number };

export async function titleImages(kind: MediaKind, id: number): Promise<TitleImages> {
  const path = kind === "film" ? `/movie/${id}/images` : `/tv/${id}/images`;
  const data = await tmdbGet<{ backdrops?: ImageEntry[]; posters?: ImageEntry[] }>(
    path,
    // `v` change la clé de cache : l'ancienne sélection (8 photos, 6 affiches) est ignorée.
    { include_image_language: "fr,en,null", v: "2" },
    1000 * 60 * 60 * 24 * 7,
  );
  // Photos larges d'abord, les mieux notées sur TMDB ; les affiches restent minoritaires.
  const backdrops = (data.backdrops ?? [])
    .filter((b) => b.file_path && (b.width ?? 0) >= 1000 && (b.width ?? 0) > (b.height ?? 0) * 1.4)
    .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))
    .slice(0, 12)
    .map((b) => `${IMG}/w780${b.file_path}`);
  const posters = (data.posters ?? [])
    .filter((p) => p.file_path)
    .slice(0, 4)
    .map((p) => `${IMG}/w342${p.file_path}`);
  return { backdrops, posters };
}

/** Identifiant TMDB d'une personne à partir de son nom (cache 30 jours). Null si introuvable. */
export async function searchPersonByName(name: string): Promise<number | null> {
  const q = name.trim().slice(0, 80);
  if (q.length < 2) return null;
  try {
    const data = await tmdbGet<{
      results?: { id?: number; name?: string; known_for_department?: string | null; popularity?: number }[];
    }>(
      "/search/person",
      { query: q, include_adult: "false", page: 1 },
      1000 * 60 * 60 * 24 * 30,
    );
    const wanted = q.toLocaleLowerCase("fr");
    const exact = (data.results ?? [])
      .filter((r) => r.id && (r.name ?? "").trim().toLocaleLowerCase("fr") === wanted)
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    const pick = exact[0] ?? data.results?.[0];
    return pick?.id ? Number(pick.id) : null;
  } catch {
    return null;
  }
}

/**
 * Date de sortie physique (Blu-ray, DVD, 4K) d'un film d'après TMDB
 * (type 5 = « Physical »). La date en France est préférée ; sinon la première
 * date trouvée dans le monde. Les séries n'ont pas de sortie physique sur TMDB.
 */
export async function filmPhysicalRelease(id: number): Promise<string | null> {
  const data = await tmdbGet<{
    results?: { iso_3166_1?: string; release_dates?: { type?: number; release_date?: string }[] }[];
  }>(`/movie/${id}/release_dates`, {}, 1000 * 60 * 60 * 24 * 7);
  const dates: { country: string; date: string }[] = [];
  for (const r of data.results ?? []) {
    const country = r.iso_3166_1 ?? "";
    for (const d of r.release_dates ?? []) {
      if (d.type !== 5 || !d.release_date) continue;
      dates.push({ country, date: d.release_date.slice(0, 10) });
    }
  }
  if (!dates.length) return null;
  const fr = dates.filter((d) => d.country === "FR").sort((a, b) => a.date.localeCompare(b.date));
  if (fr.length) return fr[0].date;
  return dates.sort((a, b) => a.date.localeCompare(b.date))[0].date;
}

export async function watchProvidersFr(kind: MediaKind, id: number) {
  return tmdbGet<import("./providers").RawProviders>(
    kind === "film" ? `/movie/${id}/watch/providers` : `/tv/${id}/watch/providers`,
    {},
    1000 * 60 * 60 * 24 * 2,
  ).catch(() => null);
}

/** Fiche d'une personne TMDB (acteur, réalisateur, créateur). Null si TMDB ne répond pas. */
export type TmdbPerson = {
  id: number;
  name: string;
  photo: string | null;
  /** Département TMDB : « Acting », « Directing », « Writing »… */
  department: string | null;
};

export async function getPerson(id: number): Promise<TmdbPerson | null> {
  try {
    const d = await tmdbGet<{
      id?: number;
      name?: string;
      profile_path?: string | null;
      known_for_department?: string | null;
    }>(`/person/${id}`, {}, 1000 * 60 * 60 * 24 * 30);
    const name = d.name?.trim();
    if (!name) return null;
    return {
      id: d.id ? Number(d.id) : id,
      name,
      photo: d.profile_path ? `${IMG}/w300${d.profile_path}` : null,
      department: d.known_for_department?.trim() || null,
    };
  } catch {
    return null;
  }
}

/** Un titre de la filmographie d'une personne : film ou série, avec son rôle. */
export type FilmographyItem = {
  tmdbId: number;
  kind: MediaKind;
  title: string;
  year: number | null;
  poster: string | null;
  /** Genres TMDB du titre (noms français). */
  genres: string[];
  /** Note TMDB sur 10. */
  voteAverage: number;
  /** Popularité TMDB. */
  popularity: number;
  /** Rôle principal : personnage joué, « Réalisation » ou « Création ». */
  role: string | null;
};

type CombinedCredit = {
  id?: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  character?: string;
  job?: string;
  adult?: boolean;
  popularity?: number;
  vote_average?: number;
  genre_ids?: number[];
};

/**
 * Filmographie d'une personne : films et séries séparés, sans doublon.
 * Un titre réalisé ou créé par la personne porte ce rôle ; sinon, le personnage joué.
 * Tri par année décroissante. Null si TMDB ne répond pas.
 */
export async function personFilmography(
  id: number,
): Promise<{ films: FilmographyItem[]; series: FilmographyItem[] } | null> {
  try {
    const [data, filmGenres, tvGenres] = await Promise.all([
      tmdbGet<{ cast?: CombinedCredit[]; crew?: CombinedCredit[] }>(
        `/person/${id}/combined_credits`,
        {},
        1000 * 60 * 60 * 24 * 30,
      ),
      genreMap("film").catch(() => new Map<number, string>()),
      genreMap("tv").catch(() => new Map<number, string>()),
    ]);
    const map = new Map<string, FilmographyItem>();
    const popularityOf = new Map<string, number>();
    // L'équipe passe d'abord : « Réalisation » ou « Création » remplace le rôle de simple acteur.
    const add = (r: CombinedCredit, crew: boolean) => {
      if (r.adult || !r.id) return;
      const kind: MediaKind | null = r.media_type === "movie" ? "film" : r.media_type === "tv" ? "tv" : null;
      if (!kind) return;
      const title = (r.title ?? r.name ?? "").trim();
      if (!title) return;
      const key = `${kind}-${r.id}`;
      let role: string | null = null;
      if (crew) {
        if (kind === "film" && r.job === "Director") role = "Réalisation";
        else if (kind === "tv" && r.job === "Creator") role = "Création";
        else return;
      } else {
        role = r.character?.trim() || null;
      }
      const existing = map.get(key);
      if (existing) {
        if (crew && existing.role !== "Réalisation" && existing.role !== "Création") existing.role = role;
        return;
      }
      const date = r.release_date ?? r.first_air_date ?? "";
      const genreNames = kind === "film" ? filmGenres : tvGenres;
      map.set(key, {
        tmdbId: r.id,
        kind,
        title,
        year: Number(date.slice(0, 4)) || null,
        poster: r.poster_path ? `${IMG}/w342${r.poster_path}` : null,
        genres: (r.genre_ids ?? []).map((g) => genreNames.get(g)).filter((g): g is string => Boolean(g)),
        voteAverage: r.vote_average ?? 0,
        popularity: r.popularity ?? 0,
        role,
      });
      popularityOf.set(key, r.popularity ?? 0);
    };
    for (const r of data.crew ?? []) add(r, true);
    for (const r of data.cast ?? []) add(r, false);
    // Tri par popularité TMDB décroissante, puis par année et par titre.
    const keyOf = (i: FilmographyItem) => `${i.kind}-${i.tmdbId}`;
    const sortItems = (items: FilmographyItem[]) =>
      items.sort(
        (a, b) =>
          (popularityOf.get(keyOf(b)) ?? 0) - (popularityOf.get(keyOf(a)) ?? 0) ||
          (b.year ?? 0) - (a.year ?? 0) ||
          a.title.localeCompare(b.title, "fr"),
      );
    const all = [...map.values()];
    return {
      films: sortItems(all.filter((i) => i.kind === "film")),
      series: sortItems(all.filter((i) => i.kind === "tv")),
    };
  } catch {
    return null;
  }
}

export async function frProviderCatalog(kind: MediaKind): Promise<{ code: string; name: string }[]> {
  const path = kind === "film" ? "/watch/providers/movie" : "/watch/providers/tv";
  const data = await tmdbGet<{ results: { provider_id: number; provider_name: string }[] }>(
    path,
    { watch_region: "FR" },
    1000 * 60 * 60 * 24 * 7,
  );
  // On garde les plateformes connues en France : une liste courte et lisible.
  const known = new Map(FR_PLATFORMS.map((p) => [p.code, p.name]));
  const seen = new Set<string>();
  const out: { code: string; name: string }[] = [];
  for (const p of data.results ?? []) {
    const code = platformCodeFromTmdb(p.provider_name, p.provider_id);
    if (seen.has(code) || !known.has(code)) continue;
    seen.add(code);
    out.push({ code, name: known.get(code) ?? p.provider_name });
  }
  return out;
}
