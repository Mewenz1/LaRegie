"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

type Result = {
  ok?: boolean;
  error?: string;
  added?: number;
  skippedDays?: number;
  skippedDated?: number;
  rated?: number;
  unknown?: number;
};

/** Ajout de diary.csv en bas de l'agenda : place les films au jour de leur séance, sans toucher aux jours déjà remplis. */
export function DiaryImport() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(file: File) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/import-diary", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as Result;
      if (!res.ok) throw new Error(json.error || "Import impossible.");
      const added = json.added ?? 0;
      const rated = json.rated ?? 0;
      const parts = [`${added} séance${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""} à l'agenda`];
      if (rated) parts.push(`${rated} note${rated > 1 ? "s" : ""} ajoutée${rated > 1 ? "s" : ""}`);
      if (json.skippedDays) {
        parts.push(
          `${json.skippedDays} ignorée${json.skippedDays > 1 ? "s" : ""} (jour déjà présent dans l'agenda)`,
        );
      }
      if (json.skippedDated) {
        parts.push(
          `${json.skippedDated} film${json.skippedDated > 1 ? "s" : ""} déjà daté${json.skippedDated > 1 ? "s" : ""}`,
        );
      }
      if (json.unknown) {
        parts.push(`${json.unknown} film${json.unknown > 1 ? "s" : ""} non reconnu${json.unknown > 1 ? "s" : ""} sur TMDB`);
      }
      setMessage(`${parts.join(" · ")}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="card-surface mt-10 p-4 sm:p-5" aria-labelledby="diary-import-title">
      <p className="label text-faint">Agenda</p>
      <h2
        id="diary-import-title"
        className="mt-1 font-display text-[15px] uppercase leading-none tracking-wide text-muted sm:text-base"
      >
        Ajouter le journal Letterboxd
      </h2>
      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
        Ajoute <code className="text-fg">diary.csv</code> (ou le ZIP Letterboxd) pour placer les films du journal
        dans ton agenda au jour de leur séance, avec la note du journal si le film n&apos;en a pas encore. Les films
        absents de ton historique sont ajoutés à tes films vus. Les jours qui ont déjà une activité dans
        l&apos;agenda ne sont pas modifiés et aucun film n&apos;y est ajouté.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label
          className={`chip inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-[12px] transition-colors duration-200 hover:border-accent/60 hover:text-accent focus-within:border-accent ${
            busy ? "pointer-events-none opacity-60" : ""
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.zip,text/csv,application/zip"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void submit(file);
            }}
          />
          {busy ? "Import en cours…" : "Choisir diary.csv"}
        </label>
      </div>
      {message && (
        <p className="mt-3 text-xs text-fg" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-3 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
