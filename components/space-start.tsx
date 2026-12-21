import Link from "next/link";
import { cookies } from "next/headers";
import { GenreNotesForm } from "./genre-notes-form";
import { SearchForm } from "./search-form";
import { SpaceNav } from "./space-nav";
import { GENRES_COOKIE, parseSavedGenreNotes } from "@/lib/genre-prefs";
import { genreOptions, loadSavedGenreNotes } from "@/lib/genre-picks";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import type { MediaKind } from "@/lib/types";

/** Page d'entrée d'un espace : genres sur 10 d'abord, puis import d'un export ou notes. */
export async function SpaceStart({ kind, hasProfile }: { kind: MediaKind; hasProfile: boolean }) {
  const isFilm = kind === "film";
  const prefs = await getPrefs();
  const base = isFilm ? "/films" : "/series";
  const jar = await cookies();
  const cookieGenres = parseSavedGenreNotes(jar.get(GENRES_COOKIE)?.value)[kind] ?? {};
  const viewer = await getViewer();
  const accountGenres = viewer ? await loadSavedGenreNotes(kind, viewer.ownerId) : {};
  const savedGenres = Object.keys(accountGenres).length > 0 ? accountGenres : cookieGenres;
  const genreChoices = await genreOptions(kind);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="space-tabs mb-6">
        <SpaceNav kind={kind} active="reco" />
      </div>
      <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
        {isFilm ? "Espace films" : "Espace séries"}
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-[clamp(2.25rem,9vw,4.25rem)] uppercase leading-[0.9] tracking-[-0.015em]">
        {isFilm ? "Ton espace films." : "Ton espace séries."}
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
        {isFilm
          ? "Pour commencer, choisis ce que tu aimes comme genres de films. Sinon, importe ton historique Letterboxd ou note des films que tu as vus."
          : "Pour commencer, choisis ce que tu aimes comme genres de séries. Sinon, importe ton historique Trakt ou TV Time ou note des séries que tu as vues."}
      </p>

      {genreChoices.length > 0 && (
        <section aria-labelledby="genres-titre" className="mt-8">
          <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Sans import · genres sur 10</p>
          <h2
            id="genres-titre"
            className="mt-2 font-display text-[clamp(1.75rem,5vw,2.8rem)] uppercase leading-none"
          >
            Choisir en fonction des genres sur 10
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Règle un genre ou deux, puis clique sur « Afficher tous les genres » pour voir la liste complète. 0 = tu ne
            veux pas, 5 = neutre, 10 = tu adores. Tu vois ensuite les {isFilm ? "films" : "séries"} proposés selon tes
            choix.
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

      <div className="mt-12 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <section aria-labelledby="importer-titre" className="min-w-0">
          <h2 id="importer-titre" className="mb-3 font-display text-[26px] uppercase leading-none">
            Ou importer un export
          </h2>
          <SearchForm
            only={kind}
            hasFilm={Boolean(prefs.filmProfileId)}
            hasTv={Boolean(prefs.tvProfileId)}
          />
        </section>

        <section aria-labelledby="sans-import-titre" className="card-surface flex flex-col p-5 sm:p-6">
          <p className="label text-accent">Ou noter</p>
          <h2 id="sans-import-titre" className="mt-2 font-display text-[26px] uppercase leading-none">
            Noter ce que tu as vu
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {isFilm
              ? "Pas d'export Letterboxd ? Cherche les films que tu as déjà vus et donne-leur une note : tes recommandations de films se calculent aussi avec tes notes."
              : "Pas d'export Trakt ou TV Time ? Cherche les séries que tu as déjà vues et donne-leur une note : tes recommandations de séries se calculent aussi avec tes notes."}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href={`/notes?type=${kind}`}
              className="w-full rounded-full bg-accent px-4 py-2.5 text-center text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              {isFilm ? "Noter des films" : "Noter des séries"}
            </Link>
            <Link
              href={`/exclues?type=${kind}`}
              className="w-full rounded-full border border-line px-4 py-2.5 text-center text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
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
    </main>
  );
}
