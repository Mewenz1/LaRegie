import type { FavouriteItem } from "@/lib/profile";
import type { MediaKind } from "@/lib/types";

function MiniPoster({ item }: { item: FavouriteItem }) {
  if (!item.poster) {
    return (
      <span className="grid h-full w-full place-items-center p-1 text-center font-display text-[10px] uppercase leading-tight text-faint">
        {item.title}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={item.poster}
      alt={item.title}
      title={item.title}
      loading="lazy"
      className="h-full w-full object-cover"
    />
  );
}

/** Bandeau du profil : image plein cadre (760 px sur ordinateur), pseudo, top 3 et liste perso. */
export function ProfileHero({
  kind,
  pseudo,
  backdrop,
  favourites,
  recoList,
}: {
  kind: MediaKind;
  pseudo: string;
  backdrop: string | null;
  favourites: FavouriteItem[];
  recoList: FavouriteItem[];
}) {
  const isFilm = kind === "film";

  return (
    <header className="relative -mt-16 w-full border-b border-line">
      <div className="absolute inset-0 overflow-hidden">
        {backdrop ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backdrop} alt="" aria-hidden="true" className="h-full w-full object-cover" />
        ) : (
          <div aria-hidden="true" className="h-full w-full bg-gradient-to-br from-halo via-night to-night" />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-night via-night/55 to-night/25" />
      </div>
      <div className="relative mx-auto flex min-h-[520px] max-w-6xl flex-col justify-end px-5 pb-10 pt-24 sm:min-h-[760px]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
            <div className="min-w-0 max-w-2xl">
              <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
                Mon profil · {isFilm ? "Espace films" : "Espace séries"}
              </p>
              <h1 className="mt-3 font-display text-[clamp(2.75rem,7vw,5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
                {pseudo || (isFilm ? "Ton espace films." : "Ton espace séries.")}
              </h1>
            </div>
            {favourites.length > 0 && (
              <ul
                className="flex shrink-0 items-end gap-2 sm:gap-3"
                aria-label={isFilm ? "Films préférés" : "Séries préférées"}
              >
                {favourites.map((item) => (
                  <li
                    key={item.tmdbId}
                    className="aspect-[2/3] w-16 overflow-hidden rounded-card border border-wall bg-raised shadow-lg sm:w-20"
                  >
                    <MiniPoster item={item} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          {recoList.length > 0 && (
            <div>
              <p className="label text-faint">Ma liste de recommandations</p>
              <ul className="mt-2 flex flex-wrap items-end gap-2" aria-label="Ma liste de recommandations">
                {recoList.map((item) => (
                  <li
                    key={item.tmdbId}
                    className="aspect-[2/3] w-12 overflow-hidden rounded-md border border-wall bg-raised sm:w-14"
                  >
                    <MiniPoster item={item} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
