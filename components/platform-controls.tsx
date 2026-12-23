"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { PlatformMode, PrefsView } from "@/lib/prefs";
import type { MediaKind } from "@/lib/types";

type Option = { code: string; name: string };

const MODES: { value: PlatformMode; label: string; hint: string }[] = [
  { value: "all", label: "Toutes", hint: "Toutes les plateformes" },
  { value: "only", label: "Mes plateformes", hint: "Sur mes plateformes uniquement" },
];

/**
 * Bloc Plateformes des recommandations : « Toutes » ou « Mes plateformes ».
 * Les plateformes se choisissent dans Modifier mon profil. Un clic sur
 * « Mes plateformes » recalcule jusqu'à 60 suggestions sur ces plateformes.
 */
export function PlatformControls({
  options,
  prefs,
  kind,
  version,
}: {
  options: Option[];
  prefs: PrefsView;
  kind: MediaKind;
  /** Change quand la liste ou les préférences rendues par le serveur changent. */
  version: string;
}) {
  const router = useRouter();
  const isFilm = kind === "film";
  const [mode, setMode] = useState<PlatformMode>(prefs.mode === "only" ? "only" : "all");
  const [refreshing, setRefreshing] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const editHref = isFilm ? "/profil/modifier#plateformes" : "/profil/modifier?type=tv#plateformes";
  const names = prefs.platforms.map((code) => options.find((o) => o.code === code)?.name ?? code);

  // La nouvelle liste est arrivée : on retire l'écran de chargement.
  useEffect(() => {
    setRefreshing(false);
  }, [version]);

  async function save(patch: Record<string, unknown>) {
    const res = await fetch("/api/prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error || "Enregistrement impossible.");
    }
  }

  async function chooseAll() {
    if (refreshing) return;
    setHint(null);
    setError(null);
    if (mode === "all") return;
    const previous = mode;
    setMode("all");
    try {
      await save({ mode: "all" });
      startTransition(() => router.refresh());
    } catch (err) {
      setMode(previous);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  }

  async function chooseMine() {
    if (refreshing) return;
    setHint(null);
    setError(null);
    if (!prefs.platforms.length) {
      setHint("Aucune plateforme choisie. Ajoute-les dans « Modifier mes plateformes ».");
      return;
    }
    setRefreshing(true);
    try {
      await save({ mode: "only" });
      setMode("only");
    } catch (err) {
      setRefreshing(false);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      return;
    }
    try {
      // Recalcule jusqu'à 60 nouvelles suggestions sur les plateformes choisies.
      const res = await fetch("/api/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
      if (!res.ok) setError(json.error || "Actualisation impossible.");
      else if (json.warning) setError(json.warning);
    } catch {
      setError("Actualisation impossible.");
    }
    startTransition(() => router.refresh());
    // Filet de sécurité si la liste rendue ne change pas (démo, erreur).
    window.setTimeout(() => setRefreshing(false), 1500);
  }

  const status = !prefs.platforms.length
    ? "Aucune plateforme choisie pour l'instant."
    : mode === "only"
      ? `Seuls les titres disponibles sur tes plateformes (${names.join(", ")}) sont affichés.`
      : `Toutes les disponibilités françaises sont affichées. Tes plateformes : ${names.join(", ")}.`;

  return (
    <>
      <details className="collapsible card-surface p-5" aria-label="Plateformes et filtres">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm text-faint transition-colors duration-200 hover:text-fg">
          <span className="label">Plateformes</span>
          <svg
            viewBox="0 0 24 24"
            className="collapsible-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-200"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </summary>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Mode de filtrage">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={mode === m.value}
              title={m.hint}
              disabled={refreshing}
              onClick={() => {
                if (m.value === "all") void chooseAll();
                else void chooseMine();
              }}
              className={`px-3 py-1.5 text-[11px] transition-colors duration-200 disabled:opacity-60 ${
                mode === m.value ? "chip chip-active" : "chip"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-faint">{status}</p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          <Link
            href={editHref}
            className="font-semibold text-accent underline underline-offset-2 transition-colors duration-200 hover:text-accent/80"
          >
            Modifier mes plateformes
          </Link>
        </p>
        {hint && (
          <p className="mt-2 text-[11px] leading-relaxed text-muted" role="status">
            {hint}
          </p>
        )}
        {error && (
          <p className="mt-2 text-xs text-accent-2" role="alert">
            {error}
          </p>
        )}
      </details>
      {refreshing && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-night"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="flex items-center gap-3 text-[13px] text-muted">
            <span
              aria-hidden="true"
              className={`h-5 w-5 animate-spin rounded-full border-2 border-line-strong ${
                isFilm ? "border-t-loading" : "border-t-loading-tv"
              }`}
            />
            <span>{isFilm ? "Chargement des films…" : "Chargement des séries…"}</span>
          </div>
        </div>
      )}
    </>
  );
}
