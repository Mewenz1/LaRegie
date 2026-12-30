import Link from "next/link";
import { NextEpisodeButton } from "./next-episode-button";
import { Poster } from "./poster";
import { UpcomingCarousel } from "./upcoming-carousel";
import { todayParis } from "@/lib/series-progress";
import type { UpcomingGroups, UpcomingItem } from "@/lib/upcoming";
import type { Provider } from "@/lib/types";

function formatAirDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** Numéro de jour d'une date « AAAA-MM-JJ », ou null si elle est invalide. */
function dayNumber(iso: string): number | null {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Date en clair : « Aujourd'hui », « Demain », « Dans 5 jours », avec la date exacte en dessous. */
function airDateLabel(iso: string, today: string): { main: string; sub: string | null } {
  if (!iso) return { main: "Date inconnue", sub: null };
  const a = dayNumber(iso);
  const b = dayNumber(today);
  if (a == null || b == null) return { main: formatAirDate(iso), sub: null };
  const days = a - b;
  if (days === 0) return { main: "Aujourd'hui", sub: formatAirDate(iso) };
  if (days === 1) return { main: "Demain", sub: formatAirDate(iso) };
  if (days > 1) return { main: `Dans ${days} jours`, sub: formatAirDate(iso) };
  return { main: formatAirDate(iso), sub: null };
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

function SeasonCard({ item, today }: { item: UpcomingItem; today: string }) {
  const { entry, label, airDate, providers, episode } = item;
  const when = airDateLabel(airDate, today);
  return (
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
            <span className="mt-0.5 block text-[11px] text-muted">{when.main}</span>
            {when.sub && <span className="block text-[10px] text-faint">{when.sub}</span>}
          </span>
        </Link>
        {episode && (
          <div className="px-2.5 pb-2.5">
            <NextEpisodeButton
              tmdbId={entry.tmdbId}
              season={episode.season}
              episode={episode.episode}
            />
          </div>
        )}
      </article>
  );
}

function Group({ id, title, items, today }: { id: string; title: string; items: UpcomingItem[]; today: string }) {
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
      <UpcomingCarousel label={`${title} : faire défiler les séries`}>
        <ul className="flex w-max gap-3 pb-1">
          {items.map((item) => (
            <li key={`${item.entry.tmdbId}-${item.label}`} className="w-32 shrink-0 sm:w-36 md:w-40">
              <SeasonCard item={item} today={today} />
            </li>
          ))}
        </ul>
      </UpcomingCarousel>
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
  const today = todayParis();
  return (
    <div>
      <Group id="prochainement-en-ce-moment" title="En ce moment" items={groups.enCeMoment} today={today} />
      <Group id="prochainement-bientot" title="Ça arrive bientôt" items={groups.bientot} today={today} />
      <Group id="prochainement-sans-date" title="Sans date" items={groups.sansDate} today={today} />
    </div>
  );
}
