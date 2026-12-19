"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const STORAGE_KEY = "regie:guest-notice-dismissed";

/** Rappel en bas à droite pour les visiteurs sans compte. */
export function GuestNotice() {
  const pathname = usePathname() ?? "";
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    if (window.sessionStorage.getItem(STORAGE_KEY) === "1") return;
    fetch("/api/account/status")
      .then((res) => (res.ok ? res.json() : { viewer: null }))
      .then((json: { viewer?: { kind?: string } | null } | null) => {
        if (!alive) return;
        setShow(json?.viewer?.kind !== "account");
      })
      .catch(() => {
        if (alive) setShow(true);
      });
    return () => {
      alive = false;
    };
  }, [pathname]);

  if (!show || pathname.startsWith("/compte")) return null;

  function dismiss() {
    window.sessionStorage.setItem(STORAGE_KEY, "1");
    setShow(false);
  }

  return (
    <aside
      className="fixed bottom-4 right-4 z-30 w-[min(20rem,calc(100vw-2rem))]"
      aria-label="Compte et sauvegarde"
    >
      <div className="card-surface relative border-accent/40 p-4 pr-9 text-xs leading-relaxed text-muted">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fermer le rappel"
          className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors duration-200 hover:text-fg"
        >
          ×
        </button>
        <p className="label text-accent">Sans compte</p>
        <p className="mt-1.5">
          <span className="font-semibold text-fg">Données sauvegardées pour une durée limitée.</span> Elles restent
          dans ce navigateur 30 jours.
        </p>
        <Link
          href="/compte"
          className="mt-3 inline-flex rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
        >
          Créer un compte pour les garder
        </Link>
      </div>
    </aside>
  );
}
