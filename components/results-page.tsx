import Link from "next/link";
import { GuestNotice } from "./guest-notice";
import { NoProfile } from "./empty-state";
import { HistoryIncomplete } from "./history-incomplete";
import { PlatformControls } from "./platform-controls";
import { ProfilePanel } from "./profile-panel";
import { RefreshButton } from "./refresh-button";
import { SpaceNav } from "./space-nav";
import { SuggestionExplorer } from "./suggestion-explorer";
import { db } from "@/lib/db";
import { getPrefs, platformOptions } from "@/lib/prefs";
import { computeStats } from "@/lib/recommend";
import { hasSeriesGraphKey } from "@/lib/seriesgraph";
import { CountrySelect } from "./country-select";
import { profileDisplayName } from "@/lib/profile";
import { GenreExclude } from "./genre-exclude";
import { CONTINENTS } from "@/lib/countries";
import { excludeGenres } from "@/lib/collections";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { getViewer } from "@/lib/owner";
import {
  applyPlatformFilter,
  hrefWith,
  kindLabel,
  loadGenres,
  loadProfile,
  loadSuggestions,
  sortSuggestions,
  weightsDescription,
  type SortKey,
} from "@/lib/results";
import type { MediaKind } from "@/lib/types";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "score", label: "Recommandation" },
  { key: "note", label: "Note TMDB" },
  { key: "annee", label: "Année" },
  { key: "popularite", label: "Popularité" },
];

export async function ResultsPage({
  kind,
  sort,
  exclude = [],
}: {
  kind: MediaKind;
  sort: SortKey;
  exclude?: string[];
}) {
  const prefs = await getPrefs();
  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  const viewer = await getViewer();
  const account =
    viewer?.kind === "account" && viewer.accountId
      ? await db.account.findUnique({
          where: { id: viewer.accountId },
          select: { filmBackdrop: true, tvBackdrop: true },
        })
      : null;
  const backdrop = (kind === "film" ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  const excludedRows = viewer ? await loadExcluded(viewer.ownerId) : [];
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));

  const [{ items: all, removed, historyComplete }, options] = await Promise.all([
    loadSuggestions(kind, prefs),
    platformOptions(kind),
  ]);
  const current = exclude[0] ?? null;
  const visible = withoutExcluded(excludeGenres(applyPlatformFilter(all, prefs), exclude), excludedIds);
  const sorted = sortSuggestions(visible, sort);
  const stats = computeStats(profile.entries);
  const genres = await loadGenres(kind, visible);
  // Séries : le créateur (champ réalisateur) ne compte pas dans le score.
  // Phase B films : le réalisateur entre dans le score dès 5 entrées renseignées.
  const withDirector = kind === "film" && profile.entries.filter((e) => e.director).length >= 5;
  // Letterboxd ne suit que les films ; Series Graph note les séries.
  const withSeriesGraph = kind === "tv" && hasSeriesGraphKey();
  const weights = weightsDescription(kind, withDirector, withSeriesGraph);
  const base = kind === "film" ? "/films" : "/series";
  const sourceNotice =
    profile.source === "demo"
      ? "Profil de démonstration : données fictives, aucun compte requis."
      : profile.source === "letterboxd"
        ? "Analyse basée sur tes pages publiques Letterboxd, non officielles."
        : profile.source === "letterboxd-csv"
          ? "Analyse basée sur ton export CSV Letterboxd."
          : profile.source === "tvtime"
            ? "Analyse basée sur ton export TV Time."
            : profile.source === "trakt"
              ? "Analyse basée sur ton export Trakt."
              : profile.source === "notes"
                ? "Analyse basée sur les notes que tu as données sur le site (étoiles sur 5)."
                : "Analyse basée sur ton profil importé.";
  const isImport =
    profile.source === "letterboxd-csv" ||
    profile.source === "tvtime" ||
    profile.source === "trakt" ||
    profile.source === "notes";
  const analysed = new Date(profile.fetchedAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <main
      data-hero={backdrop ? "1" : undefined}
      className={
        backdrop
          ? "relative isolate -mt-16 overflow-hidden pb-10"
          : "mx-auto max-w-6xl px-5 pb-10 pt-10"
      }
    >
      {backdrop && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[604px] sm:h-[744px]">
          {/* Même image de fond et même voile que le haut du profil, avec un bas en fondu. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={backdrop} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-night/85 via-night/65 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent via-night/70 to-night" />
        </div>
      )}
      <div className={backdrop ? "mx-auto max-w-6xl px-5 pt-32 sm:pt-36" : undefined}>
      <div className="mb-6">
        <SpaceNav kind={kind} active="reco" />
      </div>
      <header className="flex flex-wrap items-end justify-between gap-6 pb-4">
        <div className="min-w-0">
          <p className="label text-accent">
            Profil {kindLabel(kind)}
            {profile.source === "demo"
              ? " · démo"
              : profile.source === "tvtime" || profile.source === "letterboxd-csv" || profile.source === "trakt"
                ? " · import"
                : profile.source === "notes"
                  ? null
                  : ` · ${profile.source}`}
          </p>
          <h1 className="mt-3 break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            {profileDisplayName({ ...profile, kind })}
          </h1>
          {profile.bio && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">{profile.bio}</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-faint">
            {isImport && profile.source !== "notes" ? "" : `${sourceNotice} `}Analysé le {analysed}.
          </p>
          {profile.lastError && (
            <p className="mt-3 max-w-xl rounded-card border border-line bg-inset px-3 py-2 text-[11px] leading-relaxed text-muted">
              {profile.lastError}
            </p>
          )}
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <p className="font-display text-4xl tabular-nums leading-none">
            {historyComplete ? sorted.length : "—"}
            <span className="label ml-2 text-faint">suggestions</span>
          </p>
          {historyComplete && (
            <p className="text-[11px] tabular-nums text-faint">
              {removed} titre{removed > 1 ? "s" : ""} déjà vu{removed > 1 ? "s" : ""} retiré
              {removed > 1 ? "s" : ""}
            </p>
          )}
          <RefreshButton kind={kind} />
          <Link
            href={`${base}?importer=1`}
            className="text-[11px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
          >
            {kind === "film" ? "Importer un export Letterboxd" : "Importer un export Trakt ou TV Time"}
          </Link>
          <Link
            href={`/exclues?type=${kind}`}
            className="text-[11px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
          >
            Titres exclus ({excludedIds.size})
          </Link>
        </div>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <ProfilePanel
            profile={profile}
            stats={stats}
            kind={kind}
            compactExtras
            accountName={viewer?.kind === "account" ? viewer.displayName ?? null : null}
          />
          <PlatformControls options={options} prefs={prefs} watchlistCount={profile.watchlist.length} />
        </div>

        <div className="min-w-0 space-y-6">
          {!historyComplete ? (
            <HistoryIncomplete profile={profile} />
          ) : (
            <>
          <div className="card-surface relative z-20 space-y-3 p-4" aria-label="Filtres genre, continent et pays">
            {genres.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:gap-x-4 sm:gap-y-2">
                <h2 className="label text-faint sm:w-20 sm:shrink-0 sm:pt-1">Genre</h2>
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {genres.map((g) => (
                    <Link
                      key={g.slug}
                      href={hrefWith(`${base}/genre/${g.slug}`, { exclude: current })}
                      className="chip max-w-full px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate">{g.name}</span>
                    </Link>
                  ))}
                </div>
                <GenreExclude path={base} sort={sort} genres={genres} current={current} />
              </div>
            )}

            <div className="flex flex-col gap-2 border-t border-line-soft pt-3 sm:flex-row sm:flex-wrap sm:items-start sm:gap-x-4 sm:gap-y-2">
              <h2 className="label text-faint sm:w-20 sm:shrink-0 sm:pt-1">Continent</h2>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {CONTINENTS.map((c) => (
                  <Link
                    key={c.slug}
                    href={hrefWith(`${base}/continent/${c.slug}`, { exclude: current })}
                    className="chip max-w-full px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="truncate">{c.name}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-line-soft pt-3 sm:flex-row sm:items-center sm:gap-x-4 sm:gap-y-2">
              <h2 className="label text-faint sm:w-20 sm:shrink-0">Pays</h2>
              <CountrySelect base={base} sans={current} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-faint">
                {sorted.length} titre{sorted.length > 1 ? "s" : ""} · classés par score de correspondance
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-faint">
                Comment c&apos;est calculé : {weights}. Le total est converti en % (50 % = correspondance moyenne).
                Une croix sur une carte exclut le titre des propositions.
                {current ? " Un genre est exclu de cette liste." : ""}
              </p>
            </div>
            <nav className="flex flex-wrap gap-1.5" aria-label="Trier les recommandations">
              {SORTS.map((s) => (
                <Link
                  key={s.key}
                  href={hrefWith(base, { sort: s.key, exclude: current })}
                  aria-current={sort === s.key ? "true" : undefined}
                  className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
                    sort === s.key ? "chip chip-active" : "chip"
                  }`}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
          </div>

          <SuggestionExplorer items={sorted} rateable needsSync={profile.prefsDirty} />
            </>
          )}
        </div>
      </div>
      {historyComplete && sorted.length > 0 && <GuestNotice />}
      </div>
    </main>
  );
}
