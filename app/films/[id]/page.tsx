import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoProfile } from "@/components/empty-state";
import { Poster } from "@/components/poster";
import { analyzeFilm, formatNote10 } from "@/lib/film-analysis";
import { loadProfile } from "@/lib/results";
import { getTitle, hasTmdbKey, titleImages, type TitleImages, type TmdbTitle } from "@/lib/tmdb";
import type { EnrichedTitle, ProfileView } from "@/lib/types";

type PageProps = { params: Promise<{ id: string }> };

const EMPTY_IMAGES: TitleImages = { backdrops: [], posters: [] };

type EntryLookup = { profile: ProfileView | null; entry: EnrichedTitle | null; tmdbId: number };

async function getEntry(id: string): Promise<EntryLookup> {
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return { profile: null, entry: null, tmdbId: 0 };
  const profile = await loadProfile("film");
  if (!profile) return { profile: null, entry: null, tmdbId };
  const entry = profile.entries.find((e) => e.tmdbId === tmdbId) ?? null;
  return { profile, entry, tmdbId };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { entry } = await getEntry((await params).id);
  return { title: entry ? `${entry.title}${entry.year ? ` (${entry.year})` : ""}` : "Fiche film" };
}

export default async function FilmPage({ params }: PageProps) {
  const { profile, entry, tmdbId } = await getEntry((await params).id);
  if (!profile) return <NoProfile kind="film" />;
  if (!entry) notFound();

  // Fiche et images TMDB : facultatives, la page se rabat sur l'import local.
  let detail: TmdbTitle | null = null;
  let images: TitleImages = EMPTY_IMAGES;
  if (hasTmdbKey()) {
    [detail, images] = await Promise.all([
      getTitle("film", tmdbId).catch(() => null),
      titleImages("film", tmdbId).catch(() => EMPTY_IMAGES),
    ]);
  }

  const analysis = analyzeFilm(entry, profile.entries, detail);
  const overview = detail?.overview ?? null;
  const hero = images.backdrops[0]?.replace("/w780", "/w1280") ?? null;
  const tmdbUrl = `https://www.themoviedb.org/movie/${tmdbId}`;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href="/vus" className="transition-colors duration-200 hover:text-accent">
          ← Mes films vus
        </Link>
      </nav>

      <header className="relative mt-6 overflow-hidden rounded-panel border border-line bg-panel">
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/30"
        />
        <div className="relative flex flex-col gap-6 p-5 sm:flex-row sm:items-end sm:p-7">
          <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-card border border-line sm:w-36">
            <Poster title={entry.title} poster={entry.poster} kindLabel="Film" year={entry.year} />
          </div>
          <div className="min-w-0">
            <p className="label text-accent">Film vu · {profile.displayName ?? `@${profile.username}`}</p>
            <h1 className="mt-2 font-display text-[clamp(2.25rem,6vw,3.75rem)] uppercase leading-[0.9] tracking-[-0.01em]">
              {entry.title}
            </h1>
            <p className="mt-3 text-sm text-muted">
              {[entry.year, entry.genres.join(" · "), entry.countryName].filter(Boolean).join(" — ") || "Informations incomplètes"}
            </p>
            {entry.director && (
              <p className="mt-1 text-sm text-muted">
                <span className="label mr-2 text-faint">Réalisation</span>
                {entry.director}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={`chip px-3 py-1 text-xs ${entry.rating != null ? "chip-active" : ""}`}>
                {entry.rating != null ? `Ta note ${formatNote10(entry.rating)}` : "Non noté"}
              </span>
              {detail && detail.voteCount > 0 && (
                <span className="chip px-3 py-1 text-xs">
                  TMDB {formatNote10(detail.voteAverage)} · {detail.voteCount.toLocaleString("fr-FR")} votes
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="resume">
            <h2 id="resume" className="label text-faint">
              Résumé
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
              {overview ?? "Aucun résumé disponible pour ce film."}
            </p>
            {!detail && hasTmdbKey() && (
              <p className="mt-2 text-[11px] text-faint">TMDB ne répond pas : le résumé et les images manquent.</p>
            )}
          </section>

          <section aria-labelledby="images">
            <h2 id="images" className="label text-faint">
              Images
            </h2>
            <p className="mt-1 text-[11px] text-faint">Photos du film et affiches, fournies par TMDB.</p>
            {images.backdrops.length > 0 ? (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {images.backdrops.map((src, i) => (
                  <li key={src} className="overflow-hidden rounded-card border border-line bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Photo ${i + 1} de ${entry.title}`}
                      loading="lazy"
                      className="aspect-video w-full object-cover"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">Aucune photo disponible.</p>
            )}
            {images.posters.length > 0 && (
              <div className="scroll-x mt-4" aria-label="Affiches">
                {images.posters.map((src, i) => (
                  <span key={src} className="w-24 shrink-0 overflow-hidden rounded-card border border-line bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Affiche ${i + 1} de ${entry.title}`} loading="lazy" className="aspect-[2/3] w-full object-cover" />
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card-surface p-5" aria-labelledby="analyse">
            <h2 id="analyse" className="label text-accent">
              Analyse
            </h2>
            <p className="mt-2 font-display text-2xl uppercase leading-none">{analysis.verdict}</p>
            <div className="mt-4 space-y-3">
              {analysis.paragraphs.map((text) => (
                <p key={text.slice(0, 24)} className="text-sm leading-relaxed text-muted">
                  {text}
                </p>
              ))}
            </div>
          </section>

          <section className="card-surface p-5" aria-labelledby="reperes">
            <h2 id="reperes" className="label text-faint">
              Repères
            </h2>
            <dl className="mt-3 divide-y divide-line-soft">
              {analysis.facts.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
                  <dt className="shrink-0 text-faint">{fact.label}</dt>
                  <dd className="text-right text-fg">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <a
            href={tmdbUrl}
            target="_blank"
            rel="noreferrer"
            className="chip w-full justify-center px-4 py-2 text-[13px]"
          >
            Voir sur TMDB ↗
          </a>
        </aside>
      </div>
    </main>
  );
}
