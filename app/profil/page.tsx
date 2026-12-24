import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileHero } from "@/components/profile-hero";
import { SpaceSwitchInline } from "@/components/space-switch-inline";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/owner";
import { effectivePoster } from "@/lib/poster-key";
import { loadPosterOverrides, posterOverrideMap } from "@/lib/poster-overrides";
import { parseFavourites, parseList } from "@/lib/profile";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Mon profil" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function ProfilPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";
  const rawModifier = Array.isArray(sp.modifier) ? sp.modifier[0] : sp.modifier;
  if (rawModifier === "1") redirect(kind === "tv" ? "/profil/modifier?type=tv" : "/profil/modifier");

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account" || !viewer.accountId) redirect("/compte");
  const accountId = viewer.accountId;

  const [account, posterOverrides] = await Promise.all([
    db.account.findUnique({
      where: { id: accountId },
      select: {
        displayName: true,
        filmFavourites: true,
        tvFavourites: true,
        filmBackdrop: true,
        tvBackdrop: true,
        filmList: true,
        tvList: true,
      },
    }),
    loadPosterOverrides(viewer.ownerId),
  ]);
  const isFilm = kind === "film";
  const overrides = posterOverrideMap(posterOverrides);
  const favourites = parseFavourites(isFilm ? account?.filmFavourites : account?.tvFavourites).map((f) => ({
    ...f,
    poster: effectivePoster(overrides, kind, f.tmdbId, f.poster),
  }));
  const recoList = parseList(isFilm ? account?.filmList : account?.tvList).map((f) => ({
    ...f,
    poster: effectivePoster(overrides, kind, f.tmdbId, f.poster),
  }));
  const rawBackdrop = (isFilm ? account?.filmBackdrop : account?.tvBackdrop) ?? null;
  // Image en pleine résolution : la version 1280 px devient floue sur un téléphone (grande densité).
  const backdrop = rawBackdrop ? rawBackdrop.replace(/\/w(300|780|1280)\//, "/original/") : null;
  const pseudo = account?.displayName?.trim() ?? "";
  const editHref = isFilm ? "/profil/modifier" : "/profil/modifier?type=tv";
  const emptyLabel = isFilm ? "Choisis un film à recommander" : "Choisis une série à recommander";
  const slots: Array<(typeof recoList)[number] | null> = Array.from({ length: 10 }, (_, i) => recoList[i] ?? null);

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-6xl px-5 pt-4 sm:hidden">
        <SpaceSwitchInline kind={kind} />
      </div>
      <ProfileHero kind={kind} pseudo={pseudo} backdrop={backdrop} favourites={favourites} />

      <div className="mx-auto max-w-6xl px-5">
        <section className="mt-10" aria-labelledby="liste-titre">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
                {isFilm ? "Espace films" : "Espace séries"}
              </p>
              <h2
                id="liste-titre"
                className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
              >
                Ma liste de recommandations
              </h2>
              <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
                {isFilm ? "Films" : "Séries"} que tu recommandes.
              </p>
            </div>
            <Link
              href={editHref}
              className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
            >
              Modifier mon profil
            </Link>
          </div>

          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {slots.map((item, index) =>
              item ? (
                <li key={item.tmdbId} className="min-w-0">
                  <Link
                    href={isFilm ? `/films/${item.tmdbId}` : `/series/${item.tmdbId}`}
                    className="group block"
                    aria-label={`Voir la fiche de ${item.title}`}
                  >
                    <div className="aspect-[2/3] overflow-hidden rounded-card border border-line bg-raised transition-colors duration-200 group-hover:border-accent">
                      {item.poster ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.poster}
                          alt={item.title}
                          title={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center p-2 text-center font-display text-xs uppercase leading-tight text-faint">
                          {item.title}
                        </span>
                      )}
                    </div>
                    <p
                      className="mt-1.5 truncate text-xs font-semibold text-fg transition-colors duration-200 group-hover:text-accent"
                      title={item.title}
                    >
                      {item.title}
                    </p>
                    {item.year && <p className="text-[11px] text-faint">{item.year}</p>}
                  </Link>
                </li>
              ) : (
                <li key={`vide-${index}`} className="min-w-0">
                  <Link
                    href={editHref}
                    className="group block"
                    aria-label={emptyLabel}
                  >
                    <div className="grid aspect-[2/3] place-items-center rounded-card border border-dashed border-line bg-inset p-3 text-center transition-colors duration-200 group-hover:border-accent">
                      <span className="text-xs leading-snug text-faint transition-colors duration-200 group-hover:text-fg">
                        {emptyLabel}
                      </span>
                    </div>
                  </Link>
                </li>
              ),
            )}
          </ul>
        </section>
      </div>
    </main>
  );
}
