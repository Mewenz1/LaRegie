import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";

// La page lit la base (profil actif) : jamais générée au build.
export const dynamic = "force-dynamic";

const SPACES = [
  {
    kind: "film",
    label: "Espace films",
    title: "Films",
    intro: "Recommandations, films vus, notes, genres et films exclus : tout ce qui concerne les films.",
    base: "/films",
    cta: "Entrer dans l'espace films",
    links: [
      { href: "/films", label: "Recommandations" },
      { href: "/vus?type=film", label: "Mes films vus" },
      { href: "/notes?type=film", label: "Noter" },
      { href: "/sans-compte?type=film", label: "Par genre" },
      { href: "/exclues?type=film", label: "Exclus" },
    ],
  },
  {
    kind: "tv",
    label: "Espace séries",
    title: "Séries",
    intro: "Recommandations, séries vues, notes, genres et séries exclues : tout ce qui concerne les séries.",
    base: "/series",
    cta: "Entrer dans l'espace séries",
    links: [
      { href: "/series", label: "Recommandations" },
      { href: "/vus?type=tv", label: "Mes séries vues" },
      { href: "/notes?type=tv", label: "Noter" },
      { href: "/sans-compte?type=tv", label: "Par genre" },
      { href: "/exclues?type=tv", label: "Exclus" },
    ],
  },
] as const;

export default async function HomePage() {
  const prefs = await getPrefs();
  const viewer = await getViewer();
  const hasFilm = Boolean(prefs.filmProfileId);
  const hasTv = Boolean(prefs.tvProfileId);

  return (
    <main className="mx-auto max-w-6xl px-5">
      <section className="pb-10 pt-14 sm:pt-20">
        <div className="max-w-2xl">
          <p className="label text-accent">Recommandations personnelles · France</p>
          <h1 className="mt-5 max-w-2xl font-display text-[clamp(3.25rem,6.5vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            Tes goûts méritent mieux qu&apos;un algorithme.
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
            Un espace pour les films, un autre pour les séries. Importe un export ou note ce que tu as vu : on
            propose des titres disponibles en France, avec une raison pour chacun.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="#espaces"
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              Choisir mon espace
            </Link>
            {viewer?.kind === "account" && (
              <Link
                href="/profil"
                className="rounded-full border border-line px-5 py-2.5 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
              >
                Mon profil
              </Link>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="commencer-titre">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">Commencer</p>
            <h2
              id="commencer-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              Importe, par espace.
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-faint">
            Letterboxd pour les films, Trakt ou TV Time pour les séries. Aucun compte n&apos;est obligatoire.
          </p>
        </div>
        <SearchForm hasFilm={hasFilm} hasTv={hasTv} />
      </section>

      <section className="mt-12">
        <div className="card-surface p-6 sm:p-8">
          <p className="label text-accent">Mode d&apos;emploi</p>
          <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">Comment ça marche.</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            {[
              {
                title: "Tes goûts",
                text: "Un import Letterboxd pour les films, Trakt ou TV Time pour les séries. Sans export : des étoiles ou des genres sur 10.",
              },
              {
                title: "Tes filtres",
                text: "Plateformes, genres, pays et continents, regroupés en haut des recommandations. Une croix sur une carte exclut un titre, à retrouver dans « Exclus ».",
              },
              {
                title: "Tes notes",
                text: "Un titre noté quitte les propositions. « Actualiser les préférences » recalcule le classement avec toutes tes notes.",
              },
            ].map((step) => (
              <div key={step.title} className="border-t border-line pt-3">
                <h3 className="font-display text-[22px] uppercase leading-none">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="card-surface p-5">
            <h2 className="font-display text-[24px] uppercase leading-none">Sources non officielles, assumées</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Tes exports Letterboxd, TV Time et Trakt sont lus depuis le fichier que tu déposes. Pour les films, la
              note Letterboxd est lue sur ses pages publiques (cache de 24 h). Les séries utilisent aussi la note
              communautaire de Series Graph. Si une source change, on te le dit clairement.
            </p>
          </div>
          <div className="card-surface p-5">
            <h2 className="font-display text-[24px] uppercase leading-none">Ce que tu ne trouveras pas ici</h2>
            <ul className="mt-3 space-y-1.5 text-sm text-muted">
              <li>— Pas de compte obligatoire : les notes restent dans le navigateur 30 jours. Un compte (pseudo, e-mail et mot de passe) sert à les garder.</li>
              <li>— Pas de commentaires ni d&apos;avis écrits à publier.</li>
              <li>— Pas de lecture de vidéos, pas de paiement.</li>
            </ul>
            <p className="mt-3 text-xs text-faint">
              Les disponibilités viennent de TMDB / JustWatch et concernent la France uniquement.
            </p>
          </div>
        </div>
      </section>

      <section id="espaces" aria-labelledby="espaces-titre" className="mt-12 scroll-mt-20 pb-4">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">Les espaces</p>
            <h2
              id="espaces-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              Choisis ton espace.
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-faint">
            Chaque espace a ses pages et son fond de couleur. Rien n&apos;est mélangé, et le sélecteur en bas permet
            de passer de l&apos;un à l&apos;autre.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {SPACES.map((space) => (
            <div key={space.kind} className="card-surface flex flex-col p-6 sm:p-7">
              <p className={`label ${space.kind === "film" ? "text-accent" : "text-accent-2"}`}>{space.label}</p>
              <h3 className="mt-2 font-display text-[clamp(2.5rem,5vw,3.5rem)] uppercase leading-none">
                <Link href={space.base} className="transition-colors duration-200 hover:text-accent">
                  {space.title}
                </Link>
              </h3>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{space.intro}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {space.links.map((link) => (
                  <Link key={link.href} href={link.href} className="chip px-3 py-1.5 text-xs">
                    {link.label}
                  </Link>
                ))}
              </div>
              <Link
                href={space.base}
                className="mt-6 inline-flex w-fit items-center rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
              >
                {space.cta} →
              </Link>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
