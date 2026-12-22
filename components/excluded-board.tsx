"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usePosterMap } from "./poster-overrides";
import { effectivePoster } from "@/lib/poster-key";
import { StarPicker } from "./star-picker";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";

export type ExcludedItem = {
  id: string;
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
};

/** Liste des titres exclus : les noter (étoiles) ou les enlever des exclus. */
export function ExcludedBoard({
  kind,
  items,
  ratings = {},
}: {
  kind: "film" | "tv";
  items: ExcludedItem[];
  ratings?: Record<number, number>;
}) {
  const router = useRouter();
  const posterMap = usePosterMap();
  const noun = kind === "film" ? "film" : "série";
  const base = kind === "film" ? "/films" : "/series";
  const [rows, setRows] = useState(items);
  useEffect(() => {
    setRows(items);
  }, [items]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  async function removeFromExcluded(item: ExcludedItem) {
    setBusyId(item.tmdbId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/excluded", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", kind, tmdbId: item.tmdbId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Impossible d'enlever ce titre des exclus.");
      setRows((prev) => prev.filter((r) => r.tmdbId !== item.tmdbId));
      setNotice(`« ${item.title} » n'est plus exclu : il peut réapparaître dans les propositions.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enlever ce titre des exclus.");
    } finally {
      setBusyId(null);
    }
  }

  async function rate(item: ExcludedItem, stars: number) {
    setBusyId(item.tmdbId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: item.tmdbId, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      setRows((prev) => prev.filter((r) => r.tmdbId !== item.tmdbId));
      setNotice(
        `« ${item.title} » noté ${stars.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} étoile${stars > 1 ? "s" : ""} : il quitte les exclus.`,
      );
      schedule();
      router.refresh();
      window.dispatchEvent(
        new CustomEvent("regie:rated", {
          detail: {
            kind,
            tmdbId: item.tmdbId,
            title: item.title,
            year: item.year,
            poster: item.poster,
            stars,
          },
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {notice && (
        <p className="rounded-card border border-line bg-inset px-3 py-2 text-xs text-muted" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {(busyId != null || syncing) && (
        <p className="text-xs text-muted" role="status">
          {busyId != null ? "Enregistrement…" : SYNC_LABEL}
        </p>
      )}
      {rows.length === 0 ? (
        <div className="card-surface p-6">
          <p className="text-sm text-muted">Aucun {noun} exclu pour l&apos;instant.</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((item) => (
            <li
              key={item.id}
              className="card-surface flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap"
            >
              <Link
                href={`${base}/${item.tmdbId}`}
                className="group flex min-w-0 flex-1 items-center gap-3"
                aria-label={`Voir la fiche de ${item.title}`}
              >
                {effectivePoster(posterMap, kind, item.tmdbId, item.poster) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={effectivePoster(posterMap, kind, item.tmdbId, item.poster) ?? ""}
                    alt=""
                    className="h-24 w-16 shrink-0 rounded object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="h-24 w-16 shrink-0 rounded bg-raised" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[18px] uppercase leading-tight transition-colors duration-200 group-hover:text-accent">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[11px] text-faint">
                    {[item.year, kind === "film" ? "Film" : "Série"].filter(Boolean).join(" — ")}
                  </p>
                  <p className="mt-1 text-[11px] text-faint sm:hidden">Ouvrir la fiche pour noter</p>
                  <div className="mt-2 hidden sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                    <span className="label text-faint">Ma note</span>
                    <StarPicker
                      value={ratings[item.tmdbId] ?? 0}
                      disabled={busyId != null}
                      onSelect={(n) => void rate(item, n)}
                      label={`Noter ${item.title} sur 5 étoiles`}
                      size="md"
                    />
                  </div>
                </div>
              </Link>
              <button
                type="button"
                disabled={busyId != null}
                onClick={() => void removeFromExcluded(item)}
                className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
              >
                Enlever des exclus
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
