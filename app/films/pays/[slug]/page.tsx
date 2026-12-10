import type { Metadata } from "next";
import { CollectionPage } from "@/components/collection-page";
import { parseExclude, parseSort } from "@/lib/results";

export const metadata: Metadata = { title: "Films par pays" };

export default async function FilmsCountryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return (
    <CollectionPage
      kind="film"
      type="pays"
      slug={slug}
      sort={parseSort(sp.tri)}
      exclude={parseExclude(sp.sans)}
    />
  );
}
