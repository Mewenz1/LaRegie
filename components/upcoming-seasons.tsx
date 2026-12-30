import Link from "next/link";
import { Poster } from "./poster";
import type { UpcomingGroups, UpcomingItem } from "@/lib/upcoming";
import type { Provider } from "@/lib/types";

function formatAirDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

function providerInitials(name: string) {
  const cleaned = name.replace(/[^A-Za-z0-9+ ]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

function ProviderDots({ providers }: { providers: Provider[] }) {
  if (!providers.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {providers.slice(0, 4).map((p) => (
        <span key={`${p.code}-${p.type}`} className="provider-dot" title={p.name}>
          {p.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logo} alt={p.name} loading="lazy" />
          ) : (
            <span aria-hidden="true">{providerInitials(p.name)}</span>
          )}
          <span className="sr-only">{p.name}</span>
        </span>
      ))}
      {providers.length > 4 && (
        <span className="provider-dot">
          <span aria-hidden="true">+{providers.length - 4}</span>
        </span>
      )}
    </span>
  );
}

function SeasonCard({ item }: { item: UpcomingItem }) {
  const { entry, label, airDate, providers } = item;
  return (
    <li>
      <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
        <Link href={`/series/${entry.tmdbId}`} className="flex h-full flex-col" aria-label={`Voir la fiche de ${entry.title}`}>
          <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
            <Poster
              title={entry.title}
              poster={entry.poster}
              kindLabel="Série"
              year={entry.year}
              tmdbId={entry.tmdbId}
              kind="tv"
            />
            {providers.length > 0 && (
              <span className="absolute inset-x-2 bottom-2 flex items-center">
                <ProviderDots providers={providers} />
              </span>
            )}
          </span>
          <span className="block px-2.5 pb-2.5 pt-2.5">
            <span className="block truncate font-display text-[14px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
              {entry.title}
            </span>
            <span className="mt-1.5 block text-[11px] font-semibold tabular-nums text-fg/80">{label}</span>
            <span className="mt-0.5 block text-[11px] text-muted">
              {airDate ? formatAirDate(airDate) : "Date inconnue"}
            </span>
          </span>
        </Link>
      </article>
    </li>
  );
}

function Group({ id, title, items }: { id: string; title: string; items: UpcomingItem[] }) {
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
          <SeasonCard key={`${item.entry.tmdbId}-${item.label}`} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** Prochaines sorties : prochains épisodes, prochaines saisons datées et saisons sans date. */
export function UpcomingSeasons({ groups }: { groups: UpcomingGroups }) {
  const total = groups.enCeMoment.length + groups.bientot.length + groups.sansDate.length;
  if (total === 0) {
    return (
      <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted">
        Aucun épisode ni aucune saison annoncés pour tes séries du moment.
      </p>
    );
  }
  return (
    <div>
      <Group id="prochainement-en-ce-moment" title="En ce moment" items={groups.enCeMoment} />
      <Group id="prochainement-bientot" title="Ça arrive bientôt" items={groups.bientot} />
      <Group id="prochainement-sans-date" title="Sans date" items={groups.sansDate} />
    </div>
  );
}
