"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

function Arrow({
  direction,
  onClick,
  hidden,
}: {
  direction: "left" | "right";
  onClick: () => void;
  hidden: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "left" ? "Faire défiler vers la gauche" : "Faire défiler vers la droite"}
      aria-hidden={hidden ? "true" : undefined}
      tabIndex={hidden ? -1 : undefined}
      className={`absolute top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/90 text-fg shadow-lg backdrop-blur transition-opacity duration-200 hover:border-accent hover:text-accent sm:h-9 sm:w-9 ${
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      } ${direction === "left" ? "left-1 sm:left-0" : "right-1 sm:right-0"}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {direction === "left" ? <path d="M15 6l-6 6 6 6" /> : <path d="M9 6l6 6-6 6" />}
      </svg>
    </button>
  );
}

/**
 * Ligne de séries qui défile à l'horizontale, avec une flèche à gauche et à droite.
 * Les flèches n'apparaissent que si la ligne dépasse la largeur de l'écran.
 */
export function UpcomingCarousel({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setOverflow(max > 2);
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft >= max - 1);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [update]);

  function scrollTo(direction: "left" | "right") {
    const el = ref.current;
    if (!el) return;
    const amount = Math.max(220, Math.min(el.clientWidth * 0.8, 480));
    el.scrollBy({ left: direction === "left" ? -amount : amount, behavior: "smooth" });
  }

  return (
    <div className="relative mt-4">
      <Arrow direction="left" onClick={() => scrollTo("left")} hidden={!overflow || atStart} />
      <div ref={ref} className="home-scroll" role="group" aria-label={label}>
        {children}
      </div>
      <Arrow direction="right" onClick={() => scrollTo("right")} hidden={!overflow || atEnd} />
    </div>
  );
}
