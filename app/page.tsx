import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";

// La page lit la base (profil actif) : jamais générée au build.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const prefs = await getPrefs();
  const viewer = await getViewer();
  const hasFilm = Boolean(prefs.filmProfileId);
  const hasTv = Boolean(prefs.tvProfileId);

  return (
    <main className="mx-auto max-w-6xl px-5">
      <section className="pb-12 pt-16 sm:pt-24">
        <div className="max-w-3xl">
          <p className="label text-accent">Recommandations personnelles · France</p>
          <h1 className="mt-5 max-w-2xl font-display text-[clamp(3.5rem,6.5vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            Tes goûts méritent mieux qu&apos;un algorithme.
          </h1>
          <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-muted">
            Importe ton export Letterboxd pour les films, ou ton export Trakt (ou un export TV Time sauvegardé) pour
            les séries. Sans compte : note les titres avec des étoiles, ou règle chaque genre sur 10. On propose des
            films et des séries disponibles en France, avec une raison pour chacun.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="#analyser"
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              Choisir comment commencer
            </Link>
            <Link
              href="/notes"
              className="rounded-full border border-line px-5 py-2.5 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
            >
              Noter ce que j&apos;ai vu
            </Link>
            {viewer?.kind === "account" && (
              <Link
                href="/profil"
                className="rounded-full border border-line px-5 py-2.5 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
              >
                Mon profil
              </Link>
            )}
            {(hasFilm || hasTv) && (
              <span className="flex flex-wrap items-center gap-4 sm:ml-2">
                {hasFilm && (
                  <Link
                    href="/films"
                    className="text-sm text-fg underline decoration-accent/60 underline-offset-4 transition-colors duration-200 hover:text-accent"
                  >
                    Reprendre mes films
                  </Link>
                )}
                {hasTv && (
                  <Link
                    href="/series"
                    className="text-sm text-fg underline decoration-accent/60 underline-offset-4 transition-colors duration-200 hover:text-accent"
                  >
                    Reprendre mes séries
                  </Link>
                )}
              </span>
            )}
          </div>
        </div>

        <dl className="mt-12 grid max-w-2xl grid-cols-3 gap-5">
          <div>
            <dt className="font-display text-2xl leading-none tabular-nums">15–18</dt>
            <dd className="mt-2 text-xs leading-relaxed text-faint">graines issues de tes meilleures notes</dd>
          </div>
          <div>
            <dt className="font-display text-2xl leading-none">2 onglets</dt>
            <dd className="mt-2 text-xs leading-relaxed text-faint">films et séries, chacun son profil</dd>
          </div>
          <div>
            <dt className="font-display text-2xl leading-none">FR</dt>
            <dd className="mt-2 text-xs leading-relaxed text-faint">plateformes et disponibilités françaises</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="commencer-titre">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">Commencer</p>
            <h2
              id="commencer-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              Trois façons de partir.
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-faint">
            Importe un export, note ce que tu as vu, ou choisis des genres : tout se règle sans inscription.
          </p>
        </div>
        <SearchForm hasFilm={hasFilm} hasTv={hasTv} />
      </section>

      <section className="mt-14">
        <div className="card-surface p-8 sm:p-10">
          <div className="grid gap-10 sm:grid-cols-3">
            {[
              {
                title: "On lit tes goûts",
                text: "Genres, pays, décennies, réalisateurs, coups de cœur : ton profil se construit à partir de ton export ou de tes notes.",
              },
              {
                title: "Tu filtres",
                text: "Plateformes, genres, pays ou continents : on garde les titres disponibles en France, ou on les masque. Une croix sur une carte exclut un titre ; retrouve-le dans « Exclus » pour le noter ou l'enlever de la liste.",
              },
              {
                title: "Tu recalcules quand tu veux",
                text: "Un titre noté quitte simplement les propositions. Quand tu as fini, « Actualiser les préférences » recalcule le classement avec toutes tes notes.",
              },
            ].map((step) => (
              <div key={step.title} className="border-t border-line pt-4">
                <h2 className="font-display text-[26px] uppercase leading-none">{step.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-10">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="card-surface p-6">
            <h2 className="font-display text-[28px] uppercase leading-none">Sources non officielles, assumées</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Tes exports Letterboxd, TV Time et Trakt sont lus directement depuis le fichier que tu déposes. Pour
              les films, la note Letterboxd des titres proposés est lue sur les pages publiques de Letterboxd
              (source non officielle, une requête à la fois, cache de 24 h). Les séries utilisent en plus la note
              communautaire de Series Graph. Si une source change, on te le dit clairement.
            </p>
          </div>
          <div className="card-surface p-6">
            <h2 className="font-display text-[28px] uppercase leading-none">Ce que tu ne trouveras pas ici</h2>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>— Pas de compte obligatoire : les notes restent dans le navigateur 30 jours. Un compte (e-mail et mot de passe) sert seulement à les garder.</li>
              <li>— Pas de commentaires ni d&apos;avis écrits à publier.</li>
              <li>— Pas de lecture de vidéos, pas de paiement.</li>
            </ul>
            <p className="mt-4 text-xs text-faint">
              Les disponibilités viennent de TMDB / JustWatch et concernent la France uniquement.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
