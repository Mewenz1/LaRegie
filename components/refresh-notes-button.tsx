"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Recalcule les propositions à partir de toutes les notes enregistrées. */
export function RefreshNotesButton({
  kind,
  dirty = false,
  label = "Actualiser les propositions",
}: {
  kind: "film" | "tv";
  /** Vrai si des notes ont changé depuis le dernier calcul : bouton mis en avant. */
  dirty?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Passe en évidence dès qu'un titre est noté sur la page, sans recharger.
  const [localDirty, setLocalDirty] = useState(dirty);
  useEffect(() => {
    setLocalDirty(dirty);
  }, [dirty]);
  useEffect(() => {
    function onRated(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string }>).detail;
      if (!detail?.kind || detail.kind !== kind) return;
      setLocalDirty(true);
    }
    window.addEventListener("regie:rated", onRated);
    return () => window.removeEventListener("regie:rated", onRated);
  }, [kind]);

  async function refresh() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/notes/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; count?: number; warning?: string };
      if (!res.ok) throw new Error(json.error || "Actualisation impossible.");
      const count = json.count ?? 0;
      setMessage(json.warning ?? `${count} proposition${count > 1 ? "s" : ""} recalculée${count > 1 ? "s" : ""}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Actualisation impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={refresh}
        disabled={busy}
        className={`rounded-full px-4 py-2 text-sm transition-colors duration-200 disabled:opacity-60 ${
          localDirty
            ? "bg-accent font-semibold text-ink hover:bg-accent/90"
            : "border border-line text-fg hover:border-accent hover:text-accent"
        }`}
      >
        {busy ? "Actualisation…" : label}
      </button>
      {busy && (
        <p className="text-[11px] text-faint" role="status">
          Recalcul des propositions… quelques secondes.
        </p>
      )}
      {message && (
        <p className="text-[11px] text-muted" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
