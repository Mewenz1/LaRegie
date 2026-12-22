"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Bouton « Watchlist incluse » de la page Recommandations : inclut ou masque les titres de la watchlist. */
export function WatchlistToggle({ initial, count }: { initial: boolean; count: number }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const next = !on;
    try {
      const res = await fetch("/api/prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ includeWatchlist: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Préférence impossible à enregistrer.");
      setOn(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Préférence impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={on}
        disabled={busy}
        onClick={() => void toggle()}
        title="Afficher aussi les titres de ta watchlist dans les recommandations"
        className={`whitespace-nowrap px-2.5 py-1.5 text-[10px] transition-colors duration-200 sm:px-3 sm:text-[11px] ${
          on ? "chip chip-active" : "chip"
        } disabled:opacity-60`}
      >
        {busy ? "Mise à jour…" : "Watchlist incluse"}
        {count > 0 && <span className="ml-1 tabular-nums opacity-80">({count})</span>}
      </button>
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
