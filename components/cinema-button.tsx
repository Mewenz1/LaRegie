"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TicketIcon } from "./ticket-icon";
import type { MediaKind } from "@/lib/types";

/**
 * Panneau « Séance au cinéma » sur la fiche film : bascule la marque
 * « vu au cinéma » et permet d'écrire un souvenir de séance (280 caractères).
 */
export function CinemaPanel({
  kind,
  tmdbId,
  initialCinema,
  initialNote = null,
}: {
  kind: MediaKind;
  tmdbId: number;
  initialCinema: boolean;
  initialNote?: string | null;
}) {
  const router = useRouter();
  const [cinema, setCinema] = useState(initialCinema);
  const [note, setNote] = useState(initialNote ?? "");
  const [savedNote, setSavedNote] = useState(initialNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCinema(initialCinema);
  }, [initialCinema]);

  useEffect(() => {
    setNote(initialNote ?? "");
    setSavedNote(initialNote ?? "");
  }, [initialNote]);

  async function save(payload: { cinema?: boolean; note?: string | null }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const previousCinema = cinema;
    const previousNote = savedNote;
    if (payload.cinema !== undefined) setCinema(payload.cinema);
    if (payload.note !== undefined) {
      setSavedNote(payload.note ?? "");
      setNote(payload.note ?? "");
    }
    try {
      const res = await fetch("/api/entry-cinema", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, ...payload }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        cinema?: boolean;
        note?: string | null;
      };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      if (typeof json.cinema === "boolean") setCinema(json.cinema);
      if (json.note !== undefined) {
        setSavedNote(json.note ?? "");
        setNote(json.note ?? "");
      }
      router.refresh();
    } catch (err) {
      setCinema(previousCinema);
      setSavedNote(previousNote);
      setNote(previousNote);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  const noteDirty = note.trim() !== savedNote.trim();

  return (
    <section className="card-surface p-5" aria-label="Séance au cinéma">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label text-accent">Séance au cinéma</p>
          <p className="mt-1 font-display text-2xl uppercase leading-none">
            {cinema ? "Vu au cinéma" : "Pas vu au cinéma"}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void save({ cinema: !cinema })}
          aria-pressed={cinema}
          title={cinema ? "Retirer la marque « vu au cinéma »" : "Marquer ce film comme vu au cinéma"}
          className={`chip inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[11px] transition-colors duration-200 hover:border-accent/60 disabled:opacity-60 ${
            cinema ? "border-accent/60 bg-accent-soft text-accent" : "text-muted hover:text-accent"
          }`}
        >
          <TicketIcon />
          {cinema ? "Retirer" : "Vu au cinéma"}
        </button>
      </div>
      {cinema && (
        <div className="mt-4 border-t border-line-soft pt-3">
          <label htmlFor={`cinema-note-${tmdbId}`} className="label block text-faint">
            Souvenir de séance
          </label>
          <textarea
            id={`cinema-note-${tmdbId}`}
            value={note}
            maxLength={280}
            rows={3}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Avec qui, place, avant-première, festival, séance spéciale…"
            className="mt-2 w-full resize-y rounded-card border border-line bg-inset px-3 py-2 text-xs leading-relaxed text-fg placeholder:text-faint disabled:opacity-60"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] tabular-nums text-faint">{note.length}/280</span>
            <button
              type="button"
              disabled={busy || !noteDirty}
              onClick={() => void save({ note: note.trim() ? note.trim() : null })}
              className="chip px-3 py-1.5 text-[11px] transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-50"
            >
              {busy ? "Enregistrement…" : "Enregistrer le souvenir"}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="mt-2 text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Petite icône seule : agenda et cartes des films vus. */
export function CinemaButton({
  kind,
  tmdbId,
  initialCinema,
  className = "",
}: {
  kind: MediaKind;
  tmdbId: number;
  initialCinema: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [cinema, setCinema] = useState(initialCinema);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCinema(initialCinema);
  }, [initialCinema]);

  async function toggle() {
    if (busy) return;
    const next = !cinema;
    setBusy(true);
    setError(null);
    setCinema(next);
    try {
      const res = await fetch("/api/entry-cinema", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, cinema: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; cinema?: boolean };
      if (!res.ok) throw new Error(json.error || "Marque « vu au cinéma » impossible à enregistrer.");
      if (typeof json.cinema === "boolean") setCinema(json.cinema);
      router.refresh();
    } catch (err) {
      setCinema(!next);
      setError(err instanceof Error ? err.message : "Marque « vu au cinéma » impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        aria-pressed={cinema}
        aria-label={cinema ? "Retirer ce film des films vus au cinéma" : "Marquer ce film comme vu au cinéma"}
        title={cinema ? "Vu au cinéma" : "Marquer comme vu au cinéma"}
        className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full border transition-colors duration-200 disabled:opacity-60 ${
          cinema
            ? "border-accent/60 bg-accent-soft text-accent"
            : "border-line-strong bg-badge text-fg backdrop-blur hover:text-accent"
        } ${className}`}
      >
        <TicketIcon className="h-[18px] w-[18px]" />
      </button>
      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
