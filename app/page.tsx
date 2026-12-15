import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import { getPrefs } from "@/lib/prefs";

// La page lit la base (profil actif) : jamais générée au build.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const prefs = await getPrefs();
  const hasFilm = Boolean(prefs.filmProfileId);
  const hasTv = Boolean(prefs.tvProfileId);

  return (
    <main className="mx-auto max-w-6xl px-5">
      <section className="pb-20 pt-16 sm:pt-24">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <p className="label text-accent">Recommandations personnelles · France</p>
            <h1 className="mt-5 max-w-xl font-display text-[clamp(3.5rem,6.5vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
              Tes goûts méritent mieux qu&apos;un algorithme.
            </h1>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-muted">
              Importe ton export Letterboxd pour les films, ou entre ton nom d&apos;utilisateur Serializd pour les
              séries. Sans compte, note ce que tu as vu avec des étoiles ou choisis simplement des genres. On croise
              les métadonnées TMDB et on propose des films et des séries — avec une raison pour chacun, et leur
              disponibilité en France.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              {(hasFilm || hasTv) && (
                <>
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
                </>
              )}
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-5">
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
          </div>

          <SearchForm hasFilm={hasFilm} hasTv={hasTv} />
        </div>
      </section>

      <section>
        <div className="card-surface p-8 sm:p-10">
          <div className="grid gap-10 sm:grid-cols-3">
            {[
              {
                n: "01",
                title: "Importe, note ou choisis des genres",
                text: "Export Letterboxd (Settings → Data) pour les films, pseudo Serializd ou export TV Time pour les séries. Sans compte : choisis juste des genres.",
              },
              {
                n: "02",
                title: "On lit tes notes",
                text: "Genres, pays, décennies, coups de cœur : ton profil se construit à partir de tes pages publiques.",
              },
              {
                n: "03",
                title: "Tu choisis tes plateformes",
                text: "Netflix, Canal+, Arte… On garde les titres disponibles en France, ou on les masque, selon ton mode.",
              },
            ].map((step) => (
              <div key={step.n}>
                <p className="label text-accent">{step.n}</p>
                <h2 className="mt-3 font-display text-[28px] uppercase leading-none">{step.title}</h2>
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
              Letterboxd et Serializd n&apos;ont pas d&apos;API publique ouverte. Le site lit leurs pages
              publiques avec politesse : une requête à la fois, cache de 24 h, bouton « Actualiser ».
              Si une page change, on te le dit clairement et l&apos;import CSV reste disponible.
            </p>
          </div>
          <div className="card-surface p-6">
            <h2 className="font-display text-[28px] uppercase leading-none">Ce que tu ne trouveras pas ici</h2>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>— Pas de compte ni de mot de passe.</li>
              <li>— Pas de notes ou d&apos;avis à écrire ici.</li>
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
