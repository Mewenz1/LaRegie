"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

export type RatingKind = "film" | "tv";

/** Texte affiché pendant le recalcul des recommandations. */
export const SYNC_LABEL = "Mise à jour des recommandations…";

/**
 * Recalcul des recommandations après un changement de note.
 * Les appels sont regroupés par type : une seule actualisation part après une
 * courte pause, et une note arrivée pendant le calcul déclenche un seul autre calcul.
 */
const timers: Partial<Record<RatingKind, ReturnType<typeof setTimeout>>> = {};
const busy: Partial<Record<RatingKind, boolean>> = {};
const again: Partial<Record<RatingKind, boolean>> = {};
const waiters: Record<RatingKind, Array<() => void>> = { film: [], tv: [] };

async function run(kind: RatingKind): Promise<void> {
  if (busy[kind]) {
    again[kind] = true;
    return;
  }
  busy[kind] = true;
  try {
    await fetch("/api/refresh-dirty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
  } catch {
    // Le bouton « Actualiser » reste disponible pour réessayer.
  }
  busy[kind] = false;
  if (again[kind]) {
    again[kind] = false;
    await run(kind);
  }
  const callbacks = waiters[kind].splice(0);
  for (const cb of callbacks) cb();
}

/** À appeler après qu'une note a bien été enregistrée. */
export function useRecommendationsSync(kind: RatingKind) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const wait = useCallback(() => {
    setSyncing(true);
    waiters[kind].push(() => {
      if (!mounted.current) return;
      setSyncing(false);
      router.refresh();
    });
  }, [kind, router]);

  /** Pour une note qui vient d'être enregistrée : relance un calcul après une courte pause. */
  const schedule = useCallback(() => {
    wait();
    if (timers[kind]) clearTimeout(timers[kind]);
    timers[kind] = setTimeout(() => {
      timers[kind] = undefined;
      void run(kind);
    }, 1500);
  }, [kind, wait]);

  /** Pour des recommandations déjà marquées à recalculer : ne relance rien si un calcul est prévu. */
  const ensure = useCallback(() => {
    wait();
    if (busy[kind] || timers[kind]) return;
    timers[kind] = setTimeout(() => {
      timers[kind] = undefined;
      void run(kind);
    }, 50);
  }, [kind, wait]);

  return { syncing, schedule, ensure };
}
