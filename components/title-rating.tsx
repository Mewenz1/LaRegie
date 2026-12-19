"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { StarPicker } from "./star-picker";
import { formatNote10 } from "@/lib/film-analysis";
import type { MediaKind } from "@/lib/types";

/** Change la note d'un titre depuis sa fiche détail (films ou séries vus). */
export function TitleRating({
  kind,
  tmdbId,
  initialRating,
  seen = true,
}: {
  kind: MediaKind;
  tmdbId: number;
  initialRating: number | null;
  seen?: boolean;
}) {
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(initialRating);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rate(stars: number) {
    const previous = rating;
    setBusy(true);
    setError(null);
    setRating(stars * 2);
    try {
      const res = await fetch(seen ? "/api/entry-rating" : "/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setRating(previous);
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-inset px-3 py-2">
      <span className="label text-faint">Ma note</span>
      <StarPicker
        value={Math.round((rating ?? 0) / 2)}
        disabled={busy}
        onSelect={(n) => void rate(n)}
        label="Changer ma note sur 5 étoiles"
        sizeClass="text-xl"
      />
      <span className="text-xs tabular-nums text-muted">{rating != null ? formatNote10(rating) : "Non noté"}</span>
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
