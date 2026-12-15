import type { Metadata } from "next";
import Link from "next/link";
import { SuggestionExplorer } from "@/components/suggestion-explorer";
import { genreOptions, loadGenrePicks, loadNotesContext } from "@/lib/genre-picks";
import { getViewer } from "@/lib/owner";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Sans compte" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

function parseKind(value: string | string[] | undefined): MediaKind {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "tv" || v === "series" ? "tv" : "film";
}

function parseSlugs(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(raw.flatMap((v) => v.split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean))].slice(0, 5);
}

export default async function SansComptePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const requested = parseSlugs(sp.genre);
  const excludedRequested = parseSlugs(sp.sans);
  const options = await genreOptions(kind);
  const viewer = await getViewer();
  const notesCtx = viewer ? await loadNotesContext(kind, viewer.ownerId) : null;
  const ratedCount = notesCtx?.ratedIds.size ?? 0;
  const result =
    requested.length > 0
      ? await loadGenrePicks(kind, requested, excludedRequested, {
          ratedIds: notesCtx?.ratedIds,
          affinities: notesCtx?.affinities,
        })
      : { selected: [], excluded: [], items: [] };
  const label = kind === "film" ? "Films" : "Séries";
  const noun = kind === "film" ? "film" : "série";

  return (
    <main className="mx-auto max-w-6xl px-5 pb-10 pt-12">
      <p className="label text-accent">Sans compte</p>
      <h1 className="mt-3 max-w-2xl font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Choisis tes genres.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        Pas besoin de compte : choisis films ou séries, coche quelques genres, et on propose des titres bien notés,
        avec leur disponibilité en France. Tu peux exclure un genre, et noter les titres proposés avec des étoiles :
        la liste s&apos;actualise selon tes notes.
      </p>

      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Films ou séries">
        {(["film", "tv"] as const).map((k) => (
          <Link
            key={k}
            href={`/sans-compte?type=${k}`}
            aria-current={kind === k ? "page" : undefined}
            className={`${kind === k ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
          >
            {k === "film" ? "Films" : "Séries"}
          </Link>
        ))}
      </nav>

      {options.length === 0 ? (
        <div className="card-surface mt-6 p-6">
          <p className="text-sm leading-relaxed text-muted">
            La liste des genres ne répond pas pour l&apos;instant. Réessaie dans un moment.
          </p>
        </div>
      ) : (
        <form method="get" action="/sans-compte" className="card-surface mt-6 p-6">
          <input type="hidden" name="type" value={kind} />
          <h2 className="label text-faint">Genres {kind === "film" ? "films" : "séries"}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {options.map((g) => (
              <label
                key={g.slug}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[13px] text-fg transition-colors duration-200 hover:border-accent"
              >
                <input
                  type="checkbox"
                  name="genre"
                  value={g.slug}
                  defaultChecked={requested.includes(g.slug)}
                  className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                />
                {g.name}
              </label>
            ))}
          </div>

          <fieldset className="mt-6 border-t border-line-soft pt-5">
            <legend className="label text-faint">Genres à exclure (facultatif)</legend>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Les titres qui portent un de ces genres ne seront pas proposés.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {options.map((g) => (
                <label
                  key={`sans-${g.slug}`}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[13px] text-muted transition-colors duration-200 hover:border-accent-2 hover:text-fg"
                >
                  <input
                    type="checkbox"
                    name="sans"
                    value={g.slug}
                    defaultChecked={excludedRequested.includes(g.slug)}
                    className="h-3.5 w-3.5 accent-[var(--color-accent-2)]"
                  />
                  {g.name}
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            className="mt-5 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Voir les {label.toLowerCase()} par genre
          </button>
        </form>
      )}

      {(requested.length > 0 || excludedRequested.length > 0) && result.selected.length === 0 && options.length > 0 && (
        <p className="mt-6 text-sm text-accent-2">Coche au moins un genre à voir (différent des genres exclus).</p>
      )}

      {result.selected.length > 0 && (
        <section className="mt-10 space-y-6">
          <div>
            <p className="label text-accent">
              {label} · {result.selected.map((g) => g.name).join(", ")}
              {result.excluded.length > 0 && (
                <span className="text-faint"> · sans {result.excluded.map((g) => g.name).join(", ")}</span>
              )}
            </p>
            <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
              {result.items.length} {noun}
              {result.items.length > 1 ? "s" : ""} à voir
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-faint">
              Classés selon les genres choisis et la note TMDB. Les titres sans affiche ou sans synopsis sont écartés.
            </p>
            {ratedCount > 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Classement ajusté selon tes {ratedCount} note{ratedCount > 1 ? "s" : ""}. Les titres notés sont
                retirés des propositions.{" "}
                <Link href={`/notes?type=${kind}`} className="underline underline-offset-2 hover:text-accent">
                  Voir mes notes
                </Link>
              </p>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Note un titre avec les étoiles : il quitte les propositions et la liste se reclasse selon tes goûts.
              </p>
            )}
            {result.notice && (
              <p className="mt-3 max-w-xl rounded-card border border-line bg-inset px-3 py-2 text-xs leading-relaxed text-muted">
                {result.notice}
              </p>
            )}
          </div>
          <SuggestionExplorer
            items={result.items}
            rateable
            ratings={notesCtx?.ratedStars ?? {}}
          />
        </section>
      )}
    </main>
  );
}
