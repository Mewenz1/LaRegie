import Link from "next/link";
import type { MediaKind } from "@/lib/types";

/** Onglets « Vus », « Exclus » et « Statistiques » de la page Mes films / Mes séries. */
export function SpaceTabs({
  kind,
  active,
}: {
  kind: MediaKind;
  active: "vus" | "exclus" | "stats";
}) {
  const type = kind === "tv" ? "tv" : "film";
  const items = [
    { key: "vus" as const, href: `/vus?type=${type}`, label: "Vus" },
    { key: "exclus" as const, href: `/exclues?type=${type}`, label: "Exclus" },
    { key: "stats" as const, href: `/stats?type=${type}`, label: "Statistiques" },
  ];
  return (
    <nav className="flex gap-1.5" aria-label={`Mes ${kind === "film" ? "films" : "séries"}`}>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={active === item.key ? "page" : undefined}
          className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
            active === item.key ? "chip chip-active" : "chip"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
