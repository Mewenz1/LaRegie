"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/** Onglets Films / Séries de la page Exclus : un clic recharge la liste. */
export function ExcludedTabs({
  kind,
  films,
  series,
}: {
  kind: "film" | "tv";
  films: number;
  series: number;
}) {
  const router = useRouter();

  return (
    <nav className="mt-8 flex flex-wrap gap-2" aria-label="Films ou séries">
      {(
        [
          ["film", "Films", films],
          ["tv", "Séries", series],
        ] as const
      ).map(([k, name, count]) => (
        <Link
          key={k}
          href={`/exclues?type=${k}`}
          onClick={() => router.refresh()}
          aria-current={kind === k ? "page" : undefined}
          className={`${kind === k ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
        >
          {name} ({count})
        </Link>
      ))}
    </nav>
  );
}
