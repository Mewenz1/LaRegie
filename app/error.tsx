"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-start justify-center px-5 py-16">
      <p className="label text-accent">Un imprévu</p>
      <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,3.5rem)] uppercase leading-[0.9]">
        Le site n&apos;a pas pu afficher cette page.
      </h1>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-muted">
        Réessaie dans un instant. Si le problème vient de TMDB ou d&apos;une source non officielle, un
        message plus précis apparaît sur l&apos;accueil quand tu relances l&apos;analyse.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
        >
          Réessayer
        </button>
        <Link
          href="/"
          className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent"
        >
          Retour à l&apos;accueil
        </Link>
      </div>
    </main>
  );
}
