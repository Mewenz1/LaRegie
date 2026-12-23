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

/** « Décembre 2026 » à partir de « 2026-12 ». */
export function formatWatchMonth(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return month;
  const label = MONTH_FORMAT.format(new Date(`${month}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Date du jour au format « AAAA-MM-JJ » (heure locale). */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
