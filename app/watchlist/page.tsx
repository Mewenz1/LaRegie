import type { Metadata } from "next";
import Link from "next/link";
import { WatchlistBoard } from "@/components/watchlist-board";
import { getViewer } from "@/lib/owner";
import { loadWatchlist } from "@/lib/watchlist";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Watchlist" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function WatchlistPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" ? "tv" : "film";
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const base = isFilm ? "/films" : "/series";

  const viewer = await getViewer();
  const items = await loadWatchlist(viewer?.ownerId ?? null, kind);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={base} className="transition-colors duration-200 hover:text-accent">
          ← Recommandations {isFilm ? "films" : "séries"}
        </Link>
      </nav>
      <p className="label mt-6 text-accent">Watchlist · {isFilm ? "films" : "séries"}</p>
      <h1 className="mt-3 max-w-2xl break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Ma watchlist.
      </h1>
      <p className="mt-4 text-[15px] text-muted">
        {items.length.toLocaleString("fr-FR")} {noun}
        {items.length > 1 ? "s" : ""} à voir plus tard.
      </p>

      <nav className="mt-6 flex flex-wrap gap-1.5" aria-label="Choisir le type de la watchlist">
        <Link
          href="/watchlist"
          aria-current={isFilm ? "page" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${isFilm ? "chip chip-active" : "chip"}`}
        >
          Films
        </Link>
        <Link
          href="/watchlist?type=tv"
          aria-current={!isFilm ? "page" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${!isFilm ? "chip chip-active" : "chip"}`}
        >
          Séries
        </Link>
      </nav>

      <section className="mt-8" aria-label={`Watchlist ${isFilm ? "films" : "séries"}`}>
        <WatchlistBoard key={kind} kind={kind} items={items.map((i) => ({
          id: i.id,
          tmdbId: i.tmdbId,
          title: i.title,
          year: i.year,
          poster: i.poster,
        }))} />
      </section>
    </main>
  );
}
