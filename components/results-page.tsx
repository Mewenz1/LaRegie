import Link from "next/link";
import { Collapsible } from "./collapsible";
import { GuestNotice } from "./guest-notice";
import { NoProfile } from "./empty-state";
import { HistoryIncomplete } from "./history-incomplete";
import { PlatformControls } from "./platform-controls";
import { ProfilePanel } from "./profile-panel";
import { PseudoRewards } from "./pseudo-rewards";
import { RefreshButton } from "./refresh-button";
import { SpaceNav } from "./space-nav";
import { SuggestionExplorer } from "./suggestion-explorer";
import { WatchlistToggle } from "./watchlist-toggle";
import { countWatchlist } from "@/lib/watchlist";
import { getAccountRewards } from "@/lib/account-badges";
import { db } from "@/lib/db";
import { getPrefs, platformOptions } from "@/lib/prefs";
import { computeStats } from "@/lib/recommend";
import { hasSeriesGraphKey } from "@/lib/seriesgraph";
import { isScoreVersionStale } from "@/lib/score-version";
import { CountrySelect } from "./country-select";
import { cleanImportWarning, profileOwnerName } from "@/lib/profile";
import { GenreExclude } from "./genre-exclude";
import { SortMenu } from "./sort-menu";
import { CONTINENTS } from "@/lib/countries";
import { excludeGenres } from "@/lib/collections";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { getViewer } from "@/lib/owner";
import {
  applyPlatformFilter,
  hrefWith,
  loadGenres,
  loadPlatformSuggestions,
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
  const [prefs, viewer] = await Promise.all([getPrefs(), getViewer()]);
  // Lectures indépendantes lancées ensemble pour réduire l'attente.
  const [profile, account, excludedRows, watchlistCount] = await Promise.all([
    loadProfile(kind, prefs),
    viewer?.kind === "account" && viewer.accountId
      ? db.account
          .findUnique({
            where: { id: viewer.accountId },
            select: { filmBackdrop: true, tvBackdrop: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
    viewer ? loadExcluded(viewer.ownerId).catch(() => []) : Promise.resolve([]),
    countWatchlist(viewer?.ownerId ?? null, kind),
  ]);
  if (!profile) return <NoProfile kind={kind} />;
  const rewards =
    viewer?.kind === "account" && viewer.accountId
      ? await getAccountRewards(viewer.accountId, viewer.ownerId).catch(() => null)
      : null;
  // Suggestions calculées avec une ancienne formule : recalcul automatique à l'arrivée sur la page.
  const scoreStale = await isScoreVersionStale(kind, profile);

  const rawBackdrop = (kind === "film" ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  // Image en pleine résolution : la version 1280 px devient floue sur un téléphone (grande densité).
  const backdrop = rawBackdrop ? rawBackdrop.replace(/\/w(300|780|1280)\//, "/original/") : null;
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));

  const platformPool = await loadPlatformSuggestions(kind, prefs);
  const [{ items: baseItems, historyComplete }, options] = await Promise.all([
    loadSuggestions(kind, prefs),
    platformOptions(kind),
  ]);
  const platformMissing =
    prefs.mode === "only" &&
    prefs.platforms.length > 0 &&
    platformPool === null &&
    profile.source !== "demo" &&
    historyComplete;
  // « Mes plateformes » : titres cherchés sur les plateformes choisies quand ils existent,
  // sinon les propositions de base filtrées.
  const all = platformPool ?? baseItems;
  const current = exclude[0] ?? null;
  const visible = withoutExcluded(excludeGenres(applyPlatformFilter(all, prefs), exclude), excludedIds);
  const sorted = sortSuggestions(visible, sort);
  // Change dès que la liste ou les préférences rendues par le serveur changent.
  const platformVersion = `${prefs.mode}:${prefs.platforms.join(",")}:${sorted.length}:${sorted[0]?.id ?? ""}:${new Date(profile.fetchedAt).getTime()}`;
  const stats = computeStats(profile.entries);
  const genres = await loadGenres(kind, visible);
  // Séries : le créateur (champ réalisateur) ne compte pas dans le score.
  // Phase B films : le réalisateur entre dans le score dès 5 entrées renseignées.
  const withDirector = kind === "film" && profile.entries.filter((e) => e.director).length >= 5;
  // Letterboxd ne suit que les films ; Series Graph note les séries.
  const withSeriesGraph = kind === "tv" && hasSeriesGraphKey();
  const weights = weightsDescription(kind, withDirector, withSeriesGraph);
  const base = kind === "film" ? "/films" : "/series";
  const sortHrefs = Object.fromEntries(
    SORTS.map((o) => [o.key, hrefWith(base, { sort: o.key, exclude: current })]),
  ) as Record<SortKey, string>;
  // Profil « notes » : on montre le pseudo du compte, jamais « Mes notes ».
  const accountName = viewer?.kind === "account" ? viewer.displayName ?? null : null;
  const profileName = profileOwnerName(profile, kind, accountName);
  // Dernière fois que les recommandations ont été recalculées (date du profil).
  const fetched = new Date(profile.fetchedAt);
  const analysed = fetched.toLocaleDateString(
    "fr-FR",
    fetched.getFullYear() === new Date().getFullYear()
      ? { day: "numeric", month: "long" }
      : { day: "numeric", month: "long", year: "numeric" },
  );

  return (
    <main
      data-hero={backdrop ? "1" : undefined}
      className={
        backdrop
          ? "relative isolate -mt-16 overflow-x-clip pb-10"
          : "mx-auto max-w-6xl px-5 pb-10 pt-10"
      }
    >
      {backdrop && (
        <div
          aria-hidden="true"
          className="hero-backdrop pointer-events-none absolute inset-x-0 top-0 -z-10 h-[700px] sm:h-[744px]"
        >
          {/* Image entière, avec des voiles plus légers sur mobile ; seul le bas fond dans la page. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={backdrop} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-night/80 via-night/45 to-transparent sm:from-night sm:via-night/65" />
          <div className="absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-night/60 via-night/15 to-transparent sm:w-48 sm:from-night sm:via-night/40" />
          <div className="absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-night/60 via-night/15 to-transparent sm:w-48 sm:from-night sm:via-night/40" />
        </div>
      )}
      <div className={backdrop ? "mx-auto max-w-6xl px-5 pt-32 sm:pt-36" : undefined}>
      <div className="mb-6">
        <SpaceNav kind={kind} active="reco" />
      </div>
      <header className="flex flex-wrap items-end justify-between gap-6 pb-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[clamp(1.75rem,5vw,2.75rem)] uppercase leading-[0.95] tracking-[-0.01em] text-muted">
            {profileName}
          </h1>
          {rewards && <PseudoRewards title={rewards[kind].title} size="sm" className="mt-1.5" />}
          {profile.source !== "notes" && profile.bio && !/^Import (de l'export|du fichier)/i.test(profile.bio) && (
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">{profile.bio}</p>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-faint">Dernière analyse le {analysed}.</p>
          {profile.lastError && cleanImportWarning(profile.lastError) && (
            <p className="mt-3 max-w-xl rounded-card border border-line bg-inset px-3 py-2 text-[11px] leading-relaxed text-muted">
              {cleanImportWarning(profile.lastError)}
            </p>
          )}
        </div>
        <div className="hidden sm:flex sm:flex-col sm:items-end sm:gap-2">
          <Link
            href={`${base}?importer=1`}
            className="whitespace-nowrap text-[10px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent sm:text-[11px]"
          >
            {kind === "film" ? "Importer un export Letterboxd" : "Importer un export Trakt ou TV Time"}
          </Link>
          <Link
            href={`/exclues?type=${kind}`}
            className="whitespace-nowrap text-[10px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent sm:text-[11px]"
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
          <PlatformControls
            options={options}
            prefs={prefs}
            kind={kind}
            version={platformVersion}
            platformMissing={platformMissing}
          />
        </div>

        <div className="min-w-0 space-y-6">
          {!historyComplete ? (
            <HistoryIncomplete profile={profile} />
          ) : (
            <>
          <div className="card-surface relative z-20 space-y-3 p-4" aria-label="Filtres genre, continent et pays">
            {genres.length > 0 && (
              <Collapsible title="Genre">
                <div className="flex flex-wrap items-center gap-1.5">
                  {genres.map((g) => (
                    <Link
                      key={g.slug}
                      href={hrefWith(`${base}/genre/${g.slug}`, { exclude: current })}
                      className="chip max-w-full px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate">{g.name}</span>
                    </Link>
                  ))}
                  <GenreExclude path={base} sort={sort} genres={genres} current={current} />
                </div>
              </Collapsible>
            )}

            <div className="border-t border-line-soft pt-3">
              <Collapsible title="Continent">
                <div className="flex flex-wrap gap-1.5">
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
              </Collapsible>
            </div>

            <div className="border-t border-line-soft pt-3">
              <Collapsible title="Pays">
                <CountrySelect base={base} sans={current} />
              </Collapsible>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SortMenu
              value={sort}
              options={SORTS}
              hrefs={sortHrefs}
              ariaLabel="Trier les recommandations"
            />
            <WatchlistToggle key={kind} initial={prefs.includeWatchlist} count={watchlistCount} />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="font-display text-4xl tabular-nums leading-none">
              {historyComplete ? sorted.length : "—"}
              <span className="label ml-2 text-faint">suggestions</span>
            </p>
            <RefreshButton kind={kind} />
          </div>

          <SuggestionExplorer items={sorted} rateable needsSync={profile.prefsDirty || scoreStale} />
          <p className="max-w-3xl text-[11px] leading-relaxed text-faint">
            Comment c&apos;est calculé : {weights}.{" "}
            {kind === "film"
              ? "Le % compare chaque film à tes propres notes : 50 % = le minimum pour être recommandé, environ 60 % = ton goût moyen, plus haut = au-dessus de ta moyenne."
              : "Le total est converti en % (50 % = correspondance moyenne)."}{" "}
            Une croix sur une carte exclut le titre des propositions.
            {current ? " Un genre est exclu de cette liste." : ""}
          </p>
            </>
          )}
        </div>
      </div>
      {historyComplete && sorted.length > 0 && <GuestNotice />}
      <div className="mt-8 flex flex-nowrap items-center gap-x-2.5 sm:hidden">
        <Link
          href={`${base}?importer=1`}
          className="whitespace-nowrap text-[10px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
        >
          {kind === "film" ? "Importer un export Letterboxd" : "Importer un export Trakt ou TV Time"}
        </Link>
        <Link
          href={`/exclues?type=${kind}`}
          className="whitespace-nowrap text-[10px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
        >
          Titres exclus ({excludedIds.size})
        </Link>
      </div>
      </div>
    </main>
  );
}
