import type { Metadata } from "next";
import { ResultsPage } from "@/components/results-page";
import { SpaceStart } from "@/components/space-start";
import { getPrefs } from "@/lib/prefs";
import { parseExclude, parseSort } from "@/lib/results";

export const metadata: Metadata = { title: "Mes séries" };

export default async function SeriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const prefs = await getPrefs();
  const importer = (Array.isArray(sp.importer) ? sp.importer[0] : sp.importer) === "1";
  if (!prefs.tvProfileId || importer) {
    return <SpaceStart kind="tv" hasProfile={Boolean(prefs.tvProfileId)} />;
  }
  return <ResultsPage kind="tv" sort={parseSort(sp.tri)} exclude={parseExclude(sp.sans)} />;
}
