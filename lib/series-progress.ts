/**
 * Séries en cours de visionnage et séries à l'arrêt.
 *
 * En cours : au moins une saison enregistrée (note ou date de fin), mais pas
 * toutes les saisons de la série. Une série marquée « en cours » (réponse
 * « Non » à « Vus en entier ? ») y figure même sans saison notée. Une série dont
 * la prochaine saison à voir n'a pas encore commencé (date de diffusion à venir,
 * ou inconnue) reste dans « Vus » ; elle passe dans « En cours » dès que la date
 * de début de cette saison est atteinte.
 *
 * À l'arrêt : série avec au moins une saison enregistrée (ou des épisodes vus),
 * pas toutes, marquée « à l'arrêt » depuis « En cours de visionnage ». Elle reste à l'arrêt même si
 * la saison suivante est diffusée. Si toutes les saisons sont enregistrées,
 * elle est terminée et reste dans « Vus ».
 */

export type SeasonRow = {
  tmdbId: number;
  season: number;
  watchedAt?: string | null;
};

/** Infos TMDB d'une série utiles pour savoir si elle est en cours. */
export type SeriesSeasonMeta = {
  /** Nombre total de saisons (TMDB number_of_seasons), ou null si inconnu. */
  totalSeasons: number | null;
  /** Date de début « AAAA-MM-JJ » de chaque saison, ou null si inconnue. */
  airDates: Map<number, string | null>;
  /** Nombre d'épisodes de chaque saison, ou null si inconnu. */
  episodesBySeason?: Map<number, number | null>;
};

export type SeriesProgressItem<T> = {
  entry: T;
  /** Nombre de saisons différentes enregistrées (saisons 1 et plus). */
  watchedSeasons: number;
  /** Nombre total de saisons d'après TMDB. */
  totalSeasons: number;
  /** Prochaine saison non enregistrée, déjà commencée. */
  nextSeason: number | null;
  /** Dernière date de fin de saison enregistrée « AAAA-MM-JJ », ou null. */
  lastWatchedAt: string | null;
  /** Prochain épisode à regarder (là où on en est rendu), ou null. */
  nextEpisode: { season: number; episode: number } | null;
  /** Épisodes des saisons déjà diffusées vus (saisons complètes + épisodes cochés). */
  watchedEpisodes: number;
  /** Épisodes des saisons déjà diffusées (0 si TMDB ne donne pas le détail). */
  totalEpisodes: number;
};

export type SeriesProgress<T> = {
  /** Séries en cours de visionnage. */
  items: SeriesProgressItem<T>[];
  /** Séries mises à l'arrêt. */
  stopped: SeriesProgressItem<T>[];
};

/** Date du jour « AAAA-MM-JJ » à Paris. */
export function todayParis(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

/** Jour « AAAA-MM-JJ » à Paris pour une date donnée. */
export function dayParis(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

/**
 * Répartit les séries de l'historique entre « En cours » et « À l'arrêt ».
 * Tri : dernière saison datée la plus récente d'abord.
 */
export function seriesInProgress<T extends { tmdbId: number; title: string }>(
  entries: T[],
  seasons: SeasonRow[],
  metas: Map<number, SeriesSeasonMeta>,
  options: {
    watchingIds?: Set<number>;
    stoppedIds?: Set<number>;
    today?: string;
    /** Dernière date « AAAA-MM-JJ » où un épisode a été coché, par série. */
    episodeLast?: Map<number, string>;
    /** Épisodes cochés de chaque série. */
    episodeSeen?: Map<number, { season: number; episode: number }[]>;
  } = {},
): SeriesProgress<T> {
  const today = options.today ?? todayParis();
  const watchingIds = options.watchingIds ?? new Set<number>();
  const stoppedIds = options.stoppedIds ?? new Set<number>();
  const entryById = new Map(entries.map((e) => [e.tmdbId, e]));
  const watched = new Map<number, Set<number>>();
  const lastDate = new Map<number, string>(options.episodeLast ?? []);
  for (const row of seasons) {
    if (!entryById.has(row.tmdbId) || row.season < 1) continue;
    const set = watched.get(row.tmdbId) ?? new Set<number>();
    set.add(row.season);
    watched.set(row.tmdbId, set);
    const day = row.watchedAt?.slice(0, 10) ?? "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      const prev = lastDate.get(row.tmdbId);
      if (!prev || day > prev) lastDate.set(row.tmdbId, day);
    }
  }
  const items: SeriesProgressItem<T>[] = [];
  const stopped: SeriesProgressItem<T>[] = [];
  const candidateIds = new Set<number>([...watched.keys(), ...watchingIds, ...stoppedIds]);
  for (const tmdbId of candidateIds) {
    const entry = entryById.get(tmdbId);
    const meta = metas.get(tmdbId);
    if (!entry || !meta) continue;
    const total = meta.totalSeasons;
    if (total == null || total <= 0) continue;
    const set = watched.get(tmdbId) ?? new Set<number>();
    const watchedWithin = [...set].filter((s) => s <= total);
    const isWatching = watchingIds.has(tmdbId);
    const isStopped = stoppedIds.has(tmdbId);
    if (watchedWithin.length === 0 && !isWatching) continue;
    // Prochaine saison non vue, dans l'ordre des saisons.
    let nextSeason: number | null = null;
    for (let s = 1; s <= total; s++) {
      if (!set.has(s)) {
        nextSeason = s;
        break;
      }
    }
    // Toutes les saisons sont enregistrées : série terminée, elle reste dans Vus.
    if (nextSeason == null) continue;
    // Saisons déjà sorties : une saison pas encore diffusée n'est pas comptée dans le total.
    const aired = [...meta.airDates.entries()].filter(([s, d]) => s >= 1 && s <= total && d != null && d <= today).length;
    const totalAired = meta.airDates.size > 0 && aired > 0 ? aired : total;
    const watchedAired = watchedWithin.filter((s) => s <= totalAired).length;
    // Saisons déjà diffusées : celles dont la date de début est passée.
    const airedSeasons = new Set<number>();
    for (let s = 1; s <= total; s++) {
      const d = meta.airDates.get(s) ?? null;
      if (d && d <= today) airedSeasons.add(s);
    }
    if (airedSeasons.size === 0) for (let s = 1; s <= total; s++) airedSeasons.add(s);
    // Épisodes vus par saison (saisons notées ou datées = saison entière vue).
    const seenBySeason = new Map<number, Set<number>>();
    for (const ep of options.episodeSeen?.get(tmdbId) ?? []) {
      if (ep.season < 1 || ep.episode < 1) continue;
      const es = seenBySeason.get(ep.season) ?? new Set<number>();
      es.add(ep.episode);
      seenBySeason.set(ep.season, es);
    }
    let watchedEpisodes = 0;
    let totalEpisodes = 0;
    let nextEpisode: { season: number; episode: number } | null = null;
    for (let s = 1; s <= total; s++) {
      const epsCount = meta.episodesBySeason?.get(s) ?? null;
      const seen = seenBySeason.get(s) ?? new Set<number>();
      const fullByEntry = set.has(s);
      const fullByEpisodes = epsCount != null && epsCount > 0 && [...seen].filter((e) => e <= epsCount).length >= epsCount;
      const isAired = airedSeasons.has(s);
      if (isAired && epsCount != null) totalEpisodes += epsCount;
      if (fullByEntry || fullByEpisodes) {
        if (isAired && epsCount != null) watchedEpisodes += epsCount;
        continue;
      }
      if (!isAired) continue;
      if (epsCount == null) {
        if (!nextEpisode) nextEpisode = { season: s, episode: 1 };
        continue;
      }
      const seenCount = [...seen].filter((e) => e <= epsCount).length;
      watchedEpisodes += seenCount;
      if (!nextEpisode) {
        let e = 1;
        while (e <= epsCount && seen.has(e)) e++;
        if (e <= epsCount) nextEpisode = { season: s, episode: e };
      }
    }
    const item: SeriesProgressItem<T> = {
      entry,
      watchedSeasons: watchedAired,
      totalSeasons: totalAired,
      nextSeason,
      lastWatchedAt: lastDate.get(tmdbId) ?? null,
      nextEpisode,
      watchedEpisodes,
      totalEpisodes,
    };
    // À l'arrêt : série avec des saisons saisies, ou ajoutée par des épisodes vus.
    if (isStopped && (watchedWithin.length > 0 || isWatching)) {
      stopped.push(item);
      continue;
    }
    const airDate = meta.airDates.get(nextSeason) ?? null;
    // Saison pas encore diffusée (ou date inconnue) : elle reste dans Vus.
    if (!airDate || airDate > today) continue;
    items.push(item);
  }
  const byRecent = (a: SeriesProgressItem<T>, b: SeriesProgressItem<T>) => {
    const da = a.lastWatchedAt ?? "";
    const db = b.lastWatchedAt ?? "";
    if (da !== db) return db.localeCompare(da);
    return a.entry.title.localeCompare(b.entry.title, "fr");
  };
  return { items: items.sort(byRecent), stopped: stopped.sort(byRecent) };
}
