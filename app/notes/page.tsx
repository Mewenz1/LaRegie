import type { Metadata } from "next";
import Link from "next/link";
import { GuestNotice } from "@/components/guest-notice";
import { NotesBoard, type RatedItem } from "@/components/notes-board";
import { RefreshNotesButton } from "@/components/refresh-notes-button";
import { SpaceNav } from "@/components/space-nav";
import { SuggestionExplorer } from "@/components/suggestion-explorer";
import { findNotesProfile } from "@/lib/analyze";
import { db } from "@/lib/db";
import { parseWatchedKeys } from "@/lib/exclusion";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { cleanImportWarning } from "@/lib/profile";
import { RECENT_SEED_LIMIT, loadRecentPicks, sortByRecency } from "@/lib/recent-picks";
import { getViewer } from "@/lib/owner";
import { getPrefs, type PrefsView } from "@/lib/prefs";
import { hasSeriesGraphKey } from "@/lib/seriesgraph";
import {
  applyPlatformFilter,
  loadProfile,
  loadSuggestions,
  sortSuggestions,
  weightsDescription,
} from "@/lib/results";
import type { EnrichedTitle, MediaKind, ProfileView, SuggestionView } from "@/lib/types";

export const metadata: Metadata = { title: "Mes notes" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function NotesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" ? "tv" : "film";
  const label = kind === "film" ? "Films" : "Séries";

  const viewer = await getViewer();
  const ownerId = viewer?.ownerId ?? null;
  const prefs = await getPrefs(ownerId);
  const excludedRows = ownerId ? await loadExcluded(ownerId) : [];
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));

  // Un seul profil par espace : le profil actif (import ou notes). Le profil « notes »
  // sert seulement de repli quand le profil actif est absent ou en démo.
  let effective: PrefsView = prefs;
  let profile: ProfileView | null = null;
  if (ownerId) {
    const active = await loadProfile(kind, prefs);
    if (active && active.source !== "demo") {
      profile = active;
    } else {
      const notes = await findNotesProfile(kind, ownerId);
      if (notes) {
        effective = {
          ...prefs,
          filmProfileId: kind === "film" ? notes.id : prefs.filmProfileId,
          tvProfileId: kind === "tv" ? notes.id : prefs.tvProfileId,
        };
        profile = await loadProfile(kind, effective);
      }
    }
  }

  let items: SuggestionView[] = [];
  let rated: RatedItem[] = [];
  let recent: RatedItem[] = [];
  let withDirector = false;
  let warning: string | null = null;
  let needsRefresh = false;
  let fromRecent = false;
  if (profile) {
    const entries = profile.entries;
    const toRated = (e: EnrichedTitle): RatedItem => ({
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      poster: e.poster,
      stars: (e.rating ?? 0) / 2,
    });
    rated = entries.map(toRated);

    // Derniers titres notés, du plus récent au plus ancien (les titres vus sans
    // note sont dans l'onglet « Non noté » de la page Vus).
    const orderRows = await db.entry.findMany({
      where: { profileId: profile.id },
      select: { id: true, tmdbId: true, watchedAt: true },
    });
    const byTmdb = new Map(entries.map((e) => [e.tmdbId, e]));
    const ordered = sortByRecency(orderRows)
      .map((r) => byTmdb.get(r.tmdbId))
      .filter((e): e is EnrichedTitle => Boolean(e))
      .filter((e) => e.rating != null && e.rating > 0);
    const recentEntries = ordered.slice(0, RECENT_SEED_LIMIT);
    recent = recentEntries.map(toRated);

    // Propositions liées aux derniers titres ajoutés ; repli sur les suggestions enregistrées.
    const profileRow = await db.profile.findUnique({ where: { id: profile.id }, select: { watchedKeys: true } });
    const watchedKeys = parseWatchedKeys(profileRow?.watchedKeys ?? null);
    const picks = await loadRecentPicks(kind, profile, recentEntries, watchedKeys);
    if (picks.length > 0) {
      // L'ordre de loadRecentPicks est déjà le bon : suites des films récents en tête.
      items = withoutExcluded(applyPlatformFilter(picks, prefs), excludedIds);
      fromRecent = true;
    } else {
      const suggestions = await loadSuggestions(kind, effective);
      items = withoutExcluded(sortSuggestions(applyPlatformFilter(suggestions.items, prefs), "score"), excludedIds);
    }
    withDirector = kind === "film" && entries.filter((e) => e.director).length >= 5;
    warning = cleanImportWarning(profile.lastError);
    needsRefresh = Boolean(profile.prefsDirty && entries.length > 0);
  }
  const withSeriesGraph = kind === "tv" && hasSeriesGraphKey();
  const weights = weightsDescription(kind, withDirector, withSeriesGraph);
  const isFilm = kind === "film";
  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="space-tabs mb-6">
        <SpaceNav kind={kind} active="notes" />
      </div>
      <p className="label text-accent">
        {isFilm ? "Espace films" : "Espace séries"} · {viewer?.kind === "account" ? "mon compte" : "sans compte"}
      </p>
      <h1 className="mt-3 max-w-2xl break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Note ce que tu as vu.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        {isFilm
          ? "Donne de 0,5 à 5 étoiles (par demi-étoile) aux films que tu as vus. Quand tu as fini, clique sur « Actualiser les préférences » : les propositions de films se recalculent comme pour un import, avec les mêmes pourcentages."
          : "Donne de 0,5 à 5 étoiles (par demi-étoile) aux séries que tu as vues. Quand tu as fini, clique sur « Actualiser les préférences » : les propositions de séries se recalculent comme pour un import, avec les mêmes pourcentages."}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <NotesBoard kind={kind} rated={rated} recent={recent} />

        <section className="min-w-0 space-y-6" aria-label="Propositions">
          <div>
            <p className="label text-accent">Propositions {label.toLowerCase()}</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
                {items.length > 0 ? `${items.length} ${kind === "film" ? "film" : "série"}${items.length > 1 ? "s" : ""} pour toi` : "Tes propositions arrivent"}
              </h2>
              {rated.length > 0 && <RefreshNotesButton kind={kind} dirty={needsRefresh} />}
            </div>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              {isFilm
                ? "Les propositions sont faites en fonction de tes derniers films vus : leurs suites (comme Dune 3 après Dune 1 et Dune 2) et les titres proches passent en premier."
                : "Les propositions sont faites en fonction de tes dernières séries vues : les séries proches et la suite de celles que tu viens de voir passent en premier."}
            </p>
            {needsRefresh && (
              <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted">
                Tes notes ont changé : clique sur « Actualiser les préférences » pour recalculer les propositions.
              </p>
            )}
            {items.length > 0 ? (
              <p className="mt-3 text-[11px] leading-relaxed text-faint">
                {fromRecent
                  ? `Propositions calculées à partir de tes ${recent.length} dernier${recent.length > 1 ? "s" : ""} titre${recent.length > 1 ? "s" : ""} noté${recent.length > 1 ? "s" : ""}, les plus récents d'abord, avec les mêmes poids (${weights}). `
                  : `Comment c'est calculé : ${weights}. `}
                Le total est converti en % (50 % = correspondance moyenne). Une croix sur une carte exclut le titre
                des propositions.{" "}
                <Link href={`/exclues?type=${kind}`} className="text-muted underline underline-offset-2 hover:text-accent">
                  Voir les titres exclus ({excludedIds.size})
                </Link>
                .
              </p>
            ) : (
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                {rated.length > 0
                  ? "Clique sur « Actualiser les préférences » pour lancer les suggestions."
                  : isFilm
                    ? "Note au moins un film avec 3 étoiles ou plus pour lancer les suggestions."
                    : "Note au moins une série avec 3 étoiles ou plus pour lancer les suggestions."}
              </p>
            )}
            {warning && (
              <p className="mt-3 max-w-xl rounded-card border border-line bg-inset px-3 py-2 text-[11px] leading-relaxed text-muted">
                {warning}
              </p>
            )}
          </div>
          {items.length > 0 && (
            <SuggestionExplorer
              items={items}
              rateable
              ratings={Object.fromEntries(rated.map((r) => [r.tmdbId, r.stars]))}
              needsSync={needsRefresh}
            />
          )}
        </section>
      </div>
      {items.length > 0 && <GuestNotice />}
    </main>
  );
}
