import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DirectorLink } from "@/components/director-link";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import { SpaceTabs } from "@/components/space-tabs";
import { StatsCountryMap } from "@/components/stats-country-map";
import { StatsRatingChart } from "@/components/stats-rating-chart";
import { loadProfile } from "@/lib/results";
import { countrySlug, genreSlug } from "@/lib/slug";
import { computeWatchedStats, type GenreStat, type TitleRef } from "@/lib/stats";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Mes statistiques" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function formatStars(average: number | null): string {
  if (average == null) return "—";
  return `${(average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
}

function formatPercent(share: number): string {
  return `${Math.round(share * 100).toLocaleString("fr-FR")} %`;
}

function Bar({
  label,
  count,
  max,
  average,
  href,
}: {
  label: ReactNode;
  count: number;
  max: number;
  average?: number | null;
  href?: string;
}) {
  const content = (
    <>
      <span className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 truncate text-fg">{label}</span>
        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
          {average !== undefined && (
            <span className="text-[11px] text-faint">{formatStars(average)}</span>
          )}
          <span className="font-semibold text-muted">{count.toLocaleString("fr-FR")}</span>
        </span>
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

function SummaryCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card-surface p-4">
      <p className="label text-faint">{label}</p>
      <p className="mt-1.5 font-display text-2xl tabular-nums leading-none sm:text-3xl">{value}</p>
      {hint && <p className="mt-1.5 text-[11px] text-faint">{hint}</p>}
    </div>
  );
}

function TasteRow({ item, href }: { item: GenreStat; href: string }) {
  return (
    <Link
      href={href}
      className="flex items-baseline justify-between gap-3 rounded-sm py-1 text-[13px] transition-colors duration-200 hover:text-accent"
    >
      <span className="min-w-0 truncate">{item.name}</span>
      <span className="shrink-0 tabular-nums text-faint">
        <span className="font-semibold text-fg">{formatStars(item.average)}</span> · {item.count.toLocaleString("fr-FR")}
      </span>
    </Link>
  );
}

function TitleLine({ title, refTitle, base }: { title: string; refTitle: TitleRef | null; base: string }) {
  if (!refTitle) return null;
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="label mr-2 text-faint">{title}</span>
        <Link
          href={`${base}/${refTitle.tmdbId}`}
          className="text-[13px] text-fg transition-colors duration-200 hover:text-accent"
        >
          {refTitle.title}
        </Link>
      </span>
      <span className="shrink-0 text-[11px] tabular-nums text-faint">{refTitle.year}</span>
    </div>
  );
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const base = isFilm ? "/films" : "/series";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  const stats = computeWatchedStats(profile.entries, kind);
  const vusHref = isFilm ? "/vus" : "/vus?type=tv";
  const noteHref = (stars: number) =>
    `${isFilm ? "/vus" : "/vus?type=tv"}${isFilm ? "?" : "&"}note=${stars}`;

  const maxGenre = Math.max(1, ...stats.genres.map((g) => g.count));
  const maxDirector = Math.max(1, ...stats.directors.map((d) => d.count));
  const maxCountry = Math.max(1, ...stats.countries.map((c) => c.count));
  const maxDecade = Math.max(1, ...stats.decades.map((d) => d.count));
  const maxYear = Math.max(1, ...stats.watchYears.map((y) => y.count));
  const maxMonth = Math.max(1, ...stats.watchMonths.map((m) => m.count));

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6 space-y-3">
        <SpaceNav kind={kind} active="vus" />
        <SpaceTabs kind={kind} active="stats" />
      </div>

      <header className="mt-2">
        <p className={`label ${isFilm ? "text-accent-2" : "text-accent"}`}>
          {isFilm ? "Espace films" : "Espace séries"}
        </p>
        <h1 className="mt-2 font-display text-[clamp(2rem,6vw,3rem)] uppercase leading-[0.95]">
          Mes statistiques
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          {stats.count.toLocaleString("fr-FR")} {noun}
          {stats.count > 1 ? "s" : ""} dans ton historique. Chiffres calculés à partir de tes titres vus.
        </p>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Chiffres clés">
        <SummaryCard label="Vus" value={stats.count.toLocaleString("fr-FR")} />
        <SummaryCard
          label="Notés"
          value={stats.rated.toLocaleString("fr-FR")}
          hint={stats.unrated > 0 ? `${stats.unrated.toLocaleString("fr-FR")} sans note` : undefined}
        />
        <SummaryCard label="Note moyenne" value={formatStars(stats.average)} />
        <SummaryCard label="Coups de cœur" value={stats.favorites.toLocaleString("fr-FR")} hint="5 étoiles" />
      </section>

      <section className="card-surface mt-4 p-4 sm:p-5" aria-labelledby="stats-portrait">
        <h2 id="stats-portrait" className="label text-faint">
          Portrait
        </h2>
        {stats.portrait.length > 0 ? (
          <div className="mt-3 space-y-2">
            {stats.portrait.map((sentence) => (
              <p key={sentence} className="text-[13px] leading-relaxed text-fg">
                {sentence}
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Ajoute des titres vus pour obtenir ton portrait.</p>
        )}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-tastes">
          <h2 id="stats-tastes" className="label text-faint">
            Tes goûts par genre
          </h2>
          {stats.genreTastes.loved.length > 0 ? (
            <div className="mt-3 space-y-3">
              <div>
                <p className="text-[11px] text-faint">Tu notes le plus haut</p>
                <div className="mt-1 space-y-0.5">
                  {stats.genreTastes.loved.map((g) => (
                    <TasteRow key={g.name} item={g} href={`${base}/genre/${genreSlug(g.name)}`} />
                  ))}
                </div>
              </div>
              {stats.genreTastes.disliked.length > 0 && (
                <div className="border-t border-line-soft pt-3">
                  <p className="text-[11px] text-faint">Tu notes le moins</p>
                  <div className="mt-1 space-y-0.5">
                    {stats.genreTastes.disliked.map((g) => (
                      <TasteRow key={g.name} item={g} href={`${base}/genre/${genreSlug(g.name)}`} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Note au moins 2 titres dans un genre pour comparer tes notes.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">
            Genres avec au moins 2 titres notés. Note moyenne et nombre de {noun}s vus.
          </p>
        </section>

        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-favorites">
          <h2 id="stats-favorites" className="label text-faint">
            {isFilm ? "Réalisateurs fétiches" : "Créateurs fétiches"}
          </h2>
          {stats.directorFavorites.length > 0 ? (
            <div className="mt-3 space-y-0.5">
              {stats.directorFavorites.map((d) => (
                <div key={d.name} className="flex items-baseline justify-between gap-3 py-1 text-[13px]">
                  <span className="min-w-0 truncate">
                    <DirectorLink name={d.name} />
                  </span>
                  <span className="shrink-0 tabular-nums text-faint">
                    <span className="font-semibold text-fg">{formatStars(d.average)}</span> · {d.count.toLocaleString("fr-FR")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              Aucun {isFilm ? "réalisateur" : "créateur"} vu plusieurs fois pour l&apos;instant.
            </p>
          )}
          <p className="mt-3 text-[11px] text-faint">
            Ceux que tu as vus au moins 2 fois, du plus vu au moins vu, avec ta note moyenne.
          </p>
        </section>

        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-rating-profile">
          <h2 id="stats-rating-profile" className="label text-faint">
            Profil de note
          </h2>
          {stats.ratingProfile.verdict ? (
            <>
              <p className="mt-3 font-display text-xl leading-none">
                {stats.ratingProfile.verdict === "genereux"
                  ? "Généreux"
                  : stats.ratingProfile.verdict === "severe"
                    ? "Sévère"
                    : "Équilibré"}
              </p>
              <dl className="mt-3 space-y-1 text-[13px]">
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <dt className="text-muted">Note la plus fréquente</dt>
                  <dd className="shrink-0 tabular-nums text-fg">
                    {stats.ratingProfile.modeStars != null
                      ? `${stats.ratingProfile.modeStars.toLocaleString("fr-FR")} ★ (${stats.ratingProfile.modeCount.toLocaleString("fr-FR")})`
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <dt className="text-muted">5 étoiles</dt>
                  <dd className="shrink-0 tabular-nums text-fg">{formatPercent(stats.ratingProfile.favoriteShare)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <dt className="text-muted">2 étoiles ou moins</dt>
                  <dd className="shrink-0 tabular-nums text-fg">{formatPercent(stats.ratingProfile.lowShare)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucune note pour l&apos;instant.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">
            Généreux dès 3,5 / 5 de moyenne, sévère sous 2,5 / 5.
          </p>
        </section>
      </div>

      <section className="card-surface mt-4 p-4 sm:p-5" aria-labelledby="stats-notes">
        <h2 id="stats-notes" className="label text-faint">
          Notes par étoile
        </h2>
        {stats.rated > 0 ? (
          <div className="mt-3">
            <StatsRatingChart ratings={stats.ratings} hrefFor={noteHref} />
            <p className="mt-2 text-[11px] text-faint">
              Clique sur une barre pour voir les {isFilm ? "films" : "séries"} notés à cette note.
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Aucune note pour l&apos;instant.</p>
        )}
      </section>

      {stats.countryCodes.length > 0 && (
        <section className="card-surface mt-4 p-4 sm:p-5" aria-labelledby="stats-map">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="stats-map" className="label text-faint">
              Carte des pays
            </h2>
            <span className="text-[11px] tabular-nums text-faint">
              {stats.countryCodes.length} pays
            </span>
          </div>
          <div className="mt-3">
            <StatsCountryMap codes={stats.countryCodes} />
          </div>
          <p className="mt-3 text-[11px] text-faint">
            Les pays en couleur sont ceux où tu as déjà vu au moins un {noun}.
          </p>
        </section>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-genres">
          <h2 id="stats-genres" className="label text-faint">
            Genres préférés
          </h2>
          {stats.genres.length > 0 ? (
            <div className="mt-3 space-y-2">
              {stats.genres.map((g: GenreStat) => (
                <Bar
                  key={g.name}
                  label={g.name}
                  count={g.count}
                  max={maxGenre}
                  average={g.average}
                  href={`${base}/genre/${genreSlug(g.name)}`}
                />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Pas encore assez de titres identifiés.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">Note moyenne de tes titres pour chaque genre.</p>
        </section>

        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-directors">
          <h2 id="stats-directors" className="label text-faint">
            {isFilm ? "Réalisateurs les plus vus" : "Créateurs les plus vus"}
          </h2>
          {stats.directors.length > 0 ? (
            <div className="mt-3 space-y-2">
              {stats.directors.map((d) => (
                <Bar
                  key={d.name}
                  label={<DirectorLink name={d.name} />}
                  count={d.count}
                  max={maxDirector}
                  average={d.average}
                />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Aucun nom enregistré pour ces titres.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">Top 10, avec ta note moyenne.</p>
        </section>

        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-countries">
          <h2 id="stats-countries" className="label text-faint">
            Pays d&apos;origine
          </h2>
          {stats.countries.length > 0 ? (
            <div className="mt-3 space-y-2">
              {stats.countries.map((c) => (
                <Bar
                  key={c.name}
                  label={
                    <span>
                      <span>{c.name}</span>
                      <span className="ml-2 text-[11px] text-faint">{formatPercent(c.share)}</span>
                    </span>
                  }
                  count={c.count}
                  max={maxCountry}
                  href={`${base}/pays/${countrySlug(c.name)}`}
                />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Pays inconnus pour ces titres.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">Part de tes {noun}s par pays.</p>
        </section>

        <section className="card-surface p-4 sm:p-5" aria-labelledby="stats-decades">
          <h2 id="stats-decades" className="label text-faint">
            Décennies
          </h2>
          {stats.decades.length > 0 ? (
            <div className="mt-3 space-y-2">
              {stats.decades.map((d) => (
                <Bar key={d.name} label={d.name} count={d.count} max={maxDecade} />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Années inconnues.</p>
          )}
          <p className="mt-3 text-[11px] text-faint">Année de sortie de tes {noun}s.</p>
        </section>
      </div>

      <section className="card-surface mt-4 p-4 sm:p-5" aria-labelledby="stats-watch">
        <h2 id="stats-watch" className="label text-faint">
          Année de visionnage
        </h2>
        {stats.dated > 0 ? (
          <>
            <div className="mt-4 space-y-2">
              {stats.watchYears.map((y) => (
                <Bar
                  key={y.year}
                  label={y.year.toLocaleString("fr-FR")}
                  count={y.count}
                  max={maxYear}
                  average={y.average}
                />
              ))}
            </div>
            <div className="mt-5 border-t border-line-soft pt-4">
              <p className="label text-faint">Par mois</p>
              <div className="rating-chart mt-3 flex items-end gap-1 sm:gap-2" role="img" aria-label="Titres vus par mois">
                {stats.watchMonths.map((m) => (
                  <div key={m.month} className="group flex min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-semibold tabular-nums leading-none text-muted">
                      {m.count > 0 ? m.count : ""}
                    </span>
                    <span className="flex h-14 w-full items-end justify-center sm:h-20">
                      <span
                        className={`relative w-full max-w-[18px] rounded-t-[4px] ${m.count > 0 ? "rating-bar" : "bg-raised"}`}
                        style={{ height: m.count > 0 ? `${Math.max(10, (m.count / maxMonth) * 100)}%` : "3px" }}
                      />
                    </span>
                    <span className="text-[9px] leading-none text-faint">{MONTHS[m.month - 1].replace(".", "")}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-3 text-[11px] text-faint">
              {stats.dated.toLocaleString("fr-FR")} titre{stats.dated > 1 ? "s" : ""} avec une date de visionnage.
              Les titres sans date ne sont pas comptés ici.
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Aucune date de visionnage dans ton import. Les titres ajoutés à la main ou sans date n&apos;en ont pas.
          </p>
        )}
      </section>

      {(stats.oldest || stats.newest) && (
        <section className="card-surface mt-4 p-4 sm:p-5" aria-labelledby="stats-extremes">
          <h2 id="stats-extremes" className="label text-faint">
            Aux extrémités
          </h2>
          <div className="mt-2 divide-y divide-line-soft">
            <TitleLine title="Le plus ancien" refTitle={stats.oldest} base={base} />
            <TitleLine title="Le plus récent" refTitle={stats.newest} base={base} />
          </div>
        </section>
      )}

      <p className="mt-5 text-xs text-muted">
        <Link href={vusHref} className="underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-accent">
          Retour à {isFilm ? "mes films" : "mes séries"}
        </Link>
      </p>
    </main>
  );
}
