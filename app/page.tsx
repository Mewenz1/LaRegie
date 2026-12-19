import Link from "next/link";
import { getViewer } from "@/lib/owner";

// La page lit la session : jamais générée au build.
export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Deux espaces séparés",
    text: "Les films et les séries ont chacun leur page, leur import et leurs recommandations. Le sélecteur en bas permet de passer de l'un à l'autre.",
  },
  {
    title: "Import facile",
    text: "Export Letterboxd pour les films ; export Trakt ou TV Time pour les séries. Sans export, tu peux tout noter à la main.",
  },
  {
    title: "Départ avec les recommandations",
    text: "Un nouvel espace propose deux chemins : importer un export, ou partir avec les recommandations en notant des titres ou en réglant les genres.",
  },
  {
    title: "Recommandations expliquées",
    text: "Chaque suggestion affiche un score de correspondance, une raison claire et sa disponibilité en France (TMDB / JustWatch).",
  },
  {
    title: "Notes et étoiles",
    text: "Note les films et séries que tu as vus. Un titre noté quitte les suggestions, et « Actualiser les préférences » recalcule le classement.",
  },
  {
    title: "Genres sur 10",
    text: "Sans compte ni import, règle chaque genre sur 10 pour lancer des recommandations adaptées à tes goûts.",
  },
  {
    title: "Filtres complets",
    text: "Plateformes, genres, pays, continents, décennies et note minimale, regroupés en haut des recommandations.",
  },
  {
    title: "Exclus",
    text: "Une croix sur une carte exclut un titre des suggestions. Retrouve-les dans « Exclus » pour les noter ou les remettre.",
  },
  {
    title: "Vus et fiches détaillées",
    text: "Ton historique de titres vus, avec fiche complète (synopsis, casting, disponibilité) et note modifiable directement.",
  },
  {
    title: "Profil personnalisable",
    text: "Pseudo, 3 favoris par espace et image de fond dont tu peux régler la hauteur vers le bas.",
  },
  {
    title: "Compte optionnel",
    text: "Sans compte, tes notes restent dans le navigateur 30 jours. Un compte (pseudo, e-mail, mot de passe) sert à les garder.",
  },
];

const SPACES = [
  {
    kind: "film",
    label: "Espace films",
    title: "Films",
    intro: "Recommandations, import Letterboxd, films vus, notes, genres et films exclus.",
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
    intro: "Recommandations, import Trakt ou TV Time, séries vues, notes, genres et séries exclues.",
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
  const viewer = await getViewer();

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16">
      <section className="pb-10 pt-14 sm:pt-20">
        <div className="max-w-2xl">
          <p className="label text-accent">Recommandations personnelles · France</p>
          <h1 className="mt-5 max-w-2xl font-display text-[clamp(3.25rem,6.5vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            Tes goûts méritent mieux qu&apos;un algorithme.
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
            Deux espaces séparés : Films et Séries. Chacun a sa page, son import ou son départ avec les
            recommandations, ses notes et ses filtres. Choisis avec le sélecteur en bas de l&apos;écran.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="#fonctionnalites"
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              Découvrir les fonctionnalités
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

      <section id="fonctionnalites" aria-labelledby="fonctionnalites-titre" className="scroll-mt-20">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">Fonctionnalités</p>
            <h2
              id="fonctionnalites-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              Tout ce que tu peux faire.
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-faint">
            Un site simple, sans commentaires ni lecture de vidéos : des recommandations claires à partir de tes
            goûts.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <div key={feature.title} className="card-surface p-5">
              <p className="label text-accent">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-2 font-display text-[22px] uppercase leading-none">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10">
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
