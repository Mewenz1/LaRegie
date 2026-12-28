"use client";

import { useId, useState } from "react";
import { StarPicker } from "./star-picker";
import { SortMenu } from "./sort-menu";
import { TicketIcon } from "./ticket-icon";
import { parseAgendaSort, type AgendaSortOption } from "@/lib/agenda";
import type { MediaKind } from "@/lib/types";

export type AgendaFilters = {
  sort: AgendaSortOption;
  /** Note exacte en étoiles par pas de 0,5 (0,5 à 5), ou null pour toutes les notes. */
  stars: number | null;
  /** Année de visionnage, ou null pour toutes les années. */
  year: number | null;
  /** Garder seulement les films vus au cinéma. */
  cinema: boolean;
};

export const DEFAULT_AGENDA_FILTERS: AgendaFilters = { sort: "date-desc", stars: null, year: null, cinema: false };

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
  // Sur mobile, les filtres Note et Année sont repliés derrière le bouton « Filtres ».
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const activeFilters = (filters.stars != null ? 1 : 0) + (filters.year != null ? 1 : 0);
  const countLabel = `${count} ${isFilm ? `film${count > 1 ? "s" : ""}` : `saison${count > 1 ? "s" : ""}`}`;

  return (
    <div className="card-surface space-y-2 p-3 sm:space-y-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <SortMenu
          value={filters.sort}
          options={SORT_OPTIONS}
          onSelect={(key) => onChange({ ...filters, sort: parseAgendaSort(key) })}
          ariaLabel="Trier l'agenda"
        />
        {isFilm && (
          <button
            type="button"
            aria-pressed={filters.cinema}
            onClick={() => onChange({ ...filters, cinema: !filters.cinema })}
            title="Garder seulement les films vus au cinéma"
            className={`chip inline-flex items-center gap-1.5 ${chip} ${filters.cinema ? "chip-active" : ""}`}
          >
            <TicketIcon className="h-3.5 w-3.5" />
            Au cinéma
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 sm:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className={`chip inline-flex items-center gap-1.5 ${chip}`}
        >
          Filtres{activeFilters > 0 ? ` (${activeFilters})` : ""}
          <span
            aria-hidden="true"
            className={`text-faint transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </button>
        <p className="text-[11px] tabular-nums text-faint">{countLabel}</p>
      </div>

      <div id={panelId} className={`${open ? "space-y-0" : "hidden"} sm:block sm:space-y-3`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-3">
        <span className="label text-faint">Note</span>
        <StarPicker
          value={filters.stars ?? 0}
          onSelect={(n) => onChange({ ...filters, stars: filters.stars === n ? null : n })}
          label="Filtrer l'agenda par note exacte"
          size="md"
          className="agenda-stars"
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
        <p className="ml-auto hidden text-[11px] tabular-nums text-faint sm:block" role="status">
          {countLabel}
        </p>
      </div>
      </div>
    </div>
  );
}
