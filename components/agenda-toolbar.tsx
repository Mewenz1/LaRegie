"use client";

import { parseAgendaSort, type AgendaSortOption } from "@/lib/agenda";
import type { MediaKind } from "@/lib/types";

export type AgendaFilters = {
  sort: AgendaSortOption;
  /** Note exacte en étoiles (1 à 5), ou null pour toutes les notes. */
  stars: number | null;
  /** Année de visionnage, ou null pour toutes les années. */
  year: number | null;
};

export const DEFAULT_AGENDA_FILTERS: AgendaFilters = { sort: "date-desc", stars: null, year: null };

const SORT_OPTIONS: { value: AgendaSortOption; label: string }[] = [
  { value: "date-desc", label: "Date de visionnage · récent d'abord" },
  { value: "date-asc", label: "Date de visionnage · ancien d'abord" },
  { value: "rating-desc", label: "Ma note · haute d'abord" },
  { value: "rating-asc", label: "Ma note · basse d'abord" },
];

/** Barre de tri et de filtres de l'agenda : date ou note, étoiles, année de visionnage. */
export function AgendaToolbar({
  filters,
  onChange,
  years,
  count,
  kind,
}: {
  filters: AgendaFilters;
  onChange: (next: AgendaFilters) => void;
  years: number[];
  count: number;
  kind: MediaKind;
}) {
  const isFilm = kind === "film";
  const selectClass =
    "rounded-[6px] border border-line bg-inset px-2 py-1.5 text-xs text-fg focus-visible:outline-offset-2";
  const labelClass = "flex flex-col gap-1 text-[11px] text-faint";

  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-panel border border-line bg-panel px-4 py-3">
      <label className={labelClass}>
        Trier par
        <select
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: parseAgendaSort(e.target.value) })}
          className={`${selectClass} max-w-[15rem]`}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Note
        <select
          value={filters.stars ?? ""}
          onChange={(e) => onChange({ ...filters, stars: e.target.value ? Number(e.target.value) : null })}
          className={selectClass}
        >
          <option value="">Toutes</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} étoile{n > 1 ? "s" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Année de visionnage
        <select
          value={filters.year ?? ""}
          onChange={(e) => onChange({ ...filters, year: e.target.value ? Number(e.target.value) : null })}
          className={selectClass}
        >
          <option value="">Toutes</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <p className="ml-auto self-end text-[11px] text-faint" role="status">
        {count} {isFilm ? `film${count > 1 ? "s" : ""}` : `saison${count > 1 ? "s" : ""}`}
      </p>
    </div>
  );
}
