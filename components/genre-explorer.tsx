"use client";

import { useCallback } from "react";
import { SuggestionExplorer } from "./suggestion-explorer";
import type { GenreNote } from "@/lib/genre-picks";
import type { MediaKind, SuggestionView } from "@/lib/types";

/** Propositions par genre : 20 titres au départ, puis 20 autres quand on descend. */
export function GenreExplorer({
  kind,
  genreNotes,
  items,
  total,
  ratings,
}: {
  kind: MediaKind;
  genreNotes: GenreNote[];
  items: SuggestionView[];
  total: number;
  ratings: Record<number, number>;
}) {
  const notesKey = JSON.stringify(genreNotes);
  const loadMore = useCallback(
    async (offset: number, limit: number): Promise<SuggestionView[]> => {
      const res = await fetch("/api/genre-picks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, notes: JSON.parse(notesKey) as GenreNote[], offset, limit }),
      });
      const json = (await res.json().catch(() => ({}))) as { items?: SuggestionView[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Chargement impossible.");
      return json.items ?? [];
    },
    [kind, notesKey],
  );
  return (
    <SuggestionExplorer
      items={items}
      rateable
      ratings={ratings}
      compact
      pageSize={20}
      totalCount={total}
      loadMore={loadMore}
    />
  );
}
