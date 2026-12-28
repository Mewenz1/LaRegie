"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Objectif annuel de séances au cinéma : progression et réglage du nombre. */
export function CinemaGoalForm({
  initialGoal,
  count,
  year,
}: {
  initialGoal: number | null;
  count: number;
  year: number;
}) {
  const router = useRouter();
  const [goal, setGoal] = useState(initialGoal);
  const [draft, setDraft] = useState(initialGoal != null ? String(initialGoal) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setGoal(initialGoal);
    setDraft(initialGoal != null ? String(initialGoal) : "");
  }, [initialGoal]);

  async function save(value: string) {
    if (busy) return;
    const previous = goal;
    const next = value.trim() === "" ? null : Number(value);
    setBusy(true);
    setError(null);
    setGoal(next);
    try {
      const res = await fetch("/api/cinema-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; cinemaGoal?: number | null };
      if (!res.ok) throw new Error(json.error || "Objectif impossible à enregistrer.");
      if (json.cinemaGoal !== undefined) {
        setGoal(json.cinemaGoal);
        setDraft(json.cinemaGoal != null ? String(json.cinemaGoal) : "");
      }
      router.refresh();
    } catch (err) {
      setGoal(previous);
      setDraft(previous != null ? String(previous) : "");
      setError(err instanceof Error ? err.message : "Objectif impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  const percent = goal != null && goal > 0 ? Math.min(100, Math.round((count / goal) * 100)) : 0;
  const remaining = goal != null ? Math.max(0, goal - count) : 0;

  return (
    <div className="mt-3 space-y-3">
      {goal != null ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13px] text-fg">
              <span className="font-semibold tabular-nums">{count.toLocaleString("fr-FR")}</span>
              <span className="text-muted"> séance{count > 1 ? "s" : ""} sur </span>
              <span className="font-semibold tabular-nums">{goal.toLocaleString("fr-FR")}</span>
              <span className="text-muted"> en {year}</span>
            </p>
            <span className="text-[11px] font-semibold tabular-nums text-accent">{percent} %</span>
          </div>
          <span className="block h-[8px] w-full overflow-hidden rounded-full bg-raised">
            <span
              className="stats-bar-fill block h-full rounded-full"
              style={{
                width: `${percent}%`,
                backgroundImage: "var(--gradient-bar)",
                boxShadow: "0 0 10px color-mix(in srgb, var(--color-accent) 45%, transparent)",
              }}
            />
          </span>
          <p className="text-[11px] text-faint">
            {remaining === 0
              ? "Objectif atteint. Bravo !"
              : `Encore ${remaining.toLocaleString("fr-FR")} séance${remaining > 1 ? "s" : ""} pour atteindre ton objectif.`}
          </p>
        </>
      ) : (
        <p className="text-[13px] text-muted">
          Choisis un nombre de séances au cinéma pour {year}. Les films marqués « Vu au cinéma » comptent.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex items-center gap-2 text-[11px] text-muted">
          <span>Objectif {year}</span>
          <input
            type="number"
            min={1}
            max={500}
            inputMode="numeric"
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={`Objectif de séances au cinéma pour ${year}`}
            className="w-20 rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
          />
        </label>
        <button
          type="button"
          disabled={busy || draft.trim() === (goal != null ? String(goal) : "")}
          onClick={() => void save(draft)}
          className="chip px-3 py-1.5 text-[11px] transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-50"
        >
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        {goal != null && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save("")}
            className="text-[11px] text-muted underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-fg disabled:opacity-50"
          >
            Retirer l&apos;objectif
          </button>
        )}
      </div>
      {error && (
        <p className="text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
