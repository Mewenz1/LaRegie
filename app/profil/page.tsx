import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileBadges } from "@/components/profile-badges";
import { ProfileHero } from "@/components/profile-hero";
import { SpaceSwitchInline } from "@/components/space-switch-inline";
import { StreakCard } from "@/components/streak-card";
import { getAccountRewards } from "@/lib/account-badges";
import { cinemaStreak, seriesStreak, type CinemaStreak } from "@/lib/agenda";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/owner";
import { loadProfile } from "@/lib/results";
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

  const [account, posterOverrides, rewards] = await Promise.all([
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
    getAccountRewards(accountId, viewer.ownerId),
  ]);
  const isFilm = kind === "film";
  const activeProfile = await loadProfile(kind).catch(() => null);
  let streak: CinemaStreak | null = null;
  if (activeProfile) {
    if (isFilm) streak = cinemaStreak(activeProfile.entries);
    else {
      const seasonRows = await db.seasonEntry
        .findMany({
          where: { profileId: activeProfile.id, watchedAt: { not: null } },
          select: { watchedAt: true },
        })
        .catch(() => []);
      streak = seriesStreak(seasonRows);
    }
  }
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
  const spaceRewards = rewards[kind];
  const emptyLabel = isFilm ? "Choisis un film à recommander" : "Choisis une série à recommander";
  const slots: Array<(typeof recoList)[number] | null> = Array.from({ length: 10 }, (_, i) => recoList[i] ?? null);
  const firstEmptyIndex = Math.min(recoList.length, 10);

  return (
    <main className="pb-24">
      <div className="relative -mt-16 sm:mt-0">
        <ProfileHero
          kind={kind}
          pseudo={pseudo}
          backdrop={backdrop}
          favourites={favourites}
          title={spaceRewards.title}
        />
        <div className="absolute left-1/2 top-20 z-10 -translate-x-1/2 sm:hidden">
          <SpaceSwitchInline kind={kind} />
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5">
        {streak && <StreakCard kind={kind} streak={streak} className="mt-6" />}
        <ProfileBadges rewards={spaceRewards} editHref={editHref} />
        <section className="mt-7 sm:mt-10" aria-labelledby="liste-titre">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-3 sm:block">
                <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
                  {isFilm ? "Espace films" : "Espace séries"}
                </p>
                <Link
                  href={editHref}
                  className="inline-flex shrink-0 items-center rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 sm:hidden"
                >
                  Modifier mon profil
                </Link>
              </div>
              <h2
                id="liste-titre"
                className="mt-2 font-display text-[clamp(1.7rem,8vw,2.8rem)] uppercase leading-[0.95] sm:text-[clamp(2rem,4vw,2.8rem)] sm:leading-none"
              >
                Ma liste de recommandations
              </h2>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-muted sm:mt-2">
                {isFilm ? "Films" : "Séries"} que tu recommandes.
              </p>
            </div>
            <Link
              href={editHref}
              className="hidden rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent sm:inline-flex"
            >
              Modifier mon profil
            </Link>
          </div>

          <ul className="home-scroll -mx-5 mt-4 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:mt-5 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0">
            {slots.map((item, index) =>
              item ? (
                <li
                  key={item.tmdbId}
                  className="min-w-0 w-[128px] shrink-0 snap-start sm:w-auto"
                >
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
                      className="mt-2 line-clamp-2 min-h-[2rem] text-xs font-semibold leading-[1.3] text-fg transition-colors duration-200 group-hover:text-accent sm:mt-1.5 sm:min-h-0 sm:line-clamp-1 sm:leading-normal"
                      title={item.title}
                    >
                      {item.title}
                    </p>
                    {item.year && <p className="text-[11px] text-faint">{item.year}</p>}
                  </Link>
                </li>
              ) : (
                <li
                  key={`vide-${index}`}
                  className={`min-w-0 w-[128px] shrink-0 snap-start sm:w-auto ${
                    index === firstEmptyIndex ? "" : "hidden sm:block"
                  }`}
                >
                  <Link
                    href={editHref}
                    className="group block"
                    aria-label={emptyLabel}
                  >
                    <div className="grid aspect-[2/3] place-items-center rounded-card border border-dashed border-line bg-inset p-3 text-center transition-colors duration-200 group-hover:border-accent">
                      <span className="flex flex-col items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-raised text-lg leading-none text-muted transition-colors duration-200 group-hover:border-accent group-hover:text-accent sm:hidden"
                        >
                          +
                        </span>
                        <span className="text-xs leading-snug text-muted transition-colors duration-200 group-hover:text-fg sm:text-faint">
                          {emptyLabel}
                        </span>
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
