"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaKind } from "@/lib/types";

type TabKey = "vus" | "encours" | "arret" | "exclus" | "prochainement";

/**
 * Onglets « Vus », « En cours », « À l'arrêt » (séries) et « Exclus » de la page Mes films / Mes séries.
 * Barre pleine façon application YouTube : défilement au doigt, trait qui glisse sous l'onglet actif,
 * et glissement gauche-droite sur la page pour passer à l'onglet voisin (mobile).
 */
export function SpaceTabs({
  kind,
  active,
}: {
  kind: MediaKind;
  active: "vus" | "encours" | "arret" | "exclus" | "prochainement" | "stats";
}) {
  const type = kind === "tv" ? "tv" : "film";
  const items: { key: TabKey; href: string; label: string }[] = [
    { key: "vus", href: `/vus?type=${type}`, label: "Vus" },
    ...(kind === "tv"
      ? [
          { key: "encours" as const, href: "/en-cours?type=tv", label: "En cours" },
          { key: "arret" as const, href: "/a-l-arret?type=tv", label: "À l'arrêt" },
        ]
      : []),
    { key: "exclus", href: `/exclues?type=${type}`, label: "Exclus" },
    ...(kind === "tv" ? [{ key: "prochainement" as const, href: "/prochainement?type=tv", label: "Prochainement" }] : []),
  ];
  const activeIndex = items.findIndex((item) => item.key === active);
  const navRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const router = useRouter();
  const [fade, setFade] = useState({ left: false, right: false });
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const update = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const max = nav.scrollWidth - nav.clientWidth;
    const left = nav.scrollLeft > 2;
    const right = nav.scrollLeft < max - 2;
    setFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  // Position du trait sous l'onglet actif.
  const measure = useCallback(() => {
    const el = activeIndex >= 0 ? linkRefs.current[activeIndex] : null;
    if (!el) return;
    setIndicator({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
  }, [activeIndex]);

  useEffect(() => {
    update();
    measure();
    const onResize = () => {
      update();
      measure();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [update, measure]);

  // L'onglet actif se cale au centre et le trait glisse jusqu'à lui.
  useEffect(() => {
    measure();
    const nav = navRef.current;
    const el = activeIndex >= 0 ? linkRefs.current[activeIndex] : null;
    if (!nav || !el) return;
    const max = nav.scrollWidth - nav.clientWidth;
    if (max <= 0) return;
    const target = Math.max(0, Math.min(max, el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2));
    nav.scrollTo({ left: target, behavior: "smooth" });
    update();
  }, [activeIndex, measure, update]);

  // Glisser vers la gauche ou la droite pour changer d'onglet (mobile), comme dans YouTube.
  useEffect(() => {
    if (activeIndex < 0) return;
    let startX = 0;
    let startY = 0;
    let startedAt = 0;
    let tracking = false;
    const onStart = (e: TouchEvent) => {
      tracking = false;
      if (!window.matchMedia("(max-width: 639.98px)").matches || e.touches.length !== 1) return;
      const target = e.target instanceof Element ? e.target : null;
      const contenu = document.getElementById("contenu");
      if (!target || !contenu || !contenu.contains(target)) return;
      if (document.querySelector("[role='dialog']")) return;
      if (target.closest("nav.bottom-nav, input, textarea, select, [contenteditable='true']")) return;
      // Un carrousel ou une zone qui défile horizontalement garde son geste (la barre d'onglets reste glissable).
      for (let el: Element | null = target; el && el !== contenu; el = el.parentElement) {
        if (el === navRef.current) break;
        const s = getComputedStyle(el);
        if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 4) return;
      }
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startedAt = Date.now();
      tracking = true;
    };
    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Date.now() - startedAt > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const next = items[activeIndex + (dx < 0 ? 1 : -1)];
      if (next) router.push(next.href);
    };
    const onCancel = () => {
      tracking = false;
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
    };
  }, [activeIndex, items, router]);

  const mask = fade.left && fade.right
    ? "linear-gradient(to right, transparent 0, #000 20px, #000 calc(100% - 20px), transparent 100%)"
    : fade.left
      ? "linear-gradient(to right, transparent 0, #000 20px)"
      : fade.right
        ? "linear-gradient(to right, #000 calc(100% - 20px), transparent 100%)"
        : undefined;

  return (
    <nav
      ref={navRef}
      onScroll={update}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className="tab-scroll -mx-5 border-b border-line px-5 sm:mx-0 sm:px-0"
      aria-label={`Mes ${kind === "film" ? "films" : "séries"}`}
    >
      <div ref={innerRef} className="relative flex min-w-full items-center gap-0.5 sm:gap-1">
        {items.map((item, index) => {
          const on = active === item.key;
          return (
            <Link
              key={item.key}
              ref={(el) => {
                linkRefs.current[index] = el;
              }}
              href={item.href}
              aria-current={on ? "page" : undefined}
              className={`shrink-0 snap-start whitespace-nowrap px-2.5 pb-2.5 pt-2 text-[12px] font-semibold transition-colors duration-200 sm:px-3 sm:text-[13px] ${
                on ? "text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-gradient-to-r from-accent to-accent-2 transition-[transform,width,opacity] duration-300 ease-out"
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left}px)`,
            opacity: indicator.ready && activeIndex >= 0 ? 1 : 0,
          }}
        />
      </div>
    </nav>
  );
}
