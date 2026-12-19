import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/account-form";
import { BackdropPicker, FavouritesEditor, ProfileEditor } from "@/components/profile-controls";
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
        email: true,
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
  const email = account?.email ?? viewer.email ?? "";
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
      <header className="relative w-full overflow-hidden border-b border-line">
        {backdrop ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backdrop} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-halo via-night to-night"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-night via-night/55 to-night/25"
        />
        <div className="relative mx-auto flex min-h-[280px] max-w-6xl flex-col justify-end px-5 pb-8 pt-20 sm:min-h-[380px] sm:pt-28">
          <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
            Mon profil · {isFilm ? "Espace films" : "Espace séries"}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.75rem,7vw,5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
            {pseudo || (isFilm ? "Ton espace films." : "Ton espace séries.")}
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5">
        <div className="mt-6">
          <SpaceNav kind={kind} />
        </div>

        <section className="card-surface mt-5 space-y-4 p-5" aria-label="Réglages du profil">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <ProfileEditor initialName={pseudo} initialEmail={email} />
              <span className="text-xs text-muted">Pseudo, e-mail et mot de passe.</span>
            </div>
            <LogoutButton />
          </div>
          <BackdropPicker kind={kind} current={backdrop} favourites={favourites} />
        </section>

        <section className="mt-10" aria-labelledby="favoris-titre">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-accent label">{isFilm ? "Espace films" : "Espace séries"}</p>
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
      </div>
    </main>
  );
}
