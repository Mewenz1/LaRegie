import Link from "next/link";
import { Poster } from "./poster";
import type { UpcomingGroups, UpcomingSeasonItem } from "@/lib/upcoming";

function formatAirDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

function SeasonCard({ item }: { item: UpcomingSeasonItem }) {
  const { entry, season, airDate } = item;
  return (
    <li>
      <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
        <Link href={`/series/${entry.tmdbId}`} className="block flex-1" aria-label={`Voir la fiche de ${entry.title}`}>
          <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
            <Poster
              title={entry.title}
              poster={entry.poster}
              kindLabel="Série"
              year={entry.year}
              tmdbId={entry.tmdbId}
              kind="tv"
            />
          </span>
          <span className="block px-3 pb-3 pt-3">
            <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
              {entry.title}
            </span>
            <span className="mt-2 block text-[11px] font-semibold tabular-nums text-fg/80">
              Saison {season}
            </span>
            <span className="mt-0.5 block text-[11px] text-muted">{formatAirDate(airDate)}</span>
          </span>
        </Link>
      </article>
    </li>
  );
}

function Group({ id, title, items }: { id: string; title: string; items: UpcomingSeasonItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={id} className="font-display text-[clamp(1.3rem,2.5vw,1.7rem)] uppercase leading-none">
          {title}
        </h2>
        <p className="text-xs tabular-nums text-faint">
          {items.length} série{items.length > 1 ? "s" : ""}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
        {items.map((item) => (
          <SeasonCard key={item.entry.tmdbId} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** Prochaines saisons, en trois parties : Vus, En cours, À l'arrêt. */
export function UpcomingSeasons({ groups }: { groups: UpcomingGroups }) {
  const total = groups.vus.length + groups.enCours.length + groups.arret.length;
  if (total === 0) {
    return (
      <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted">
        Aucune prochaine saison annoncée pour tes séries du moment.
      </p>
    );
  }
  return (
    <div>
      <Group id="prochainement-vus" title="Vus" items={groups.vus} />
      <Group id="prochainement-en-cours" title="En cours" items={groups.enCours} />
      <Group id="prochainement-arret" title="À l'arrêt" items={groups.arret} />
    </div>
  );
}
