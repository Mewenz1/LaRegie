import type { Metadata } from "next";
import { NoProfile } from "@/components/empty-state";
import { StatsReport } from "@/components/stats-report";
import { loadProfile } from "@/lib/results";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Mes statistiques" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function StatsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  return <StatsReport kind={kind} entries={profile.entries} allEntries={profile.entries} year={null} />;
}
