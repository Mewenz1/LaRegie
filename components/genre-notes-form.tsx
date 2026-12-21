"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Option = { id: number; name: string; slug: string };

/** Les deux genres montrés quand le formulaire est replié : Drame et Comédie si possible. */
function previewOptions(options: Option[]): Option[] {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const priority = options.filter((o) => norm(o.name) === "drame" || norm(o.name) === "comedie");
  const out: Option[] = [];
  for (const o of [...priority, ...options]) {
    if (out.length >= 2) break;
    if (!out.includes(o)) out.push(o);
  }
  return out;
}

/**
 * Écran avant les propositions par genre : une note de 0 à 10 par genre.
 * Seuls deux genres sont affichés au départ ; « Afficher tous les genres »
 * déplie la liste complète. Le formulaire reste ouvert même quand des choix
 * sont déjà enregistrés ; « Réduire » permet de le replier en une barre compacte.
 */
export function GenreNotesForm({
  kind,
  options,
  initial,
  collapsed = false,
}: {
  kind: "film" | "tv";
  options: Option[];
  initial: Record<string, number>;
  /** Vrai quand des choix existent déjà : le formulaire démarre replié. */
  collapsed?: boolean;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, number>>(() => {
    const base: Record<string, number> = {};
    for (const o of options) base[o.slug] = initial[o.slug] ?? 5;
    return base;
  });
  const [editing, setEditing] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = options.filter((o) => notes[o.slug] !== 5).length;
  const liked = options.filter((o) => (notes[o.slug] ?? 5) > 5).length;
  const avoided = options.filter((o) => (notes[o.slug] ?? 5) < 5).length;
  const visible = showAll ? options : previewOptions(options);

  function setNote(slug: string, value: number) {
    const next = Math.min(10, Math.max(0, value));
    setNotes((prev) => ({ ...prev, [slug]: next }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const chosen: Record<string, number> = {};
    for (const o of options) {
      const note = notes[o.slug];
      if (note != null && note !== 5) chosen[o.slug] = note;
    }
    try {
      // Garde les choix en mémoire (cookie) pour les retrouver en changeant de page.
      const res = await fetch("/api/genre-prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, notes: chosen }),
      });
      if (!res.ok) throw new Error("Choix de genres impossibles à enregistrer.");
      const hasChosen = Object.keys(chosen).length > 0;
      setBusy(false);
      router.push(`/sans-compte?type=${kind}${hasChosen ? "" : "&g="}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Choix de genres impossibles à enregistrer.");
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="card-surface mt-6 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="label text-faint">Tes genres sur 10</p>
          <p className="mt-1 text-xs text-muted">
            {changed > 0
              ? `${liked} genre${liked > 1 ? "s" : ""} aimé${liked > 1 ? "s" : ""}, ${avoided} évité${avoided > 1 ? "s" : ""} — enregistré.`
              : "Aucun genre choisi pour l'instant."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
        >
          Modifier mes genres
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card-surface mt-6 p-4 sm:p-6">
      <div>
        <h2 className="label text-faint">Ta préférence par genre</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Règle chaque genre : 0 = tu ne veux pas, 5 = neutre, 10 = tu adores. Les genres au-dessus de 5 guident
          les propositions, ceux sous 5 sont évités.
        </p>
        {/* Petit graphique de repère : gauche = ne veut pas, milieu = neutre, droite = adore. */}
        <div className="mt-4 max-w-xl" aria-hidden="true">
          <div
            className="h-2 w-full rounded-full"
            style={{ backgroundImage: "var(--gradient-accent)" }}
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-faint">
            <span>0 · Ne veut pas</span>
            <span>5 · Neutre</span>
            <span>10 · Adore</span>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {visible.map((o) => {
          const note = notes[o.slug] ?? 5;
          const tone = note > 5 ? "text-accent" : note < 5 ? "text-accent-2" : "text-faint";
          const meaning = note > 5 ? "aimé" : note < 5 ? "évité" : "neutre";
          return (
            <div
              key={o.slug}
              className="flex items-center gap-2 rounded-card border border-line bg-inset px-3 py-1.5 sm:gap-3 sm:py-2"
              title={`${o.name} : ${note}/10 (${meaning})`}
            >
              <span className="min-w-0 flex-1 truncate text-[13px] text-fg sm:w-28 sm:flex-none">{o.name}</span>
              {/* Mobile : boutons − et +, plus faciles au doigt qu'un curseur. */}
              <div
                className="flex shrink-0 items-center gap-1.5 sm:hidden sm:gap-2"
                role="group"
                aria-label={`Note pour ${o.name} sur 10`}
              >
                <button
                  type="button"
                  onClick={() => setNote(o.slug, note - 1)}
                  disabled={note <= 0}
                  aria-label={`Baisser ${o.name}`}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-lg leading-none text-fg transition-colors duration-200 hover:border-accent disabled:opacity-40"
                >
                  −
                </button>
                <span className={`w-11 shrink-0 text-center text-sm tabular-nums ${tone}`} aria-live="polite">
                  {note}/10
                </span>
                <button
                  type="button"
                  onClick={() => setNote(o.slug, note + 1)}
                  disabled={note >= 10}
                  aria-label={`Monter ${o.name}`}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-lg leading-none text-fg transition-colors duration-200 hover:border-accent disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={note}
                  onChange={(e) => setNote(o.slug, Number(e.target.value))}
                  aria-label={`Note pour ${o.name} sur 10`}
                  aria-valuetext={`${note} sur 10, ${meaning}`}
                  className="range-pref w-full min-w-0 flex-1"
                />
                <span className={`w-11 shrink-0 text-right text-xs tabular-nums ${tone}`}>{note}/10</span>
              </div>
            </div>
          );
        })}
      </div>

      {options.length > visible.length || showAll ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
        >
          {showAll ? "Réduire la liste des genres" : `Afficher tous les genres (${options.length})`}
          <span aria-hidden="true" className={`text-faint transition-transform duration-200 ${showAll ? "rotate-180" : ""}`}>
            ▾
          </span>
        </button>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-accent px-5 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60 sm:w-auto"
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
        {collapsed && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-xs text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-accent"
          >
            Réduire
          </button>
        )}
        {error && (
          <p className="text-xs text-accent-2" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
