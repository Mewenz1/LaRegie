import Link from "next/link";
import { cookies } from "next/headers";
import { GenreNotesForm } from "./genre-notes-form";
import { SearchForm } from "./search-form";
import { SpaceNav } from "./space-nav";
import { GENRES_COOKIE, parseSavedGenreNotes } from "@/lib/genre-prefs";
import { genreOptions } from "@/lib/genre-picks";
import { getPrefs } from "@/lib/prefs";
import type { MediaKind } from "@/lib/types";

/** Page d'entrée d'un espace : import d'un export, ou départ sans import. */
export async function SpaceStart({ kind, hasProfile }: { kind: MediaKind; hasProfile: boolean }) {
  const isFilm = kind === "film";
  const prefs = await getPrefs();
  const base = isFilm ? "/films" : "/series";
  const jar = await cookies();
  const savedGenres = parseSavedGenreNotes(jar.get(GENRES_COOKIE)?.value)[kind] ?? {};
  const genreChoices = await genreOptions(kind);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} active="reco" />
      </div>
      <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
        {isFilm ? "Espace films" : "Espace séries"}
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-[clamp(2.75rem,6vw,4.25rem)] uppercase leading-[0.9] tracking-[-0.015em]">
        {isFilm ? "Ton espace films." : "Ton espace séries."}
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
        {isFilm
          ? "Importe ton historique Letterboxd pour des recommandations de films personnalisées. Sans export, note des films avec des étoiles ou choisis des genres : le calcul fonctionne aussi."
          : "Importe ton historique Trakt ou TV Time pour des recommandations de séries personnalisées. Sans export, note des séries avec des étoiles ou choisis des genres : le calcul fonctionne aussi."}
      </p>
      {hasProfile && (
        <Link
          href={base}
          className="mt-5 inline-flex rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
        >
          Voir mes recommandations →
        </Link>
      )}

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <section aria-labelledby="importer-titre" className="min-w-0">
          <h2 id="importer-titre" className="mb-3 font-display text-[26px] uppercase leading-none">
            Importer un export
          </h2>
          <SearchForm
            only={kind}
            hasFilm={Boolean(prefs.filmProfileId)}
            hasTv={Boolean(prefs.tvProfileId)}
          />
        </section>

        <section aria-labelledby="sans-import-titre" className="card-surface flex flex-col p-5 sm:p-6">
          <p className="label text-accent">Sans import</p>
          <h2 id="sans-import-titre" className="mt-2 font-display text-[26px] uppercase leading-none">
            Partir avec les recommandations
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {isFilm
              ? "Pas d'export Letterboxd ? Note les films que tu as vus avec des étoiles, ou règle chaque genre de films sur 10 : tes recommandations de films se calculent comme avec un import."
              : "Pas d'export Trakt ou TV Time ? Note les séries que tu as vues avec des étoiles, ou règle chaque genre de séries sur 10 : tes recommandations de séries se calculent comme avec un import."}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href={`/notes?type=${kind}`}
              className="w-full rounded-full bg-accent px-4 py-2.5 text-center text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              {isFilm ? "Noter des films" : "Noter des séries"}
            </Link>
            <Link
              href={`/sans-compte?type=${kind}`}
              className="w-full rounded-full border border-line px-4 py-2.5 text-center text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
            >
              Choisir mes genres
            </Link>
            <Link
              href={`/exclues?type=${kind}`}
              className="mt-1 text-center text-xs text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
            >
              Voir mes titres exclus
            </Link>
            {hasProfile && (
              <Link
                href={base}
                className="mt-1 text-center text-xs text-accent underline underline-offset-2 hover:text-accent/80"
              >
                Voir mes recommandations →
              </Link>
            )}
          </div>
        </section>
      </div>

      {genreChoices.length > 0 && (
        <section aria-labelledby="genres-titre" className="mt-12">
          <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Sans import · genres sur 10</p>
          <h2
            id="genres-titre"
            className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
          >
            Choisir en fonction des genres sur 10
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Règle directement chaque genre {isFilm ? "de films" : "de séries"} sur 10 : 0 = tu ne veux pas, 5 =
            neutre, 10 = tu adores. Tu vois ensuite les {isFilm ? "films" : "séries"} proposés selon tes choix.
          </p>
          <GenreNotesForm
            key={kind}
            kind={kind}
            options={genreChoices}
            initial={savedGenres}
            collapsed={Object.keys(savedGenres).length > 0}
          />
        </section>
      )}
    </main>
  );
}
