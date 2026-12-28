"use client";

import { useEffect, useId, useState } from "react";

/** Petite flèche en bas à gauche : remonte en haut de la page. */
export function BackToTop() {
  const [shown, setShown] = useState(false);
  const gradientId = useId();

  useEffect(() => {
    function onScroll() {
      setShown(window.scrollY > 260);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function toTop() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Remonter en haut de la page"
      title="Remonter en haut"
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      className={`group fixed bottom-[calc(5.75rem_+_env(safe-area-inset-bottom))] left-4 z-30 grid h-10 w-10 sm:bottom-5 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/85 text-fg shadow-lg backdrop-blur-lg transition-all duration-300 hover:border-accent/70 hover:text-accent focus-visible:outline-offset-2 sm:left-6 ${
        shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ boxShadow: "0 0 18px color-mix(in srgb, var(--color-accent) 55%, transparent)" }}
      />
      <svg viewBox="0 0 24 24" className="relative h-[18px] w-[18px]" fill="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="12" y1="20" x2="12" y2="4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style={{ stopColor: "var(--color-accent-2)" }} />
            <stop offset="100%" style={{ stopColor: "var(--color-accent)" }} />
          </linearGradient>
        </defs>
        <path
          d="M12 19.5V5.5M6.2 11.2L12 5.4l5.8 5.8"
          stroke={`url(#${gradientId})`}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M8.2 21h7.6" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}
