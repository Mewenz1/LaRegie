import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoProfile } from "@/components/empty-state";
import { ImageGallery } from "@/components/image-gallery";
import { Poster } from "@/components/poster";
import { TitleRating } from "@/components/title-rating";
import { analyzeTitle, formatNote10 } from "@/lib/film-analysis";
import { profileDisplayName } from "@/lib/profile";
import { loadProfile } from "@/lib/results";
import { getTitle, hasTmdbKey, titleImages, type TitleImages, type TmdbTitle } from "@/lib/tmdb";
import type { EnrichedTitle, MediaKind, ProfileView } from "@/lib/types";

const EMPTY_IMAGES: TitleImages = { backdrops: [], posters: [] };

type EntryLookup = { profile: ProfileView | null; entry: EnrichedTitle | null; tmdbId: number };

async function getEntry(kind: MediaKind, id: string): Promise<EntryLookup> {
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return { profile: null, entry: null, tmdbId: 0 };
  const profile = await loadProfile(kind);
  if (!profile) return { profile: null, entry: null, tmdbId };
  const entry = profile.entries.find((e) => e.tmdbId === tmdbId) ?? null;
  return { profile, entry, tmdbId };
}

export async function titleMetadata(kind: MediaKind, id: string): Promise<Metadata> {
  const { entry, tmdbId } = await getEntry(kind, id);
  if (entry) {
    return { title: `${entry.title}${entry.year ? ` (${entry.year})` : ""}` };
  }
  if (hasTmdbKey() && Number.isInteger(tmdbId) && tmdbId > 0) {
    const detail = await getTitle(kind, tmdbId).catch(() => null);
    if (detail) return { title: `${detail.title}${detail.year ? ` (${detail.year})` : ""}` };
  }
  return { title: kind === "film" ? "Fiche film" : "Fiche série" };
}

/** Fiche d'un film ou d'une série déjà vue, avec analyse et images TMDB. */
export async function TitleDetail({ kind, id }: { kind: MediaKind; id: string }) {
  const { profile, entry, tmdbId } = await getEntry(kind, id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) notFound();

  const isFilm = kind === "film";

  // Fiche et images TMDB : facultatives, la page se rabat sur l'import local.
  let detail: TmdbTitle | null = null;
  let images: TitleImages = EMPTY_IMAGES;
  if (hasTmdbKey()) {
    [detail, images] = await Promise.all([
      getTitle(kind, tmdbId).catch(() => null),
      titleImages(kind, tmdbId).catch(() => EMPTY_IMAGES),
    ]);
  }

  // Un titre pas encore vu (liste de recommandations du profil) reste consultable via TMDB.
  const view: EnrichedTitle | null =
    entry ??
    (detail
      ? {
          tmdbId,
          title: detail.title,
          year: detail.year,
          rating: null,
          poster: detail.poster,
          genres: detail.genres,
          countryCode: detail.countryCode,
          countryName: detail.countryName,
          director: detail.director,
        }
      : null);
  if (!view) {
    if (profile) notFound();
    return <NoProfile kind={kind} />;
  }

  const profileEntries = profile?.entries ?? [];
  const analysis = analyzeTitle(view, profileEntries, detail, kind);
  const headerLabel =
    entry && profile
      ? `${isFilm ? "Film vu" : "Série vue"} · ${profileDisplayName({ ...profile, kind })}`
      : isFilm
        ? "Fiche film"
        : "Fiche série";
  const overview = detail?.overview ?? null;
  const hero = images.backdrops[0]?.replace("/w780", "/w1280") ?? null;
  const tmdbUrl = isFilm ? `https://www.themoviedb.org/movie/${tmdbId}` : `https://www.themoviedb.org/tv/${tmdbId}`;
  const seriesGraphUrl = isFilm ? null : `https://seriesgraph.com/show/${tmdbId}`;
  const vusHref = `/vus?type=${kind}`;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={vusHref} className="transition-colors duration-200 hover:text-accent">
          ← {isFilm ? "Mes films vus" : "Mes séries vues"}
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
            <Poster title={view.title} poster={view.poster} kindLabel={isFilm ? "Film" : "Série"} year={view.year} />
          </div>
          <div className="min-w-0">
            <p className="label text-accent">{headerLabel}</p>
            <h1 className="mt-2 font-display text-[clamp(2.25rem,6vw,3.75rem)] uppercase leading-[0.9] tracking-[-0.01em]">
              {view.title}
            </h1>
            <p className="mt-3 text-sm text-muted">
              {[view.year, view.genres.join(" · "), view.countryName].filter(Boolean).join(" — ") || "Informations incomplètes"}
            </p>
            {view.director && (
              <p className="mt-1 text-sm text-muted">
                <span className="label mr-2 text-faint">{isFilm ? "Réalisation" : "Création"}</span>
                {view.director}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <TitleRating kind={kind} tmdbId={tmdbId} initialRating={view.rating} seen={Boolean(entry)} />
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
              {overview ?? `Aucun résumé disponible pour ${isFilm ? "ce film" : "cette série"}.`}
            </p>
            {!detail && hasTmdbKey() && (
              <p className="mt-2 text-[11px] text-faint">TMDB ne répond pas : le résumé et les images manquent.</p>
            )}
          </section>

          <section aria-labelledby="images">
            <h2 id="images" className="label text-faint">
              Images
            </h2>
            <p className="mt-1 text-[11px] text-faint">
              Photos {isFilm ? "du film" : "de la série"} et affiches, fournies par TMDB. Clique sur une image pour la
              voir en grand, ou sur le bouton pour la télécharger.
            </p>
            <ImageGallery title={view.title} backdrops={images.backdrops} posters={images.posters} />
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

          <div className="flex flex-wrap gap-2">
            <a
              href={tmdbUrl}
              target="_blank"
              rel="noreferrer"
              className="chip flex-1 justify-center px-4 py-2 text-[13px]"
            >
              Voir sur TMDB ↗
            </a>
            {seriesGraphUrl && (
              <a
                href={seriesGraphUrl}
                target="_blank"
                rel="noreferrer"
                className="chip flex-1 justify-center px-4 py-2 text-[13px]"
              >
                Series Graph ↗
              </a>
            )}
          </div>

        </aside>
      </div>
    </main>
  );
}
