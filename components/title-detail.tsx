import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { NoProfile } from "@/components/empty-state";
import { ImageGallery } from "@/components/image-gallery";
import { Poster } from "@/components/poster";
import { PosterPicker } from "@/components/poster-picker";
import { SeasonRatings } from "@/components/season-ratings";
import { SpaceNav } from "@/components/space-nav";
import { TitleMatch } from "@/components/title-match";
import { DirectorLink } from "@/components/director-link";
import { TitleCast } from "@/components/title-cast";
import { TitleRating } from "@/components/title-rating";
import { SeriesDetailRating } from "@/components/series-detail-rating";
import { FavoriteButton } from "@/components/favorite-button";
import { CinemaPanel } from "@/components/cinema-button";
import { WatchlistButton } from "@/components/watchlist-button";
import { isInWatchlist } from "@/lib/watchlist";
import { todayIso } from "@/lib/agenda";
import { buildSeasonRatings } from "@/lib/seasons";
import { excludedIdsFor } from "@/lib/excluded";
import { analyzeTitle, formatNote10, formatRuntime, formatSeriesLength } from "@/lib/film-analysis";
import { getCachedScores } from "@/lib/score-cache";
import { getViewer } from "@/lib/owner";
import { frWatchLink, parseFrProviders, providerLabelForType } from "@/lib/providers";
import { db } from "@/lib/db";
import { loadProfile } from "@/lib/results";
import {
  filmPhysicalRelease,
  getTitle,
  hasTmdbKey,
  similarFilms,
  titleImages,
  watchProvidersFr,
  type SimilarTitle,
  type TitleImages,
  type TmdbTitle,
} from "@/lib/tmdb";
import type { EnrichedTitle, MediaKind, ProfileView, Provider } from "@/lib/types";

const EMPTY_IMAGES: TitleImages = { backdrops: [], posters: [] };

function formatPhysicalDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** « Prochain épisode » : S3 E4 · 12 janvier 2027. Null si la date est vide ou déjà passée. */
function nextEpisodeFact(detail: TmdbTitle): { label: string; value: string } | null {
  const next = detail.nextEpisode;
  if (!next) return null;
  if (next.airDate < todayIso()) return null;
  const date = formatPhysicalDate(next.airDate);
  const code = [
    next.season != null ? `S${next.season}` : null,
    next.episode != null ? `E${next.episode}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  return { label: "Prochain épisode", value: code ? `${code} · ${date}` : date };
}

function providerInitials(name: string) {
  const cleaned = name.replace(/[^A-Za-z0-9+ ]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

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
  const viewer = await getViewer();
  const inWatchlist = await isInWatchlist(viewer?.ownerId ?? null, kind, tmdbId);

  // Fiche et images TMDB : facultatives, la page se rabat sur l'import local.
  let detail: TmdbTitle | null = null;
  let images: TitleImages = EMPTY_IMAGES;
  let providers: Provider[] = [];
  let watchLink: string | null = null;
  let providersError = false;
  let physicalDate: string | null = null;
  let similar: SimilarTitle[] = [];
  /** Notes et dates de fin déjà enregistrées par saison (séries). */
  const seasonRows =
    !isFilm && profile
      ? await db.seasonEntry
          .findMany({
            where: { profileId: profile.id, tmdbId },
            select: { season: true, rating: true, watchedAt: true },
          })
          .catch(() => [])
      : [];
  if (hasTmdbKey()) {
    // Films similaires : on retire les films déjà vus et les films exclus.
    const seenIds = new Set((profile?.entries ?? []).map((e) => e.tmdbId));
    const excludedIds = isFilm && viewer ? await excludedIdsFor(viewer.ownerId, "film") : new Set<number>();
    const excludeFromSimilar = new Set<number>([...seenIds, ...excludedIds]);
    const [detailRes, imagesRes, rawProviders, physicalRes, similarRes] = await Promise.all([
      getTitle(kind, tmdbId).catch(() => null),
      titleImages(kind, tmdbId).catch(() => EMPTY_IMAGES),
      watchProvidersFr(kind, tmdbId).catch(() => null),
      isFilm ? filmPhysicalRelease(tmdbId).catch(() => null) : Promise.resolve(null),
      isFilm
        ? similarFilms(tmdbId, excludeFromSimilar).catch(() => [] as SimilarTitle[])
        : Promise.resolve([] as SimilarTitle[]),
    ]);
    detail = detailRes;
    images = imagesRes;
    providers = parseFrProviders(rawProviders);
    watchLink = frWatchLink(rawProviders);
    providersError = rawProviders == null;
    physicalDate = physicalRes;
    similar = similarRes;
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
  // Titre déjà vu : le % de recommandation est masqué.
  const alreadySeen = Boolean(entry);
  // % de recommandation lu dans le cache du profil : aucun appel Letterboxd bloquant.
  // S'il manque, le client le demande à /api/match après l'affichage de la page.
  const cachedMatch =
    profile && detail && !alreadySeen
      ? (await getCachedScores(kind, profile.id, profileEntries, [tmdbId]).catch(() => new Map())).get(tmdbId) ?? null
      : null;
  const lengthLabel = detail
    ? isFilm
      ? detail.runtime
        ? formatRuntime(detail.runtime)
        : null
      : formatSeriesLength(detail.seasons, detail.episodes) || null
    : null;
  const lengthFacts = detail
    ? isFilm
      ? detail.runtime
        ? [{ label: "Durée", value: formatRuntime(detail.runtime) }]
        : []
      : [
          ...(detail.seasons ? [{ label: "Saisons", value: detail.seasons.toLocaleString("fr-FR") }] : []),
          ...(detail.episodes ? [{ label: "Épisodes", value: detail.episodes.toLocaleString("fr-FR") }] : []),
        ]
    : [];
  // Liste des saisons : numéros TMDB + saisons déjà enregistrées (si TMDB ne répond pas).
  const seasonRatings = isFilm ? [] : buildSeasonRatings(detail?.seasonList ?? [], seasonRows, todayIso());
  const nextEpisode = detail && !isFilm ? nextEpisodeFact(detail) : null;
  const facts = [
    ...analysis.facts.slice(0, 1),
    ...lengthFacts,
    ...(nextEpisode ? [nextEpisode] : []),
    ...analysis.facts.slice(1),
    ...(physicalDate ? [{ label: "Sortie physique", value: formatPhysicalDate(physicalDate) }] : []),
  ];
  const overview = detail?.overview ?? null;
  const hero = images.backdrops[0]?.replace("/w780", "/w1280") ?? null;
  const tmdbUrl = isFilm ? `https://www.themoviedb.org/movie/${tmdbId}` : `https://www.themoviedb.org/tv/${tmdbId}`;
  const seriesGraphUrl = isFilm ? null : `https://seriesgraph.com/show/${tmdbId}`;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-5 sm:pt-10">
      <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6 sm:block">
        <nav aria-label="Fil d'Ariane" className="order-1 text-xs text-faint sm:order-2 sm:mb-6">
          <BackButton fallbackHref={isFilm ? "/films" : "/series"} />
        </nav>
        <div className="order-2 sm:order-1">
          <SpaceNav kind={kind} />
        </div>
      </div>

      <header className="relative mt-4 overflow-hidden rounded-panel border border-line bg-panel sm:mt-0">
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/30"
        />
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-4 p-4 sm:items-end sm:gap-x-6 sm:gap-y-0 sm:p-7">
          <div className="relative aspect-[2/3] w-24 shrink-0 sm:w-36">
            <div className="h-full w-full overflow-hidden rounded-card border border-line">
              <Poster
                title={view.title}
                poster={view.poster}
                kindLabel={isFilm ? "Film" : "Série"}
                year={view.year}
                tmdbId={tmdbId}
                kind={kind}
              />
            </div>
            {hasTmdbKey() && (
              <PosterPicker
                kind={kind}
                tmdbId={tmdbId}
                title={view.title}
                poster={view.poster}
                posters={images.posters}
              />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="max-sm:break-words font-display text-[clamp(1.6rem,7.5vw,3.75rem)] uppercase leading-[0.92] tracking-[-0.01em] sm:text-[clamp(2.25rem,6vw,3.75rem)]">
              {view.title}
            </h1>
            <p className="mt-2 text-[13px] leading-snug sm:mt-3 sm:text-sm">
              <span className="font-medium text-fg/85">
                {[view.year, lengthLabel].filter(Boolean).join(" · ") || "Informations incomplètes"}
              </span>
              {(view.genres.length > 0 || view.countryName) && (
                <span className="mt-0.5 block text-muted">
                  {[view.genres.join(" · "), view.countryName].filter(Boolean).join(" · ")}
                </span>
              )}
            </p>
            {view.director && (
              <p className="mt-1 text-[13px] text-muted sm:text-sm">
                <span className="label mr-2 text-faint">{isFilm ? "Réalisation" : "Création"}</span>
                <DirectorLink
                  name={view.director}
                  id={detail?.creators.find((c) => c.name === view.director)?.id ?? null}
                  className="text-fg"
                />
              </p>
            )}
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-2 sm:mt-4">
              {isFilm ? (
                <TitleRating
                  kind={kind}
                  tmdbId={tmdbId}
                  initialRating={view.rating}
                  initialWatchedAt={entry?.watchedAt ?? null}
                  initialRewatchCount={entry?.rewatchCount ?? 0}
                  seen={Boolean(entry)}
                />
              ) : (
                <SeriesDetailRating
                  key={tmdbId}
                  tmdbId={tmdbId}
                  initialRating={view.rating}
                  initialWatchedAt={entry?.watchedAt ?? null}
                  initialRewatchCount={entry?.rewatchCount ?? 0}
                  seen={Boolean(entry)}
                />
              )}
              <FavoriteButton
                kind={kind}
                tmdbId={tmdbId}
                initialFavorite={Boolean(entry?.favorite)}
                seen={Boolean(entry)}
              />
              <WatchlistButton
                kind={kind}
                tmdbId={tmdbId}
                title={view.title}
                year={view.year}
                poster={view.poster}
                initial={inWatchlist}
              />
              {detail && detail.voteCount > 0 && (
                <span className="chip px-3 py-1 text-xs">
                  TMDB {formatNote10(detail.voteAverage)} · {detail.voteCount.toLocaleString("fr-FR")} votes
                </span>
              )}
          </div>
        </div>
      </header>

      {/* Mobile : résumé, casting et plateformes, puis reco / analyse / repères, puis images.
          Ordinateur : colonne de gauche (infos puis images) et colonne de droite (reco / analyse / repères). */}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-start-1">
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

          {detail && detail.cast.length > 0 && (
            <section aria-labelledby="casting">
              <h2 id="casting" className="label text-faint">
                Casting
              </h2>
              <TitleCast cast={detail.cast} />
            </section>
          )}

          {!isFilm && seasonRatings.length > 0 && (
            <SeasonRatings tmdbId={tmdbId} title={view.title} seasons={seasonRatings} />
          )}

          <section aria-labelledby="ou-regarder">
            <h2 id="ou-regarder" className="label text-faint">
              Où regarder en France
            </h2>
            {providers.length ? (
              <>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {providers.map((p) => (
                    <li
                      key={`${p.code}-${p.type}`}
                      className="flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs text-fg"
                    >
                      <span className="provider-dot" aria-hidden="true">
                        {p.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.logo} alt="" loading="lazy" />
                        ) : (
                          <span>{providerInitials(p.name)}</span>
                        )}
                      </span>
                      {p.name}
                      <span className="text-faint">{providerLabelForType(p.type)}</span>
                    </li>
                  ))}
                </ul>
                {watchLink && (
                  <a
                    href={watchLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-[11px] text-faint underline hover:text-accent"
                  >
                    Voir toutes les offres sur TMDB ↗
                  </a>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">
                {!hasTmdbKey()
                  ? "Information indisponible sans la clé TMDB."
                  : providersError
                    ? "Information indisponible pour le moment."
                    : "Aucune plateforme en France pour le moment."}
              </p>
            )}
          </section>

        </div>

        <aside className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {alreadySeen && entry ? (
            <section className="card-surface p-5" aria-label="Déjà vu">
              <p className="label text-accent">Déjà vu</p>
              <p className="mt-1 font-display text-2xl uppercase leading-none">
                {entry.rating != null ? `Ta note : ${formatNote10(entry.rating)}` : "Vu, non noté"}
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                Le pourcentage de recommandation est masqué pour les titres déjà vus.
              </p>
            </section>
          ) : profile && detail ? (
            <section className="card-surface p-5" aria-label="Recommandation pour toi">
              <TitleMatch kind={kind} tmdbId={tmdbId} initial={cachedMatch} />
            </section>
          ) : null}

          {isFilm && (
            <CinemaPanel
              kind="film"
              tmdbId={tmdbId}
              initialCinema={Boolean(entry?.cinema)}
              initialNote={entry?.cinemaNote ?? null}
            />
          )}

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
              {facts.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
                  <dt className="shrink-0 text-faint">{fact.label}</dt>
                  <dd className="min-w-0 max-sm:break-words text-right text-fg">
                    {(fact.label === "Réalisation" || fact.label === "Création") && fact.value !== "—" ? (
                      <DirectorLink
                        name={fact.value}
                        id={detail?.creators.find((c) => c.name === fact.value)?.id ?? null}
                      />
                    ) : (
                      fact.value
                    )}
                  </dd>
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

        <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-start-2">
          <section aria-labelledby="images">
            <h2 id="images" className="label text-faint">
              Images
            </h2>
            <p className="mt-1 text-[11px] text-faint">
              Photos {isFilm ? "du film" : "de la série"} et affiches, fournies par TMDB.
            </p>
            <ImageGallery title={view.title} backdrops={images.backdrops} posters={images.posters} />
          </section>

          {isFilm && similar.length > 0 && (
            <section aria-labelledby="similaires">
              <h2 id="similaires" className="label text-faint">
                Films similaires
              </h2>
              <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                {similar.map((film) => (
                  <li key={film.tmdbId}>
                    <Link
                      href={`/films/${film.tmdbId}`}
                      aria-label={`Voir la fiche de ${film.title}`}
                      className="group block overflow-hidden rounded-card border border-line bg-panel transition-colors duration-200 hover:border-accent"
                    >
                      <span className="block aspect-[2/3] overflow-hidden bg-raised">
                        <Poster title={film.title} poster={film.poster} kindLabel="Film" year={film.year} tmdbId={film.tmdbId} kind="film" />
                      </span>
                      <span className="block px-2 pb-2 pt-1.5">
                        <span className="block truncate font-display text-[12px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                          {film.title}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-faint">{film.year ?? "—"}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
