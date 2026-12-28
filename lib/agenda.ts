/**
 * Agenda des titres vus : regroupe les titres par jour de visionnage.
 * Les dates sont stockées en texte (AAAA-MM-JJ ou date ISO complète).
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Jour « AAAA-MM-JJ » d'une date de visionnage, ou null si la date est vide ou invalide. */
export function watchDateKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** true si la chaîne est exactement une date valide « AAAA-MM-JJ ». */
export function isIsoDate(value: string): boolean {
  return ISO_DATE.test(value) && watchDateKey(value) === value;
}

/** Clé du mois « AAAA-MM » d'un jour « AAAA-MM-JJ ». */
export function monthKeyOf(day: string): string {
  return day.slice(0, 7);
}

export type AgendaEntry = {
  tmdbId: number;
  title: string;
  year: number | null;
  rating: number | null;
  poster: string | null;
  watchedAt?: string | null;
  /** Coup de cœur (like Letterboxd). */
  favorite?: boolean;
  /** Film vu au cinéma. */
  cinema?: boolean;
  /** Souvenir de séance (texte libre court). */
  cinemaNote?: string | null;
};

export type AgendaDay<T extends AgendaEntry> = {
  date: string;
  entries: T[];
};

/**
 * Regroupe les titres par jour de visionnage, du jour le plus récent au plus ancien.
 * Les titres sans date valide sont ignorés (ils ont leur propre liste).
 */
export function groupByWatchDay<T extends AgendaEntry>(entries: T[]): AgendaDay<T>[] {
  const map = new Map<string, T[]>();
  for (const entry of entries) {
    const day = watchDateKey(entry.watchedAt);
    if (!day) continue;
    const list = map.get(day);
    if (list) list.push(entry);
    else map.set(day, [entry]);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([date, list]) => ({ date, entries: list }));
}

/** Titres sans date de visionnage valide, dans l'ordre reçu. */
export function undatedEntries<T extends AgendaEntry>(entries: T[]): T[] {
  return entries.filter((entry) => !watchDateKey(entry.watchedAt));
}

/** Mois « AAAA-MM » présents dans les jours, du plus récent au plus ancien. */
export function monthsOf(days: { date: string }[]): string[] {
  const months = new Set<string>();
  for (const day of days) months.add(monthKeyOf(day.date));
  return [...months].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

const DAY_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const MONTH_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** « mardi 23 décembre 2026 » à partir de « 2026-12-23 ». */
export function formatWatchDay(day: string): string {
  const date = watchDateKey(day);
  if (!date) return day;
  return DAY_FORMAT.format(new Date(`${date}T00:00:00Z`));
}

const SHORT_DAY_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** « mar. 22 déc. » à partir de « 2026-12-22 ». */
export function formatShortDay(day: string): string {
  const date = watchDateKey(day);
  if (!date) return day;
  return SHORT_DAY_FORMAT.format(new Date(`${date}T00:00:00Z`)).replace(",", "");
}

/** « Décembre 2026 » à partir de « 2026-12 ». */
export function formatWatchMonth(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return month;
  const label = MONTH_FORMAT.format(new Date(`${month}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/* ----------------- Agenda des séries : par semaine ----------------- */

export type AgendaSeason = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  season: number;
  rating: number | null;
  watchedAt: string | null;
};

export type AgendaWeek<T extends AgendaEntry> = {
  /** Lundi de la semaine « AAAA-MM-JJ ». */
  start: string;
  /** Dimanche de la semaine « AAAA-MM-JJ ». */
  end: string;
  entries: T[];
};

/** Jour « AAAA-MM-JJ » d'un nombre de jours après une date. */
function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lundi de la semaine d'un jour « AAAA-MM-JJ » (semaine du lundi au dimanche). */
export function weekStartOf(day: string): string | null {
  const key = watchDateKey(day);
  if (!key) return null;
  const d = new Date(`${key}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  return addDays(key, -offset);
}

/**
 * Regroupe des titres par semaine (lundi → dimanche), de la plus récente à la plus ancienne.
 * Dans une semaine, trie par titre puis par numéro de saison.
 */
export function groupByWatchWeek<T extends AgendaEntry>(entries: T[]): AgendaWeek<T>[] {
  const map = new Map<string, T[]>();
  for (const entry of entries) {
    const start = weekStartOf(entry.watchedAt ?? "");
    if (!start) continue;
    const list = map.get(start);
    if (list) list.push(entry);
    else map.set(start, [entry]);
  }
  const seasonOf = (e: T) => {
    const s = (e as unknown as { season?: unknown }).season;
    return typeof s === "number" ? s : 0;
  };
  const dayOf = (e: T) => watchDateKey(e.watchedAt) ?? "";
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([start, list]) => ({
      start,
      end: addDays(start, 6),
      // Ordre chronologique inverse : le jour le plus récent en haut, le plus petit en bas.
      entries: [...list].sort(
        (a, b) =>
          dayOf(b).localeCompare(dayOf(a)) ||
          a.title.localeCompare(b.title, "fr") ||
          seasonOf(a) - seasonOf(b) ||
          a.tmdbId - b.tmdbId,
      ),
    }));
}

const MONTH_ONLY = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const MONTH_YEAR = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** « Semaine du 21 au 27 décembre » (avec l'année si la semaine change d'année). */
export function formatWatchWeek(start: string, end?: string): string {
  const s = watchDateKey(start);
  if (!s) return start;
  const e = watchDateKey(end ?? addDays(s, 6)) ?? s;
  const sd = new Date(`${s}T00:00:00Z`);
  const ed = new Date(`${e}T00:00:00Z`);
  const sameYear = sd.getUTCFullYear() === ed.getUTCFullYear();
  const sameMonth = sameYear && sd.getUTCMonth() === ed.getUTCMonth();
  const dayS = sd.getUTCDate();
  const dayE = ed.getUTCDate();
  if (sameMonth) {
    return `Semaine du ${dayS} au ${dayE} ${MONTH_ONLY.format(sd)}`;
  }
  if (sameYear) {
    return `Semaine du ${dayS} ${MONTH_ONLY.format(sd)} au ${dayE} ${MONTH_ONLY.format(ed)}`;
  }
  return `Semaine du ${dayS} ${MONTH_YEAR.format(sd)} au ${dayE} ${MONTH_YEAR.format(ed)}`;
}

/** true si la semaine [start, end] contient au moins un jour du mois « AAAA-MM ». */
export function weekInMonth(start: string, end: string, month: string): boolean {
  return monthKeyOf(start) === month || monthKeyOf(end) === month || (start < `${month}-01` && end >= `${month}-01`);
}

/** Mois « AAAA-MM » touchés par des semaines, du plus récent au plus ancien. */
export function monthsOfWeeks(weeks: { start: string; end: string }[]): string[] {
  const months = new Set<string>();
  for (const w of weeks) {
    months.add(monthKeyOf(w.start));
    months.add(monthKeyOf(w.end));
  }
  return [...months].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

/** Date du jour au format « AAAA-MM-JJ » (heure locale). */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/* ----------------- Tri et filtres de l'agenda ----------------- */

/** Choix de tri : par date de visionnage ou par note, croissant ou décroissant. */
export type AgendaSortOption = "date-desc" | "date-asc" | "rating-desc" | "rating-asc";

/** Valide un choix de tri ; par défaut, date de visionnage du plus récent au plus ancien. */
export function parseAgendaSort(value: string | null | undefined): AgendaSortOption {
  return value === "date-asc" || value === "rating-desc" || value === "rating-asc" ? value : "date-desc";
}

/** Années de visionnage présentes dans les dates, de la plus récente à la plus ancienne. */
export function watchYears(entries: { watchedAt?: string | null }[]): number[] {
  const years = new Set<number>();
  for (const entry of entries) {
    const day = watchDateKey(entry.watchedAt);
    if (day) years.add(Number(day.slice(0, 4)));
  }
  return [...years].sort((a, b) => b - a);
}

/** Années proposées dans le filtre : celles des titres, plus l'année en cours. */
export function agendaYearOptions(entries: { watchedAt?: string | null }[], now: Date = new Date()): number[] {
  const years = new Set(watchYears(entries));
  years.add(now.getFullYear());
  return [...years].sort((a, b) => b - a);
}

/** Garde les titres d'une année, d'une note exacte (étoiles par pas de 0,5) et/ou vus au cinéma. */
export function filterAgenda<T extends AgendaEntry>(
  entries: T[],
  filters: { year?: number | null; stars?: number | null; cinema?: boolean },
): T[] {
  const year = filters.year ?? null;
  const stars = filters.stars ?? null;
  const cinema = filters.cinema === true;
  return entries.filter((entry) => {
    if (year != null) {
      const day = watchDateKey(entry.watchedAt);
      if (!day || Number(day.slice(0, 4)) !== year) return false;
    }
    if (stars != null && entry.rating !== Math.round(stars * 2)) return false;
    if (cinema && entry.cinema !== true) return false;
    return true;
  });
}

/* ----------------- Compteurs des séances au cinéma ----------------- */

export type CinemaYearStat = {
  year: number;
  seances: number;
  films: number;
};

/** Compteurs des films vus au cinéma : par année (séances et films différents). */
export function cinemaStats(
  entries: { tmdbId: number; watchedAt?: string | null; cinema?: boolean }[],
): { years: CinemaYearStat[]; undated: number } {
  const byYear = new Map<number, { ids: Set<number>; seances: number }>();
  let undated = 0;
  for (const e of entries) {
    if (e.cinema !== true) continue;
    const day = watchDateKey(e.watchedAt);
    if (!day) {
      undated += 1;
      continue;
    }
    const year = Number(day.slice(0, 4));
    const cur = byYear.get(year) ?? { ids: new Set<number>(), seances: 0 };
    cur.ids.add(e.tmdbId);
    cur.seances += 1;
    byYear.set(year, cur);
  }
  const years: CinemaYearStat[] = [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, v]) => ({ year, seances: v.seances, films: v.ids.size }));
  return { years, undated };
}

/* ----------------- Streak cinéma : au moins une séance par mois ----------------- */

export type CinemaStreak = {
  /** Mois consécutifs avec au moins une séance, jusqu'au mois en cours (ou le précédent). */
  current: number;
  /** Plus longue série de mois consécutifs. */
  best: number;
  /** true si le mois en cours a déjà une séance. */
  thisMonth: boolean;
};

/** Mois « AAAA-MM » suivant. */
function nextMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Mois « AAAA-MM » précédent. */
function previousMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/**
 * Série de mois consécutifs à partir des mois « AAAA-MM » où il y a eu une
 * activité. La série reste vivante tant que le mois en cours n'est pas
 * terminé : si ce mois n'a pas encore d'activité, on compte jusqu'au mois
 * précédent.
 */
function streakFromMonths(months: Set<string>, now: Date): CinemaStreak {
  const sorted = [...months].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const m of sorted) {
    run = prev != null && nextMonth(prev) === m ? run + 1 : 1;
    if (run > best) best = run;
    prev = m;
  }
  const currentMonth = todayIso(now).slice(0, 7);
  const thisMonth = months.has(currentMonth);
  let cursor = thisMonth ? currentMonth : previousMonth(currentMonth);
  let current = 0;
  while (months.has(cursor)) {
    current += 1;
    cursor = previousMonth(cursor);
  }
  return { current, best, thisMonth };
}

/**
 * Streak cinéma : série de mois consécutifs avec au moins un film marqué
 * « vu au cinéma ».
 */
export function cinemaStreak(
  entries: { watchedAt?: string | null; cinema?: boolean }[],
  now: Date = new Date(),
): CinemaStreak {
  const months = new Set<string>();
  for (const e of entries) {
    if (e.cinema !== true) continue;
    const day = watchDateKey(e.watchedAt);
    if (day) months.add(monthKeyOf(day));
  }
  return streakFromMonths(months, now);
}

/**
 * Streak séries : série de mois consécutifs avec au moins une saison vue
 * (date de fin de saison).
 */
export function seriesStreak(
  seasons: { watchedAt?: string | null }[],
  now: Date = new Date(),
): CinemaStreak {
  const months = new Set<string>();
  for (const s of seasons) {
    const day = watchDateKey(s.watchedAt);
    if (day) months.add(monthKeyOf(day));
  }
  return streakFromMonths(months, now);
}

/**
 * Trie par date de visionnage ou par note, croissant ou décroissant.
 * Les titres sans note restent en fin de liste quand le tri est par note.
 */
export function sortAgenda<T extends AgendaEntry>(entries: T[], option: AgendaSortOption): T[] {
  const dir = option.endsWith("asc") ? 1 : -1;
  const byRating = option.startsWith("rating");
  const dayOf = (e: T) => watchDateKey(e.watchedAt) ?? "";
  return [...entries].sort((a, b) => {
    if (byRating) {
      const ra = a.rating;
      const rb = b.rating;
      if (ra == null && rb == null) return 0;
      if (ra == null) return 1;
      if (rb == null) return -1;
      if (ra !== rb) return (ra - rb) * dir;
      return 0;
    }
    return dayOf(a).localeCompare(dayOf(b)) * dir;
  });
}
