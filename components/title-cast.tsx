"use client";

import Link from "next/link";
import { useState } from "react";
import type { TmdbPersonCredit } from "@/lib/tmdb";

/** Nombre d'acteurs visibles avant de déplier le reste du casting. */
const PREVIEW = 3;

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase();
}

/** Section « Casting » d'une fiche film ou série : 3 premiers acteurs, puis le reste sur clic. */
export function TitleCast({ cast }: { cast: TmdbPersonCredit[] }) {
  const [open, setOpen] = useState(false);
  if (cast.length === 0) return null;
  const shown = open ? cast : cast.slice(0, PREVIEW);
  const rest = cast.length - PREVIEW;

  return (
    <>
      <ul className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {shown.map((item) => (
          <li key={item.id}>
            <Link
              href={`/personnes/${item.id}`}
              aria-label={`Voir la fiche de ${item.name}`}
              className="group flex items-center gap-3 rounded-card border border-line bg-panel px-3 py-2.5 transition-colors duration-200 hover:border-accent"
            >
              <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-full border border-line bg-raised sm:h-16 sm:w-16">
                {item.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.photo} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid h-full w-full place-items-center font-display text-lg uppercase text-faint"
                  >
                    {initialsOf(item.name)}
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                  {item.name}
                </span>
                {item.character && (
                  <span className="mt-0.5 block truncate text-[11px] text-faint">{item.character}</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {cast.length > PREVIEW && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="chip px-4 py-2 text-[12px]"
          >
            {open ? "Réduire le casting" : `Voir tout le casting (${rest} restant${rest > 1 ? "s" : ""})`}
          </button>
        </div>
      )}
    </>
  );
}
