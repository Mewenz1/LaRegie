import type { Metadata } from "next";
import Link from "next/link";
import { NotesBoard, type RatedItem } from "@/components/notes-board";
import { RefreshNotesButton } from "@/components/refresh-notes-button";
import { SuggestionExplorer } from "@/components/suggestion-explorer";
import { findNotesProfile } from "@/lib/analyze";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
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
import type { MediaKind, SuggestionView } from "@/lib/types";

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
  const notes = ownerId ? await findNotesProfile(kind, ownerId) : null;
  const excludedRows = ownerId ? await loadExcluded(ownerId) : [];
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));

  let items: SuggestionView[] = [];
  let rated: RatedItem[] = [];
  let withDirector = false;
  let warning: string | null = null;
  let needsRefresh = false;
  if (notes) {
    const effective: PrefsView = {
      ...prefs,
      filmProfileId: kind === "film" ? notes.id : prefs.filmProfileId,
      tvProfileId: kind === "tv" ? notes.id : prefs.tvProfileId,
    };
    const [profile, suggestions] = await Promise.all([
      loadProfile(kind, effective),
      loadSuggestions(kind, effective),
    ]);
    const entries = profile?.entries ?? [];
    rated = entries.map((e) => ({
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      poster: e.poster,
      stars: Math.round((e.rating ?? 0) / 2),
    }));
    items = withoutExcluded(sortSuggestions(applyPlatformFilter(suggestions.items, prefs), "score"), excludedIds);
    withDirector = kind === "film" && entries.filter((e) => e.director).length >= 5;
    warning = profile?.lastError ?? null;
    needsRefresh = Boolean(notes.prefsDirty && entries.length > 0);
  }
  const withSeriesGraph = kind === "tv" && hasSeriesGraphKey();
  const weights = weightsDescription(kind, withDirector, withSeriesGraph);
  const isAccount = viewer?.kind === "account";

  return (
    <main className="mx-auto max-w-6xl px-5 pb-10 pt-12">
      <p className="label text-accent">Sans compte · éphémère</p>
      <h1 className="mt-3 max-w-2xl font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Note ce que tu as vu.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        Donne de 1 à 5 étoiles aux films ou aux séries que tu as vus. Quand tu as fini, clique sur « Actualiser les
        préférences » : les propositions se recalculent comme pour un import, avec les mêmes pourcentages.
      </p>

      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Films ou séries">
        {(["film", "tv"] as const).map((k) => (
          <Link
            key={k}
            href={`/notes?type=${k}`}
            aria-current={kind === k ? "page" : undefined}
            className={`${kind === k ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
          >
            {k === "film" ? "Films" : "Séries"}
          </Link>
        ))}
      </nav>

      {isAccount ? (
        <div className="card-surface mt-6 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs leading-relaxed text-muted">
            Connecté avec <span className="text-fg">{viewer?.email}</span>. Tes notes sont gardées sur ton compte.
          </p>
          <Link
            href="/profil"
            className="rounded-full border border-line px-4 py-2 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            Mon profil
          </Link>
        </div>
      ) : (
        <div className="card-surface mt-6 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="max-w-xl text-xs leading-relaxed text-muted">
            <span className="font-semibold text-fg">Tes notes sont éphémères :</span> elles restent dans ce
            navigateur (30 jours). Crée un compte pour les garder.
          </p>
          <Link
            href="/compte"
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Créer un compte
          </Link>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <NotesBoard kind={kind} rated={rated} />

        <section className="min-w-0 space-y-6" aria-label="Propositions">
          <div>
            <p className="label text-accent">Propositions {label.toLowerCase()}</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
                {items.length > 0 ? `${items.length} ${kind === "film" ? "film" : "série"}${items.length > 1 ? "s" : ""} pour toi` : "Tes propositions arrivent"}
              </h2>
              {rated.length > 0 && <RefreshNotesButton kind={kind} dirty={needsRefresh} />}
            </div>
            {needsRefresh && (
              <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted">
                Tes notes ont changé : clique sur « Actualiser les préférences » pour recalculer les propositions.
              </p>
            )}
            {items.length > 0 ? (
              <p className="mt-3 text-[11px] leading-relaxed text-faint">
                Comment c&apos;est calculé : {weights}. Le total est converti en % (50 % = correspondance moyenne). Une
                croix sur une carte exclut le titre des propositions.{" "}
                <Link href={`/exclues?type=${kind}`} className="text-muted underline underline-offset-2 hover:text-accent">
                  Voir les titres exclus ({excludedIds.size})
                </Link>
                .
              </p>
            ) : (
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                {rated.length > 0
                  ? "Clique sur « Actualiser les préférences » pour lancer les suggestions."
                  : "Note au moins un titre avec 3 étoiles ou plus pour lancer les suggestions."}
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
            />
          )}
        </section>
      </div>
    </main>
  );
}
