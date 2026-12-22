"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { MediaKind } from "@/lib/types";

type Ctx = {
  overrides: Record<string, string>;
  setOverride: (kind: MediaKind, tmdbId: number, poster: string | null) => void;
};

const PosterOverridesContext = createContext<Ctx | null>(null);

function key(kind: string, tmdbId: number) {
  return `${kind}:${tmdbId}`;
}

/** Fournit les affiches choisies par le compte à tous les composants clients. */
export function PosterOverridesProvider({
  initial,
  children,
}: {
  initial: Record<string, string>;
  children: React.ReactNode;
}) {
  const [overrides, setOverrides] = useState(initial);
  useEffect(() => {
    setOverrides(initial);
  }, [initial]);

  const setOverride = useCallback((kind: MediaKind, tmdbId: number, poster: string | null) => {
    setOverrides((prev) => {
      const next = { ...prev };
      const k = key(kind, tmdbId);
      if (poster) next[k] = poster;
      else delete next[k];
      return next;
    });
  }, []);

  return (
    <PosterOverridesContext.Provider value={{ overrides, setOverride }}>
      {children}
    </PosterOverridesContext.Provider>
  );
}

/** Table des affiches personnalisées du compte, vide si le fournisseur est absent. */
export function usePosterMap(): Record<string, string> {
  return useContext(PosterOverridesContext)?.overrides ?? {};
}

/** Affiche à montrer : celle choisie par le compte, sinon l'affiche d'origine. */
export function usePoster(
  kind: MediaKind | undefined,
  tmdbId: number | undefined,
  poster: string | null,
): string | null {
  const overrides = usePosterMap();
  if (!kind || !tmdbId) return poster;
  return overrides[key(kind, tmdbId)] ?? poster;
}

export function useSetPosterOverride() {
  return useContext(PosterOverridesContext)?.setOverride ?? null;
}
