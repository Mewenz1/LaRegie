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
        title={
          on
            ? "Masquer les titres de ta watchlist dans les recommandations"
            : "Afficher aussi les titres de ta watchlist dans les recommandations"
        }
        className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-[10px] transition-colors duration-200 sm:px-3 sm:text-[11px] ${
          on ? "chip chip-active text-fg" : "chip text-muted"
        } disabled:opacity-60`}
      >
        <span
          aria-hidden="true"
          className={`relative inline-block h-3 w-5 shrink-0 rounded-full border transition-colors duration-200 ${
            on ? "border-accent-2 bg-accent-2/25" : "border-line bg-inset"
          }`}
        >
          <span
            className={`absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full transition-all duration-200 ${
              on ? "left-[9px] bg-accent-2" : "left-[2px] bg-faint"
            }`}
          />
        </span>
        Watchlist incluse
        {count > 0 && <span className="tabular-nums opacity-80">({count})</span>}
      </button>
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
