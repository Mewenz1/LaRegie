import { COLLECTION_LIMIT, excludeGenres, isInContinent, mergeCollection } from "./collections";
import { continentCodes, continentFromSlug, countryCodeFromSlug, countryName } from "./countries";
import { cacheGet } from "./cache";
import { db } from "./db";
import { getViewer } from "./owner";
import { watchlistIdsFor } from "./watchlist";
import { buildExclusions, filterWatched, isWatched, normalizeTitle, type WatchedKey } from "./exclusion";
import { getPrefs, platformSuggestionsKey, type PrefsView } from "./prefs";
import { parseFrProviders } from "./providers";
import { canonicalCandidates } from "./match";
import { getCachedScores, mergeScoreCache } from "./score-cache";
import { isScoreVersionStale } from "./score-version";
import { buildAffinities, MIN_SCORE, scoreCandidate, type Candidate, type Scored } from "./recommend";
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
  type TmdbTitle,
} from "./tmdb";
import type { EnrichedTitle, MediaKind, ProfileView, Provider, SuggestionView } from "./types";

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

function toEnrichedEntry(e: {
  tmdbId: number;
  title: string;
  year: number | null;
  rating: number | null;
  poster: string | null;
  genres: string;
  countryCode: string | null;
  countryName: string | null;
  director: string | null;
  rewatchCount?: number | null;
  favorite?: boolean | null;
  cinema?: boolean | null;
  cinemaNote?: string | null;
}): EnrichedTitle {
  return {
    tmdbId: e.tmdbId,
    title: e.title,
    year: e.year,
    rating: e.rating,
    poster: e.poster,
    genres: parseJson<string[]>(e.genres, []),
    countryCode: e.countryCode,
    countryName: e.countryName,
    director: e.director,
    rewatchCount: e.rewatchCount ?? 0,
    favorite: e.favorite ?? false,
    cinema: e.cinema ?? false,
    cinemaNote: e.cinemaNote ?? null,
  };
}

/**
 * Applique le score canonique à des suggestions : même fiche TMDB, même note
 * Letterboxd / Series Graph et mêmes affinités que la fiche et la watchlist.
 */
async function rescoreCanonical(
  kind: MediaKind,
  profileId: string,
  items: SuggestionView[],
  entries: EnrichedTitle[],
  opts: { seed?: boolean } = {},
): Promise<SuggestionView[]> {
  if (items.length === 0 || entries.length === 0) return items;
  const ids = items.map((i) => i.tmdbId);
  let scores = await getCachedScores(kind, profileId, entries, ids);
  if (opts.seed && scores.size < ids.length) {
    const seed = new Map(items.filter((i) => i.score != null).map((i) => [i.tmdbId, i.score]));
    if (seed.size > 0) {
      await mergeScoreCache(kind, profileId, entries, seed);
      scores = new Map([...seed, ...scores]);
    }
  }
  return items
    .map((item) => {
      const score = scores.get(item.tmdbId);
      return score == null ? item : { ...item, score };
    })
    .filter((item) => item.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score);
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
      rewatchCount: e.rewatchCount,
      favorite: e.favorite,
      cinema: e.cinema,
      cinemaNote: e.cinemaNote,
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
  let mapped: SuggestionView[] = rows
    .filter((r) => p.includeWatchlist || !r.inWatchlist)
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

  if (profile.source === "demo") {
    mapped = mapped.filter((i) => i.score >= MIN_SCORE).sort((a, b) => b.score - a.score);
  } else {
    const entryRows = await db.entry
      .findMany({
        where: { profileId: id },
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
      })
      .catch(() => []);
    const entries = entryRows.map(toEnrichedEntry);
    const stale = await isScoreVersionStale(kind, { id, source: profile.source }).catch(() => false);
    mapped =
      entries.length > 0
        ? await rescoreCanonical(kind, id, mapped, entries, { seed: !stale })
        : mapped.filter((i) => i.score >= MIN_SCORE).sort((a, b) => b.score - a.score);
  }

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
    .filter((r) => r.providers.some((p) => selected.has(p.code)))
    .map((r) => ({ ...r, mediaKind: kind }));
  const entryRows = await db.entry
    .findMany({
      where: { profileId: id },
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
    })
    .catch(() => []);
  const entries = entryRows.map(toEnrichedEntry);
  const scored =
    entries.length > 0
      ? await rescoreCanonical(kind, id, mapped, entries, { seed: true })
      : mapped.filter((i) => i.score >= MIN_SCORE).sort((a, b) => b.score - a.score);
  return filterWatched(scored, exclusions).items;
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
  const detailById = new Map<number, TmdbTitle>();
  type PoolEntry = {
    c: DiscoverCandidate;
    detail: TmdbTitle;
    genres: string[];
    countryName: string | null;
  };
  const poolEntries = new Map<number, PoolEntry>();
  const needed = COLLECTION_LIMIT - stored.length;

  // Ajoute les candidats d'une découverte au vivier avec leur fiche TMDB complète.
  async function pull(pages: number) {
    const list =
      type === "genre"
        ? await discoverByGenre(kind, genre!.id, pages)
        : type === "continent"
          ? await discoverByCountries(kind, continent!.codes, pages)
          : await discoverByCountry(kind, iso!, pages);
    const fresh: DiscoverCandidate[] = [];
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
      fresh.push(c);
    }
    for (let i = 0; i < fresh.length; i += PROVIDER_CHUNK) {
      const chunk = fresh.slice(i, i + PROVIDER_CHUNK);
      const found = await Promise.all(
        chunk.map(async (c) => ({ c, detail: await getTitle(kind, c.tmdbId).catch(() => null) })),
      );
      for (const f of found) {
        if (!f.detail) continue;
        const detail = f.detail;
        const key = `${normalizeTitle(detail.title || f.c.title)}|${detail.year ?? f.c.year ?? ""}`;
        if (titleKeys.has(key)) continue;
        const genres = detail.genres.length
          ? detail.genres
          : f.c.genreIds.map((id) => genreNames.get(id)).filter((n): n is string => Boolean(n));
        if (genres.some((n) => exclude.includes(genreSlug(n)))) continue;
        const countryResolved =
          detail.countryName ?? (f.c.countryCode ? countryName(f.c.countryCode) : type === "pays" ? label : null);
        if (isWatched({ tmdbId: f.c.tmdbId, title: detail.title, year: detail.year }, exclusions)) continue;
        titleKeys.add(key);
        detailById.set(f.c.tmdbId, detail);
        poolEntries.set(f.c.tmdbId, { c: f.c, detail, genres, countryName: countryResolved });
      }
    }
  }

  /**
   * Classe le vivier avec le moteur du site, puis applique le score canonique
   * (fiche TMDB + Letterboxd / Series Graph) aux meilleurs candidats.
   */
  async function selectExtras(): Promise<Scored[]> {
    const entries = [...poolEntries.values()];
    if (entries.length === 0) return [];
    const preliminary = entries
      .map((entry) => {
        const candidate: Candidate = {
          tmdbId: entry.c.tmdbId,
          title: entry.detail.title || entry.c.title,
          year: entry.detail.year ?? entry.c.year,
          genres: entry.genres,
          countryName: entry.countryName,
          director: entry.detail.director,
          kind,
          voteAverage: entry.detail.voteAverage,
          voteCount: entry.detail.voteCount,
          popularity: entry.detail.popularity,
          seeds: [],
        };
        return { entry, score: scoreCandidate(candidate, affinities).score };
      })
      .sort((a, b) => b.score - a.score);
    // Évalue les candidats dans l'ordre du classement, par paquets, avec le score
    // canonique (fiche TMDB + Letterboxd / Series Graph). Un petit tampon
    // au-dessus des places à prendre absorbe les écarts de classement.
    const target = needed + 8;
    const out: Scored[] = [];
    for (let i = 0; i < preliminary.length && out.length < target; i += 12) {
      const batch = preliminary.slice(i, i + 12);
      const canonical = await canonicalCandidates(kind, batch.map((x) => x.entry.detail), { timeoutMs: 2000 });
      for (const x of batch) {
        const base = canonical.get(x.entry.c.tmdbId);
        if (!base) continue;
        const scored = scoreCandidate({ ...base, seeds: [] }, affinities);
        if (scored.score >= MIN_SCORE) out.push(scored);
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }

  // Pagination progressive : on s'arrête dès que les 30 places sont prises.
  let failed = false;
  let pages = DISCOVER_PAGES;
  try {
    await pull(pages);
  } catch {
    failed = true;
  }
  let pickedAll = await selectExtras();
  while (!failed && pickedAll.length < needed && pages < MAX_DISCOVER_PAGES) {
    pages = Math.min(MAX_DISCOVER_PAGES, pages + 2);
    try {
      await pull(pages);
      pickedAll = await selectExtras();
    } catch {
      failed = true;
    }
  }
  if (failed && poolEntries.size === 0) {
    return { ...base, label, notice: "TMDB ne répond pas : liste limitée aux suggestions enregistrées." };
  }

  const picked = pickedAll.slice(0, needed);

  // Disponibilités : six requêtes à la fois, comme à la génération.
  const providerMap = new Map<number, Provider[]>();
  for (let i = 0; i < picked.length; i += PROVIDER_CHUNK) {
    const chunk = picked.slice(i, i + PROVIDER_CHUNK);
    await Promise.all(
      chunk.map(async (item) => {
        const rawProviders = await watchProvidersFr(kind, item.tmdbId).catch(() => null);
        providerMap.set(item.tmdbId, parseFrProviders(rawProviders));
      }),
    );
  }

  const extras: SuggestionView[] = picked.map((item) => {
    const src = byId.get(item.tmdbId)!;
    const detail = detailById.get(item.tmdbId);
    const entry = poolEntries.get(item.tmdbId);
    return {
      id: `extra-${item.tmdbId}`,
      tmdbId: item.tmdbId,
      mediaKind: kind,
      title: item.title,
      year: item.year,
      poster: src.poster,
      overview: src.overview,
      genres: item.genres,
      countryCode: detail?.countryCode ?? src.countryCode ?? null,
      countryName: item.countryName,
      director: item.director ?? entry?.detail.director ?? null,
      directorId: detail?.directorId ?? entry?.detail.directorId ?? null,
      providers: providerMap.get(item.tmdbId) ?? [],
      score: item.score,
      reason: item.reason,
      common: item.common,
      seedTitle: item.bestSeed?.title ?? null,
      seedRating: item.bestSeed?.rating ?? null,
      voteAverage: item.voteAverage,
      popularity: item.popularity ?? src.popularity,
      tmdbLink: `https://www.themoviedb.org/${kind === "film" ? "movie" : "tv"}/${item.tmdbId}`,
      inWatchlist: watchlistIds.has(item.tmdbId),
    };
  });

  const items = mergeCollection(stored, extras, { exclusions, watchlistIds, limit: COLLECTION_LIMIT });
  if (extras.length > 0 && profile.source !== "demo") {
    await mergeScoreCache(
      kind,
      profile.id,
      profile.entries,
      new Map(items.map((item) => [item.tmdbId, item.score])),
    ).catch(() => undefined);
  }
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
