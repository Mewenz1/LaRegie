"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Croix pour ne plus suivre une série, avec demande de validation. Même croix que les autres pages. */
export function UntrackButton({ tmdbId, title }: { tmdbId: number; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function untrack() {
    if (busy) return;
    const confirmed = window.confirm(
      `Ne plus suivre « ${title} » ? Elle quitte En cours et À l'arrêt. Elle reste dans Vus avec ses notes.`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch("/api/untrack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || "Suppression impossible.");
      }
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void untrack()}
      aria-label={`Ne plus suivre ${title}`}
      title="Ne plus suivre"
      className="exclude-btn absolute right-0 top-0 z-10 grid h-11 w-11 cursor-pointer place-items-center focus-visible:outline-offset-2 disabled:opacity-60 sm:right-2 sm:top-2 sm:h-7 sm:w-7"
    >
      <svg viewBox="0 0 16 16" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4" />
      </svg>
    </button>
  );
}
