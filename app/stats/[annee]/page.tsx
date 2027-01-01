import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoProfile } from "@/components/empty-state";
import { StatsReport } from "@/components/stats-report";
import { db } from "@/lib/db";
import { loadProfile } from "@/lib/results";
import { watchedInYear } from "@/lib/stats";
import type { MediaKind } from "@/lib/types";

type Params = Promise<{ annee: string }>;
type SP = Record<string, string | string[] | undefined>;

function parseYear(raw: string): number | null {
  if (!/^\d{4}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1900 && n <= 2100 ? n : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { annee } = await params;
  const year = parseYear(annee);
  return { title: year != null ? `Mes statistiques ${year}` : "Mes statistiques" };
}

export const dynamic = "force-dynamic";

export default async function StatsYearPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SP>;
}) {
  const { annee } = await params;
  const year = parseYear(annee);
  if (year == null) notFound();

  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  // Séries : une série compte pour l'année si elle a une date de visionnage
  // ou une saison terminée cette année-là.
  let entries = watchedInYear(profile.entries, year);
  if (kind === "tv") {
    const seasonRows = await db.seasonEntry
      .findMany({
        where: { profileId: profile.id, watchedAt: { startsWith: `${year}-` } },
        select: { tmdbId: true },
      })
      .catch(() => [] as { tmdbId: number }[]);
    const tvIds = new Set(seasonRows.map((r) => r.tmdbId));
    entries = profile.entries.filter(
      (e) =>
        tvIds.has(e.tmdbId) ||
        (typeof e.watchedAt === "string" && e.watchedAt.startsWith(`${year}-`)),
    );
  }

  return (
    <StatsReport
      kind={kind}
      entries={entries}
      allEntries={profile.entries}
      year={year}
    />
  );
}
