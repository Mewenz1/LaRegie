import Link from "next/link";
import { ALL_COUNTRIES, CONTINENTS } from "@/lib/countries";
import { hrefWith } from "@/lib/results";
import { CountryFlag } from "./country-flag";

/**
 * Liste déroulante des pays : un bouton fermé, les continents puis les pays.
 * `sans` garde le genre exclu dans les liens.
 */
export function CountrySelect({ base, current, sans }: { base: string; current?: string; sans?: string | null }) {
  const currentName = current ? ALL_COUNTRIES.find((c) => c.slug === current)?.name ?? null : null;

  return (
    <details className="group relative">
      <summary className="chip w-full cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-1 text-[11px] [&::-webkit-details-marker]:hidden sm:w-56">
        <span className="flex min-w-0 items-center gap-2">
          {currentName ? <CountryFlag name={currentName} /> : null}
          <span className="truncate">{currentName ?? "Tous les pays"}</span>
        </span>
        <span
          aria-hidden="true"
          className="text-faint transition-transform duration-200 group-open:rotate-180"
        >
          ▾
        </span>
      </summary>

      <ul className="absolute left-0 z-30 mt-2 hidden max-h-72 w-64 overflow-y-auto rounded-card border border-line bg-panel-solid p-1 shadow-xl group-open:block">
        <li>
          <Link
            href={hrefWith(base, { exclude: sans ?? null })}
            prefetch={false}
            className={`block rounded px-2 py-1.5 text-[13px] transition-colors duration-200 hover:bg-raised hover:text-accent ${
              currentName ? "text-muted" : "font-semibold text-fg"
            }`}
          >
            Tous les pays
          </Link>
        </li>
        <li className="px-2 pb-1 pt-2 text-[10px] uppercase tracking-wide text-faint">Continents</li>
        {CONTINENTS.map((c) => (
          <li key={c.slug}>
            <Link
              href={hrefWith(`${base}/continent/${c.slug}`, { exclude: sans ?? null })}
              prefetch={false}
              className="block rounded px-2 py-1.5 text-[13px] text-muted transition-colors duration-200 hover:bg-raised hover:text-accent"
            >
              {c.name}
            </Link>
          </li>
        ))}
        <li className="px-2 pb-1 pt-2 text-[10px] uppercase tracking-wide text-faint">Pays</li>
        {ALL_COUNTRIES.map((c) => (
          <li key={c.slug}>
            <Link
              href={hrefWith(`${base}/pays/${c.slug}`, { exclude: sans ?? null })}
              prefetch={false}
              aria-current={c.slug === current ? "page" : undefined}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-[13px] transition-colors duration-200 hover:bg-raised hover:text-accent ${
                c.slug === current ? "font-semibold text-fg" : "text-muted"
              }`}
            >
              <CountryFlag name={c.name} />
              <span className="truncate">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
