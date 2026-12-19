import type { Metadata } from "next";
import Link from "next/link";
import { ExcludedBoard } from "@/components/excluded-board";
import { RefreshNotesButton } from "@/components/refresh-notes-button";
import { loadExcluded } from "@/lib/excluded";
import { getViewer } from "@/lib/owner";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Titres exclus" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function ExcludedPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" ? "tv" : "film";
  const label = kind === "film" ? "Films" : "Séries";
  const noun = kind === "film" ? "film" : "série";

  const viewer = await getViewer();
  const all = await loadExcluded(viewer?.ownerId ?? null);
  const films = all.filter((i) => i.kind === "film");
  const series = all.filter((i) => i.kind === "tv");
  const current = kind === "film" ? films : series;

  return (
    <main className="mx-auto max-w-4xl px-5 pb-10 pt-12">
      <p className="label text-accent">Ma liste</p>
      <h1 className="mt-3 max-w-2xl font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Titres exclus.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        Les films et séries que tu as retirés des propositions avec la croix. Note-les avec des étoiles, ou enlève-les
        des exclus pour qu&apos;ils puissent réapparaître dans les propositions.
      </p>

      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Films ou séries">
        {([["film", "Films", films.length], ["tv", "Séries", series.length]] as const).map(([k, name, count]) => (
          <Link
            key={k}
            href={`/exclues?type=${k}`}
            aria-current={kind === k ? "page" : undefined}
            className={`${kind === k ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
          >
            {name} ({count})
          </Link>
        ))}
      </nav>

      <section className="mt-8 space-y-5" aria-label={`${label} exclus`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">{label}</p>
            <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.6rem)] uppercase leading-none">
              {current.length} {noun}
              {current.length > 1 ? "s" : ""} exclu{current.length > 1 ? "s" : ""}
            </h2>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <RefreshNotesButton kind={kind} />
            <Link
              href={kind === "film" ? "/films" : "/series"}
              className="text-[11px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
            >
              Retour aux propositions
            </Link>
          </div>
        </div>
        <ExcludedBoard
          key={kind}
          kind={kind}
          items={current.map((i) => ({
            id: i.id,
            tmdbId: i.tmdbId,
            title: i.title,
            year: i.year,
            poster: i.poster,
          }))}
        />
      </section>
    </main>
  );
}
