import type { Metadata } from "next";
import { NoProfile } from "@/components/empty-state";
import { SeriesInProgress } from "@/components/series-in-progress";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { loadProfile } from "@/lib/results";
import { loadSeriesProgress } from "@/lib/series-progress-data";

export const metadata: Metadata = { title: "Séries en cours" };
export const dynamic = "force-dynamic";

export default async function WatchingPage() {
  const profile = await loadProfile("tv");
  if (!profile) return <NoProfile kind="tv" />;
  const { items } = await loadSeriesProgress(profile);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind="tv" active="vus" />
        <SpaceTabs kind="tv" active="encours" />
      </div>
      <h1 className="sr-only">Mes séries en cours de visionnage</h1>
      {items.length > 0 ? (
        <SeriesInProgress items={items} />
      ) : (
        <section className="card-surface mt-8 p-6" aria-labelledby="series-en-cours-vide">
          <p className="label text-accent">Séries</p>
          <h2
            id="series-en-cours-vide"
            className="mt-1.5 font-display text-[clamp(1.5rem,3vw,2rem)] uppercase leading-none"
          >
            En cours de visionnage
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Aucune série en cours pour l&apos;instant. Ouvre la fiche d&apos;une série et réponds « Non » à « Vus en
            entier ? » pour noter les saisons que tu as vues.
          </p>
        </section>
      )}
    </main>
  );
}
