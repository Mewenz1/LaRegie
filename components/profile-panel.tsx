import Link from "next/link";
import type { Stats } from "@/lib/recommend";
import { countrySlug, genreSlug } from "@/lib/slug";
import type { MediaKind, ProfileView } from "@/lib/types";

type Props = {
  profile: ProfileView;
  stats: Stats;
  kind: MediaKind;
  /** Sur téléphone, on garde la carte de synthèse et on cache les cartes secondaires. */
  compactExtras?: boolean;
  /** Conservé pour compatibilité : le pseudo est déjà affiché dans l'en-tête de la page. */
  accountName?: string | null;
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
  const maxRating = Math.max(1, ...stats.ratings.map((r) => r.count));
  const base = kind === "film" ? "/films" : "/series";
  const average =
    stats.average == null
      ? "—"
      : kind === "film"
        ? `${(stats.average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`
        : `${stats.average.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 10`;
  return (
    <aside className="space-y-4" aria-label="Profil de goûts">
      <div className="card-surface relative overflow-hidden p-5">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-accent via-accent-2 to-transparent"
        />
        <dl className="grid grid-cols-3 gap-2 text-center">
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
        <div className="mt-5 border-t border-line-soft pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="label text-faint">Notes par étoile</h2>
            <span className="text-[10px] text-faint">nombre de titres</span>
          </div>
          {stats.rated > 0 ? (
            <div
              className="mt-3 flex items-end gap-1.5"
              role="img"
              aria-label="Nombre de titres par note, de 0,5 à 5 étoiles"
            >
              {stats.ratings.map((r) => (
                <div
                  key={r.stars}
                  className="flex min-w-0 flex-1 flex-col items-center gap-1"
                  title={`${r.count} titre${r.count > 1 ? "s" : ""} à ${r.stars.toLocaleString("fr-FR")} étoile${r.stars > 1 ? "s" : ""}`}
                >
                  <span
                    className={`text-[9px] tabular-nums leading-none ${
                      r.count > 0 ? "text-muted" : "text-transparent"
                    }`}
                  >
                    {r.count}
                  </span>
                  <span className="flex h-16 w-full items-end">
                    <span
                      className={`w-full rounded-t-[3px] ${
                        r.count > 0 ? "bg-gradient-to-t from-star-deep to-star" : "bg-raised"
                      }`}
                      style={{ height: r.count > 0 ? `${Math.max(8, (r.count / maxRating) * 100)}%` : "2px" }}
                    />
                  </span>
                  <span className="text-[9px] tabular-nums leading-none text-faint">
                    {r.stars.toLocaleString("fr-FR")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucune note pour l&apos;instant.</p>
          )}
        </div>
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
