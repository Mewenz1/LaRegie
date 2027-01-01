import type { Metadata } from "next";
import Link from "next/link";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { SortMenu } from "@/components/sort-menu";
import { WatchedList } from "@/components/watched-list";
import { WatchedStatsPreview } from "@/components/watched-stats-preview";
import { countryCodeFromName, countryCodeFromSlug, countryName } from "@/lib/countries";
import { loadProfile } from "@/lib/results";
import { loadSeriesProgress } from "@/lib/series-progress-data";
import { countrySlug, genreSlug } from "@/lib/slug";
import { computeWatchedStats, starsOfRating } from "@/lib/stats";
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

/** Note exacte en étoiles (0,5 à 5 par pas de 0,5), ou null pour toutes les notes. */
function parseNote(value: string | string[] | undefined): number | null {
  const v = Array.isArray(value) ? value[0] : value;
  const n = Number(v);
  if (!v || !Number.isFinite(n) || n < 0.5 || n > 5) return null;
  return Math.round(n * 2) / 2;
}

function parseGenre(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v && /^[a-z0-9-]+$/.test(v) ? v : null;
}

function pageHref(
  kind: MediaKind,
  tri: Sort,
  page: number,
  filtre: Filter = "tous",
  order: Order = defaultOrder(tri),
  note: number | null = null,
  genre: string | null = null,
  pays: string | null = null,
) {
  const params = new URLSearchParams();
  if (kind === "tv") params.set("type", "tv");
  if (tri !== "note") params.set("tri", tri);
  if (filtre === "non-notes") params.set("filtre", "non-notes");
  if (order !== defaultOrder(tri)) params.set("ordre", order);
  if (note != null) params.set("note", String(note));
  if (genre) params.set("genre", genre);
  if (pays) params.set("pays", pays);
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
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  const tri = parseSort(sp.tri);
  const order = parseOrder(sp.ordre, tri);
  const filtre = parseFilter(sp.filtre);
  const note = parseNote(sp.note);
  const genre = parseGenre(sp.genre);
  const genreName = genre
    ? profile.entries.flatMap((e) => e.genres).find((g) => genreSlug(g) === genre) ?? genre
    : null;
  const pays = parseGenre(sp.pays);
  const paysCode = pays ? countryCodeFromSlug(pays) : null;
  const paysName = pays ? (paysCode ? countryName(paysCode) : pays) : null;
  // Séries en cours de visionnage : retirées de « Vus » et affichées dans « En cours ».
  const { inProgressIds } = isFilm
    ? { inProgressIds: new Set<number>() }
    : await loadSeriesProgress(profile);
  const seenEntries = isFilm
    ? profile.entries
    : profile.entries.filter((e) => !inProgressIds.has(e.tmdbId));
  const genreEntries = genre
    ? seenEntries.filter((e) => e.genres.some((g) => genreSlug(g) === genre))
    : seenEntries;
  const scopeEntries = pays
    ? genreEntries.filter((e) => {
        const code = e.countryCode?.toUpperCase() ?? countryCodeFromName(e.countryName);
        return paysCode ? code === paysCode : countrySlug(e.countryName ?? "") === pays;
      })
    : genreEntries;
  const scopeNonRated = scopeEntries.filter((e) => e.rating == null);
  const sourceEntries = filtre === "non-notes" ? scopeNonRated : scopeEntries;
  const filteredEntries =
    note == null ? sourceEntries : sourceEntries.filter((e) => starsOfRating(e.rating) === note);
  const entries = sortEntries(filteredEntries, tri, order);
  const stats = computeWatchedStats(seenEntries);
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const wanted = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isFinite(wanted) ? Math.min(Math.max(1, Math.trunc(wanted)), pageCount) : 1;
  const visible = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const sortHrefs = Object.fromEntries(
    SORTS.map((o) => [o.key, pageHref(kind, o.key, 1, filtre, order, note, genre, pays)]),
  ) as Record<Sort, string>;
  const orderHrefs: Record<Order, string> = {
    desc: pageHref(kind, tri, 1, filtre, "desc", note, genre, pays),
    asc: pageHref(kind, tri, 1, filtre, "asc", note, genre, pays),
  };
  const clearNoteHref = pageHref(kind, tri, 1, filtre, order, null, genre, pays);
  const clearGenreHref = pageHref(kind, tri, 1, filtre, order, note, null, pays);
  const clearPaysHref = pageHref(kind, tri, 1, filtre, order, note, genre, null);
  const statsNoteHref = (stars: number) => pageHref(kind, tri, 1, "tous", order, stars, genre, pays);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind={kind} active="vus" />
        <SpaceTabs kind={kind} active="vus" />
      </div>

      <header className="mt-2 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="sr-only">{kind === "film" ? "Mes films vus" : "Mes séries vues"}</h1>
          <p className="text-[15px] text-muted">
            {filtre === "non-notes"
              ? `${entries.length.toLocaleString("fr-FR")} ${noun}${entries.length > 1 ? "s" : ""} sans note dans ton historique.`
              : `${entries.length.toLocaleString("fr-FR")} ${noun}${entries.length > 1 ? "s" : ""} dans ton historique.`}
            {note != null &&
              ` Note : ${note.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ★.`}
            {genreName && ` Genre : ${genreName}.`}
            {paysName && ` Pays : ${paysName}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SortMenu
            value={tri}
            options={SORTS}
            hrefs={sortHrefs}
            ariaLabel={`Trier les ${kind === "film" ? "films" : "séries"} vus`}
          />
          <SortMenu
            value={order}
            options={[
              { key: "desc", label: "Décroissant" },
              { key: "asc", label: "Croissant" },
            ]}
            hrefs={orderHrefs}
            label="Ordre"
            ariaLabel="Ordre du tri"
          />
        </div>
      </header>

      <WatchedStatsPreview
        stats={stats}
        kind={kind}
        hrefFor={statsNoteHref}
        selected={note}
        clearHref={clearNoteHref}
      />

      <nav className="mt-6 flex flex-wrap gap-1.5" aria-label="Filtrer les titres vus">
        <Link
          href={pageHref(kind, tri, 1, "tous", order, note, genre, pays)}
          aria-current={filtre === "tous" ? "true" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${filtre === "tous" ? "chip chip-active" : "chip"}`}
        >
          Tous ({scopeEntries.length.toLocaleString("fr-FR")})
        </Link>
        <Link
          href={pageHref(kind, tri, 1, "non-notes", order, note, genre, pays)}
          aria-current={filtre === "non-notes" ? "true" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${filtre === "non-notes" ? "chip chip-active" : "chip"}`}
        >
          Non noté{scopeNonRated.length > 1 ? "s" : ""} ({scopeNonRated.length.toLocaleString("fr-FR")})
        </Link>
        {genreName && (
          <Link
            href={clearGenreHref}
            className="chip chip-active px-3 py-1.5 text-[11px]"
            aria-label={`Retirer le filtre genre ${genreName}`}
          >
            Genre : {genreName} ✕
          </Link>
        )}
        {paysName && (
          <Link
            href={clearPaysHref}
            className="chip chip-active px-3 py-1.5 text-[11px]"
            aria-label={`Retirer le filtre pays ${paysName}`}
          >
            Pays : {paysName} ✕
          </Link>
        )}
      </nav>

      <div className="mt-8">
        {entries.length === 0 ? (
          <p className="text-sm text-muted">Aucun {noun} pour ce filtre.</p>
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
              <Link href={pageHref(kind, tri, page - 1, filtre, order, note, genre, pays)} className="chip px-3 py-1.5 text-[11px]">
                ← Précédent
              </Link>
            )}
            {page < pageCount && (
              <Link href={pageHref(kind, tri, page + 1, filtre, order, note, genre, pays)} className="chip px-3 py-1.5 text-[11px]">
                Suivant →
              </Link>
            )}
          </div>
        </nav>
      )}
    </main>
  );
}
