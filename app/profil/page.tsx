import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/account-form";
import { BackdropPicker, FavouritesEditor, PseudoForm } from "@/components/profile-controls";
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

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account" || !viewer.accountId) redirect("/compte");
  const accountId = viewer.accountId;

  const [account, prefs] = await Promise.all([
    db.account.findUnique({
      where: { id: accountId },
      select: {
        displayName: true,
        filmFavourites: true,
        tvFavourites: true,
        filmBackdrop: true,
        tvBackdrop: true,
      },
    }),
    getPrefs(viewer.ownerId),
  ]);
  const profile = await loadProfile(kind, prefs);
  const isFilm = kind === "film";
  const favourites = parseFavourites(isFilm ? account?.filmFavourites : account?.tvFavourites);
  const backdrop = (isFilm ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  const pseudo = account?.displayName?.trim() ?? "";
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
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} />
      </div>

      <header className="relative overflow-hidden rounded-panel border border-line bg-panel">
        {backdrop && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backdrop} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/35"
        />
        <div className="relative p-6 sm:p-8">
          <p className="label text-accent">
            Mon profil · {isFilm ? "Espace films" : "Espace séries"}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.75rem,6vw,4.25rem)] uppercase leading-[0.9] tracking-[-0.015em]">
            {pseudo || (isFilm ? "Ton espace films." : "Ton espace séries.")}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
            Connecté avec <span className="text-fg">{viewer.email}</span>.{" "}
            {pseudo
              ? `Choisis tes 3 ${isFilm ? "films" : "séries"} préférés et ton image de fond.`
              : `Choisis un pseudo, puis tes 3 ${isFilm ? "films" : "séries"} préférés et ton image de fond.`}{" "}
            Le sélecteur en bas de l&apos;écran permet de passer aux {isFilm ? "séries" : "films"}.
          </p>
        </div>
      </header>

      <section className="card-surface mt-5 flex flex-wrap items-end justify-between gap-4 p-5" aria-label="Réglages du profil">
        <div className="min-w-0 flex-1 space-y-4">
          <PseudoForm initial={pseudo} />
          <BackdropPicker kind={kind} current={backdrop} favourites={favourites} />
        </div>
        <LogoutButton />
      </section>

      <section className="mt-10" aria-labelledby="favoris-titre">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-accent">{isFilm ? "Espace films" : "Espace séries"}</p>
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
        </div>
        <FavouritesEditor key={kind} kind={kind} initial={favourites} suggestions={suggestions} />
      </section>
    </main>
  );
}
