import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CinemaGoalForm } from "@/components/cinema-goal-form";
import { CountryFlag } from "@/components/country-flag";
import { PersonAvatar } from "@/components/person-avatar";
import { Poster } from "@/components/poster";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { StatsCountryMap } from "@/components/stats-country-map";
import { CountUp } from "@/components/stats-count";
import { StatsRatingChart } from "@/components/stats-rating-chart";
import { db } from "@/lib/db";
import { getOwnerId } from "@/lib/owner";
import { countrySlug, genreSlug } from "@/lib/slug";
import {
  compareYearToGlobal,
  computeWatchedStats,
  type ActorStat,
  type CountryStat,
  type DecadeStat,
  type DirectorStat,
  type GenreStat,
  type SeriesWatching,
  type TitleHighlight,
} from "@/lib/stats";
import { getPrefs } from "@/lib/prefs";
import { titleStatsExtras } from "@/lib/tmdb";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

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
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="label flex items-center gap-2 text-faint">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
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
      className={`stats-tile p-4 sm:p-5 ${accent ? "stats-tile-accent" : ""} ${className}`}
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
      <span className="flex items-center justify-between gap-3 text-[13px]">
        <span className="flex min-w-0 items-center gap-2.5">
          {rank != null && (
            <span className={`stats-rank ${rank <= 3 ? "stats-rank-top" : ""}`}>
              {String(rank).padStart(2, "0")}
            </span>
          )}
          <span className="min-w-0 truncate font-semibold text-fg">{label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
          {average !== undefined && average != null && <RatingPill average={average} />}
          {share != null && (
            <span className="rounded-pill bg-inset px-2 py-0.5 text-[10px] font-medium text-muted">
              {formatPercent(share)}
            </span>
          )}
          <span className="min-w-[1.6rem] rounded-pill bg-accent-soft px-2 py-0.5 text-center text-[11px] font-semibold text-accent">
            {count.toLocaleString("fr-FR")}
          </span>
        </span>
      </span>
      <span className="mt-2 block h-[6px] w-full overflow-hidden rounded-full bg-raised">
        <span
          className="stats-bar-fill block h-full rounded-full"
          style={{
            width: `${Math.max(5, (count / max) * 100)}%`,
            backgroundImage: "var(--gradient-bar)",
            boxShadow: "0 0 10px color-mix(in srgb, var(--color-accent) 45%, transparent)",
          }}
        />
      </span>
    </>
  );
  const rowClass =
    "group block rounded-card px-2 -mx-2 py-2 transition-colors duration-200 hover:bg-raised/70";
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

function DirectorCard({ d, rank, noun }: { d: DirectorStat; rank: number; noun: string }) {
  const inner = (
    <>
      <span className={`stats-rank ${rank <= 3 ? "stats-rank-top" : ""}`}>
        {String(rank).padStart(2, "0")}
      </span>
      <PersonAvatar name={d.name} photo={d.photo ?? null} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
          {d.name}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-faint">
          <span>
            {d.count.toLocaleString("fr-FR")} {noun}
            {d.count > 1 ? "s" : ""}
          </span>
          <RatingPill average={d.average} />
        </span>
      </span>
    </>
  );
  const className =
    "group flex items-center gap-2.5 rounded-2xl border border-line-soft bg-inset px-2.5 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised";
  if (d.id != null) {
    return (
      <Link href={`/personnes/${d.id}`} aria-label={`Voir la fiche de ${d.name}`} className={className}>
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
            className="group flex items-center justify-between gap-2 rounded-xl border border-line-soft bg-inset px-3 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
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
      className="group flex items-center justify-between gap-3 rounded-xl border border-transparent bg-night/25 px-3 py-2 text-[13px] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60 transition-colors duration-200 group-hover:bg-accent"
        />
        <span className="truncate font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
          {item.name}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2 tabular-nums">
        <RatingPill average={item.average} />
        <span className="text-[11px] text-faint">{item.count.toLocaleString("fr-FR")}</span>
      </span>
    </Link>
  );
}

function PeopleRow({
  id,
  name,
  photo,
  count,
  average,
  noun,
}: {
  id: number | null | undefined;
  name: string;
  photo: string | null | undefined;
  count: number;
  average: number | null;
  noun: string;
}) {
  const inner = (
    <>
      <PersonAvatar name={name} photo={photo ?? null} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
          {name}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-faint">
          <RatingPill average={average} />
          <span>
            {count.toLocaleString("fr-FR")} {noun}
            {count > 1 ? "s" : ""}
          </span>
        </span>
      </span>
    </>
  );
  const className =
    "group flex items-center gap-3 rounded-2xl border border-line-soft bg-inset px-2.5 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised";
  if (id != null) {
    return (
      <Link href={`/personnes/${id}`} aria-label={`Voir la fiche de ${name}`} className={className}>
        {inner}
      </Link>
    );
  }
  return <div className={className}>{inner}</div>;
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
  if (!isFilm) {
    const profileId = prefs?.tvProfileId ?? null;
    const [seasonRows, ownerId] = await Promise.all([
      profileId
        ? db.seasonEntry
            .findMany({ where: { profileId }, select: { tmdbId: true, season: true, watchedAt: true, rating: true } })
            .catch(
              () => [] as { tmdbId: number; season: number; watchedAt: string | null; rating: number | null }[],
            )
        : Promise.resolve(
            [] as { tmdbId: number; season: number; watchedAt: string | null; rating: number | null }[],
          ),
      getOwnerId().catch(() => null),
    ]);
    const episodeRows = ownerId
      ? await db.episodeSeen
          .findMany({
            where: { ownerId },
            select: { tmdbId: true, season: true, episode: true, createdAt: true },
          })
          .catch(() => [] as { tmdbId: number; season: number; episode: number; createdAt: Date }[])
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
    if (year == null) {
      series = { seasons: seasonRows, episodes, completeIds, active };
      allSeries = series;
    } else {
      series = {
        seasons: seasonRows.filter((r) => (r.watchedAt ?? "").startsWith(`${year}-`)),
        episodes: episodeRows
          .filter((r) => r.createdAt.getFullYear() === year)
          .map((r) => ({ tmdbId: r.tmdbId, season: r.season, episode: r.episode })),
        active,
      };
      allSeries = { seasons: seasonRows, episodes, completeIds, active };
    }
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
  const availableYears = globalStats.watchYears.map((y) => y.year);
  const comparison = year == null ? null : compareYearToGlobal(stats, globalStats, year, kind);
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

  const directorFavorites: DirectorStat[] = stats.directorFavorites;
  const actors: ActorStat[] = stats.actors;
  const topGenre = stats.genres[0] ?? null;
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
                {stats.count > 1 ? "s" : ""} vu{stats.count > 1 ? "s" : ""} en {year}. Seuls les titres avec une date
                de visionnage cette année-là sont comptés.
              </>
            )}
          </p>

          <nav
            className="mt-5 inline-flex max-w-full flex-wrap gap-1 rounded-pill border border-line bg-night/40 p-1 backdrop-blur"
            aria-label="Choisir une année"
          >
            <Link
              href={globalHref}
              aria-current={year == null ? "page" : undefined}
              className={`rounded-pill px-3.5 py-1.5 text-[11px] transition-colors duration-200 ${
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
                className={`rounded-pill px-3.5 py-1.5 text-[11px] tabular-nums transition-colors duration-200 ${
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

          {comparison && (
            <Panel
              id="stats-compare"
              title="Comparaison avec la page globale"
              className="mt-4"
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

          <Panel id="stats-portrait" title="Portrait" className="mt-4" accent>
            {stats.portrait.length > 1 ? (
              <div className="relative mt-4">
                <div className="relative">
                  <div className="flex flex-wrap gap-2">
                    {topGenre && (
                      <Link href={`${base}/genre/${genreSlug(topGenre.name)}`} className="chip px-3 py-1.5 text-[11px] hover:border-accent/60">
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
                      <Link href={`${base}/pays/${countrySlug(topCountry.name)}`} className="chip px-3 py-1.5 text-[11px] hover:border-accent/60">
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
                        className="flex gap-2.5 rounded-2xl border border-line/80 bg-night/25 px-3.5 py-3 text-[13px] leading-relaxed text-fg backdrop-blur"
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

          {!isFilm && (
            <Panel
              id="stats-progress"
              title="Où tu en es"
              className="mt-4"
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
                  <div key={item.label} className="rounded-2xl border border-line-soft bg-inset px-3 py-2.5">
                    <p className="label text-faint">{item.label}</p>
                    <p className="mt-1.5 font-display text-[22px] leading-none text-fg tabular-nums">
                      <CountUp value={item.value} />
                    </p>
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
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {activeSeries.map((s) => {
                      const pct =
                        s.totalEpisodes != null && s.totalEpisodes > 0
                          ? Math.min(100, Math.round((s.watchedEpisodes / s.totalEpisodes) * 100))
                          : null;
                      return (
                        <Link
                          key={s.tmdbId}
                          href={`/series/${s.tmdbId}`}
                          className="group block rounded-2xl border border-line-soft bg-inset px-3 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="min-w-0 truncate text-[13px] font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                              {s.title}
                            </span>
                            <span className="shrink-0 rounded-pill bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                              {s.state === "watching" ? "En cours" : "À l'arrêt"}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-muted">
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
                          </div>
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
                            <p className="mt-1.5 text-[11px] tabular-nums text-faint">
                              Reste {s.remainingEpisodes} épisode{pl(s.remainingEpisodes)}.
                            </p>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  {stats.count > 0
                    ? "Aucune série en cours : toutes celles que tu as commencées sont marquées comme terminées."
                    : "Ajoute des séries vues pour suivre ton avancement."}
                </p>
              )}
              <p className="mt-3 text-[11px] text-faint">
                Séries marquées « En cours » ou « À l&apos;arrêt » sur la page Mes séries, avec les épisodes vus et ceux
                qu&apos;il reste (total des épisodes TMDB).
              </p>
            </Panel>
          )}

          {!isFilm && topSeries.length > 0 && (
            <Panel
              id="stats-biggest"
              title="Tes plus grandes séries"
              className="mt-4"
              right={<span className="text-[11px] tabular-nums text-faint">Top {topSeries.length}</span>}
            >
              <div className="mt-3">
                {topSeries.map((s, i) => (
                  <Bar
                    key={s.tmdbId}
                    rank={i + 1}
                    label={s.title}
                    count={s.watchedEpisodes}
                    max={topSeries[0].watchedEpisodes}
                    average={s.rating}
                    href={`/series/${s.tmdbId}`}
                  />
                ))}
              </div>
              <p className="mt-3 px-2 text-[11px] text-faint">
                Nombre d&apos;épisodes vus (ou de la série si tu l&apos;as vue en entier), avec ta note.
              </p>
            </Panel>
          )}

          {!isFilm && stats.seasonRatings.count > 0 && (
            <Panel
              id="stats-season-ratings"
              title="Notes par saison"
              className="mt-4"
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {stats.seasonRatings.count} saison{pl(stats.seasonRatings.count)} notée
                  {pl(stats.seasonRatings.count)}
                  {stats.seasonRatings.average != null && ` · ${formatStars(stats.seasonRatings.average)} en moyenne`}
                </span>
              }
            >
              {stats.seasonRatings.byNumber.length > 0 && (
                <div className="mt-3">
                  {stats.seasonRatings.byNumber.map((row) => (
                    <Bar
                      key={row.season}
                      label={`Saison ${row.season}`}
                      count={row.count}
                      max={Math.max(1, ...stats.seasonRatings.byNumber.map((r) => r.count))}
                      average={row.average}
                    />
                  ))}
                </div>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="stats-taste-box">
                  <p className="stats-taste-title">
                    <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-up" />
                    Tes saisons préférées
                  </p>
                  <div className="mt-2 space-y-2">
                    {stats.seasonRatings.best.map((s, i) => (
                      <Link
                        key={`${s.tmdbId}-${s.season}`}
                        href={`/series/${s.tmdbId}`}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-transparent bg-night/25 px-3 py-2 text-[13px] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className={`stats-rank ${i < 3 ? "stats-rank-top" : ""}`}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                              {s.title}
                            </span>
                            <span className="text-[11px] text-faint">Saison {s.season}</span>
                          </span>
                        </span>
                        <RatingPill average={s.rating} />
                      </Link>
                    ))}
                  </div>
                </div>
                {stats.seasonRatings.worst.length > 0 && (
                  <div className="stats-taste-box">
                    <p className="stats-taste-title">
                      <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-down" />
                      Celles que tu as le moins aimées
                    </p>
                    <div className="mt-2 space-y-2">
                      {stats.seasonRatings.worst.map((s) => (
                        <Link
                          key={`${s.tmdbId}-${s.season}`}
                          href={`/series/${s.tmdbId}`}
                          className="group flex items-center justify-between gap-2 rounded-xl border border-transparent bg-night/25 px-3 py-2 text-[13px] transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                                {s.title}
                              </span>
                              <span className="text-[11px] text-faint">Saison {s.season}</span>
                            </span>
                          </span>
                          <RatingPill average={s.rating} />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <p className="mt-3 text-[11px] text-faint">
                Notes que tu as données aux saisons (page de la série), et ta note moyenne par numéro de saison.
              </p>
            </Panel>
          )}

          {isFilm && (
            <Panel
              id="stats-cinema"
              title={`Objectif cinéma ${goalYear}`}
              className="mt-4"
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
            <Panel id="stats-recent-releases" title="Sortis récemment que tu as vus" className="mt-4">
              <div className="mt-3 space-y-2">
                {stats.recentReleases.map((r) => (
                  <Link
                    key={r.tmdbId}
                    href={`/films/${r.tmdbId}`}
                    className="group flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-line-soft bg-inset px-3 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-raised"
                  >
                    <span className="min-w-0 truncate text-[13px] font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                      {r.title}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">
                      Sorti le {formatDate(r.theatricalDate)} · vu le {formatDate(r.watchedAt)}
                    </span>
                  </Link>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-faint">
                Films vus dans les 4 mois après leur sortie en salle en France (dates TMDB).
              </p>
            </Panel>
          )}

          <Panel id="stats-tastes" title="Tes goûts par genre" className="mt-4">
            {stats.genreTastes.loved.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="stats-taste-box">
                  <p className="stats-taste-title">
                    <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-up" />
                    Tu notes le plus haut
                  </p>
                  <div className="mt-2 space-y-2">
                    {stats.genreTastes.loved.map((g) => (
                      <TasteRow key={g.name} item={g} href={`${base}/genre/${genreSlug(g.name)}`} />
                    ))}
                  </div>
                </div>
                {stats.genreTastes.disliked.length > 0 && (
                  <div className="stats-taste-box">
                    <p className="stats-taste-title">
                      <span aria-hidden="true" className="stats-taste-dot stats-taste-dot-down" />
                      Tu notes le moins
                    </p>
                    <div className="mt-2 space-y-2">
                      {stats.genreTastes.disliked.map((g) => (
                        <TasteRow key={g.name} item={g} href={`${base}/genre/${genreSlug(g.name)}`} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Note au moins 2 titres dans un genre pour comparer tes notes.</p>
            )}
            <p className="mt-3 text-[11px] text-faint">
              Genres avec au moins 2 titres notés. Note moyenne et nombre de {noun}s vus.
            </p>
          </Panel>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel
              id="stats-favorites"
              title={isFilm ? "Réalisateurs fétiches" : "Créateurs fétiches"}
              right={
                <span className="text-[11px] tabular-nums text-faint">
                  {directorFavorites.length} vu{directorFavorites.length > 1 ? "s" : ""} au moins 2 fois
                </span>
              }
            >
              {directorFavorites.length > 0 ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {directorFavorites.map((d) => (
                    <PeopleRow
                      key={d.name}
                      id={d.id}
                      name={d.name}
                      photo={d.photo}
                      count={d.count}
                      average={d.average}
                      noun={noun}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  Aucun {isFilm ? "réalisateur" : "créateur"} vu plusieurs fois pour l&apos;instant.
                </p>
              )}
              <p className="mt-3 text-[11px] text-faint">
                Ceux que tu as vus au moins 2 fois, du plus vu au moins vu, avec ta note moyenne.
              </p>
            </Panel>

            <Panel
              id="stats-actors"
              title="Acteurs fétiches"
              right={
                actors.length > 0 ? (
                  <span className="text-[11px] tabular-nums text-faint">Top {Math.min(8, actors.length)}</span>
                ) : undefined
              }
            >
              {actors.length > 0 ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {actors.slice(0, 8).map((a) => (
                    <PeopleRow
                      key={a.name}
                      id={a.id}
                      name={a.name}
                      photo={a.photo}
                      count={a.count}
                      average={a.average}
                      noun={noun}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  Aucune donnée de casting pour tes {noun}s pour l&apos;instant.
                </p>
              )}
              <p className="mt-3 text-[11px] text-faint">
                Acteurs principaux (5 par titre) les plus présents dans tes {noun}s vus, avec ta note moyenne.
              </p>
            </Panel>
          </div>

          {cards.length > 0 && (
            <Panel
              id="stats-highlights"
              title={isFilm ? "Records et extrémités" : "Records de tes séries"}
              className="mt-4"
            >
              <div className="stats-stagger mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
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

          <Panel id="stats-notes" title="Notes par étoile" className="mt-4">
            {stats.rated > 0 ? (
              <div className="mt-3">
                <StatsRatingChart ratings={stats.ratings} hrefFor={noteHref} />
                <p className="mt-2 text-[11px] text-faint">
                  Clique sur une barre pour voir les {isFilm ? "films" : "séries"} notés à cette note.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Aucune note pour l&apos;instant.</p>
            )}
          </Panel>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel
              id="stats-genres"
              title="Genres préférés"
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
                      href={`${base}/genre/${genreSlug(g.name)}`}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Pas encore assez de titres identifiés.</p>
              )}
              <p className="mt-3 px-2 text-[11px] text-faint">Nombre de {noun}s et ta note moyenne par genre.</p>
            </Panel>

            <Panel
              id="stats-directors"
              title={isFilm ? "Réalisateurs les plus vus" : "Créateurs les plus vus"}
              right={<span className="text-[11px] tabular-nums text-faint">Top {Math.min(10, stats.directors.length)}</span>}
            >
              {stats.directors.length > 0 ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {stats.directors.map((d, i) => (
                    <DirectorCard key={d.name} d={d} rank={i + 1} noun={noun} />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Aucun nom enregistré pour ces titres.</p>
              )}
              <p className="mt-3 text-[11px] text-faint">Avec ta note moyenne pour chacun.</p>
            </Panel>

            <Panel
              id="stats-countries"
              title="Pays d'origine"
              right={<span className="text-[11px] tabular-nums text-faint">Top {Math.min(10, stats.countries.length)}</span>}
            >
              {stats.countries.length > 0 ? (
                <CountryShares items={stats.countries} hrefFor={(name) => `${base}/pays/${countrySlug(name)}`} />
              ) : (
                <p className="mt-3 text-sm text-muted">Pays inconnus pour ces titres.</p>
              )}
              <p className="mt-3 text-[11px] text-faint">Part de tes {noun}s par pays.</p>
            </Panel>

            {isFilm && (
              <Panel
                id="stats-decades"
                title="Décennies"
                right={<span className="text-[11px] tabular-nums text-faint">{stats.decades.length} décennie{stats.decades.length > 1 ? "s" : ""}</span>}
              >
                {stats.decades.length > 0 ? (
                  <DecadeColumns items={stats.decades} max={maxDecade} />
                ) : (
                  <p className="mt-3 text-sm text-muted">Années inconnues.</p>
                )}
                <p className="mt-3 text-[11px] text-faint">Année de sortie de tes {noun}s.</p>
              </Panel>
            )}
          </div>

          {isFilm ? (
          <Panel id="stats-watch" title="Année de visionnage" className="mt-4">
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
                {year == null && (
                  <p className="mt-3 text-[11px] text-faint">
                    Clique sur une année pour voir ses statistiques.
                  </p>
                )}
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
                <p className="mt-3 text-[11px] text-faint">
                  {stats.dated.toLocaleString("fr-FR")} titre{stats.dated > 1 ? "s" : ""} avec une date de visionnage.
                  Les titres sans date ne sont pas comptés ici.
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">
                Aucune date de visionnage dans ton import. Les titres ajoutés à la main ou sans date n&apos;en ont pas.
              </p>
            )}
          </Panel>
          ) : seasonYears.length > 0 ? (
            <Panel
              id="stats-season-years"
              title="Saisons terminées par année"
              className="mt-4"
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
              {year == null && (
                <p className="mt-3 text-[11px] text-faint">
                  Clique sur une année pour voir ses statistiques.
                </p>
              )}
              <p className="mt-3 text-[11px] text-faint">
                Saisons dont tu as enregistré la date de fin sur la page d&apos;une série.
              </p>
            </Panel>
          ) : null}

          {isFilm && stats.countryCodes.length > 0 && (
            <Panel
              id="stats-map"
              title="Carte des pays"
              className="mt-4"
              right={<span className="text-[11px] tabular-nums text-faint">{stats.countryCodes.length} pays</span>}
            >
              <div className="mx-auto mt-3 max-w-2xl">
                <StatsCountryMap codes={stats.countryCodes} />
              </div>
              <p className="mt-3 text-center text-[11px] text-faint">
                Les pays en couleur sont ceux où tu as déjà vu au moins un {noun}.
              </p>
            </Panel>
          )}

          <p className="mt-5 text-xs text-muted">
            <Link href={vusHref} className="underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent">
              Retour à {isFilm ? "mes films" : "mes séries"}
            </Link>
          </p>
        </>
      )}
    </main>
  );
}
