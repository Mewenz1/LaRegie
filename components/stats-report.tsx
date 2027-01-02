import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { CinemaGoalForm } from "@/components/cinema-goal-form";
import { Collapsible } from "@/components/collapsible";
import { CountryFlag } from "@/components/country-flag";
import { PersonAvatar } from "@/components/person-avatar";
import { Poster } from "@/components/poster";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { StatsCountryMap, WORLD_COUNTRIES_TOTAL } from "@/components/stats-country-map";
import { CountUp } from "@/components/stats-count";
import { StatsRatingChart } from "@/components/stats-rating-chart";
import { db } from "@/lib/db";
import { getOwnerId } from "@/lib/owner";
import { countrySlug, genreSlug } from "@/lib/slug";
import { loadProfile } from "@/lib/results";
import {
  compareYearToGlobal,
  compareYearToPrevious,
  computeWatchedStats,
  watchedInYear,
  type CountryStat,
  type DecadeStat,
  type GenreStat,
  type SeasonRating,
  type SeriesWatching,
  type TitleHighlight,
} from "@/lib/stats";
import { getPrefs } from "@/lib/prefs";
import { titleStatsExtras } from "@/lib/tmdb";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const WEEKDAYS_LONG = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

/** Grand chiffre d'une section : libellé, valeur, précision. */
function BigFigure({
  label,
  value,
  hint,
  tone = "fg",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "fg" | "accent" | "accent2";
}) {
  const toneClass = tone === "accent" ? "text-accent" : tone === "accent2" ? "text-accent-2" : "text-fg";
  return (
    <div className="min-w-0">
      <p className="label text-faint">{label}</p>
      <p className={`mt-2.5 text-[24px] font-semibold leading-none tabular-nums tracking-tight sm:text-[30px] ${toneClass}`}>
        {value}
      </p>
      {hint != null && <p className="mt-2 text-[11px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}

/** Ligne de saison notée : affiche, titre, numéro de saison et note. */
function SeasonRatingRow({ item }: { item: SeasonRating }) {
  return (
    <Link
      href={`/series/${item.tmdbId}`}
      className="group flex items-center gap-3 border-b border-line-soft/50 py-2.5 transition-colors last:border-b-0"
    >
      <span className="relative block aspect-[2/3] w-9 shrink-0 self-center overflow-hidden rounded-md border border-line bg-raised sm:w-10">
        <Poster
          title={item.title}
          poster={item.poster}
          kindLabel="Série"
          tmdbId={item.tmdbId}
          kind="tv"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-fg transition-colors duration-200 group-hover:text-accent">
          {item.title}
        </span>
        <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-faint">
          Saison {item.season}
        </span>
      </span>
      <RatingPill average={item.rating} />
    </Link>
  );
}

/** Ligne simple du type « libellé à gauche, valeur à droite », avec filet. */
function FactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line-soft/50 py-2.5 text-[13px] last:border-b-0">
      <span className="min-w-0 text-muted">{label}</span>
      <span className="shrink-0 text-right font-medium tabular-nums text-fg">{children}</span>
    </div>
  );
}

function formatStars(average: number | null): string {
  if (average == null) return "—";
  return `${(average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
}

/** Pastille de note : étoile + valeur sur 5, dans le bleu du thème. */
function RatingPill({ average }: { average: number | null }) {
  if (average == null) return <span className="text-faint">—</span>;
  return (
    <span className="rating-pill">
      <span aria-hidden="true" className="rating-pill-star">
        ★
      </span>
      <span className="tabular-nums">
        {(average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
      </span>
      <span className="rating-pill-out">/ 5</span>
    </span>
  );
}

/** Remplace les « 4,2 / 5 » d'un texte par des pastilles de note. */
function withRatings(text: string): ReactNode[] {
  return text.split(/(\d+(?:,\d+)?\s*\/\s*5)/g).map((part, i) => {
    const m = /^(\d+(?:,\d+)?)\s*\/\s*5$/.exec(part);
    if (!m) return part;
    const stars = Number(m[1].replace(",", ".")) * 2;
    return (
      <span key={i} className="rating-pill-inline">
        <RatingPill average={stars} />
      </span>
    );
  });
}

function formatPercent(share: number): string {
  return `${Math.round(share * 100).toLocaleString("fr-FR")} %`;
}

function formatDate(value: string | null): string | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function watchedYearOf(value: string | null | undefined): number | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return m ? Number(m[1]) : null;
}

function formatRuntime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

function statsHref(kind: MediaKind, year: number | null): string {
  const type = kind === "tv" ? "?type=tv" : "";
  return year == null ? `/stats${type}` : `/stats/${year}${type}`;
}

function PanelHeading({
  id,
  children,
  right,
}: {
  id: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <h2
        id={id}
        className="text-[20px] font-semibold leading-tight tracking-tight text-fg sm:text-[24px]"
      >
        {children}
      </h2>
      {right}
    </div>
  );
}

function Panel({
  id,
  title,
  right,
  className = "",
  accent = false,
  children,
}: {
  id: string;
  title: ReactNode;
  right?: ReactNode;
  className?: string;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`stats-open ${accent ? "stats-open-accent" : ""} ${className}`}
      aria-labelledby={id}
    >
      <PanelHeading id={id} right={right}>
        {title}
      </PanelHeading>
      {children}
    </section>
  );
}

function Bar({
  label,
  count,
  max,
  average,
  share,
  rank,
  href,
}: {
  label: ReactNode;
  count: number;
  max: number;
  average?: number | null;
  share?: number;
  rank?: number;
  href?: string;
}) {
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        {rank != null && (
          <span className="w-6 shrink-0 text-right text-[12px] tabular-nums text-faint">
            {rank}
          </span>
        )}
        <span className="min-w-0 truncate text-[14px] font-medium text-fg transition-colors duration-200 group-hover:text-accent">
          {label}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-3 tabular-nums">
        {average !== undefined && average != null && <RatingPill average={average} />}
        {share != null && <span className="text-[12px] text-muted">{formatPercent(share)}</span>}
        <span className="text-[12px] text-muted">{count.toLocaleString("fr-FR")}</span>
      </span>
    </>
  );
  const rowClass =
    "group flex items-center justify-between gap-3 border-b border-line-soft/50 py-2.5 transition-colors last:border-b-0";
  if (href) {
    return (
      <Link href={href} className={`${rowClass} hover:text-accent`}>
        {content}
      </Link>
    );
  }
  return <div className={rowClass}>{content}</div>;
}

function BandStat({
  label,
  value,
  raw,
  decimals = 0,
  suffix = "",
  hint,
  accent = false,
}: {
  label: string;
  value: string;
  /** Valeur numérique animée ; si absente, `value` est affichée telle quelle. */
  raw?: number | null;
  decimals?: number;
  suffix?: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className={`stats-band-item ${accent ? "stats-band-item-accent" : ""}`}>
      <p className="stats-band-label">{label}</p>
      <span className="stats-band-figure">
        <span className="stats-band-value">
          {raw != null ? <CountUp value={raw} decimals={decimals} suffix={suffix} /> : value}
        </span>
        {hint && <span className="stats-band-hint">{hint}</span>}
      </span>
    </div>
  );
}

function PeopleCard({
  id,
  name,
  photo,
  count,
  average,
  noun,
  rank,
  kind,
}: {
  id: number | null | undefined;
  name: string;
  photo: string | null | undefined;
  count: number;
  average: number | null;
  noun: string;
  rank?: number;
  kind: MediaKind;
}) {
  const inner = (
    <>
      <PersonAvatar name={name} photo={photo ?? null} className="h-28 w-28 sm:h-32 sm:w-32" />
      <span className="mt-2 w-full min-w-0 text-center">
        <span className="block truncate text-[13px] font-medium leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
          {name}
        </span>
        <span className="mt-1 flex items-center justify-center gap-1.5 text-[11px] tabular-nums text-faint">
          <span>
            {count.toLocaleString("fr-FR")} {noun}
            {count > 1 ? "s" : ""}
          </span>
          <RatingPill average={average} />
        </span>
      </span>
    </>
  );
  const className =
    "group relative flex flex-col items-center px-2 pb-2 pt-2 transition-transform duration-200 hover:-translate-y-1";
  if (id != null) {
    return (
      <Link
        href={`/personnes/${id}?type=${kind}&vus=1`}
        aria-label={`Voir ${kind === "film" ? "les films" : "les séries"} vus de ${name}`}
        className={className}
      >
        {inner}
      </Link>
    );
  }
  return <div className={className}>{inner}</div>;
}

function CountryShares({ items, hrefFor }: { items: CountryStat[]; hrefFor: (name: string) => string }) {
  const rest = Math.max(0, 1 - items.reduce((sum, c) => sum + c.share, 0));
  // Dégradé continu de la couleur 1 à la couleur 2, du premier au dernier pays.
  const toneOf = (index: number) => {
    const t = items.length > 1 ? index / (items.length - 1) : 0;
    return `color-mix(in srgb, var(--color-accent) ${Math.round((1 - t) * 100)}%, var(--color-accent-2))`;
  };
  return (
    <>
      <div className="stats-share-bar mt-4" role="img" aria-label="Répartition des pays d'origine">
        {items.map((c, i) => (
          <span
            key={c.name}
            className="stats-share-seg"
            title={`${c.name} : ${formatPercent(c.share)}`}
            style={{
              width: `${c.share * 100}%`,
              background: toneOf(i),
            }}
          />
        ))}
        {rest > 0.005 && (
          <span className="stats-share-seg stats-share-rest" title="Autres" style={{ width: `${rest * 100}%` }} />
        )}
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {items.map((c, i) => (
          <Link
            key={c.name}
            href={hrefFor(c.name)}
            className="group flex items-center justify-between gap-2 border-b border-line-soft/50 py-2.5 transition-colors last:border-b-0"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="stats-share-swatch"
                style={{ background: toneOf(i) }}
              />
              <CountryFlag name={c.name} />
              <span className="truncate text-[13px] font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                {c.name}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
              <span className="text-[11px] text-faint">{formatPercent(c.share)}</span>
              <span className="min-w-[1.6rem] rounded-pill bg-accent-soft px-2 py-0.5 text-center text-[11px] font-semibold text-accent">
                {c.count.toLocaleString("fr-FR")}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

function DecadeColumns({ items, max }: { items: DecadeStat[]; max: number }) {
  return (
    <div className="mt-5 flex items-end gap-2 sm:gap-3" role="img" aria-label="Titres par décennie">
      {items.map((d) => (
        <div key={d.name} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-semibold tabular-nums leading-none text-accent">
            {d.count.toLocaleString("fr-FR")}
          </span>
          <span className="flex h-28 w-full items-end justify-center sm:h-36">
            <span
              className="stats-col-fill w-full max-w-[30px] rounded-t-[6px] transition-[filter] duration-200 group-hover:brightness-125"
              style={{
                height: `${Math.max(8, (d.count / max) * 100)}%`,
                backgroundImage: "var(--gradient-bar)",
              }}
            />
          </span>
          <span className="text-[10px] tabular-nums leading-none text-faint">{d.name.replace(/s$/, "")}</span>
        </div>
      ))}
    </div>
  );
}

function TasteRow({ item, href }: { item: GenreStat; href: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 border-b border-line-soft/50 py-2.5 text-[14px] transition-colors last:border-b-0"
    >
      <span className="min-w-0 truncate font-medium text-fg transition-colors duration-200 group-hover:text-accent">
        {item.name}
      </span>
      <span className="flex shrink-0 items-center gap-3 tabular-nums">
        <RatingPill average={item.average} />
        <span className="text-[12px] text-muted">{item.count.toLocaleString("fr-FR")}</span>
      </span>
    </Link>
  );
}

function HighlightCard({
  label,
  highlight,
  base,
  kind,
  metric,
  sub,
}: {
  label: string;
  highlight: TitleHighlight;
  base: string;
  kind: MediaKind;
  metric: string;
  sub?: string | null;
}) {
  return (
    <Link
      href={`${base}/${highlight.ref.tmdbId}`}
      aria-label={`Voir la fiche de ${highlight.ref.title}`}
      className="stats-poster-card group"
    >
      <span className="relative block aspect-[2/3] w-full">
        <Poster
          title={highlight.ref.title}
          poster={highlight.poster}
          kindLabel={kind === "film" ? "Film" : "Série"}
          year={highlight.ref.year || null}
          tmdbId={highlight.ref.tmdbId}
          kind={kind}
        />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night via-night/45 to-transparent"
      />
      <span className="absolute left-2.5 top-2.5 rounded-pill border border-white/15 bg-night/70 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-fg backdrop-blur">
        {label}
      </span>
      <span className="absolute inset-x-0 bottom-0 p-3">
        <span className="block font-display text-[16px] uppercase leading-[1.02] text-fg">
          {highlight.ref.title}
        </span>
        <span className="mt-1.5 block text-[11px] font-semibold tabular-nums text-accent">{metric}</span>
        {sub && <span className="mt-0.5 block truncate text-[10px] tabular-nums text-muted">{sub}</span>}
      </span>
    </Link>
  );
}

type SeasonRow = { tmdbId: number; season: number; watchedAt: string | null; rating: number | null };
type EpisodeRow = { tmdbId: number; season: number; episode: number; createdAt: Date };

/** Saisons, épisodes cochés et états des séries d'un profil, pour une année donnée ou tout l'historique. */
async function fetchSeriesWatching(profileId: string | null): Promise<{
  seasonRows: SeasonRow[];
  build: (y: number | null) => SeriesWatching;
}> {
  const [seasonRows, ownerId] = await Promise.all([
    profileId
      ? db.seasonEntry
          .findMany({ where: { profileId }, select: { tmdbId: true, season: true, watchedAt: true, rating: true } })
          .catch(() => [] as SeasonRow[])
      : Promise.resolve([] as SeasonRow[]),
    getOwnerId().catch(() => null),
  ]);
  const episodeRows: EpisodeRow[] = ownerId
    ? await db.episodeSeen
        .findMany({
          where: { ownerId },
          select: { tmdbId: true, season: true, episode: true, createdAt: true },
        })
        .catch(() => [] as EpisodeRow[])
    : [];
  const episodes = episodeRows.map((r) => ({ tmdbId: r.tmdbId, season: r.season, episode: r.episode }));
  // Séries hors En cours / À l'arrêt, sans saison enregistrée : vues en entier.
  const entryRows = profileId
    ? await db.entry
        .findMany({
          where: { profileId },
          select: { tmdbId: true, watching: true, stopped: true, autoWatching: true, untracked: true },
        })
        .catch(() => [] as {
          tmdbId: number;
          watching: boolean;
          stopped: boolean;
          autoWatching: boolean;
          untracked: boolean;
        }[])
    : [];
  const completeIds = entryRows
    .filter((r) => !r.watching && !r.stopped && !r.autoWatching && !r.untracked)
    .map((r) => r.tmdbId);
  // Séries marquées En cours ou À l'arrêt (page Mes séries).
  const active = entryRows
    .filter((r) => r.watching || r.stopped)
    .map((r) => ({ tmdbId: r.tmdbId, state: (r.watching ? "watching" : "stopped") as "watching" | "stopped" }));
  const build = (y: number | null): SeriesWatching => ({
    seasons: y == null ? seasonRows : seasonRows.filter((r) => (r.watchedAt ?? "").startsWith(`${y}-`)),
    episodes:
      y == null
        ? episodes
        : episodeRows
            .filter((r) => r.createdAt.getFullYear() === y)
            .map((r) => ({ tmdbId: r.tmdbId, season: r.season, episode: r.episode })),
    ...(y == null ? { completeIds } : {}),
    active,
  });
  return { seasonRows, build };
}

/**
 * Contenu des statistiques : page globale (year = null) ou page d'une année.
 * `entries` sont les titres comptés ; `allEntries` servent aux années et à la comparaison.
 */
export async function StatsReport({
  kind,
  entries,
  allEntries,
  year,
}: {
  kind: MediaKind;
  entries: EnrichedTitle[];
  allEntries: EnrichedTitle[];
  year: number | null;
}) {
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const base = isFilm ? "/films" : "/series";
  const vusHref = isFilm ? "/vus" : "/vus?type=tv";
  const globalHref = statsHref(kind, null);

  // Données TMDB facultatives : photos, acteurs, popularité. En cas d'échec, les stats restent calculées.
  const prefs = await getPrefs().catch(() => null);
  const extras = await titleStatsExtras(
    kind,
    entries.map((e) => e.tmdbId),
  );
  // Séries : saisons enregistrées (avec leur date de fin) et épisodes cochés.
  let series: SeriesWatching | undefined;
  let allSeries: SeriesWatching | undefined;
  let seriesForYear: ((y: number | null) => SeriesWatching) | undefined;
  if (!isFilm) {
    const tv = await fetchSeriesWatching(prefs?.tvProfileId ?? null);
    seriesForYear = tv.build;
    series = tv.build(year);
    allSeries = tv.build(null);
  }
  const stats = computeWatchedStats(entries, kind, extras, series);
  const globalStats = year == null ? stats : computeWatchedStats(allEntries, kind, undefined, allSeries);
  const currentYear = new Date().getFullYear();
  const goalYear = year ?? currentYear;
  // Objectif annuel : films marqués « vu au cinéma » avec une date de visionnage dans l'année.
  const cinemaSeances = isFilm
    ? (year == null ? allEntries : entries).filter(
        (e) => e.cinema === true && watchedYearOf(e.watchedAt) === goalYear,
      ).length
    : 0;
  // Séries : les années viennent aussi des dates de fin de saison.
  const availableYearSet = new Set(globalStats.watchYears.map((y) => y.year));
  if (!isFilm) {
    for (const row of allSeries?.seasons ?? []) {
      const m = row.watchedAt ? /^(\d{4})-/.exec(row.watchedAt) : null;
      if (m) availableYearSet.add(Number(m[1]));
    }
  }
  const availableYears = [...availableYearSet].sort((a, b) => a - b);
  const comparison = year == null ? null : compareYearToGlobal(stats, globalStats, year, kind);
  // Année précédente : comparaison de l'année avec N-1.
  let previousComparison: ReturnType<typeof compareYearToPrevious> | null = null;
  if (year != null) {
    let prevEntries = watchedInYear(allEntries, year - 1);
    let prevSeries: SeriesWatching | undefined;
    if (!isFilm) {
      const ids = new Set(
        (allSeries?.seasons ?? [])
          .filter((r) => (r.watchedAt ?? "").startsWith(`${year - 1}-`))
          .map((r) => r.tmdbId),
      );
      prevEntries = allEntries.filter(
        (e) => ids.has(e.tmdbId) || (typeof e.watchedAt === "string" && e.watchedAt.startsWith(`${year - 1}-`)),
      );
      prevSeries = seriesForYear?.(year - 1);
    }
    previousComparison = compareYearToPrevious(
      stats,
      computeWatchedStats(prevEntries, kind, undefined, prevSeries),
      year,
      kind,
    );
  }
  // Temps total : heures de films et heures de séries réunies (page globale).
  let screenTime: { film: number; tv: number; years: { year: number; hours: number }[] } | null = null;
  if (year == null) {
    const otherKind: MediaKind = isFilm ? "tv" : "film";
    const otherProfile = await loadProfile(otherKind, prefs ?? undefined).catch(() => null);
    if (otherProfile && otherProfile.entries.length > 0) {
      const otherExtras = await titleStatsExtras(
        otherKind,
        otherProfile.entries.map((e) => e.tmdbId),
      ).catch(() => new Map());
      const otherSeries =
        otherKind === "tv" ? (await fetchSeriesWatching(otherProfile.id)).build(null) : undefined;
      const otherStats = computeWatchedStats(otherProfile.entries, otherKind, otherExtras, otherSeries);
      const film = isFilm ? stats.watchHours : otherStats.watchHours;
      const tv = isFilm ? otherStats.watchHours : stats.watchHours;
      if (film > 0 || tv > 0) {
        const filmByYear = isFilm ? stats.watchHoursByYear : otherStats.watchHoursByYear;
        const tvByYear = isFilm ? otherStats.watchHoursByYear : stats.watchHoursByYear;
        const byYear = new Map<number, number>();
        for (const row of filmByYear) byYear.set(row.year, (byYear.get(row.year) ?? 0) + row.hours);
        for (const row of tvByYear) byYear.set(row.year, (byYear.get(row.year) ?? 0) + row.hours);
        screenTime = {
          film,
          tv,
          years: [...byYear.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([y, hours]) => ({ year: y, hours })),
        };
      }
    }
  }
  const emptyYear = year != null && stats.count === 0;

  const noteHref = (stars: number) =>
    `${isFilm ? "/vus" : "/vus?type=tv"}${isFilm ? "?" : "&"}note=${stars}`;

  const maxGenre = Math.max(1, ...stats.genres.map((g) => g.count));
  const maxDecade = Math.max(1, ...stats.decades.map((d) => d.count));
  const maxYear = Math.max(1, ...stats.watchYears.map((y) => y.count));
  const maxMonth = Math.max(1, ...stats.watchMonths.map((m) => m.count));


  const highlights = stats.highlights;
  const highlightCards: {
    label: string;
    highlight: TitleHighlight | null;
    metric: string;
    sub?: string | null;
  }[] = [
    {
      label: "Le plus populaire",
      highlight: highlights.mostPopular,
      metric:
        highlights.mostPopular?.popularity != null
          ? `Popularité TMDB ${Math.round(highlights.mostPopular.popularity).toLocaleString("fr-FR")}`
          : "",
      sub:
        highlights.mostPopular?.voteAverage != null && highlights.mostPopular.voteCount > 0
          ? `TMDB ${highlights.mostPopular.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10 · ${highlights.mostPopular.voteCount.toLocaleString("fr-FR")} votes`
          : null,
    },
    {
      label: "Le mieux noté (TMDB)",
      highlight: highlights.bestRated,
      metric:
        highlights.bestRated?.voteAverage != null
          ? `TMDB ${highlights.bestRated.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`
          : "",
      sub: highlights.bestRated ? `${highlights.bestRated.voteCount.toLocaleString("fr-FR")} votes` : null,
    },
    {
      label: "Le moins bien noté (TMDB)",
      highlight: highlights.worstRated,
      metric:
        highlights.worstRated?.voteAverage != null
          ? `TMDB ${highlights.worstRated.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`
          : "",
      sub: highlights.worstRated ? `${highlights.worstRated.voteCount.toLocaleString("fr-FR")} votes` : null,
    },
    {
      label: "Le plus ancien",
      highlight: highlights.oldest,
      metric: highlights.oldest?.ref.year ? `Sorti en ${highlights.oldest.ref.year}` : "",
    },
    {
      label: "Le plus récent",
      highlight: highlights.newest,
      metric: highlights.newest?.ref.year ? `Sorti en ${highlights.newest.ref.year}` : "",
    },
    {
      label: "Le dernier vu",
      highlight: highlights.lastWatched,
      metric: formatDate(highlights.lastWatched?.watchedAt ?? null) ?? "Date inconnue",
    },
    {
      label: "Vu le plus de fois",
      highlight: highlights.mostRewatched,
      metric: highlights.mostRewatched
        ? `Vu ${highlights.mostRewatched.views.toLocaleString("fr-FR")} fois`
        : "",
    },
    {
      label: isFilm ? "Le plus long" : "Le plus d'épisodes",
      highlight: highlights.longest,
      metric: !highlights.longest
        ? ""
        : isFilm
          ? highlights.longest.runtime
            ? formatRuntime(highlights.longest.runtime)
            : ""
          : highlights.longest.episodes
            ? `${highlights.longest.episodes.toLocaleString("fr-FR")} épisodes`
            : "",
    },
  ].filter((c) => c.highlight != null);

  // Page séries : cartes records propres aux séries (pas de « vu le plus de fois »).
  const cards = isFilm
    ? highlightCards
    : [
        ...highlightCards.filter((c) => c.label !== "Vu le plus de fois"),
        ...(highlights.mostSeasons && highlights.mostSeasons.seasons != null
          ? [
              {
                label: "Le plus de saisons",
                highlight: highlights.mostSeasons,
                metric: `${highlights.mostSeasons.seasons.toLocaleString("fr-FR")} saisons`,
              },
            ]
          : []),
      ];

  const pl = (n: number) => (n > 1 ? "s" : "");
  // Page séries : séries en cours / à l'arrêt, plus grandes séries, saisons terminées par année.
  const activeSeries = stats.seriesProgress.filter((s) => s.state !== "done");
  const topSeries = stats.seriesProgress.filter((s) => s.watchedEpisodes > 0).slice(0, 8);
  const seasonYearMap = new Map<number, number>();
  for (const row of series?.seasons ?? []) {
    const m = row.watchedAt ? /^(\d{4})-/.exec(row.watchedAt) : null;
    if (m) seasonYearMap.set(Number(m[1]), (seasonYearMap.get(Number(m[1])) ?? 0) + 1);
  }
  const seasonYears = [...seasonYearMap.entries()].sort((a, b) => a[0] - b[0]);
  const maxSeasonYear = Math.max(1, ...seasonYears.map(([, count]) => count));

  const actors = stats.actors;
  const topGenre = stats.genres[0] ?? null;
  // Les genres ouvrent les titres vus de ce genre (page Vus filtrée).
  const seenGenreHref = (name: string) =>
    `${vusHref}${isFilm ? "?" : "&"}genre=${genreSlug(name)}`;
  // Les pays ouvrent les titres vus de ce pays (page Vus filtrée).
  const seenCountryHref = (name: string) =>
    `${vusHref}${isFilm ? "?" : "&"}pays=${countrySlug(name)}`;
  const topCountry = stats.countries[0] ?? null;
  const topDecade = [...stats.decades].sort((a, b) => b.count - a.count)[0] ?? null;

  return (
    <main className="stats-page mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind={kind} active="vus" filmHref={statsHref("film", year)} tvHref={statsHref("tv", year)} />
        <SpaceTabs kind={kind} active="stats" />
      </div>

      <header className="stats-hero mt-2 p-5 sm:p-8">
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
          <p className={`label ${isFilm ? "text-accent-2" : "text-accent"}`}>
            {isFilm ? "Espace films" : "Espace séries"}
            {year != null && ` · ${year}`}
          </p>
          <h1 className="mt-1.5 text-[1.55rem] font-semibold leading-tight tracking-tight sm:text-[1.9rem]">
            {year == null ? "Mes statistiques" : `Mes statistiques ${year}`}
          </h1>
          <p className="mt-3 max-w-xl text-sm text-muted">
            {year == null ? (
              <>
                {stats.count.toLocaleString("fr-FR")} {noun}
                {stats.count > 1 ? "s" : ""} dans ton historique. Chiffres calculés à partir de tes titres vus.
              </>
            ) : (
              <>
                {stats.count.toLocaleString("fr-FR")} {noun}
                {stats.count > 1 ? "s" : ""} vu{stats.count > 1 ? "s" : ""} en {year}.{" "}
                {isFilm
                  ? "Seuls les titres avec une date de visionnage cette année-là sont comptés."
                  : "Seules les séries avec une date de visionnage ou une saison terminée cette année-là sont comptées."}
              </>
            )}
          </p>

          <nav
            className="mt-5 flex w-fit max-w-full flex-wrap gap-1 rounded-2xl border border-line bg-night/40 p-1.5 backdrop-blur sm:rounded-pill sm:p-1"
            aria-label="Choisir une année"
          >
            <Link
              href={globalHref}
              aria-current={year == null ? "page" : undefined}
              className={`shrink-0 rounded-pill px-3 py-1.5 text-[11px] transition-colors duration-200 sm:px-3.5 ${
                year == null
                  ? "font-semibold text-ink"
                  : "text-muted hover:bg-raised hover:text-fg"
              }`}
              style={year == null ? { backgroundImage: "var(--gradient-accent)" } : undefined}
            >
              Global
            </Link>
            {availableYears.map((y) => (
              <Link
                key={y}
                href={statsHref(kind, y)}
                aria-current={year === y ? "page" : undefined}
                className={`shrink-0 rounded-pill px-3 py-1.5 text-[11px] tabular-nums transition-colors duration-200 sm:px-3.5 ${
                  year === y
                    ? "font-semibold text-ink"
                    : "text-muted hover:bg-raised hover:text-fg"
                }`}
                style={year === y ? { backgroundImage: "var(--gradient-accent)" } : undefined}
              >
                {y}
              </Link>
            ))}
          </nav>
          </div>
          {stats.average != null && (
            <div
              className="stats-ring mx-auto shrink-0 sm:mx-0"
              style={{ "--p": Math.round((stats.average / 10) * 100), "--ring": "120px" } as CSSProperties}
              role="img"
              aria-label={`Note moyenne : ${formatStars(stats.average)}`}
            >
              <span>
                <span className="text-[24px] font-bold leading-none text-fg tabular-nums">
                  {(stats.average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
                </span>
                <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">sur 5</span>
              </span>
            </div>
          )}
        </div>
      </header>

      {emptyYear ? (
        <section className="card-surface mt-6 p-4 sm:p-5">
          <p className="text-sm text-muted">
            Aucun {noun} avec une date de visionnage en {year}.
          </p>
          <p className="mt-3 text-xs text-muted">
            <Link
              href={globalHref}
              className="underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent"
            >
              Voir les statistiques globales
            </Link>
          </p>
        </section>
      ) : (
        <>
          <section
            className="stats-band stats-stagger mt-5"
            style={{ "--stats-band-cols": isFilm ? 5 : 6 } as CSSProperties}
            aria-label="Chiffres clés"
          >
            {isFilm ? (
              <>
                <BandStat label="Vus" value={stats.count.toLocaleString("fr-FR")} raw={stats.count} />
                <BandStat
                  label="Notés"
                  value={stats.rated.toLocaleString("fr-FR")}
                  raw={stats.rated}
                  hint={stats.unrated > 0 ? `${stats.unrated.toLocaleString("fr-FR")} sans note` : undefined}
                />
                <BandStat
                  label="Note moyenne"
                  value={formatStars(stats.average)}
                  raw={stats.average != null ? stats.average / 2 : null}
                  decimals={1}
                  suffix=" / 5"
                  accent
                />
                <BandStat label="Coups de cœur" value={stats.favorites.toLocaleString("fr-FR")} raw={stats.favorites} />
                <BandStat
                  label="Heures visionnées"
                  value={stats.watchHours > 0 ? `${stats.watchHours.toLocaleString("fr-FR")} h` : "—"}
                  raw={stats.watchHours > 0 ? stats.watchHours : null}
                  suffix=" h"
                />
              </>
            ) : (
              <>
                <BandStat label="Séries" value={stats.count.toLocaleString("fr-FR")} raw={stats.count} />
                <BandStat
                  label="Saisons vues"
                  value={stats.watchedSeasons > 0 ? stats.watchedSeasons.toLocaleString("fr-FR") : "—"}
                  raw={stats.watchedSeasons > 0 ? stats.watchedSeasons : null}
                />
                <BandStat
                  label="Épisodes vus"
                  value={stats.watchedEpisodes > 0 ? stats.watchedEpisodes.toLocaleString("fr-FR") : "—"}
                  raw={stats.watchedEpisodes > 0 ? stats.watchedEpisodes : null}
                />
                <BandStat
                  label="Heures visionnées"
                  value={stats.watchHours > 0 ? `${stats.watchHours.toLocaleString("fr-FR")} h` : "—"}
                  raw={stats.watchHours > 0 ? stats.watchHours : null}
                  suffix=" h"
                />
                <BandStat
                  label="Note moyenne"
                  value={formatStars(stats.average)}
                  raw={stats.average != null ? stats.average / 2 : null}
                  decimals={1}
                  suffix=" / 5"
                  accent
                />
                <BandStat
                  label="Séries terminées"
                  value={stats.finishedSeries > 0 ? stats.finishedSeries.toLocaleString("fr-FR") : "—"}
                  raw={stats.finishedSeries > 0 ? stats.finishedSeries : null}
                />
              </>
            )}
          </section>

          <div className="mt-8 space-y-9 sm:space-y-12">
          {comparison && (
            <Panel
              id="stats-compare"
              title="Comparaison avec la page globale"
className=""
              right={
                <Link
                  href={globalHref}
                  className="text-[11px] text-muted underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent"
                >
                  Voir la page globale
                </Link>
              }
            >
              <div className="mt-3 space-y-2">
                {comparison.sentences.map((sentence) => (
                  <p key={sentence} className="text-[13px] leading-relaxed text-fg">
                    {sentence}
                  </p>
                ))}
              </div>
            </Panel>
          )}

          {previousComparison && previousComparison.sentences.length > 0 && (() => {
            const prevYear = (year ?? 1) - 1;
            const prevCount = previousComparison.previousCount;
            const countDiff = previousComparison.countDiff;
            const avgDiff = previousComparison.averageDiffStars;
            const avgDelta =
              avgDiff != null && Math.abs(Math.round(avgDiff * 10) / 10) >= 0.05
                ? `${avgDiff > 0 ? "+" : ""}${(Math.round(avgDiff * 10) / 10).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`
                : null;
            const maxCount = Math.max(1, prevCount, stats.count);
            // Les chiffres sont déjà au-dessus : on ne garde que le genre et les cas sans comparaison.
            const details = previousComparison.sentences.filter(
              (s) => s.includes("genre") || stats.count === 0 || prevCount === 0,
            );
            const columns = [
              { y: prevYear, count: prevCount, average: previousComparison.previousAverage, current: false },
              { y: year ?? 0, count: stats.count, average: stats.average, current: true },
            ];
            return (
              <Panel id="stats-previous" title={`Comparaison avec ${prevYear}`} className="">
                <div className="mt-5 grid grid-cols-2 gap-5 sm:gap-10">
                  {columns.map((col) => (
                    <div key={col.y} className="min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-[0.1em] tabular-nums ${
                            col.current ? "text-accent" : "text-faint"
                          }`}
                        >
                          {col.y}
                        </span>
                        {col.average != null && <RatingPill average={col.average} />}
                      </div>
                      <p
                        className={`mt-2.5 text-[24px] font-semibold leading-none tabular-nums sm:text-[30px] ${
                          col.current ? "text-fg" : "text-muted"
                        }`}
                      >
                        {col.count.toLocaleString("fr-FR")}
                        <span className="ml-1.5 text-[12px] font-normal text-muted">
                          {noun}
                          {col.count > 1 ? "s" : ""}
                        </span>
                      </p>
                      <span className="mt-3 block h-2 overflow-hidden rounded-full bg-raised">
                        <span
                          className="stats-bar-fill block h-full rounded-full"
                          style={{
                            width: `${Math.max(4, (col.count / maxCount) * 100)}%`,
                            backgroundImage: col.current ? "var(--gradient-bar)" : undefined,
                            background: col.current
                              ? undefined
                              : "color-mix(in srgb, var(--color-accent) 35%, var(--color-raised))",
                            boxShadow: col.current
                              ? "0 0 12px color-mix(in srgb, var(--color-accent) 45%, transparent)"
                              : undefined,
                          }}
                        />
                      </span>
                      {col.current && (countDiff !== 0 || avgDelta != null) && (
                        <p className="mt-2.5 text-[11px] leading-snug text-muted">
                          {countDiff !== 0 && (
                            <>
                              <span className={countDiff > 0 ? "font-semibold text-accent" : "font-semibold text-fg"}>
                                {countDiff > 0 ? "▲ +" : "▼ "}
                                {countDiff.toLocaleString("fr-FR")}
                              </span>{" "}
                              {noun}
                              {Math.abs(countDiff) > 1 ? "s" : ""} vs {prevYear}
                            </>
                          )}
                          {countDiff !== 0 && avgDelta != null && " · "}
                          {avgDelta != null && (
                            <>
                              <span className={avgDiff != null && avgDiff > 0 ? "font-semibold text-accent" : "font-semibold text-fg"}>
                                {avgDiff != null && avgDiff > 0 ? "▲ +" : "▼ "}
                                {avgDelta} / 5
                              </span>{" "}
                              de note
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                {details.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-line-soft/60 pt-4">
                    {details.map((sentence) => (
                      <p key={sentence} className="text-[13px] leading-relaxed text-fg">
                        {sentence}
                      </p>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })()}

          <Panel id="stats-portrait" title="Portrait" className="" accent>
            {stats.portrait.length > 1 ? (
              <div className="relative mt-4">
                <div className="relative">
                  <div className="flex flex-wrap gap-2">
                    {topGenre && (
                      <Link href={seenGenreHref(topGenre.name)} className="chip px-3 py-1.5 text-[11px] hover:border-accent/60">
                        <span className="text-faint">Genre</span>
                        <span className="font-semibold text-fg">{topGenre.name}</span>
                      </Link>
                    )}
                    {stats.directorFavorites[0] && (
                      <span className="chip px-3 py-1.5 text-[11px]">
                        <span className="text-faint">{isFilm ? "Réalisateur" : "Créateur"}</span>
                        <span className="font-semibold text-fg">{stats.directorFavorites[0].name}</span>
                      </span>
                    )}
                    {topCountry && (
                      <Link href={seenCountryHref(topCountry.name)} className="chip px-3 py-1.5 text-[11px] hover:border-accent/60">
                        <span className="text-faint">Pays</span>
                        <CountryFlag name={topCountry.name} />
                        <span className="font-semibold text-fg">{topCountry.name}</span>
                      </Link>
                    )}
                    {topDecade && topDecade.count >= 2 && (
                      <span className="chip px-3 py-1.5 text-[11px]">
                        <span className="text-faint">Décennie</span>
                        <span className="font-semibold text-fg">{topDecade.name}</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {stats.portrait.slice(1).map((sentence, i) => (
                      <p
                        key={sentence}
                        className="flex gap-2.5 py-1 text-[13px] leading-relaxed text-fg"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold tabular-nums text-accent"
                        >
                          {i + 1}
                        </span>
                        <span>{withRatings(sentence)}</span>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">
                {year == null ? "Ajoute des titres vus pour obtenir ton portrait." : `Pas de portrait possible pour ${year}.`}
              </p>
            )}
          </Panel>

          {(stats.rhythm.datedDays > 0 || stats.rhythm.activeMonths > 0) && (() => {
            const rhythm = stats.rhythm;
            const maxDay = Math.max(1, ...rhythm.weekdays);
            return (
              <Panel id="stats-rhythm" title="Ton rythme" className="">
                <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-5">
                  <BigFigure
                    label="Jour préféré"
                    value={rhythm.topWeekday != null ? WEEKDAYS[rhythm.topWeekday] : "—"}
                    hint={
                      rhythm.topWeekday != null
                        ? `${rhythm.topWeekdayCount.toLocaleString("fr-FR")} ${noun}${rhythm.topWeekdayCount > 1 ? "s" : ""}`
                        : undefined
                    }
                  />
                  <BigFigure
                    label="Le week-end"
                    value={rhythm.weekendShare != null ? formatPercent(rhythm.weekendShare) : "—"}
                    hint={`des ${noun}s datés`}
                    tone="accent"
                  />
                  <BigFigure
                    label="Mois préféré"
                    value={rhythm.topMonth ? MONTHS[rhythm.topMonth.month - 1].replace(".", "") : "—"}
                    hint={
                      rhythm.topMonth
                        ? `${rhythm.topMonth.count.toLocaleString("fr-FR")} ${noun}${rhythm.topMonth.count > 1 ? "s" : ""}`
                        : undefined
                    }
                  />
                </div>
                {rhythm.datedDays > 0 && (
                  <div
                    className="mt-6 flex items-end gap-1.5 border-t border-line-soft/60 pt-4 sm:gap-2"
                    role="img"
                    aria-label="Titres par jour de la semaine"
                  >
                    {rhythm.weekdays.map((count, i) => {
                      const isTop = i === rhythm.topWeekday;
                      const isWeekend = i >= 5;
                      return (
                        <div key={i} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
                          <span
                            className={`text-[10px] font-semibold tabular-nums leading-none ${
                              isTop ? "text-accent" : count > 0 ? "text-muted" : "text-faint"
                            }`}
                          >
                            {count > 0 ? count : ""}
                          </span>
                          <span className="flex h-14 w-full items-end justify-center sm:h-20">
                            <span
                              className={`w-full max-w-[26px] rounded-t-[5px] transition-[filter] duration-200 group-hover:brightness-125 ${
                                count > 0 ? "stats-col-fill" : "bg-raised"
                              }`}
                              style={{
                                height: count > 0 ? `${Math.max(10, (count / maxDay) * 100)}%` : "3px",
                                backgroundImage:
                                  count > 0
                                    ? isTop
                                      ? "var(--gradient-bar)"
                                      : "linear-gradient(to top, color-mix(in srgb, var(--color-accent) 35%, transparent), color-mix(in srgb, var(--color-accent) 65%, transparent))"
                                    : undefined,
                                boxShadow: isTop
                                  ? "0 0 16px color-mix(in srgb, var(--color-accent) 55%, transparent)"
                                  : undefined,
                              }}
                            />
                          </span>
                          <span
                            className={`text-[9px] leading-none ${
                              isTop ? "font-semibold text-fg" : isWeekend ? "text-muted" : "text-faint"
                            }`}
                          >
                            {WEEKDAYS_LONG[i]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {rhythm.years.length > 0 && (() => {
                  const shown = rhythm.years.slice(0, 5);
                  const maxCell = Math.max(1, ...shown.flatMap((row) => row.months));
                  // Courbe : vue 240 × 44, un point par mois centré sous son étiquette.
                  const xOf = (i: number) => 10 + i * 20;
                  const yOf = (count: number) => 40 - (count / maxCell) * 34;
                  return (
                    <div className="mt-5 border-t border-line-soft/60 pt-4">
                      <p className="label text-faint">Titres par mois</p>
                      <div className="mt-3 grid grid-cols-[2.6rem_minmax(0,1fr)] items-center gap-x-2 gap-y-2 sm:gap-x-3">
                        <span />
                        <div className="grid grid-cols-12">
                          {MONTHS.map((m, i) => (
                            <span key={i} className="text-center text-[10px] leading-none text-faint">
                              {m}
                            </span>
                          ))}
                        </div>
                        {shown.map((row) => {
                          const line = row.months
                            .map((count, i) => `${i === 0 ? "M" : "L"} ${xOf(i)} ${yOf(count).toFixed(2)}`)
                            .join(" ");
                          const area = `${line} L ${xOf(11)} 40 L ${xOf(0)} 40 Z`;
                          const total = row.months.reduce((sum, n) => sum + n, 0);
                          const peak = Math.max(...row.months);
                          const peakMonth = MONTHS[row.months.indexOf(peak)];
                          return (
                            <Fragment key={row.year}>
                              <span className="text-right text-[11px] font-semibold tabular-nums leading-none text-muted">
                                {row.year}
                              </span>
                              <div className="relative h-11 w-full">
                                <svg
                                  viewBox="0 0 240 44"
                                  preserveAspectRatio="none"
                                  className="h-full w-full overflow-visible"
                                  role="img"
                                  aria-label={`${row.year} : ${total} ${noun}${total > 1 ? "s" : ""}, pic en ${peakMonth} avec ${peak}`}
                                >
                                  <defs>
                                    <linearGradient id={`rhythm-area-${row.year}`} x1="0" x2="0" y1="0" y2="1">
                                      <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.4" />
                                      <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
                                    </linearGradient>
                                  </defs>
                                  <path d={area} fill={`url(#rhythm-area-${row.year})`} />
                                  <path
                                    d={line}
                                    fill="none"
                                    stroke="var(--color-accent)"
                                    strokeWidth="1.75"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                </svg>
                                {/* Zones de survol : une par mois, avec le nombre et un point sur la courbe. */}
                                <div className="absolute inset-0 grid grid-cols-12">
                                  {row.months.map((count, i) => (
                                    <span
                                      key={i}
                                      className="group/month relative block h-full"
                                      aria-label={`${MONTHS[i]} ${row.year} : ${count} ${noun}${count > 1 ? "s" : ""}`}
                                    >
                                      <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-accent/30 opacity-0 transition-opacity duration-150 group-hover/month:opacity-100" />
                                      <span
                                        className="pointer-events-none absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent opacity-0 shadow-[0_0_10px_var(--color-accent)] transition-opacity duration-150 group-hover/month:opacity-100"
                                        style={{ top: `${(yOf(count) / 44) * 100}%` }}
                                      />
                                      <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line bg-night/95 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-fg opacity-0 shadow-lg backdrop-blur transition-opacity duration-150 group-hover/month:opacity-100">
                                        {count} {noun}
                                        {count > 1 ? "s" : ""}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </Fragment>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                {rhythm.activeMonths > 0 && (
                  <div className="mt-3 border-t border-line-soft/60">
                    <FactRow label="Régularité">
                      {rhythm.activeMonths.toLocaleString("fr-FR")} mois actif
                      {rhythm.activeMonths > 1 ? "s" : ""}
                      <span className="font-normal text-muted">
                        {" "}· jusqu&apos;à {rhythm.longestMonthStreak} mois d&apos;affilée
                      </span>
                    </FactRow>
                  </div>
                )}
              </Panel>
            );
          })()}

          {screenTime && (() => {
            const { film, tv, years } = screenTime;
            const total = film + tv;
            const filmShare = total > 0 ? (film / total) * 100 : 0;
            const tvShare = total > 0 ? (tv / total) * 100 : 0;
            const shownYears = years.slice(-8);
            const maxHours = Math.max(1, ...shownYears.map((y) => y.hours));
            return (
              <Panel id="stats-screen-time" title="Temps devant l'écran" className="">
                <div className="mt-5 grid grid-cols-2 gap-4">
                  <BigFigure
                    label="Films"
                    value={film > 0 ? `${film.toLocaleString("fr-FR")} h` : "—"}
                    hint={film > 0 ? `${formatPercent(filmShare / 100)} du total` : undefined}
                    tone="accent"
                  />
                  <BigFigure
                    label="Séries"
                    value={tv > 0 ? `${tv.toLocaleString("fr-FR")} h` : "—"}
                    hint={tv > 0 ? `${formatPercent(tvShare / 100)} du total` : undefined}
                    tone="accent2"
                  />
                </div>
                <div className="stats-share-bar mt-5" role="img" aria-label="Part des films et des séries dans le temps total">
                  {film > 0 && (
                    <span
                      className="stats-share-seg"
                      title={`Films : ${film.toLocaleString("fr-FR")} h`}
                      style={{ width: `${filmShare}%`, background: "var(--color-accent)" }}
                    />
                  )}
                  {tv > 0 && (
                    <span
                      className="stats-share-seg"
                      title={`Séries : ${tv.toLocaleString("fr-FR")} h`}
                      style={{ width: `${tvShare}%`, background: "var(--color-accent-2)" }}
                    />
                  )}
                </div>
                {shownYears.length > 1 && (
                  <div className="rating-chart mt-5 border-t border-line-soft/60 pt-4">
                    <p className="label text-faint">Heures par année</p>
                    <div className="mt-3 flex items-end gap-1.5 sm:gap-2.5" role="img" aria-label="Heures visionnées par année">
                      {shownYears.map((y, i) => (
                        <div key={y.year} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
                          <span className="text-[10px] font-semibold tabular-nums leading-none text-muted">
                            {y.hours > 0 ? y.hours.toLocaleString("fr-FR") : ""}
                          </span>
                          <span className="flex h-14 w-full items-end justify-center sm:h-20">
                            <span
                              className="rating-bar stats-col-fill w-full max-w-[34px] rounded-t-[5px]"
                              style={{
                                height: `${Math.max(8, (y.hours / maxHours) * 100)}%`,
                                animationDelay: `${i * 60}ms`,
                              }}
                            />
                          </span>
                          <span className="text-[10px] tabular-nums leading-none text-faint">{y.year}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line-soft/60 pt-3">
                  <span className="label text-faint">Total</span>
                  <span className="text-[13px] text-muted">
                    <span className="text-[15px] font-semibold tabular-nums text-fg">
                      {total.toLocaleString("fr-FR")} h
                    </span>{" "}
                    · soit {(total / 24).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} jours de visionnage
                  </span>
                </div>
                <p className="mt-3 text-[11px] text-faint">
                  Heures de films et de séries réunies, d&apos;après les durées TMDB.
                </p>
              </Panel>
            );
          })()}

          {!isFilm && (
            <Panel
              id="stats-progress"
              title="Où tu en es"
className=""
              accent
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {stats.count > 0 ? `${stats.finishedSeries} terminée${pl(stats.finishedSeries)} sur ${stats.count}` : undefined}
                </span>
              }
            >
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: "Terminées", value: stats.finishedSeries },
                  { label: "En cours", value: stats.watchingSeries },
                  { label: "À l'arrêt", value: stats.stoppedSeries },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="font-display text-[30px] leading-none text-fg tabular-nums sm:text-[36px]">
                      <CountUp value={item.value} />
                    </p>
                    <p className="label mt-2 text-faint">{item.label}</p>
                  </div>
                ))}
              </div>
              {activeSeries.length > 0 ? (
                <>
                  {stats.episodesRemaining > 0 && (
                    <p className="mt-4 text-[13px] leading-relaxed text-fg">
                      Il te reste{" "}
                      <strong className="text-accent">
                        {stats.episodesRemaining.toLocaleString("fr-FR")} épisode{pl(stats.episodesRemaining)}
                      </strong>{" "}
                      pour finir les séries que tu suis.
                    </p>
                  )}
                  <Collapsible
                    title={`Voir le détail des ${activeSeries.length} série${pl(activeSeries.length)} en cours ou à l'arrêt`}
                    className="mt-4"
                  >
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeSeries.map((s) => {
                      const pct =
                        s.totalEpisodes != null && s.totalEpisodes > 0
                          ? Math.min(100, Math.round((s.watchedEpisodes / s.totalEpisodes) * 100))
                          : null;
                      return (
                        <Link
                          key={s.tmdbId}
                          href={`/series/${s.tmdbId}`}
                          className="group -mx-2 flex gap-3 rounded-2xl p-2 transition-colors duration-200 hover:bg-raised/60"
                        >
                          <span className="relative block aspect-[2/3] w-12 shrink-0 self-center overflow-hidden rounded-lg border border-line bg-raised">
                            <Poster
                              title={s.title}
                              poster={s.poster}
                              kindLabel="Série"
                              tmdbId={s.tmdbId}
                              kind="tv"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="min-w-0 truncate text-[13px] font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                                {s.title}
                              </span>
                              <span className="shrink-0 rounded-pill bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                                {s.state === "watching" ? "En cours" : "À l'arrêt"}
                              </span>
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-muted">
                              <span>
                                {s.watchedSeasons > 0
                                  ? `${s.watchedSeasons}${s.totalSeasons != null ? ` / ${s.totalSeasons}` : ""} saison${pl(s.watchedSeasons)}`
                                  : "Aucune saison notée"}
                              </span>
                              {s.totalEpisodes != null && (
                                <span>
                                  {s.watchedEpisodes} / {s.totalEpisodes} épisodes
                                </span>
                              )}
                            </span>
                            {pct != null && (
                              <span className="mt-2 block h-[6px] w-full overflow-hidden rounded-full bg-raised">
                                <span
                                  className="block h-full rounded-full"
                                  style={{
                                    width: `${Math.max(4, pct)}%`,
                                    backgroundImage: "var(--gradient-bar)",
                                    boxShadow: "0 0 10px color-mix(in srgb, var(--color-accent) 45%, transparent)",
                                  }}
                                />
                              </span>
                            )}
                            {s.remainingEpisodes != null && s.remainingEpisodes > 0 && (
                              <span className="mt-1 block text-[11px] tabular-nums text-faint">
                                Reste {s.remainingEpisodes} épisode{pl(s.remainingEpisodes)}.
                              </span>
                            )}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                  </Collapsible>
                </>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  {stats.count > 0
                    ? "Aucune série en cours : toutes celles que tu as commencées sont marquées comme terminées."
                    : "Ajoute des séries vues pour suivre ton avancement."}
                </p>
              )}
            </Panel>
          )}

          {!isFilm && topSeries.length > 0 && (
            <Panel
              id="stats-biggest"
              title="Tes plus grandes séries"
className=""
              right={<span className="text-[11px] tabular-nums text-faint">Top {topSeries.length}</span>}
            >
              <div className="stats-stagger mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {topSeries.map((s, i) => (
                  <Link
                    key={s.tmdbId}
                    href={`/series/${s.tmdbId}`}
                    aria-label={`Voir la fiche de ${s.title}`}
                    className="stats-poster-card group"
                  >
                    <span className="relative block aspect-[2/3] w-full">
                      <Poster
                        title={s.title}
                        poster={s.poster}
                        kindLabel="Série"
                        tmdbId={s.tmdbId}
                        kind="tv"
                      />
                    </span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night via-night/45 to-transparent"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-pill border border-white/15 bg-night/70 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-fg backdrop-blur">
                      #{i + 1}
                    </span>
                    <span className="absolute inset-x-0 bottom-0 p-3">
                      <span className="block font-display text-[15px] uppercase leading-[1.02] text-fg">
                        {s.title}
                      </span>
                      <span className="mt-1.5 block text-[11px] font-semibold tabular-nums text-accent">
                        {s.watchedEpisodes.toLocaleString("fr-FR")} épisode{pl(s.watchedEpisodes)} vu
                        {pl(s.watchedEpisodes)}
                      </span>
                      {s.watchMinutes != null && s.watchMinutes > 0 && (
                        <span className="mt-0.5 block text-[10px] tabular-nums text-muted">
                          ≈ {formatRuntime(s.watchMinutes)}
                        </span>
                      )}
                      {s.rating != null && (
                        <span className="mt-0.5 block text-[10px] tabular-nums text-muted">
                          Ta note : {(s.rating / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5
                        </span>
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          )}

          {!isFilm && stats.seasonRatings.count > 0 && (
            <Panel
              id="stats-season-ratings"
              title="Saisons : les mieux et les moins bien notées"
              className=""
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {stats.seasonRatings.count} saison{pl(stats.seasonRatings.count)} notée
                  {pl(stats.seasonRatings.count)}
                </span>
              }
            >
              <div className="mt-5 grid grid-cols-2 gap-4">
                <BigFigure
                  label="Note moyenne des saisons"
                  value={stats.seasonRatings.average != null ? formatStars(stats.seasonRatings.average) : "—"}
                  hint={`${stats.seasonRatings.count} note${pl(stats.seasonRatings.count)} de saison`}
                  tone="accent"
                />
                {stats.seasonRatings.best[0] && (
                  <BigFigure
                    label="Meilleure saison"
                    value={formatStars(stats.seasonRatings.best[0].rating)}
                    hint={`${stats.seasonRatings.best[0].title} · S${stats.seasonRatings.best[0].season}`}
                  />
                )}
              </div>
              <div className="mt-6 grid gap-x-8 gap-y-5 border-t border-line-soft/60 pt-5 sm:grid-cols-2">
                <div className="stats-taste-box">
                  <p className="stats-taste-title">
                    <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-up" />
                    Les mieux notées
                  </p>
                  <div className="mt-2">
                    {stats.seasonRatings.best.map((s) => (
                      <SeasonRatingRow key={`${s.tmdbId}-${s.season}`} item={s} />
                    ))}
                  </div>
                </div>
                {stats.seasonRatings.worst.length > 0 && (
                  <div className="stats-taste-box">
                    <p className="stats-taste-title">
                      <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-down" />
                      Les moins bien notées
                    </p>
                    <div className="mt-2">
                      {stats.seasonRatings.worst.map((s) => (
                        <SeasonRatingRow key={`${s.tmdbId}-${s.season}`} item={s} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {stats.seasonRatings.byNumber.length > 1 && (
                <div className="mt-6 border-t border-line-soft pt-4">
                  <p className="label text-faint">Note moyenne par numéro de saison</p>
                  <div className="mt-3 space-y-1">
                    {stats.seasonRatings.byNumber.map((s, i) => (
                      <div key={s.season} className="group flex items-center gap-3 py-2">
                        <span className="w-14 shrink-0 text-[12px] font-semibold tabular-nums text-fg">
                          Saison {s.season}
                        </span>
                        <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-raised">
                          <span
                            className="stats-bar-fill block h-full rounded-full"
                            style={{
                              width: `${Math.max(5, (s.average / 10) * 100)}%`,
                              backgroundImage: "var(--gradient-bar)",
                              boxShadow: "0 0 10px color-mix(in srgb, var(--color-accent) 45%, transparent)",
                              animationDelay: `${i * 70}ms`,
                            }}
                          />
                        </span>
                        <span className="w-16 shrink-0 text-right text-[10px] tabular-nums text-faint">
                          {s.count} saison{s.count > 1 ? "s" : ""}
                        </span>
                        <RatingPill average={s.average} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          )}

          {isFilm && (
            <Panel
              id="stats-cinema"
              title={`Objectif cinéma ${goalYear}`}
              className=""
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {cinemaSeances.toLocaleString("fr-FR")} film{cinemaSeances > 1 ? "s" : ""} au cinéma en {goalYear}
                </span>
              }
            >
              {goalYear === currentYear ? (
                <CinemaGoalForm initialGoal={prefs?.cinemaGoal ?? null} count={cinemaSeances} year={goalYear} />
              ) : (
                <p className="mt-3 text-sm text-muted">
                  L&apos;objectif annuel de séances se règle pour l&apos;année en cours.
                </p>
              )}
            </Panel>
          )}

          {isFilm && stats.recentReleases.length > 0 && (
            <Panel
              id="stats-recent-releases"
              title="Sortis récemment que tu as vus"
              className=""
            >
              <div className="stats-stagger mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
                {stats.recentReleases.map((r) => (
                  <Link
                    key={r.tmdbId}
                    href={`/films/${r.tmdbId}`}
                    aria-label={`Voir la fiche de ${r.title}`}
                    className="group block"
                  >
                    <span className="relative block aspect-[2/3] overflow-hidden rounded-card border border-line bg-raised transition-[border-color,box-shadow,transform] duration-200 group-hover:-translate-y-1 group-hover:border-accent/70 group-hover:shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent)_28%,transparent)]">
                      <Poster
                        title={r.title}
                        poster={r.poster}
                        kindLabel="Film"
                        year={r.year}
                        tmdbId={r.tmdbId}
                        kind="film"
                      />
                    </span>
                    <span className="mt-2 flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-[14px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                          {r.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] tabular-nums text-faint">
                          Sorti le {formatDate(r.theatricalDate)}
                        </span>
                      </span>
                      <span className="shrink-0 pt-0.5">
                        {r.rating != null ? (
                          <RatingPill average={r.rating} />
                        ) : (
                          <span className="text-[10px] text-faint">Pas noté</span>
                        )}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          )}

          {cards.length > 0 && (
            <Panel
              id="stats-highlights"
              title={isFilm ? "Records et extrémités" : "Records de tes séries"}
className=""
            >
              <div className="stats-stagger mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {cards.map((h) =>
                  h.highlight ? (
                    <HighlightCard
                      key={h.label}
                      label={h.label}
                      highlight={h.highlight}
                      base={base}
                      kind={kind}
                      metric={h.metric}
                      sub={h.sub}
                    />
                  ) : null,
                )}
              </div>
            </Panel>
          )}

          <Panel id="stats-tastes" title="Tes goûts par genre" className="">
            {stats.genreTastes.loved.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="stats-taste-box">
                  <p className="stats-taste-title">
                    <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-up" />
                    Tu notes le plus haut
                  </p>
                  <div className="mt-2 space-y-2">
                    {stats.genreTastes.loved.map((g) => (
                      <TasteRow key={g.name} item={g} href={seenGenreHref(g.name)} />
                    ))}
                  </div>
                </div>
                {stats.genreTastes.disliked.length > 0 && (
                  <div className="stats-taste-box">
                    <p className="stats-taste-title">
                      <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-down" />
                      Tu notes le moins bien
                    </p>
                    <div className="mt-2 space-y-2">
                      {stats.genreTastes.disliked.map((g) => (
                        <TasteRow key={g.name} item={g} href={seenGenreHref(g.name)} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Note au moins 2 titres dans un genre pour comparer tes notes.</p>
            )}
          </Panel>

          {(stats.favorites > 0 || stats.rewatched.titles > 0) && (
            <Panel id="stats-favorites" title="Coups de cœur et reprises" className="">
              <div className="mt-5 grid grid-cols-2 gap-4">
                {stats.favorites > 0 && (
                  <BigFigure
                    label="Coups de cœur"
                    value={stats.favorites.toLocaleString("fr-FR")}
                    hint={
                      stats.favoriteStats.share != null
                        ? `${formatPercent(stats.favoriteStats.share)} de tes ${noun}s`
                        : undefined
                    }
                    tone="accent"
                  />
                )}
                {stats.rewatched.titles > 0 && (
                  <BigFigure
                    label={isFilm ? "Films revus" : "Séries revues"}
                    value={stats.rewatched.titles.toLocaleString("fr-FR")}
                    hint={`${stats.rewatched.extraViews.toLocaleString("fr-FR")} visionnage${stats.rewatched.extraViews > 1 ? "s" : ""} en plus`}
                  />
                )}
              </div>
              {stats.favoriteStats.genres.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-soft/60 pt-4">
                  <span className="label mr-1 text-faint">Genres aimés</span>
                  {stats.favoriteStats.genres.map((g) => (
                    <Link
                      key={g.name}
                      href={seenGenreHref(g.name)}
                      className="chip px-3 py-1.5 text-[11px] hover:border-accent/60"
                    >
                      <span className="font-semibold text-fg">{g.name}</span>
                      <span className="tabular-nums text-muted">{g.count}</span>
                    </Link>
                  ))}
                </div>
              )}
              {stats.favoriteStats.countries.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="label mr-1 text-faint">Pays aimés</span>
                  {stats.favoriteStats.countries.map((c) => (
                    <Link
                      key={c.name}
                      href={seenCountryHref(c.name)}
                      className="chip px-3 py-1.5 text-[11px] hover:border-accent/60"
                    >
                      <CountryFlag name={c.name} />
                      <span className="font-semibold text-fg">{c.name}</span>
                      <span className="tabular-nums text-muted">{c.count}</span>
                    </Link>
                  ))}
                </div>
              )}
              {stats.favoriteStats.top.length > 0 && (
                <div className="mt-5">
                  <p className="label text-faint">Tes coups de cœur</p>
                  <div className="stats-stagger mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6 lg:grid-cols-8">
                    {stats.favoriteStats.top.map((f) => (
                      <Link
                        key={f.tmdbId}
                        href={`${base}/${f.tmdbId}`}
                        aria-label={`Voir la fiche de ${f.title}`}
                        className="group block"
                      >
                        <span className="relative block aspect-[2/3] overflow-hidden rounded-lg border border-line bg-raised transition-[border-color,box-shadow,transform] duration-200 group-hover:-translate-y-1 group-hover:border-accent/70 group-hover:shadow-[0_0_24px_color-mix(in_srgb,var(--color-accent)_26%,transparent)]">
                          <Poster
                            title={f.title}
                            poster={f.poster}
                            kindLabel={isFilm ? "Film" : "Série"}
                            tmdbId={f.tmdbId}
                            kind={kind}
                          />
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          )}

          <Panel
            id="stats-directors"
            title={isFilm ? "Réalisateurs les plus vus" : "Créateurs les plus vus"}
            className=""
            right={
              stats.directors.length > 0 ? (
                <span className="text-[11px] tabular-nums text-faint">Top {stats.directors.length}</span>
              ) : undefined
            }
          >
            {stats.directors.length > 0 ? (
              <div className="stats-stagger mt-6 grid grid-cols-2 justify-items-center gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {stats.directors.map((d, i) => (
                  <PeopleCard
                    key={d.name}
                    id={d.id}
                    name={d.name}
                    photo={d.photo}
                    count={d.count}
                    average={d.average}
                    noun={noun}
                    rank={i + 1}
                    kind={kind}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Aucun nom enregistré pour ces titres.</p>
            )}
          </Panel>

          <Panel
            id="stats-actors"
            title="Acteurs fétiches"
            className=""
            right={
              actors.length > 0 ? (
                <span className="text-[11px] tabular-nums text-faint">Top {actors.length}</span>
              ) : undefined
            }
          >
            {actors.length > 0 ? (
              <div className="stats-stagger mt-6 grid grid-cols-2 justify-items-center gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {actors.map((a, i) => (
                  <PeopleCard
                    key={a.name}
                    id={a.id}
                    name={a.name}
                    photo={a.photo}
                    count={a.count}
                    average={a.average}
                    noun={noun}
                    rank={i + 1}
                    kind={kind}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">
                Aucune donnée de casting pour tes {noun}s pour l&apos;instant.
              </p>
            )}
          </Panel>

            <Panel id="stats-notes" title="Notes par étoile" className="">
              {stats.rated > 0 ? (
                <div className="mt-3">
                  <StatsRatingChart ratings={stats.ratings} hrefFor={noteHref} />
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Aucune note pour l&apos;instant.</p>
              )}
            </Panel>

            <Panel
              id="stats-genres"
              title="Genres préférés"
              className=""
              right={<span className="text-[11px] tabular-nums text-faint">Top {Math.min(10, stats.genres.length)}</span>}
            >
              {stats.genres.length > 0 ? (
                <div className="mt-3">
                  {stats.genres.map((g: GenreStat, i) => (
                    <Bar
                      key={g.name}
                      rank={i + 1}
                      label={g.name}
                      count={g.count}
                      max={maxGenre}
                      average={g.average}
                      href={seenGenreHref(g.name)}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Pas encore assez de titres identifiés.</p>
              )}
            </Panel>

            <Panel
              id="stats-countries"
              title="Pays d'origine"
              className=""
              right={<span className="text-[11px] tabular-nums text-faint">Top {Math.min(10, stats.countries.length)}</span>}
            >
              {stats.countries.length > 0 ? (
                <CountryShares items={stats.countries} hrefFor={seenCountryHref} />
              ) : (
                <p className="mt-3 text-sm text-muted">Pays inconnus pour ces titres.</p>
              )}
            </Panel>

            {(
              <Panel
                id="stats-decades"
                className=""
                title="Décennies"
                right={<span className="text-[11px] tabular-nums text-faint">{stats.decades.length} décennie{stats.decades.length > 1 ? "s" : ""}</span>}
              >
                {stats.decades.length > 0 ? (
                  <DecadeColumns items={stats.decades} max={maxDecade} />
                ) : (
                  <p className="mt-3 text-sm text-muted">Années inconnues.</p>
                )}
              </Panel>
            )}

          {!isFilm && seasonYears.length > 0 && (
            <Panel
              id="stats-season-years"
              title="Saisons terminées par année"
              className=""
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {seasonYears.reduce((sum, [, count]) => sum + count, 0)} saison
                  {pl(seasonYears.reduce((sum, [, count]) => sum + count, 0))} datée
                  {pl(seasonYears.reduce((sum, [, count]) => sum + count, 0))}
                </span>
              }
            >
              <div className="mt-3 space-y-2">
                {seasonYears.map(([y, count]) => (
                  <Bar
                    key={y}
                    label={y.toLocaleString("fr-FR")}
                    count={count}
                    max={maxSeasonYear}
                    href={year == null ? `/stats/${y}?type=tv` : undefined}
                  />
                ))}
              </div>
            </Panel>
          )}

          {isFilm && (
          <Panel
            id="stats-watch"
            title="Année de visionnage"
            className=""
            right={
              stats.dated > 0 ? (
                <span className="text-[11px] tabular-nums text-faint">
                  {stats.dated.toLocaleString("fr-FR")} titre{stats.dated > 1 ? "s" : ""} daté{stats.dated > 1 ? "s" : ""}
                </span>
              ) : undefined
            }
          >
            {stats.dated > 0 ? (
              <>
                <div className="mt-4 space-y-2">
                  {stats.watchYears.map((y) => (
                    <Bar
                      key={y.year}
                      label={y.year.toLocaleString("fr-FR")}
                      count={y.count}
                      max={maxYear}
                      average={y.average}
                      href={year == null ? statsHref(kind, y.year) : undefined}
                    />
                  ))}
                </div>
                <div className="mt-5 border-t border-line-soft pt-4">
                  <p className="label text-faint">Par mois</p>
                  <div className="rating-chart mt-3 flex items-end gap-1 sm:gap-2" role="img" aria-label="Titres vus par mois">
                    {stats.watchMonths.map((m) => (
                      <div key={m.month} className="group flex min-w-0 flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold tabular-nums leading-none text-muted">
                          {m.count > 0 ? m.count : ""}
                        </span>
                        <span className="flex h-14 w-full items-end justify-center sm:h-20">
                          <span
                            className={`relative w-full max-w-[18px] rounded-t-[4px] ${m.count > 0 ? "rating-bar" : "bg-raised"}`}
                            style={{ height: m.count > 0 ? `${Math.max(10, (m.count / maxMonth) * 100)}%` : "3px" }}
                          />
                        </span>
                        <span className="text-[9px] leading-none text-faint">{MONTHS[m.month - 1].replace(".", "")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">
                Aucune date de visionnage dans ton import. Les titres ajoutés à la main ou sans date n&apos;en ont pas.
              </p>
            )}
          </Panel>
          )}

          {stats.countryCodes.length > 0 && (
            <Panel
              id="stats-map"
              title="Carte des pays"
              className=""
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {stats.countryCodes.length} pays vu{stats.countryCodes.length > 1 ? "s" : ""} sur {WORLD_COUNTRIES_TOTAL}
                </span>
              }
            >
              <div className="mx-auto mt-3 max-w-2xl">
                <StatsCountryMap counts={stats.countryCounts} kind={kind} />
              </div>
              <p className="mt-3 text-center text-[11px] text-faint">
                Survole un pays pour voir le nombre de {noun}s, clique dessus pour voir tes {noun}s du pays.
              </p>
            </Panel>
          )}

          <p className="mt-6 text-xs text-muted">
            <Link href={vusHref} className="underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent">
              Retour à {isFilm ? "mes films" : "mes séries"}
            </Link>
          </p>
          </div>
        </>
      )}
    </main>
  );
}
