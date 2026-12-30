"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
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
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const max = nav.scrollWidth - nav.clientWidth;
    const left = nav.scrollLeft > 2;
    const right = nav.scrollLeft < max - 2;
    setFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  // L'onglet actif glisse doucement au centre de la barre quand la page change.
  useEffect(() => {
    const nav = navRef.current;
    const el = activeRef.current;
    if (!nav || !el) return;
    const max = nav.scrollWidth - nav.clientWidth;
    if (max <= 0) return;
    const target = Math.max(0, Math.min(max, el.offsetLeft - (nav.clientWidth - el.clientWidth) / 2));
    nav.scrollTo({ left: target, behavior: "smooth" });
    update();
  }, [active, update]);

  const mask = fade.left && fade.right
    ? "linear-gradient(to right, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%)"
    : fade.left
      ? "linear-gradient(to right, transparent 0, #000 24px)"
      : fade.right
        ? "linear-gradient(to right, #000 calc(100% - 24px), transparent 100%)"
        : undefined;

  return (
    <nav
      ref={navRef}
      onScroll={update}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className="tab-scroll -mx-1.5 flex gap-1.5 px-1.5 py-1 transition-[mask-image] duration-300"
      aria-label={`Mes ${kind === "film" ? "films" : "séries"}`}
    >
      {items.map((item) => (
        <Link
          key={item.key}
          ref={item.key === active ? activeRef : undefined}
          href={item.href}
          aria-current={active === item.key ? "page" : undefined}
          className={`shrink-0 snap-center px-3 py-1.5 text-[11px] transition-all duration-300 ${
            active === item.key ? "chip chip-active scale-[1.04]" : "chip"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
