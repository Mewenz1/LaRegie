import type { ReactNode } from "react";
import type { MediaKind } from "@/lib/types";

/** Bandeau du profil : image plein cadre en haut de page (760 px sur ordinateur). */
export function ProfileHero({
  kind,
  pseudo,
  backdrop,
  children,
}: {
  kind: MediaKind;
  pseudo: string;
  backdrop: string | null;
  children?: ReactNode;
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
      <div className="relative mx-auto flex min-h-[520px] max-w-6xl flex-col justify-end gap-8 px-5 pb-10 pt-24 sm:min-h-[760px] sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
            Mon profil · {isFilm ? "Espace films" : "Espace séries"}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.75rem,7vw,5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
            {pseudo || (isFilm ? "Ton espace films." : "Ton espace séries.")}
          </h1>
        </div>
        {children && <div className="w-full sm:w-[420px] sm:shrink-0">{children}</div>}
      </div>
    </header>
  );
}
