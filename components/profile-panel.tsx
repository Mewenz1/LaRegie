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

function Bar({
  label,
  count,
  max,
  href,
  tone = "accent",
}: {
  label: string;
  count: number;
  max: number;
  href?: string;
  /** Couleur de la barre : accent de l'espace, ou seconde couleur (bleu foncé pour les films). */
  tone?: "accent" | "accent2";
}) {
  const content = (
    <>
      <span className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-fg">{label}</span>
        <span className="tabular-nums font-semibold text-muted">{count}</span>
      </span>
      <span className="mt-2 block h-[3px] w-full rounded-full bg-raised">
        <span
          className={`block h-full rounded-full ${tone === "accent2" ? "bg-accent-2" : "bg-accent"}`}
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
      <div className="card-surface relative overflow-hidden p-4 sm:p-5">
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r to-transparent ${
            kind === "film" ? "from-accent-2 via-accent" : "from-accent via-accent-2"
          }`}
        />
        <h2 className="label mb-3 text-faint">{kind === "film" ? "Profil films" : "Profil séries"}</h2>
        <dl className="grid grid-cols-3 gap-1 text-center sm:gap-2">
          <div>
            <dt className="label text-[10px] text-faint sm:text-[11px]">Vus</dt>
            <dd className="mt-0.5 font-display text-xl tabular-nums leading-none sm:mt-1 sm:text-2xl">
              {profile.totalCount ?? stats.count}
            </dd>
          </div>
          <div>
            <dt className="label text-[10px] text-faint sm:text-[11px]">Moyenne</dt>
            <dd className="mt-0.5 font-display text-xl tabular-nums leading-none sm:mt-1 sm:text-2xl">{average}</dd>
          </div>
          <div>
            <dt className="label text-[10px] text-faint sm:text-[11px]">Coups de cœur</dt>
            <dd className="mt-0.5 font-display text-xl tabular-nums leading-none sm:mt-1 sm:text-2xl">{stats.favorites}</dd>
          </div>
        </dl>
        <div className="mt-3 border-t border-line-soft pt-3 sm:mt-5 sm:pt-4">
          <h2 className="label text-faint">Notes par étoile</h2>
          {stats.rated > 0 ? (
            <div
              className="rating-chart mt-4 flex items-end gap-1.5 sm:mt-6"
              role="img"
              aria-label="Nombre de titres par note, de 0,5 à 5 étoiles"
            >
              {stats.ratings.map((r) => (
                <div
                  key={r.stars}
                  className="group relative flex min-w-0 flex-1 flex-col items-center gap-1.5"
                  title={`${r.count} titre${r.count > 1 ? "s" : ""} à ${r.stars.toLocaleString("fr-FR")} étoile${r.stars > 1 ? "s" : ""}`}
                >
                  <span className="flex h-14 w-full items-end justify-center sm:h-20">
                    <span
                      className={`relative w-full max-w-[18px] rounded-t-[4px] ${
                        r.count > 0 ? "rating-bar" : "bg-raised"
                      }`}
                      style={{ height: r.count > 0 ? `${Math.max(10, (r.count / maxRating) * 100)}%` : "3px" }}
                    >
                      <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-panel-solid px-2 py-0.5 text-[10px] font-semibold tabular-nums text-fg opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                        {r.count}
                      </span>
                    </span>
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
              <Bar
                key={g.name}
                label={g.name}
                count={g.count}
                max={maxGenre}
                href={`${base}/genre/${genreSlug(g.name)}`}
                tone={kind === "film" ? "accent2" : "accent"}
              />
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
            stats.decades.map((d) => (
              <Bar
                key={d.name}
                label={d.name}
                count={d.count}
                max={maxDecade}
                tone={kind === "film" ? "accent2" : "accent"}
              />
            ))
          ) : (
            <p className="text-sm text-muted">Années inconnues.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
