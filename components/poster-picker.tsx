"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePoster, useSetPosterOverride } from "./poster-overrides";
import type { MediaKind } from "@/lib/types";

function atSize(src: string, size: "w185" | "w500"): string {
  return src.replace(/\/w\d+\//, `/${size}/`);
}

/** Petit bouton réglage sur l'affiche : choisir une autre affiche TMDB pour ce compte. */
export function PosterPicker({
  kind,
  tmdbId,
  title,
  poster,
  posters,
}: {
  kind: MediaKind;
  tmdbId: number;
  title: string;
  poster: string | null;
  posters: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = usePoster(kind, tmdbId, poster);
  const setOverride = useSetPosterOverride();
  const choices = posters.map((src) => atSize(src, "w500"));
  const hasOverride = Boolean(current && poster && current !== poster);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function choose(url: string | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/poster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, poster: url }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Affiche impossible à enregistrer.");
      setOverride?.(kind, tmdbId, url);
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Affiche impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Changer l'affiche de ${title}`}
        title="Changer l'affiche"
        className="absolute right-1 top-1 z-10 grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/90 text-fg backdrop-blur transition-colors duration-200 hover:border-accent hover:text-accent"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Changer l'affiche de ${title}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div aria-hidden="true" className="fade-in absolute inset-0 bg-overlay" />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xs rounded-panel border border-line bg-panel-solid p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="label text-faint">Changer l&apos;affiche</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                className="grid h-7 w-7 place-items-center rounded-full border border-line text-sm text-muted transition-colors duration-200 hover:border-accent hover:text-fg"
              >
                ×
              </button>
            </div>
            <p className="mt-1 text-[11px] text-faint">Affiches proposées par TMDB. Le choix s&apos;applique partout sur le site pour ton compte.</p>
            {error && (
              <p className="mt-2 rounded-card border border-accent-2/40 bg-accent-2/10 px-2 py-1.5 text-xs text-accent-2" role="alert">
                {error}
              </p>
            )}
            {choices.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Aucune autre affiche TMDB disponible.</p>
            ) : (
              <ul className="mt-3 grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto pr-1">
                {choices.map((src) => {
                  const active = current === src;
                  return (
                    <li key={src}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void choose(src)}
                        aria-label={`Utiliser cette affiche pour ${title}`}
                        aria-pressed={active}
                        className={`block w-full cursor-pointer overflow-hidden rounded-card border bg-raised transition-colors duration-200 disabled:opacity-60 ${
                          active ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={atSize(src, "w185")} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {hasOverride && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void choose(null)}
                className="mt-3 w-full rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
              >
                Remettre l&apos;affiche d&apos;origine
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
