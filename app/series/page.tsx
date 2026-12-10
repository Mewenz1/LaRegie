import type { Metadata } from "next";
import { ResultsPage } from "@/components/results-page";
import { parseExclude, parseSort } from "@/lib/results";

export const metadata: Metadata = { title: "Mes séries" };

export default async function SeriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  return <ResultsPage kind="tv" sort={parseSort(sp.tri)} exclude={parseExclude(sp.sans)} />;
}
