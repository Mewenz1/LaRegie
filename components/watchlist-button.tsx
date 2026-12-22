"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MediaKind } from "@/lib/types";

/** Bouton pour ajouter un titre à sa watchlist, ou l'en retirer. */
export function WatchlistButton({
  kind,
  tmdbId,
  title,
  year = null,
  poster = null,
  initial = false,
  className = "",
  onChange,
}: {
  kind: MediaKind;
  tmdbId: number;
  title: string;
  year?: number | null;
  poster?: string | null;
  initial?: boolean;
  className?: string;
  /** Appelé après un ajout ou un retrait réussi. */
  onChange?: (inWatchlist: boolean) => void;
}) {
  const router = useRouter();
  const [active, setActive] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const action = active ? "remove" : "add";
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind, tmdbId, title, year, poster }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; inWatchlist?: boolean };
      if (!res.ok) throw new Error(json.error || "Watchlist impossible à modifier.");
      const next = typeof json.inWatchlist === "boolean" ? json.inWatchlist : action === "add";
      setActive(next);
      onChange?.(next);
      setNotice(
        next
          ? `« ${title} » ajouté à ta watchlist.`
          : `« ${title} » retiré de ta watchlist.`,
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Watchlist impossible à modifier.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-pressed={active}
        disabled={busy}
        onClick={() => void toggle()}
        className={`rounded-full border px-3 py-1.5 text-xs transition-colors duration-200 disabled:opacity-60 ${
          active
            ? "border-accent text-accent hover:border-accent-2 hover:text-accent-2"
            : "border-line text-fg hover:border-accent hover:text-accent"
        }`}
      >
        {busy ? "Enregistrement…" : active ? "Retirer de ma watchlist" : "Ajouter à ma watchlist"}
      </button>
      {notice && (
        <span className="text-[11px] text-muted" role="status">
          {notice}
        </span>
      )}
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
