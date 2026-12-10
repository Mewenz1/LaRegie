import type { Metadata } from "next";
import { CollectionPage } from "@/components/collection-page";
import { parseExclude, parseSort } from "@/lib/results";

export const metadata: Metadata = { title: "Séries par pays" };

export default async function SeriesCountryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return (
    <CollectionPage
      kind="tv"
      type="pays"
      slug={slug}
      sort={parseSort(sp.tri)}
      exclude={parseExclude(sp.sans)}
    />
  );
}
