"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { StarPicker } from "./star-picker";

/** Filtre par note exacte (demi-étoiles), comme dans l'agenda. */
export function NoteFilter({
  value,
  hrefs,
  clearHref,
}: {
  value: number | null;
  /** Liens par note en étoiles : « 0.5 » à « 5 ». */
  hrefs: Record<string, string>;
  clearHref: string;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="label text-faint">Note</span>
      <StarPicker
        value={value ?? 0}
        onSelect={(n) => router.push(value === n ? clearHref : (hrefs[String(n)] ?? clearHref))}
        label="Filtrer par note exacte"
        size="md"
      />
      {value != null ? (
        <Link href={clearHref} className="chip px-2.5 py-1.5 text-[11px]">
          Toutes les notes
        </Link>
      ) : (
        <span className="text-[11px] text-faint">Toutes les notes</span>
      )}
    </div>
  );
}
