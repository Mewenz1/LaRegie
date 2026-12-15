"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Option = { id: number; name: string; slug: string };

/**
 * Écran avant les propositions par genre : une note de 0 à 10 par genre,
 * avec le repère 0 à gauche (ne veut pas), 5 au milieu (neutre), 10 à droite (adore).
 */
export function GenreNotesForm({
  kind,
  options,
  initial,
}: {
  kind: "film" | "tv";
  options: Option[];
  initial: Record<string, number>;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, number>>(() => {
    const base: Record<string, number> = {};
    for (const o of options) base[o.slug] = initial[o.slug] ?? 5;
    return base;
  });
  const [busy, setBusy] = useState(false);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const g = options
      .filter((o) => notes[o.slug] !== 5)
      .map((o) => `${o.slug}:${notes[o.slug]}`)
      .join(",");
    setBusy(true);
    router.push(`/sans-compte?type=${kind}&g=${encodeURIComponent(g)}`);
  }

  const changed = options.filter((o) => notes[o.slug] !== 5).length;

  return (
    <form onSubmit={onSubmit} className="card-surface mt-6 p-6">
      <div>
        <h2 className="label text-faint">Ta préférence par genre</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Déplace chaque curseur : 0 = tu ne veux pas, 5 = neutre, 10 = tu adores. Les genres au-dessus de 5
          guident les propositions, ceux sous 5 sont évités.
        </p>
        {/* Petit graphique de repère : gauche = ne veut pas, milieu = neutre, droite = adore. */}
        <div className="mt-4 max-w-xl" aria-hidden="true">
          <div className="h-2 w-full rounded-full bg-gradient-to-r from-[var(--color-accent-2)] via-[var(--color-line-strong)] to-[var(--color-accent)]" />
          <div className="mt-1.5 flex justify-between text-[11px] text-faint">
            <span>0 · Ne veut pas</span>
            <span>5 · Neutre</span>
            <span>10 · Adore</span>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const note = notes[o.slug] ?? 5;
          const tone = note > 5 ? "text-accent" : note < 5 ? "text-accent-2" : "text-faint";
          const meaning = note > 5 ? "aimé" : note < 5 ? "évité" : "neutre";
          return (
            <label
              key={o.slug}
              className="flex items-center gap-3 rounded-card border border-line bg-inset px-3 py-2"
              title={`${o.name} : ${note}/10 (${meaning})`}
            >
              <span className="w-28 shrink-0 truncate text-[13px] text-fg">{o.name}</span>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={note}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setNotes((prev) => ({ ...prev, [o.slug]: value }));
                }}
                aria-label={`Note pour ${o.name} sur 10`}
                aria-valuetext={`${note} sur 10, ${meaning}`}
                className="range-pref w-full min-w-0 flex-1"
              />
              <span className={`w-11 shrink-0 text-right text-xs tabular-nums ${tone}`}>{note}/10</span>
            </label>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60"
        >
          Voir les {kind === "film" ? "films" : "séries"} par genre
        </button>
        {changed > 0 && (
          <button
            type="button"
            onClick={() => setNotes(Object.fromEntries(options.map((o) => [o.slug, 5])))}
            className="text-xs text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-accent"
          >
            Tout remettre à neutre
          </button>
        )}
      </div>
    </form>
  );
}
