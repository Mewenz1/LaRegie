"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Bouton pour mettre une série « à l'arrêt » ou la remettre en cours. */
export function SeriesStopButton({ tmdbId, stopped }: { tmdbId: number; stopped: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stopped", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, stopped: !stopped }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Choix impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Choix impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="block">
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        className={`chip min-h-11 w-full justify-center px-3 py-1.5 text-[11px] font-medium transition-colors duration-200 active:scale-[0.98] disabled:opacity-60 sm:min-h-0 ${
          stopped
            ? "border-accent/45 bg-panel text-accent hover:border-accent hover:bg-accent-soft hover:text-accent"
            : "border-line bg-transparent text-muted hover:border-line-strong hover:bg-raised hover:text-fg"
        }`}
      >
        {busy ? "Enregistrement…" : stopped ? "Reprendre" : "Mettre à l'arrêt"}
      </button>
      {error && (
        <span className="mt-1 block text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
