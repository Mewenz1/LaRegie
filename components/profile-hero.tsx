"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MediaKind } from "@/lib/types";

/** Bandeau du profil : image plein cadre en haut de page, hauteur réglable vers le bas. */
export function ProfileHero({
  kind,
  pseudo,
  backdrop,
  initialHeight,
}: {
  kind: MediaKind;
  pseudo: string;
  backdrop: string | null;
  initialHeight: number;
}) {
  const router = useRouter();
  const [height, setHeight] = useState(initialHeight);
  const first = useRef(true);
  const isFilm = kind === "film";

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => {
      fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "backdropHeight", height }),
      })
        .then((res) => {
          if (res.ok) router.refresh();
        })
        .catch(() => undefined);
    }, 450);
    return () => clearTimeout(id);
  }, [height, router]);

  return (
    <header className="relative -mt-16 w-full overflow-hidden border-b border-line">
      {backdrop ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={backdrop} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-halo via-night to-night" />
      )}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-night via-night/55 to-night/25" />
      <div
        className="relative mx-auto flex max-w-6xl flex-col justify-end px-5 pb-8 pt-24"
        style={{ minHeight: height }}
      >
        <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
          Mon profil · {isFilm ? "Espace films" : "Espace séries"}
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.75rem,7vw,5rem)] uppercase leading-[0.9] tracking-[-0.015em]">
          {pseudo || (isFilm ? "Ton espace films." : "Ton espace séries.")}
        </h1>
      </div>
      {backdrop && (
        <div className="absolute right-4 top-20 z-10 flex items-center gap-2 rounded-full border border-line bg-badge px-3 py-1.5 backdrop-blur-md">
          <label htmlFor="backdrop-height" className="label text-faint">
            Agrandir l&apos;image
          </label>
          <input
            id="backdrop-height"
            type="range"
            min={240}
            max={760}
            step={20}
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
            className="range-pref w-24"
            aria-label="Hauteur de l'image de fond"
          />
          <span className="w-9 text-right text-[11px] tabular-nums text-muted">{height}px</span>
        </div>
      )}
    </header>
  );
}
