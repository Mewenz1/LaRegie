import { COLLECTION_LIMIT, excludeGenres, isInContinent, mergeCollection } from "./collections";
import { continentCodes, continentFromSlug, countryCodeFromSlug, countryName } from "./countries";
import { cacheGet } from "./cache";
import { db } from "./db";
import { getViewer } from "./owner";
import { watchlistIdsFor } from "./watchlist";
import { buildExclusions, filterWatched, isWatched, normalizeTitle, type WatchedKey } from "./exclusion";
import { getPrefs, platformSuggestionsKey, type PrefsView } from "./prefs";
import { parseFrProviders } from "./providers";
import { buildAffinities, MIN_SCORE, scoreCandidate, type Candidate, type Scored } from "./recommend";
import { seriesGraphRatings } from "./seriesgraph";
import { countrySlug, genreSlug, slugify } from "./slug";
import {
  discoverByCountries,
  discoverByCountry,
  discoverByGenre,
  genreCatalog,
  getTitle,
  hasTmdbKey,
  watchProvidersFr,
  type DiscoverCandidate,
} from "./tmdb";
import type { MediaKind, ProfileView, Provider, SuggestionView } from "./types";

export type SortKey = "score" | "note" | "annee" | "popularite";

/** Pages de collection : un genre, un pays, ou un continent entier. */
export type CollectionType = "genre" | "pays" | "continent";

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function loadProfile(kind: MediaKind, prefs?: PrefsView): Promise<ProfileView | null> {
  const p = prefs ?? (await getPrefs());
  const id = kind === "film" ? p.filmProfileId : p.tvProfileId;
  if (!id) return null;
  const profile = await db.profile.findUnique({
    where: { id },
    include: { entries: { orderBy: [{ rating: "desc" }, { title: "asc" }] }, watchlist: true },
  });
  if (!profile) return null;
  return {
    id: profile.id,
    kind,
    source: profile.source,
    username: profile.username,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    bio: profile.bio,
    fetchedAt: profile.fetchedAt,
    totalCount: profile.totalCount,
    historyRead: profile.historyRead,
    historyComplete: profile.historyComplete,
    prefsDirty: profile.prefsDirty,
    lastError: profile.lastError,
    entries: profile.entries.map((e) => ({
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      rating: e.rating,
      watchedAt: e.watchedAt,
      poster: e.poster,
      genres: parseJson<string[]>(e.genres, []),
      countryCode: e.countryCode,
      countryName: e.countryName,
      director: e.director,
    })),
    watchlist: profile.watchlist.map((w) => ({ tmdbId: w.tmdbId, title: w.title, year: w.year })),
  };
}

export type SuggestionsResult = {
  items: SuggestionView[];
  /** Nombre de suggestions retirées car déjà vues. */
  removed: number;
  historyComplete: boolean;
};

export async function loadSuggestions(kind: MediaKind, prefs?: PrefsView): Promise<SuggestionsResult> {
  const p = prefs ?? (await getPrefs());
  const id = kind === "film" ? p.filmProfileId : p.tvProfileId;
  if (!id) return { items: [], removed: 0, historyComplete: true };
  const profile = await db.profile.findUnique({
    where: { id },
    select: {
      source: true,
      historyComplete: true,
      watchedKeys: true,
      excludedCount: true,
      entries: { select: { tmdbId: true, title: true, year: true } },
    },
  });
  if (!profile) return { items: [], removed: 0, historyComplete: true };

  let keys: WatchedKey[] = [];
  try {
    keys = JSON.parse(profile.watchedKeys) as WatchedKey[];
  } catch {
    keys = [];
  }
  // Anciens profils : on retombe sur les entrées enrichies.
  const exclusions = buildExclusions(keys.length ? keys : profile.entries);

  let rows = await db.suggestion.findMany({ where: { profileId: id }, orderBy: { score: "desc" } });
  // Démo : les scores enregistrés peuvent dater d'une ancienne formule. La démo
  // ne se recalcule pas par le réseau : on applique le moteur ici, sans
  // Letterboxd (ces titres fictifs n'ont pas de note Letterboxd).
  if (kind === "film" && profile.source === "demo") {
    const entries = await db.entry.findMany({ where: { profileId: id } }).catch(() => []);
    const affinities = buildAffinities(
      entries.map((e) => ({
        tmdbId: e.tmdbId,
        title: e.title,
        year: e.year,
        rating: e.rating,
        poster: e.poster,
        genres: parseJson<string[]>(e.genres, []),
        countryCode: e.countryCode,
        countryName: e.countryName,
        director: e.director,
      })),
    );
    rows = rows
      .map((r) => {
        const candidate: Candidate = {
          tmdbId: r.tmdbId,
          title: r.title,
          year: r.year,
          genres: parseJson<string[]>(r.genres, []),
          countryName: r.countryName,
          director: r.director,
          voteAverage: r.voteAverage,
          voteCount: r.voteCount,
          seeds: [],
          kind: "film",
        };
        return { ...r, score: scoreCandidate(candidate, affinities).score };
      })
      .filter((r) => r.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score);
  }
  const mapped = rows
    .filter((r) => p.includeWatchlist || !r.inWatchlist)
    .filter((r) => r.score >= MIN_SCORE)
    .map((r) => ({
      id: r.id,
      tmdbId: r.tmdbId,
      mediaKind: kind,
      title: r.title,
      year: r.year,
      poster: r.poster,
      overview: r.overview,
      genres: parseJson<string[]>(r.genres, []),
      countryCode: r.countryCode,
      countryName: r.countryName,
      director: r.director,
      providers: parseJson<Provider[]>(r.providers, []),
      score: r.score,
      reason: r.reason,
      common: r.common,
      seedTitle: r.seedTitle,
      seedRating: r.seedRating,
      voteAverage: r.voteAverage,
      popularity: r.popularity,
      tmdbLink: r.tmdbLink,
      inWatchlist: r.inWatchlist,
      demo: profile.source === "demo",
    }));

  const { items, removed: removedAtDisplay } = filterWatched(mapped, exclusions);
  // Compte aussi les candidats écartés au moment de la génération.
  const removed = profile.excludedCount + removedAtDisplay;
  if (removed === 0 && profile.entries.length > 0 && profile.source !== "demo") {
    console.error("[exclusions] 0 titre retiré alors que l'historique contient des titres", id);
  }

  return {
    items: profile.historyComplete ? items : [],
    removed,
    historyComplete: profile.historyComplete,
  };
}

/**
 * Propositions « Mes plateformes » : liste cherchée sur les plateformes choisies
 * (cache de buildPlatformSuggestions), filtrée des titres vus. Null si pas encore calculée.
 */
export async function loadPlatformSuggestions(kind: MediaKind, prefs: PrefsView): Promise<SuggestionView[] | null> {
  if (prefs.mode !== "only" || !prefs.platforms.length) return null;
  const id = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
  if (!id) return null;
  const cached = await cacheGet<{ items: SuggestionView[] }>(platformSuggestionsKey(kind, id, prefs.platforms));
  if (!cached || !Array.isArray(cached.items)) return null;
  const profile = await db.profile.findUnique({
    where: { id },
    select: {
      historyComplete: true,
      watchedKeys: true,
      entries: { select: { tmdbId: true, title: true, year: true } },
    },
  });
  if (!profile || !profile.historyComplete) return null;
  let keys: WatchedKey[] = [];
  try {
    keys = JSON.parse(profile.watchedKeys) as WatchedKey[];
  } catch {
    keys = [];
  }
  const exclusions = buildExclusions(keys.length ? keys : profile.entries);
  const selected = new Set(prefs.platforms);
  const mapped = cached.items
    .filter((r) => prefs.includeWatchlist || !r.inWatchlist)
    .filter((r) => r.score >= MIN_SCORE)
    .filter((r) => r.providers.some((p) => selected.has(p.code)))
    .map((r) => ({ ...r, mediaKind: kind }));
  return filterWatched(mapped, exclusions).items;
}

export type CollectionResult = {
  items: SuggestionView[];
  /** Suggestions enregistrées (filtrées plateformes), pour les puces de navigation. */
  pool: SuggestionView[];
  removed: number;
  historyComplete: boolean;
  label: string;
  /** Ligne d'information : démo, TMDB indisponible. */
  notice?: string;
  /** Vrai si au moins un titre vient de TMDB. */
  extended: boolean;
};

const DISCOVER_PAGES = 2;
/** Plafond de pagination : 100 candidats au plus par page de collection. */
const MAX_DISCOVER_PAGES = 5;
const PROVIDER_CHUNK = 6;

function fallbackLabel(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Pages genre / pays : jusqu'à 30 titres.
 *
 * Si les suggestions enregistrées ne remplissent pas 30 places, on complète
 * avec /discover (même moteur de score, mêmes exclusions). Aucun appel TMDB
 * quand les suggestions suffisent, en démo, ou sans clé TMDB.
 */
export async function loadCollection(
  kind: MediaKind,
  type: CollectionType,
  slug: string,
  prefs: PrefsView,
  profile: ProfileView,
  exclude: string[] = [],
): Promise<CollectionResult> {
  const { items: all, removed, historyComplete } = await loadSuggestions(kind, prefs);
  const pool = applyPlatformFilter(all, prefs);
  const storedAll =
    type === "genre" ? byGenre(pool, slug) : type === "pays" ? byCountry(pool, slug) : byContinent(pool, slug);
  const stored = excludeGenres(storedAll, exclude);

  const storedLabel =
    type === "genre"
      ? storedAll.flatMap((i) => i.genres).find((g) => genreSlug(g) === slug) ?? null
      : type === "pays"
        ? storedAll.map((i) => i.countryName).find((c): c is string => Boolean(c && countrySlug(c) === slug)) ?? null
        : null;
  const iso = type === "pays" ? countryCodeFromSlug(slug) : null;
  const continent = type === "continent" ? continentFromSlug(slug) : null;
  const base: CollectionResult = {
    items: stored.slice(0, COLLECTION_LIMIT),
    pool,
    removed,
    historyComplete,
    label: continent ? continent.name : type === "pays" && iso ? countryName(iso) : storedLabel ?? fallbackLabel(slug),
    extended: false,
  };

  if (!historyComplete) return base;
  if (profile.source === "demo") {
    return { ...base, notice: "Démo : liste limitée aux 60 suggestions de la démo." };
  }
  // Assez de suggestions enregistrées : aucun appel réseau.
  if (stored.length >= COLLECTION_LIMIT) return base;
  if (!hasTmdbKey()) return base;
  if (type === "pays" && !iso) return base;
  if (type === "continent" && !continent) return base;

  let catalog: { id: number; name: string; slug: string }[];
  try {
    catalog = await genreCatalog(kind);
  } catch {
    return base;
  }
  const genre = type === "genre" ? catalog.find((g) => g.slug === slug) ?? null : null;
  if (type === "genre" && !genre) return base;
  const label = type === "genre" ? (genre?.name ?? base.label) : base.label;

  const row = await db.profile.findUnique({
    where: { id: profile.id },
    select: { watchedKeys: true, entries: { select: { tmdbId: true, title: true, year: true } } },
  });
  const keys = parseJson<WatchedKey[]>(row?.watchedKeys ?? "[]", []);
  const exclusions = buildExclusions(keys.length ? keys : row?.entries ?? []);
  const viewer = await getViewer();
  const ownerWatchlist = prefs.includeWatchlist ? [] : [...(await watchlistIdsFor(viewer?.ownerId ?? null, kind))];
  const watchlistIds = new Set(prefs.includeWatchlist ? [] : [...profile.watchlist.map((w) => w.tmdbId), ...ownerWatchlist]);

  const affinities = buildAffinities(profile.entries);
  const genreNames = new Map(catalog.map((g) => [g.id, g.name]));
  const storedIds = new Set(stored.map((i) => i.tmdbId));
  const titleKeys = new Set(stored.map((i) => `${normalizeTitle(i.title)}|${i.year ?? ""}`));
  const byId = new Map<number, DiscoverCandidate>();
  const scored: Scored[] = [];
  const needed = COLLECTION_LIMIT - stored.length;

  // Ajoute les candidats d'une découverte aux scores ; ignore les doublons.
  async function pull(pages: number) {
    const list =
      type === "genre"
        ? await discoverByGenre(kind, genre!.id, pages)
        : type === "continent"
          ? await discoverByCountries(kind, continent!.codes, pages)
          : await discoverByCountry(kind, iso!, pages);
    const ratings = kind === "tv" ? await seriesGraphRatings(list.map((c) => c.tmdbId)) : null;
    for (const c of list) {
      if (byId.has(c.tmdbId)) continue;
      byId.set(c.tmdbId, c);
      // Mêmes critères que la liste principale : affiche, synopsis, 20 votes.
      if (!c.poster || !c.overview || c.voteCount < 20) continue;
      if (storedIds.has(c.tmdbId) || watchlistIds.has(c.tmdbId)) continue;
      const key = `${normalizeTitle(c.title)}|${c.year ?? ""}`;
      if (titleKeys.has(key)) continue;
      const candidateGenres = c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
      if (candidateGenres.some((n) => exclude.includes(genreSlug(n)))) continue;
      const candidateCountry = c.countryCode ? countryName(c.countryCode) : type === "pays" ? label : null;
      const candidate: Candidate = {
        tmdbId: c.tmdbId,
        title: c.title,
        year: c.year,
        genres: candidateGenres,
        countryName: candidateCountry,
        kind,
        seriesGraph: ratings?.get(c.tmdbId) ?? null,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        seeds: [],
      };
      if (isWatched(candidate, exclusions)) continue;
      titleKeys.add(key);
      scored.push(scoreCandidate(candidate, affinities));
    }
  }

  // Pagination progressive : on s'arrête dès que les 30 places sont prises.
  // Les titres sous 50 % ne comptent pas dans les places.
  const kept = () => scored.reduce((n, s) => n + (s.score >= MIN_SCORE ? 1 : 0), 0);
  let failed = false;
  let pages = DISCOVER_PAGES;
  try {
    await pull(pages);
  } catch {
    failed = true;
  }
  while (!failed && kept() < needed && pages < MAX_DISCOVER_PAGES) {
    pages = Math.min(MAX_DISCOVER_PAGES, pages + 2);
    try {
      await pull(pages);
    } catch {
      failed = true;
    }
  }
  if (failed && scored.length === 0) {
    return { ...base, label, notice: "TMDB ne répond pas : liste limitée aux suggestions enregistrées." };
  }

  const picked = scored
    .filter((s) => s.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, needed);

  // Disponibilités et réalisateur : six requêtes à la fois, comme à la génération.
  const providerMap = new Map<number, Provider[]>();
  const directorMap = new Map<number, string | null>();
  const directorIdMap = new Map<number, number | null>();
  for (let i = 0; i < picked.length; i += PROVIDER_CHUNK) {
    const chunk = picked.slice(i, i + PROVIDER_CHUNK);
    await Promise.all(
      chunk.map(async (item) => {
        const rawProviders = await watchProvidersFr(kind, item.tmdbId).catch(() => null);
        providerMap.set(item.tmdbId, parseFrProviders(rawProviders));
        const detail = await getTitle(kind, item.tmdbId).catch(() => null);
        directorMap.set(item.tmdbId, detail?.director ?? null);
        directorIdMap.set(item.tmdbId, detail?.directorId ?? null);
      }),
    );
  }

  const extras: SuggestionView[] = picked.map((item) => {
    const src = byId.get(item.tmdbId)!;
    return {
      id: `extra-${item.tmdbId}`,
      tmdbId: item.tmdbId,
      mediaKind: kind,
      title: item.title,
      year: item.year,
      poster: src.poster,
      overview: src.overview,
      genres: item.genres,
      countryCode: src.countryCode,
      countryName: item.countryName,
      director: directorMap.get(item.tmdbId) ?? item.director ?? null,
      directorId: directorIdMap.get(item.tmdbId) ?? item.directorId ?? null,
      providers: providerMap.get(item.tmdbId) ?? [],
      score: item.score,
      reason: item.reason,
      common: item.common,
      seedTitle: item.bestSeed?.title ?? null,
      seedRating: item.bestSeed?.rating ?? null,
      voteAverage: item.voteAverage,
      popularity: src.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${item.tmdbId}`,
      inWatchlist: watchlistIds.has(item.tmdbId),
    };
  });

  const items = mergeCollection(stored, extras, { exclusions, watchlistIds, limit: COLLECTION_LIMIT });
  return { items, pool, removed, historyComplete, label, extended: items.length > stored.length };
}

/** Filtre plateformes : « Toutes » ou « Mes plateformes » (titres sur une plateforme choisie). */
export function applyPlatformFilter(items: SuggestionView[], prefs: PrefsView): SuggestionView[] {
  if (prefs.mode !== "only") return items;
  const selected = new Set(prefs.platforms);
  return items.filter((i) => i.providers.some((p) => selected.has(p.code)));
}

export function sortSuggestions(items: SuggestionView[], sort: SortKey): SuggestionView[] {
  const copy = [...items];
  switch (sort) {
    case "note":
      return copy.sort((a, b) => b.voteAverage - a.voteAverage || b.score - a.score);
    case "annee":
      return copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.score - a.score);
    case "popularite":
      return copy.sort((a, b) => b.popularity - a.popularity || b.score - a.score);
    default:
      return copy.sort((a, b) => b.score - a.score);
  }
}

/**
 * Tous les genres, en français. TMDB fait référence (liste mise en cache
 * 30 jours) ; sans clé ou en cas d'erreur, repli sur les genres des suggestions.
 */
export async function loadGenres(kind: MediaKind, items: SuggestionView[]): Promise<{ name: string; slug: string }[]> {
  if (hasTmdbKey()) {
    try {
      const catalog = await genreCatalog(kind);
      if (catalog.length) {
        return catalog
          .map(({ name, slug }) => ({ name, slug }))
          .sort((a, b) => a.name.localeCompare(b.name, "fr"));
      }
    } catch {
      // repli ci-dessous
    }
  }
  return genreCounts(items).map(({ name, slug }) => ({ name, slug }));
}

export function genreCounts(items: SuggestionView[]) {
  const map = new Map<string, number>();
  for (const item of items) for (const g of item.genres) map.set(g, (map.get(g) ?? 0) + 1);
  return [...map.entries()]
    .map(([name, count]) => ({ name, slug: genreSlug(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}

export function countryCounts(items: SuggestionView[]) {
  const map = new Map<string, number>();
  for (const item of items) {
    if (!item.countryName) continue;
    map.set(item.countryName, (map.get(item.countryName) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, slug: countrySlug(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}

export function byGenre(items: SuggestionView[], slug: string) {
  return items.filter((i) => i.genres.some((g) => genreSlug(g) === slug));
}

export function byCountry(items: SuggestionView[], slug: string) {
  return items.filter((i) => i.countryName && countrySlug(i.countryName) === slug);
}

/** Tous les titres d'un continent (d'après le pays d'origine). */
export function byContinent(items: SuggestionView[], slug: string) {
  const continent = continentFromSlug(slug);
  if (!continent) return [];
  const codes = continentCodes(continent);
  return items.filter((i) => isInContinent(i, codes));
}

/**
 * Genres exclus depuis l'URL : « ?sans=animation » ou « ?sans=animation,comedie ».
 * Au plus trois genres, en slugs.
 */
export function parseExclude(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(",") : value ?? "";
  return [...new Set(raw.split(",").map((v) => slugify(v.trim())).filter(Boolean))].slice(0, 3);
}

/** Construit un lien de page en gardant le tri et le genre exclu. */
export function hrefWith(path: string, opts: { sort?: SortKey; exclude?: string | null } = {}) {
  const params = new URLSearchParams();
  if (opts.sort) params.set("tri", opts.sort);
  if (opts.exclude) params.set("sans", opts.exclude);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function parseSort(value: string | string[] | undefined): SortKey {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "note" || v === "annee" || v === "popularite" ? v : "score";
}

export function basePath(kind: MediaKind) {
  return kind === "film" ? "/films" : "/series";
}

/**
 * Texte des poids affiché sous les listes, identique pour un import et pour
 * les notes éphémères (mêmes pourcentages, même calcul dans lib/recommend.ts).
 */
export function weightsDescription(kind: MediaKind, withDirector: boolean, withSeriesGraph: boolean): string {
  const qualityLabel =
    kind === "film"
      ? "qualité TMDB + Letterboxd"
      : withSeriesGraph
        ? "note TMDB + Series Graph"
        : "note TMDB";
  return kind === "tv"
    ? `goût 30 % · genres 22 % · pays 9 % · ${qualityLabel} 27 % · popularité TMDB 12 %`
    : withDirector
      ? `goût 25 % · genres 20 % · pays 20 % · réalisateur 15 % · ${qualityLabel} 20 %`
      : `goût 30 % · genres 25 % · pays 25 % · ${qualityLabel} 20 %`;
}

export function kindLabel(kind: MediaKind) {
  return kind === "film" ? "films" : "séries";
}
