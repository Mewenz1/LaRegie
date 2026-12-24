import type { Metadata } from "next";
import { cookies } from "next/headers";
import { GenreNotesForm } from "@/components/genre-notes-form";
import { GuestNotice } from "@/components/guest-notice";
import { RefreshNotesButton } from "@/components/refresh-notes-button";
import { GenreExplorer } from "@/components/genre-explorer";
import { SpaceNav } from "@/components/space-nav";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { GENRES_COOKIE, parseSavedGenreNotes } from "@/lib/genre-prefs";
import { genreOptions, loadGenrePicks, loadNotesContext, loadSavedGenreNotes, type GenreNote } from "@/lib/genre-picks";
import { getViewer } from "@/lib/owner";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Par genre" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

function parseKind(value: string | string[] | undefined): MediaKind {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "tv" || v === "series" ? "tv" : "film";
}

/** « g=drame:9,comedie:7 » → notes par genre. */
function parseGenreNotes(value: string | string[] | undefined): GenreNote[] {
  const raw = Array.isArray(value) ? value.join(",") : value ?? "";
  const out: GenreNote[] = [];
  for (const part of raw.split(",")) {
    const [slugRaw, noteRaw] = part.split(":");
    const slug = slugRaw?.trim().toLowerCase();
    if (!slug) continue;
    const note = Number(noteRaw);
    out.push({ slug, note: Number.isFinite(note) ? note : 5 });
  }
  return out;
}

/** Anciens liens : genre = aimé (9/10), sans = évité (1/10). */
function legacyNotes(sp: SP): GenreNote[] {
  const read = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value : value ? [value] : []).flatMap((v) => v.split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean);
  return [
    ...read(sp.genre).map((slug) => ({ slug, note: 9 })),
    ...read(sp.sans).map((slug) => ({ slug, note: 1 })),
  ];
}

export default async function SansComptePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const label = kind === "film" ? "Films" : "Séries";
  const noun = kind === "film" ? "film" : "série";

  const viewer = await getViewer();
  // Choix liés au compte : enregistrés dans sa ligne Prefs ; repli sur le cookie sinon.
  const jar = await cookies();
  const cookieSaved = parseSavedGenreNotes(jar.get(GENRES_COOKIE)?.value)[kind] ?? {};
  const accountSaved = viewer ? await loadSavedGenreNotes(kind, viewer.ownerId) : {};
  const saved = Object.keys(accountSaved).length > 0 ? accountSaved : cookieSaved;
  const savedNotes: GenreNote[] = Object.entries(saved).map(([slug, note]) => ({ slug, note }));

  const urlNotes =
    sp.g !== undefined
      ? parseGenreNotes(sp.g)
      : sp.genre !== undefined || sp.sans !== undefined
        ? legacyNotes(sp)
        : null;
  const genreNotes = urlNotes ?? savedNotes;
  const hasSelection = urlNotes !== null || savedNotes.length > 0;

  const initial: Record<string, number> = {};
  for (const { slug, note } of genreNotes) initial[slug] = Math.min(10, Math.max(0, Math.round(note)));

  const [options, notesCtx, excludedRows] = await Promise.all([
    genreOptions(kind),
    viewer ? loadNotesContext(kind, viewer.ownerId) : Promise.resolve(null),
    viewer ? loadExcluded(viewer.ownerId) : Promise.resolve([]),
  ]);
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));
  const ratedCount = notesCtx?.ratedCount ?? 0;
  // Premier paquet de 20 titres seulement : les suivants arrivent au défilement.
  const rawResult = hasSelection
    ? await loadGenrePicks(
        kind,
        genreNotes,
        {
          ratedIds: notesCtx?.ratedIds,
          excludedIds,
          affinities: notesCtx?.affinities,
          exclusions: notesCtx?.exclusions,
          cacheKey: notesCtx?.cacheKey,
        },
        { offset: 0, limit: 20 },
      )
    : { liked: [], avoided: [], items: [], total: 0 };
  const result = { ...rawResult, items: withoutExcluded(rawResult.items, excludedIds) };

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} active="genres" />
      </div>
      <h1 className="sr-only">Choisis tes genres.</h1>
      {options.length === 0 ? (
        <div className="card-surface mt-6 p-6">
          <p className="text-sm leading-relaxed text-muted">
            La liste des genres ne répond pas pour l&apos;instant. Réessaie dans un moment.
          </p>
        </div>
      ) : (
        <GenreNotesForm
          key={kind}
          kind={kind}
          options={options}
          initial={initial}
          collapsed={hasSelection}
        />
      )}

      {hasSelection && result.liked.length === 0 && options.length > 0 && (
        <p className="mt-6 text-sm text-accent-2">
          Monte au moins un genre au-dessus de 5 (Neutre) pour voir des propositions.
        </p>
      )}

      {result.liked.length > 0 && (
        <section className="mt-8 space-y-6">
          <div>
            <p className="label text-accent">{label}</p>
            <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
              {result.total} {noun}
              {result.total > 1 ? "s" : ""} à voir
            </h2>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-card border border-line bg-inset p-4">
              <div className="max-w-2xl">
                <p className="text-xs leading-relaxed text-muted">
                  {notesCtx?.needsRefresh ? (
                    <>
                      <span className="font-semibold text-fg">Tes notes ont changé.</span> Clique sur
                      « Actualiser les propositions » pour recalculer le classement et les propositions.
                    </>
                  ) : ratedCount > 0 ? (
                    <>
                      Classement ajusté selon tes {ratedCount} note{ratedCount > 1 ? "s" : ""} et tes genres choisis.
                    </>
                  ) : (
                    <>
                      Note un titre avec les étoiles : il quitte les propositions. Ensuite, « Actualiser les
                      propositions » recalcule le classement selon tes notes.
                    </>
                  )}
                </p>
              </div>
              <RefreshNotesButton kind={kind} dirty={notesCtx?.needsRefresh ?? false} />
            </div>
            {result.notice && (
              <p className="mt-3 max-w-xl rounded-card border border-line bg-inset px-3 py-2 text-xs leading-relaxed text-muted">
                {result.notice}
              </p>
            )}
          </div>
          <GenreExplorer
            key={`${kind}:${genreNotes.map((n) => `${n.slug}:${n.note}`).join(",")}`}
            kind={kind}
            genreNotes={genreNotes}
            items={result.items}
            total={result.total}
            ratings={notesCtx?.ratedStars ?? {}}
          />
        </section>
      )}
      {result.total > 0 && <GuestNotice />}
    </main>
  );
}
