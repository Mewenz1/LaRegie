import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettingsForm } from "@/components/account-settings";
import { BadgeSettings } from "@/components/badge-settings";
import { PlatformSettings } from "@/components/platform-settings";
import { BackdropPicker, FavouritesEditor } from "@/components/profile-controls";
import { getAccountRewards } from "@/lib/account-badges";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/owner";
import { getPrefs, platformOptionsAll } from "@/lib/prefs";
import { parseFavourites, parseList } from "@/lib/profile";
import { loadProfile } from "@/lib/results";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Modifier mon profil" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function ModifierProfilPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account" || !viewer.accountId) redirect("/compte");
  const accountId = viewer.accountId;

  const [account, prefs, platformList, rewards] = await Promise.all([
    db.account.findUnique({
      where: { id: accountId },
      select: {
        displayName: true,
        email: true,
        filmFavourites: true,
        tvFavourites: true,
        filmBackdrop: true,
        tvBackdrop: true,
        filmList: true,
        tvList: true,
      },
    }),
    getPrefs(viewer.ownerId),
    platformOptionsAll(),
    getAccountRewards(accountId, viewer.ownerId),
  ]);
  const profile = await loadProfile(kind, prefs);
  const isFilm = kind === "film";
  const favourites = parseFavourites(isFilm ? account?.filmFavourites : account?.tvFavourites);
  const recoList = parseList(isFilm ? account?.filmList : account?.tvList);
  const backdrop = (isFilm ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  const pseudo = account?.displayName?.trim() ?? "";
  const email = account?.email ?? viewer.email ?? "";
  const spaceRewards = rewards[kind];
  const backHref = isFilm ? "/profil" : "/profil?type=tv";
  const suggestions = (profile?.entries ?? [])
    .filter((e) => e.rating != null)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, "fr"))
    .slice(0, 12)
    .map((e) => ({
      tmdbId: e.tmdbId,
      title: e.title,
      year: e.year,
      poster: e.poster,
      rating: e.rating,
    }));

  return (
    <main className="mx-auto max-w-5xl px-5 pb-24 pt-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={backHref} className="transition-colors duration-200 hover:text-accent">
          ← Mon profil
        </Link>
      </nav>

      <header className="mt-6">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Mon compte</p>
        <h1 className="mt-2 break-words font-display text-[clamp(2.25rem,9vw,4.5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
          Modifier mon profil
        </h1>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/profil/modifier" className={`chip px-3 py-1.5 text-xs ${isFilm ? "chip-active" : ""}`}>
            Espace films
          </Link>
          <Link
            href="/profil/modifier?type=tv"
            className={`chip px-3 py-1.5 text-xs ${!isFilm ? "chip-active" : ""}`}
          >
            Espace séries
          </Link>
        </div>
      </header>

      <section className="card-surface mt-8 p-5 sm:p-6" aria-labelledby="compte-titre">
        <h2 id="compte-titre" className="font-display text-2xl uppercase leading-none">
          Pseudo, e-mail et mot de passe
        </h2>
        <AccountSettingsForm initialName={pseudo} initialEmail={email} />
      </section>

      <section id="badges" className="mt-12" aria-labelledby="badges-titre">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Récompenses</p>
        <h2 id="badges-titre" className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
          Titre et badge affichés
        </h2>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          Choisis le titre affiché à côté de ton pseudo et le badge mis en avant sur ton profil pour
          l&apos;espace {isFilm ? "films" : "séries"}. Les collections films et séries sont séparées.
        </p>
        <div className="mt-4">
          <BadgeSettings
            kind={kind}
            titles={spaceRewards.titles}
            badges={spaceRewards.badges}
            initialTitle={spaceRewards.title?.id ?? ""}
            initialBadge={spaceRewards.badge?.id ?? ""}
          />
        </div>
      </section>

      <section id="plateformes" className="mt-12" aria-labelledby="plateformes-titre">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Recommandations</p>
        <h2
          id="plateformes-titre"
          className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
        >
          Mes plateformes
        </h2>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          Coche les plateformes que tu utilises. Elles servent au choix « Mes plateformes » sur tes
          recommandations de films et de séries.
        </p>
        <div className="mt-4">
          <PlatformSettings options={platformList} initial={prefs.platforms} />
        </div>
      </section>

      <section className="mt-12" aria-labelledby="favoris-titre">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
          {isFilm ? "Espace films" : "Espace séries"}
        </p>
        <h2 id="favoris-titre" className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
          {isFilm ? "Films préférés" : "Séries préférées"}
        </h2>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          Choisis jusqu&apos;à 3 {isFilm ? "films" : "séries"} parmi tes titres notés ou par recherche. Ils
          s&apos;affichent en bas de l&apos;image de fond de ton profil, alignés avec ton pseudo.
        </p>
        <FavouritesEditor key={`favoris-${kind}`} kind={kind} initial={favourites} suggestions={suggestions} />
      </section>

      <section className="mt-12" aria-labelledby="liste-titre">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Personnalisation</p>
        <h2 id="liste-titre" className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
          Ma liste de recommandations
        </h2>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          Jusqu&apos;à 10 {isFilm ? "films" : "séries"} affichés sous l&apos;image de fond de ton profil.
        </p>
        <FavouritesEditor
          key={`liste-${kind}`}
          kind={kind}
          initial={recoList}
          suggestions={suggestions}
          max={10}
          action="list"
        />
      </section>

      <section className="mt-12" aria-labelledby="fond-titre">
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Apparence</p>
        <h2 id="fond-titre" className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
          Image de fond
        </h2>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
          Choisis une image {isFilm ? "de film" : "de série"} pour le haut du profil. Elle s&apos;affiche en
          plein cadre sur 760 px de haut sur ordinateur.
        </p>
        <div className="mt-4">
          <BackdropPicker key={`fond-${kind}`} kind={kind} current={backdrop} favourites={favourites} />
        </div>
      </section>
    </main>
  );
}
