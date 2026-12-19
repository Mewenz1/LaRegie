import Link from "next/link";
import { profileDisplayName } from "@/lib/profile";
import type { Stats } from "@/lib/recommend";
import { countrySlug, genreSlug } from "@/lib/slug";
import type { MediaKind, ProfileView } from "@/lib/types";

type Props = {
  profile: ProfileView;
  stats: Stats;
  kind: MediaKind;
  /** Sur téléphone, on garde la carte de synthèse et on cache les cartes secondaires. */
  compactExtras?: boolean;
};

function Bar({ label, count, max, href }: { label: string; count: number; max: number; href?: string }) {
  const content = (
    <>
      <span className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-fg">{label}</span>
        <span className="tabular-nums font-semibold text-muted">{count}</span>
      </span>
      <span className="mt-2 block h-[3px] w-full rounded-full bg-raised">
        <span
          className="block h-full rounded-full bg-accent"
          style={{ width: `${Math.max(6, (count / max) * 100)}%` }}
        />
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className="group block rounded-sm py-1 transition-colors duration-200 hover:text-accent">
        {content}
      </Link>
    );
  }
  return <div className="py-1">{content}</div>;
}

export function ProfilePanel({ profile, stats, kind, compactExtras }: Props) {
  const maxGenre = Math.max(1, ...stats.genres.map((g) => g.count));
  const maxDecade = Math.max(1, ...stats.decades.map((d) => d.count));
  const base = kind === "film" ? "/films" : "/series";
  const average =
    stats.average == null
      ? "—"
      : kind === "film"
        ? `${(stats.average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`
        : `${stats.average.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 10`;
  const sourceLabel =
    profile.source === "letterboxd"
      ? "Letterboxd"
      : profile.source === "tvtime"
        ? "Import TV Time"
        : profile.source === "trakt"
          ? "Import Trakt"
          : profile.source === "letterboxd-csv"
            ? "Import Letterboxd"
            : profile.source === "notes"
              ? "Mes notes"
              : "Démo";
  // Un import n'a pas de compte : on montre la date du fichier, pas son identifiant.
  const isImport =
    profile.source === "letterboxd-csv" || profile.source === "tvtime" || profile.source === "trakt";
  const importedOn = new Date(profile.fetchedAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const isNotes = profile.source === "notes";
  const subtitle = isImport
    ? `Importé le ${importedOn}`
    : isNotes
      ? "Tes notes sur le site"
      : `@${profile.username} · ${sourceLabel}`;
  const title = profileDisplayName({ ...profile, kind });
  // Import : la source donne une lettre lisible (« L », « T ») au lieu du « I » de « Import ».
  const initial = isImport
    ? (profile.source === "letterboxd-csv" ? "L" : "T")
    : (profile.displayName ?? profile.username).slice(0, 1).toUpperCase();

  return (
    <aside className="space-y-4" aria-label="Profil de goûts">
      <div className="card-surface p-5">
        <div className="flex items-center gap-4">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatarUrl}
              alt={`Avatar de ${profile.displayName ?? profile.username}`}
              width={52}
              height={52}
              className="h-13 w-13 shrink-0 rounded-full object-cover ring-1 ring-line"
            />
          ) : isNotes ? (
            <span
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-accent via-accent-2 to-accent p-[1.5px] shadow-[0_0_24px_rgba(76,125,255,0.25)]"
              aria-hidden="true"
            >
              <span className="grid h-full w-full place-items-center rounded-[14px] bg-night">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="url(#notes-star)" strokeWidth="1.8" strokeLinejoin="round">
                  <defs>
                    <linearGradient id="notes-star" x1="4" y1="4" x2="20" y2="20">
                      <stop stopColor="var(--color-accent)" />
                      <stop offset="1" stopColor="var(--color-accent-2)" />
                    </linearGradient>
                  </defs>
                  <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z" />
                </svg>
              </span>
            </span>
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-raised font-display text-xl text-accent">
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-xl uppercase leading-tight">{title}</p>
            <p className="mt-0.5 truncate text-xs text-faint">{subtitle}</p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line-soft pt-4 text-center">
          <div>
            <dt className="label text-faint">Vus</dt>
            <dd className="mt-1 font-display text-2xl tabular-nums leading-none">
              {profile.totalCount ?? stats.count}
            </dd>
          </div>
          <div>
            <dt className="label text-faint">Moyenne</dt>
            <dd className="mt-1 font-display text-2xl tabular-nums leading-none">{average}</dd>
          </div>
          <div>
            <dt className="label text-faint">Coups de cœur</dt>
            <dd className="mt-1 font-display text-2xl tabular-nums leading-none">{stats.favorites}</dd>
          </div>
        </dl>
      </div>

      <div className={`card-surface p-5 ${compactExtras ? "hidden lg:block" : ""}`}>
        <h2 className="label text-faint">Genres dominants</h2>
        {stats.genres.length ? (
          <div className="mt-3 space-y-2.5">
            {stats.genres.slice(0, 5).map((g) => (
              <Bar key={g.name} label={g.name} count={g.count} max={maxGenre} href={`${base}/genre/${genreSlug(g.name)}`} />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Pas encore assez de titres identifiés.</p>
        )}
      </div>

      <div className={`card-surface p-5 ${compactExtras ? "hidden lg:block" : ""}`}>
        <h2 className="label text-faint">Pays</h2>
        {stats.countries.length ? (
          <ul className="mt-3 divide-y divide-line-soft">
            {stats.countries.slice(0, 6).map((c) => (
              <li key={c.name}>
                <Link
                  href={`${base}/pays/${countrySlug(c.name)}`}
                  className="flex items-center justify-between gap-3 py-2 text-[13px] text-fg transition-colors duration-200 hover:text-accent"
                >
                  <span>{c.name}</span>
                  <span className="tabular-nums font-semibold text-muted">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">Pays inconnus pour ces titres.</p>
        )}
      </div>

      <div className={`card-surface p-5 ${compactExtras ? "hidden lg:block" : ""}`}>
        <h2 className="label text-faint">Décennies</h2>
        <div className="mt-3 space-y-2.5">
          {stats.decades.length ? (
            stats.decades.map((d) => <Bar key={d.name} label={d.name} count={d.count} max={maxDecade} />)
          ) : (
            <p className="text-sm text-muted">Années inconnues.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
