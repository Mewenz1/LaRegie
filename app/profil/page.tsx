import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackdropPicker, FavouritesEditor, ProfileEditor } from "@/components/profile-controls";
import { ProfileHero } from "@/components/profile-hero";
import { SpaceNav } from "@/components/space-nav";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import { parseFavourites } from "@/lib/profile";
import { loadProfile } from "@/lib/results";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Mon profil" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function ProfilPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";
  const rawModifier = Array.isArray(sp.modifier) ? sp.modifier[0] : sp.modifier;
  const modifier = rawModifier === "1";

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account" || !viewer.accountId) redirect("/compte");
  const accountId = viewer.accountId;

  const [account, prefs] = await Promise.all([
    db.account.findUnique({
      where: { id: accountId },
      select: {
        displayName: true,
        email: true,
        filmFavourites: true,
        tvFavourites: true,
        filmBackdrop: true,
        tvBackdrop: true,
        backdropHeight: true,
      },
    }),
    getPrefs(viewer.ownerId),
  ]);
  const profile = await loadProfile(kind, prefs);
  const isFilm = kind === "film";
  const favourites = parseFavourites(isFilm ? account?.filmFavourites : account?.tvFavourites);
  const backdrop = (isFilm ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  const backdropHeight = account?.backdropHeight ?? 320;
  const pseudo = account?.displayName?.trim() ?? "";
  const email = account?.email ?? viewer.email ?? "";
  const base = isFilm ? "/profil" : "/profil?type=tv";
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
    <main className="pb-24">
      <ProfileHero kind={kind} pseudo={pseudo} backdrop={backdrop} initialHeight={backdropHeight} />

      <div className="mx-auto max-w-6xl px-5">
        <div className="mt-6">
          <SpaceNav kind={kind} />
        </div>

        <section className="mt-10" aria-labelledby="favoris-titre">
          <div>
            <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
              {isFilm ? "Espace films" : "Espace séries"}
            </p>
            <h2
              id="favoris-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              {isFilm ? "Films préférés" : "Séries préférées"}
            </h2>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
              Choisis jusqu&apos;à 3 {isFilm ? "films" : "séries"} parmi tes titres notés ou par recherche. Ils
              s&apos;affichent en grand sur ton profil.
            </p>
          </div>
          <FavouritesEditor key={kind} kind={kind} initial={favourites} suggestions={suggestions} />
        </section>

        <section className="mt-12" aria-labelledby="fond-titre">
          <div>
            <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>Apparence</p>
            <h2
              id="fond-titre"
              className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
            >
              Image de fond
            </h2>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
              Choisis une image {isFilm ? "de film" : "de série"} pour le haut du profil. Sur le bandeau, le curseur
              « Agrandir l&apos;image » permet d&apos;étirer l&apos;image vers le bas.
            </p>
          </div>
          <div className="mt-4">
            <BackdropPicker kind={kind} current={backdrop} favourites={favourites} />
          </div>
        </section>
      </div>

      <ProfileEditor
        initialName={pseudo}
        initialEmail={email}
        autoOpen={modifier}
        closeHref={base}
      />
    </main>
  );
}
