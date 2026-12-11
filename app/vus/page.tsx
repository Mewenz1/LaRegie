import type { Metadata } from "next";
import Link from "next/link";
import { NoProfile } from "@/components/empty-state";
import { WatchedList } from "@/components/watched-list";
import { formatNote10 } from "@/lib/film-analysis";
import { loadProfile } from "@/lib/results";
import type { EnrichedTitle } from "@/lib/types";

export const metadata: Metadata = { title: "Mes films vus" };

type Sort = "note" | "annee" | "titre";

const SORTS: { key: Sort; label: string }[] = [
  { key: "note", label: "Ma note" },
  { key: "annee", label: "Année" },
  { key: "titre", label: "Titre" },
];

const PAGE_SIZE = 120;

function parseSort(value: string | string[] | undefined): Sort {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "annee" || v === "titre" ? v : "note";
}

function pageHref(tri: Sort, page: number) {
  const params = new URLSearchParams();
  if (tri !== "note") params.set("tri", tri);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/vus?${query}` : "/vus";
}

function sortEntries(entries: EnrichedTitle[], tri: Sort) {
  const copy = [...entries];
  if (tri === "annee") return copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, "fr"));
  if (tri === "titre") return copy.sort((a, b) => a.title.localeCompare(b.title, "fr"));
  return copy.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.year ?? 0) - (a.year ?? 0));
}

export default async function WatchedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const profile = await loadProfile("film");
  if (!profile) return <NoProfile kind="film" />;

  const tri = parseSort(sp.tri);
  const entries = sortEntries(profile.entries, tri);
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const wanted = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isFinite(wanted) ? Math.min(Math.max(1, Math.trunc(wanted)), pageCount) : 1;
  const visible = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const rated = profile.entries.filter((e) => e.rating != null);
  const average = rated.length ? rated.reduce((sum, e) => sum + (e.rating ?? 0), 0) / rated.length : null;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-12">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href="/films" className="transition-colors duration-200 hover:text-accent">
          ← Recommandations
        </Link>
      </nav>

      <header className="mt-6 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="label text-accent">Historique · {profile.displayName ?? `@${profile.username}`}</p>
          <h1 className="mt-3 font-display text-[clamp(2.75rem,6.5vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            Mes films vus
          </h1>
          <p className="mt-4 text-[15px] text-muted">
            {entries.length.toLocaleString("fr-FR")} film{entries.length > 1 ? "s" : ""} dans ton historique
            {rated.length > 0 && average != null ? ` — ${rated.length.toLocaleString("fr-FR")} notés, moyenne ${formatNote10(average)}` : ""}.
          </p>
          <p className="mt-1 text-[11px] text-faint">Clique sur une affiche pour ouvrir la fiche du film.</p>
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label="Trier les films vus">
          {SORTS.map((s) => (
            <Link
              key={s.key}
              href={pageHref(s.key, 1)}
              aria-current={tri === s.key ? "true" : undefined}
              className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${tri === s.key ? "chip chip-active" : "chip"}`}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="mt-8">
        <WatchedList entries={visible} />
      </div>

      {pageCount > 1 && (
        <nav className="mt-10 flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
          <p className="text-xs tabular-nums text-faint">
            Page {page} sur {pageCount}
          </p>
          <div className="flex gap-1.5">
            {page > 1 && (
              <Link href={pageHref(tri, page - 1)} className="chip px-3 py-1.5 text-[11px]">
                ← Précédent
              </Link>
            )}
            {page < pageCount && (
              <Link href={pageHref(tri, page + 1)} className="chip px-3 py-1.5 text-[11px]">
                Suivant →
              </Link>
            )}
          </div>
        </nav>
      )}
    </main>
  );
}
