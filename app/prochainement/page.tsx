import type { Metadata } from "next";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { UpcomingSeasons } from "@/components/upcoming-seasons";
import { loadProfile } from "@/lib/results";
import { loadUpcoming } from "@/lib/upcoming";

export const metadata: Metadata = { title: "Prochainement" };
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function UpcomingPage() {
  const profile = await loadProfile("tv");
  if (!profile) return <NoProfile kind="tv" />;
  const groups = await loadUpcoming(profile);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind="tv" active="vus" />
        <SpaceTabs kind="tv" active="prochainement" />
      </div>
      <div>
        <p className="label text-accent">Séries</p>
        <h1 className="mt-1.5 font-display text-[clamp(1.5rem,3vw,2rem)] uppercase leading-none">
          Prochainement
        </h1>
      </div>
      <UpcomingSeasons groups={groups} />
    </main>
  );
}
