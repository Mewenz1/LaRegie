"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { PlatformMode, PrefsView } from "@/lib/prefs";

type Option = { code: string; name: string };

const MODES: { value: PlatformMode; label: string; hint: string }[] = [
  { value: "all", label: "Toutes", hint: "Toutes les plateformes" },
  { value: "only", label: "Mes plateformes", hint: "Sur mes plateformes uniquement" },
  { value: "hide", label: "Masquer", hint: "Masquer mes plateformes" },
];

export function PlatformControls({
  options,
  prefs,
  watchlistCount,
}: {
  options: Option[];
  prefs: PrefsView;
  watchlistCount: number;
}) {
  const router = useRouter();
  const [platforms, setPlatforms] = useState<string[]>(prefs.platforms);
  const platformsRef = useRef(platforms);
  platformsRef.current = platforms;
  const [mode, setMode] = useState<PlatformMode>(prefs.mode);
  const [includeWatchlist, setIncludeWatchlist] = useState(prefs.includeWatchlist);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function save(patch: Record<string, unknown>) {
    setError(null);
    try {
      const res = await fetch("/api/prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || "Enregistrement impossible.");
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  }

  function togglePlatform(code: string) {
    const current = platformsRef.current;
    const next = current.includes(code) ? current.filter((p) => p !== code) : [...current, code];
    platformsRef.current = next;
    setPlatforms(next);
    void save({ platforms: next });
  }

  return (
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
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mode de filtrage">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={mode === m.value}
                title={m.hint}
                onClick={() => {
                  setMode(m.value);
                  void save({ mode: m.value });
                }}
                className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
                  mode === m.value ? "chip chip-active" : "chip"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={includeWatchlist}
            onChange={(e) => {
              setIncludeWatchlist(e.target.checked);
              void save({ includeWatchlist: e.target.checked });
            }}
            className="h-3.5 w-3.5 rounded border-line bg-night"
          />
          Inclure ma watchlist
          {watchlistCount > 0 && <span className="text-faint">({watchlistCount})</span>}
        </label>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
        {options.map((p) => (
          <label key={p.code} className="flex cursor-pointer items-center gap-2 text-[13px] text-muted">
            <input
              type="checkbox"
              checked={platforms.includes(p.code)}
              onChange={() => togglePlatform(p.code)}
              className="h-3.5 w-3.5 rounded border-line bg-night"
            />
            <span className="truncate">{p.name}</span>
          </label>
        ))}
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-faint">
        {mode === "only"
          ? platforms.length
            ? `Seuls les titres sur ${platforms.length} plateforme(s) sélectionnée(s) sont affichés.`
            : "Coche au moins une plateforme pour filtrer."
          : mode === "hide"
            ? "Les titres présents sur tes plateformes sont masqués."
            : "Toutes les disponibilités françaises sont affichées."}
        {pending ? " Mise à jour…" : ""}
      </p>
      {error && (
        <p className="mt-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
    </details>
  );
}
