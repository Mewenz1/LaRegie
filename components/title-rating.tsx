"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SeenToggle } from "./seen-toggle";
import { StarPicker } from "./star-picker";
import { formatNote10 } from "@/lib/film-analysis";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { MediaKind } from "@/lib/types";

/** Note d'un titre depuis sa fiche détail (films ou séries), noté ou vu sans note. */
export function TitleRating({
  kind,
  tmdbId,
  initialRating,
  initialWatchedAt = null,
  initialRewatchCount = 0,
  seen = true,
  onRated,
}: {
  kind: MediaKind;
  tmdbId: number;
  initialRating: number | null;
  /** Jour de visionnage « AAAA-MM-JJ », si connu. */
  initialWatchedAt?: string | null;
  /** Séances supplémentaires après la première (vu 2 fois = 1). */
  initialRewatchCount?: number;
  seen?: boolean;
  /** Appelé après une note enregistrée (pour demander « Vus en entier ? » sur une série). */
  onRated?: () => void;
}) {
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(initialRating);
  const [watchedAt, setWatchedAt] = useState<string | null>(initialWatchedAt);
  const [isSeen, setIsSeen] = useState(seen);
  const [rewatchCount, setRewatchCount] = useState(initialRewatchCount);
  const [rewatchOpen, setRewatchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  useEffect(() => {
    setRating(initialRating);
  }, [initialRating]);

  useEffect(() => {
    setIsSeen(seen);
  }, [seen]);

  useEffect(() => {
    setWatchedAt(initialWatchedAt);
  }, [initialWatchedAt]);

  useEffect(() => {
    setRewatchCount(initialRewatchCount);
  }, [initialRewatchCount]);

  async function rewatch(stars?: number) {
    if (busy) return;
    const previousRating = rating;
    const previousCount = rewatchCount;
    setBusy(true);
    setError(null);
    if (stars != null) setRating(stars * 2);
    setRewatchCount(previousCount + 1);
    try {
      const res = await fetch("/api/rewatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stars != null ? { kind, tmdbId, stars } : { kind, tmdbId }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        rewatchCount?: number;
        rating?: number | null;
      };
      if (!res.ok) throw new Error(json.error || "Nouvelle séance impossible à enregistrer.");
      if (typeof json.rewatchCount === "number") setRewatchCount(json.rewatchCount);
      if (json.rating !== undefined) setRating(json.rating);
      setRewatchOpen(false);
      schedule();
      router.refresh();
    } catch (err) {
      setRating(previousRating);
      setRewatchCount(previousCount);
      setError(err instanceof Error ? err.message : "Nouvelle séance impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  async function changeDate(date: string) {
    if (busy) return;
    const previous = watchedAt;
    setBusy(true);
    setError(null);
    setWatchedAt(date || null);
    try {
      const res = await fetch("/api/entry-date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, date: date || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Date impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setWatchedAt(previous);
      setError(err instanceof Error ? err.message : "Date impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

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
      onRated?.();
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
    const previousSeen = isSeen;
    const previousRating = rating;
    setBusy(true);
    setError(null);
    setIsSeen(next);
    if (!next) setRating(null);
    try {
      const res = await fetch("/api/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, seen: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; seen?: boolean };
      if (!res.ok) throw new Error(json.error || "Statut « vu » impossible à enregistrer.");
      if (typeof json.seen === "boolean") {
        setIsSeen(json.seen);
        if (json.seen) setRating(previousRating);
        else setRating(null);
      }
      schedule();
      router.refresh();
    } catch (err) {
      setIsSeen(previousSeen);
      setRating(previousRating);
      setError(err instanceof Error ? err.message : "Statut « vu » impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  const status = rating != null ? formatNote10(rating) : isSeen ? "Vu, non noté" : "Non vu, non noté";
  const thisOne = kind === "film" ? "ce film" : "cette série";
  const views = 1 + rewatchCount;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-inset px-3 py-2">
      <span className="label text-faint">Ma note</span>
      <StarPicker
        value={(rating ?? 0) / 2}
        disabled={busy}
        onSelect={(n) => void rate(n)}
        label="Changer ma note sur 5 étoiles"
        size="lg"
      />
      <span className="text-xs tabular-nums text-muted">
        {status}
        {isSeen && views > 1 && <span className="ml-1.5 font-semibold text-accent">· Vu {views} fois</span>}
      </span>
      {isSeen && (
        <label className="flex items-center gap-1.5 text-[11px] text-muted">
          <span aria-hidden="true">Vu le</span>
          <input
            type="date"
            value={watchedAt ? watchedAt.slice(0, 10) : ""}
            disabled={busy}
            onChange={(e) => void changeDate(e.target.value)}
            aria-label={rating != null ? "Jour de visionnage" : "Jour de visionnage (vu sans note)"}
            className="rounded-[4px] border border-line bg-panel px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
          />
        </label>
      )}
      {isSeen && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setRewatchOpen((v) => !v)}
          aria-expanded={rewatchOpen}
          title={`Ajouter une séance de visionnage pour ${thisOne}`}
          className="chip px-3 py-1.5 text-[11px] transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
        >
          Revoir
        </button>
      )}
      <SeenToggle
        seen={isSeen}
        disabled={busy}
        onToggle={() => void toggleSeen(!isSeen)}
        label={rating != null ? "Vu" : "Vu sans note"}
        title={
          isSeen
            ? rating != null
              ? "Retirer de tes vus (la note est supprimée)"
              : "Retirer de tes vus"
            : "Marquer comme vu sans note"
        }
        ariaLabel={
          isSeen ? `Retirer ${thisOne} de tes vus` : `Marquer ${thisOne} comme vu sans note`
        }
        className="ml-auto"
      />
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
      {isSeen && rewatchOpen && (
        <div className="w-full rounded-card border border-accent/30 bg-night/40 px-3 py-3">
          <p className="text-xs text-muted">
            Nouvelle séance de {thisOne} : choisis une nouvelle note, ou garde la même.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="label text-faint">Nouvelle note</span>
            <StarPicker
              value={(rating ?? 0) / 2}
              disabled={busy}
              onSelect={(n) => void rewatch(n)}
              label={`Nouvelle note pour ${thisOne} après la séance`}
              size="md"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void rewatch()}
              className="chip px-3 py-1 text-[11px] transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
            >
              Garder ma note
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRewatchOpen(false)}
              className="text-[11px] text-muted underline decoration-dotted underline-offset-2 hover:text-fg disabled:opacity-60"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
