import Link from "next/link";
import type { MediaKind } from "@/lib/types";

/** Onglets « Vus », « En cours », « À l'arrêt » (séries) et « Exclus » de la page Mes films / Mes séries. */
export function SpaceTabs({
  kind,
  active,
}: {
  kind: MediaKind;
  active: "vus" | "encours" | "arret" | "exclus" | "prochainement" | "stats";
}) {
  const type = kind === "tv" ? "tv" : "film";
  const items = [
    { key: "vus" as const, href: `/vus?type=${type}`, label: "Vus" },
    ...(kind === "tv"
      ? [
          { key: "encours" as const, href: "/en-cours?type=tv", label: "En cours" },
          { key: "arret" as const, href: "/a-l-arret?type=tv", label: "À l'arrêt" },
        ]
      : []),
    { key: "exclus" as const, href: `/exclues?type=${type}`, label: "Exclus" },
    ...(kind === "tv" ? [{ key: "prochainement" as const, href: "/prochainement?type=tv", label: "Prochainement" }] : []),
  ];
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label={`Mes ${kind === "film" ? "films" : "séries"}`}>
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
