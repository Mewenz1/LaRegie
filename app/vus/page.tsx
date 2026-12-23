import type { Metadata } from "next";
import Link from "next/link";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { WatchedList } from "@/components/watched-list";
import { profileOwnerName } from "@/lib/profile";
import { getViewer } from "@/lib/owner";
import { loadProfile } from "@/lib/results";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Vus" };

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

function parseKind(value: string | string[] | undefined): MediaKind {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "tv" || v === "series" ? "tv" : "film";
}

type Filter = "tous" | "non-notes";

function parseFilter(value: string | string[] | undefined): Filter {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "non-notes" ? "non-notes" : "tous";
}

type Order = "asc" | "desc";

/** Ordre par défaut : note et année du plus grand au plus petit, titre de A à Z. */
function defaultOrder(tri: Sort): Order {
  return tri === "titre" ? "asc" : "desc";
}

function parseOrder(value: string | string[] | undefined, tri: Sort): Order {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "asc" || v === "desc" ? v : defaultOrder(tri);
}

function pageHref(kind: MediaKind, tri: Sort, page: number, filtre: Filter = "tous", order: Order = defaultOrder(tri)) {
  const params = new URLSearchParams();
  if (kind === "tv") params.set("type", "tv");
  if (tri !== "note") params.set("tri", tri);
  if (filtre === "non-notes") params.set("filtre", "non-notes");
  if (order !== defaultOrder(tri)) params.set("ordre", order);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/vus?${query}` : "/vus";
}

function sortEntries(entries: EnrichedTitle[], tri: Sort, order: Order) {
  const copy = [...entries];
  const dir = order === "asc" ? 1 : -1;
  // Les titres sans note ou sans année restent en fin de liste dans les deux sens.
  const compareNumber = (a: number | null, b: number | null) => {
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    return (a - b) * dir;
  };
  if (tri === "annee") {
    return copy.sort(
      (a, b) => compareNumber(a.year, b.year) || a.title.localeCompare(b.title, "fr") * dir,
    );
  }
  if (tri === "titre") {
    return copy.sort((a, b) => a.title.localeCompare(b.title, "fr") * dir || compareNumber(a.year, b.year));
  }
  return copy.sort(
    (a, b) => compareNumber(a.rating, b.rating) || compareNumber(a.year, b.year) || a.title.localeCompare(b.title, "fr"),
  );
}

export default async function WatchedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const noun = kind === "film" ? "film" : "série";
  const base = kind === "film" ? "/films" : "/series";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;
  const viewer = await getViewer();
  const accountName = viewer?.kind === "account" ? viewer.displayName ?? null : null;

  const tri = parseSort(sp.tri);
  const order = parseOrder(sp.ordre, tri);
  const filtre = parseFilter(sp.filtre);
  const nonRated = profile.entries.filter((e) => e.rating == null);
  const sourceEntries = filtre === "non-notes" ? nonRated : profile.entries;
  const entries = sortEntries(sourceEntries, tri, order);
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const wanted = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isFinite(wanted) ? Math.min(Math.max(1, Math.trunc(wanted)), pageCount) : 1;
  const visible = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind={kind} />
        <SpaceTabs kind={kind} active="vus" />
      </div>

      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={base} className="transition-colors duration-200 hover:text-accent">
          ← Recommandations {kind === "film" ? "films" : "séries"}
        </Link>
      </nav>

      <header className="mt-6 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="label text-accent">Historique · {profileOwnerName(profile, kind, accountName)}</p>
          <h1 className="mt-3 break-words font-display text-[clamp(2.25rem,9vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            {kind === "film" ? "Mes films vus" : "Mes séries vues"}
          </h1>
          <p className="mt-4 text-[15px] text-muted">
            {filtre === "non-notes"
              ? `${entries.length.toLocaleString("fr-FR")} ${noun}${entries.length > 1 ? "s" : ""} sans note dans ton historique.`
              : `${entries.length.toLocaleString("fr-FR")} ${noun}${entries.length > 1 ? "s" : ""} dans ton historique.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <nav className="flex flex-wrap gap-1.5" aria-label={`Trier les ${kind === "film" ? "films" : "séries"} vus`}>
            {SORTS.map((s) => (
              <Link
                key={s.key}
                href={pageHref(kind, s.key, 1, filtre, order)}
                aria-current={tri === s.key ? "true" : undefined}
                className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${tri === s.key ? "chip chip-active" : "chip"}`}
              >
                {s.label}
              </Link>
            ))}
          </nav>
          <Link
            href={pageHref(kind, tri, 1, filtre, order === "asc" ? "desc" : "asc")}
            aria-label={`Ordre ${order === "asc" ? "croissant" : "décroissant"} : cliquer pour inverser`}
            className="chip px-3 py-1.5 text-[11px]"
          >
            {order === "asc" ? "↑ Croissant" : "↓ Décroissant"}
          </Link>
        </div>
      </header>

      <nav className="mt-6 flex flex-wrap gap-1.5" aria-label="Filtrer les titres vus">
        <Link
          href={pageHref(kind, tri, 1, "tous", order)}
          aria-current={filtre === "tous" ? "true" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${filtre === "tous" ? "chip chip-active" : "chip"}`}
        >
          Tous ({profile.entries.length.toLocaleString("fr-FR")})
        </Link>
        <Link
          href={pageHref(kind, tri, 1, "non-notes", order)}
          aria-current={filtre === "non-notes" ? "true" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${filtre === "non-notes" ? "chip chip-active" : "chip"}`}
        >
          Non noté{nonRated.length > 1 ? "s" : ""} ({nonRated.length.toLocaleString("fr-FR")})
        </Link>
      </nav>

      <div className="mt-8">
        {entries.length === 0 ? (
          <p className="text-sm text-muted">Aucun {noun} non noté pour l&apos;instant.</p>
        ) : (
          <WatchedList entries={visible} kind={kind} />
        )}
      </div>

      {pageCount > 1 && (
        <nav className="mt-10 flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
          <p className="text-xs tabular-nums text-faint">
            Page {page} sur {pageCount}
          </p>
          <div className="flex gap-1.5">
            {page > 1 && (
              <Link href={pageHref(kind, tri, page - 1, filtre, order)} className="chip px-3 py-1.5 text-[11px]">
                ← Précédent
              </Link>
            )}
            {page < pageCount && (
              <Link href={pageHref(kind, tri, page + 1, filtre, order)} className="chip px-3 py-1.5 text-[11px]">
                Suivant →
              </Link>
            )}
          </div>
        </nav>
      )}
    </main>
  );
}
