"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import type { PlatformMode, PrefsView } from "@/lib/prefs";
import type { MediaKind } from "@/lib/types";

type Option = { code: string; name: string };

/**
 * Bloc Plateformes des recommandations : « Afficher tous les films » (ou toutes
 * les séries), même hors de tes plateformes, ou « Mes plateformes ».
 * Les plateformes se choisissent dans Modifier mon profil. Un clic sur
 * « Mes plateformes » cherche jusqu'à 60 titres disponibles sur ces plateformes,
 * sans modifier les propositions de base.
 */
export function PlatformControls({
  options,
  prefs,
  kind,
  version,
  platformMissing = false,
}: {
  options: Option[];
  prefs: PrefsView;
  kind: MediaKind;
  /** Change quand la liste ou les préférences rendues par le serveur changent. */
  version: string;
  /** Mode « Mes plateformes » sans liste en cache : on la recalcule automatiquement. */
  platformMissing?: boolean;
}) {
  const router = useRouter();
  const isFilm = kind === "film";
  const [mode, setMode] = useState<PlatformMode>(prefs.mode === "only" ? "only" : "all");
  const [refreshing, setRefreshing] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [autoTried, setAutoTried] = useState(false);
  const editHref = isFilm ? "/profil/modifier#plateformes" : "/profil/modifier?type=tv#plateformes";
  const names = prefs.platforms.map((code) => options.find((o) => o.code === code)?.name ?? code);
  const modes: { value: PlatformMode; label: string; hint: string }[] = [
    {
      value: "all",
      label: isFilm ? "Afficher tous les films" : "Afficher toutes les séries",
      hint: isFilm
        ? "Afficher tous les films, même ceux qui ne sont pas sur mes plateformes"
        : "Afficher toutes les séries, même celles qui ne sont pas sur mes plateformes",
    },
    { value: "only", label: "Mes plateformes", hint: "Sur mes plateformes uniquement" },
  ];

  // La nouvelle liste est arrivée : on retire l'écran de chargement.
  useEffect(() => {
    setRefreshing(false);
  }, [version]);

  const runPlatformBuild = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      // Cherche jusqu'à 60 titres sur les plateformes choisies, sans toucher aux propositions de base.
      const res = await fetch("/api/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, scope: "platforms" }),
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
  }, [kind, router, startTransition]);

  // Mode « Mes plateformes » sans cache (nouvelle version de clé, profil ancien) :
  // la liste se reconstruit toute seule une fois, sans clic.
  useEffect(() => {
    if (!platformMissing || autoTried || mode !== "only" || !prefs.platforms.length) return;
    setAutoTried(true);
    void runPlatformBuild();
  }, [platformMissing, autoTried, mode, prefs.platforms.length, runPlatformBuild]);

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
    setRefreshing(true);
    try {
      await save({ mode: "all" });
      setMode("all");
    } catch (err) {
      setRefreshing(false);
      setMode(previous);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      return;
    }
    startTransition(() => router.refresh());
    // Filet de sécurité si la liste rendue ne change pas (démo, erreur).
    window.setTimeout(() => setRefreshing(false), 1500);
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
    setAutoTried(true);
    try {
      await save({ mode: "only" });
      setMode("only");
    } catch (err) {
      setRefreshing(false);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      return;
    }
    await runPlatformBuild();
  }

  const status = !prefs.platforms.length
    ? "Aucune plateforme choisie pour l'instant."
    : mode === "only"
      ? `Seuls les titres disponibles sur tes plateformes (${names.join(", ")}) sont affichés.`
      : isFilm
        ? `Tous les films sont affichés, même ceux qui ne sont pas sur tes plateformes (${names.join(", ")}).`
        : `Toutes les séries sont affichées, même celles qui ne sont pas sur tes plateformes (${names.join(", ")}).`;

  return (
    <details
      className="collapsible card-surface p-5"
      aria-label="Plateformes et filtres"
      aria-busy={refreshing || undefined}
    >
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
          {modes.map((m) => (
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
        {refreshing && (
          <p
            className="mt-3 flex items-center gap-2 text-[11px] leading-relaxed text-muted"
            role="status"
            aria-live="polite"
          >
            <span
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-line-strong ${
                isFilm ? "border-t-loading" : "border-t-loading-tv"
              }`}
            />
            <span>{isFilm ? "Chargement des films…" : "Chargement des séries…"}</span>
          </p>
        )}
        {platformMissing && !refreshing && (
          <div className="mt-3 rounded-card border border-line-soft bg-inset px-3 py-2">
            <p className="text-[11px] leading-relaxed text-muted">
              Ta liste « Mes plateformes » n&apos;est pas encore calculée : la liste de base filtrée s&apos;affiche en
              attendant.
            </p>
            <button
              type="button"
              onClick={() => {
                setAutoTried(true);
                void runPlatformBuild();
              }}
              className="mt-2 rounded-full border border-line px-3 py-1.5 text-[11px] text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
            >
              Calculer ma liste plateformes
            </button>
          </div>
        )}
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
  );
}
