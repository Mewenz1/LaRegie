import type { Metadata } from "next";
import { ExcludedBoard } from "@/components/excluded-board";
import { SpaceNav } from "@/components/space-nav";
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
  const current = all.filter((i) => i.kind === kind);

  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-10">
      <div className="space-tabs mb-6">
        <SpaceNav kind={kind} active="exclus" />
      </div>
      <p className="label text-accent">Espace {kind === "film" ? "films" : "séries"}</p>
      <h1 className="mt-3 max-w-2xl break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Titres exclus.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        {kind === "film"
          ? "Les films que tu as retirés des propositions avec la croix. Ouvre leur fiche pour les noter avec des étoiles, ou enlève-les des exclus pour qu'ils puissent réapparaître dans les propositions."
          : "Les séries que tu as retirées des propositions avec la croix. Ouvre leur fiche pour les noter avec des étoiles, ou enlève-les des exclus pour qu'elles puissent réapparaître dans les propositions."}
      </p>

      <section className="mt-8 space-y-5" aria-label={`${label} exclus`}>
        <div>
          <p className="label text-accent">{label}</p>
          <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.6rem)] uppercase leading-none">
            {current.length} {noun}
            {current.length > 1 ? "s" : ""} exclu{current.length > 1 ? "s" : ""}
          </h2>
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
