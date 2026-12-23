"use client";

import { useRef, useState } from "react";

type Option = { code: string; name: string };

/** Choix des plateformes du profil (page Modifier mon profil). Enregistré à chaque clic. */
export function PlatformSettings({ options, initial }: { options: Option[]; initial: string[] }) {
  const [platforms, setPlatforms] = useState(initial);
  const platformsRef = useRef(platforms);
  platformsRef.current = platforms;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(code: string) {
    const current = platformsRef.current;
    const next = current.includes(code) ? current.filter((p) => p !== code) : [...current, code];
    platformsRef.current = next;
    setPlatforms(next);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platforms: next }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || "Enregistrement impossible.");
      }
    } catch (err) {
      platformsRef.current = current;
      setPlatforms(current);
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3" role="group" aria-label="Mes plateformes">
        {options.map((p) => (
          <label key={p.code} className="flex cursor-pointer items-center gap-2 text-[13px] text-muted">
            <input
              type="checkbox"
              checked={platforms.includes(p.code)}
              onChange={() => void toggle(p.code)}
              className="h-3.5 w-3.5 rounded border-line bg-night"
            />
            <span className="truncate">{p.name}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-faint" role="status">
        {busy
          ? "Mise à jour…"
          : platforms.length
            ? `${platforms.length} plateforme${platforms.length > 1 ? "s" : ""} sélectionnée${platforms.length > 1 ? "s" : ""}.`
            : "Aucune plateforme sélectionnée."}
      </p>
      {error && (
        <p className="mt-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
