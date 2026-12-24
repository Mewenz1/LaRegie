import Link from "next/link";
import { hrefWith, type SortKey } from "@/lib/results";

/**
 * Menu « Exclure un genre » : une liste de genres, un seul choix à la fois.
 * Le genre exclu passe dans l'URL (`?sans=animation`) et reste actif au tri.
 */
export function GenreExclude({
  path,
  sort,
  genres,
  current,
}: {
  path: string;
  sort: SortKey;
  genres: { name: string; slug: string }[];
  current: string | null;
}) {
  const active = current ? genres.find((g) => g.slug === current) : undefined;

  return (
    <details data-menu="" className="group relative min-w-0 max-w-full shrink-0">
      <summary
        className={`chip max-w-full cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-[12px] [&::-webkit-details-marker]:hidden ${
          active ? "chip-active" : ""
        }`}
      >
        <span className="truncate">{active ? `Sans ${active.name}` : "Exclure un genre"}</span>
        <span aria-hidden="true" className="text-faint transition-transform duration-200 group-open:rotate-180">
          ▾
        </span>
      </summary>

      <ul className="absolute right-0 z-30 mt-2 hidden max-h-64 w-56 max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-card border border-line bg-panel-solid p-1 shadow-xl group-open:block">
        <li>
          <Link
            href={hrefWith(path, { sort })}
            prefetch={false}
            className={`block rounded px-2 py-1.5 text-[13px] transition-colors duration-200 hover:bg-raised hover:text-accent ${
              active ? "text-muted" : "font-semibold text-fg"
            }`}
          >
            Aucun genre exclu
          </Link>
        </li>
        {genres.map((g) => (
          <li key={g.slug}>
            <Link
              href={hrefWith(path, { sort, exclude: g.slug })}
              prefetch={false}
              aria-current={g.slug === current ? "true" : undefined}
              className={`block rounded px-2 py-1.5 text-[13px] transition-colors duration-200 hover:bg-raised hover:text-accent ${
                g.slug === current ? "font-semibold text-fg" : "text-muted"
              }`}
            >
              {g.name}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
