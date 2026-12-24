"use client";

import { StarPicker } from "./star-picker";
import { SortMenu } from "./sort-menu";
import { parseAgendaSort, type AgendaSortOption } from "@/lib/agenda";
import type { MediaKind } from "@/lib/types";

export type AgendaFilters = {
  sort: AgendaSortOption;
  /** Note exacte en étoiles par pas de 0,5 (0,5 à 5), ou null pour toutes les notes. */
  stars: number | null;
  /** Année de visionnage, ou null pour toutes les années. */
  year: number | null;
};

export const DEFAULT_AGENDA_FILTERS: AgendaFilters = { sort: "date-desc", stars: null, year: null };

const SORT_OPTIONS: { key: AgendaSortOption; label: string }[] = [
  { key: "date-desc", label: "Date · récent" },
  { key: "date-asc", label: "Date · ancien" },
  { key: "rating-desc", label: "Note · haute" },
  { key: "rating-asc", label: "Note · basse" },
];

/** Barre de tri et de filtres de l'agenda : même présentation que les autres onglets (puces et étoiles). */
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
  const chip = "px-2.5 py-1.5 text-[11px] transition-colors duration-200";

  return (
    <div className="card-surface space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <SortMenu
          value={filters.sort}
          options={SORT_OPTIONS}
          onSelect={(key) => onChange({ ...filters, sort: parseAgendaSort(key) })}
          ariaLabel="Trier l'agenda"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-3">
        <span className="label text-faint">Note</span>
        <StarPicker
          value={filters.stars ?? 0}
          onSelect={(n) => onChange({ ...filters, stars: filters.stars === n ? null : n })}
          label="Filtrer l'agenda par note exacte"
          size="md"
        />
        {filters.stars != null ? (
          <button
            type="button"
            onClick={() => onChange({ ...filters, stars: null })}
            className={`chip ${chip}`}
          >
            Toutes les notes
          </button>
        ) : (
          <span className="text-[11px] text-faint">Toutes les notes</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 border-t border-line-soft pt-3">
        <span className="mr-1 text-[11px] text-muted">Année :</span>
        <button
          type="button"
          aria-pressed={filters.year == null}
          onClick={() => onChange({ ...filters, year: null })}
          className={`chip ${chip} ${filters.year == null ? "chip-active" : ""}`}
        >
          Toutes
        </button>
        {years.map((y) => (
          <button
            key={y}
            type="button"
            aria-pressed={filters.year === y}
            onClick={() => onChange({ ...filters, year: y })}
            className={`chip ${chip} ${filters.year === y ? "chip-active" : ""}`}
          >
            {y}
          </button>
        ))}
        <p className="ml-auto text-[11px] tabular-nums text-faint" role="status">
          {count} {isFilm ? `film${count > 1 ? "s" : ""}` : `saison${count > 1 ? "s" : ""}`}
        </p>
      </div>
    </div>
  );
}
