"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StarPicker } from "./star-picker";
import { formatNote10 } from "@/lib/film-analysis";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { MediaKind } from "@/lib/types";

/** Note d'un titre depuis sa fiche détail (films ou séries), noté ou vu sans note. */
export function TitleRating({
  kind,
  tmdbId,
  initialRating,
  seen = true,
}: {
  kind: MediaKind;
  tmdbId: number;
  initialRating: number | null;
  seen?: boolean;
}) {
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(initialRating);
  const [isSeen, setIsSeen] = useState(seen);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  useEffect(() => {
    setRating(initialRating);
  }, [initialRating]);

  useEffect(() => {
    setIsSeen(seen);
  }, [seen]);

  async function rate(stars: number) {
    const previous = rating;
    setBusy(true);
    setError(null);
    setRating(stars * 2);
    try {
      // Un titre déjà vu (même sans note) est dans le profil actif : on met à jour sa note.
      const res = await fetch(isSeen ? "/api/entry-rating" : "/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      setIsSeen(true);
      schedule();
      router.refresh();
    } catch (err) {
      setRating(previous);
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSeen(next: boolean) {
    if (busy) return;
    const previous = isSeen;
    setBusy(true);
    setError(null);
    setIsSeen(next);
    try {
      const res = await fetch("/api/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, seen: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; seen?: boolean };
      if (!res.ok) throw new Error(json.error || "Statut « vu » impossible à enregistrer.");
      if (typeof json.seen === "boolean") setIsSeen(json.seen);
      schedule();
      router.refresh();
    } catch (err) {
      setIsSeen(previous);
      setError(err instanceof Error ? err.message : "Statut « vu » impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  const status = rating != null ? formatNote10(rating) : isSeen ? "Vu, non noté" : "Non vu, non noté";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-inset px-3 py-2">
      <span className="label text-faint">Ma note</span>
      <StarPicker
        value={(rating ?? 0) / 2}
        disabled={busy}
        onSelect={(n) => void rate(n)}
        label="Changer ma note sur 5 étoiles"
        sizeClass="text-xl"
      />
      <span className="text-xs tabular-nums text-muted">{status}</span>
      <button
        type="button"
        aria-pressed={isSeen}
        disabled={busy || rating != null}
        onClick={() => void toggleSeen(!isSeen)}
        title={
          rating != null
            ? "Un titre noté est forcément vu."
            : isSeen
              ? "Retirer de tes vus"
              : "Marquer comme vu sans note"
        }
        aria-label={
          rating != null
            ? "Titre vu"
            : isSeen
              ? kind === "film"
                ? "Retirer ce film de tes vus"
                : "Retirer cette série de tes vus"
              : kind === "film"
                ? "Marquer ce film comme vu sans note"
                : "Marquer cette série comme vue sans note"
        }
        className={`seen-toggle ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors duration-200 disabled:cursor-default disabled:opacity-60 ${
          isSeen && rating == null ? "border-accent/50 text-fg" : "border-line text-muted"
        } ${rating == null && !busy ? "hover:border-accent hover:text-fg" : ""}`}
      >
        <span className="seen-eye" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            className="seen-eye-svg h-[18px] w-[18px]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {isSeen ? (
              <>
                <path d="M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none" />
              </>
            ) : (
              <>
                <path d="M3 12.8c2.5 3.1 5.5 4.7 9 4.7s6.5-1.6 9-4.7" />
                <path d="M5.6 15.8 4.6 17.9M12 17.5v2.4M18.4 15.8l1 2.1" />
              </>
            )}
          </svg>
        </span>
        {rating != null ? "Vu" : "Vu sans note"}
      </button>
      {syncing && (
        <span className="text-[11px] text-faint" role="status">
          {SYNC_LABEL}
        </span>
      )}
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
