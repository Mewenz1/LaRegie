import type { Metadata } from "next";
import Link from "next/link";
import { NoProfile } from "@/components/empty-state";
import { SeriesInProgress } from "@/components/series-in-progress";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { loadProfile } from "@/lib/results";
import { loadSeriesProgress } from "@/lib/series-progress-data";

export const metadata: Metadata = { title: "Séries à l'arrêt" };
export const dynamic = "force-dynamic";

export default async function StoppedPage() {
  const profile = await loadProfile("tv");
  if (!profile) return <NoProfile kind="tv" />;
  const { stopped } = await loadSeriesProgress(profile);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind="tv" active="vus" />
        <SpaceTabs kind="tv" active="arret" />
      </div>
      <h1 className="sr-only">Mes séries à l&apos;arrêt</h1>
      {stopped.length > 0 ? (
        <SeriesInProgress items={stopped} variant="stopped" />
      ) : (
        <section className="card-surface mt-8 p-6" aria-labelledby="series-arret-vide">
          <p className="label text-accent">Séries</p>
          <h2
            id="series-arret-vide"
            className="mt-1.5 font-display text-[clamp(1.5rem,3vw,2rem)] uppercase leading-none"
          >
            À l&apos;arrêt
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Aucune série à l&apos;arrêt pour l&apos;instant. Depuis la page{" "}
            <Link href="/en-cours?type=tv" className="text-accent underline-offset-2 hover:underline">
              En cours
            </Link>
            , clique sur « Mettre à l&apos;arrêt » pour une série que tu ne veux plus regarder.
          </p>
        </section>
      )}
    </main>
  );
}
