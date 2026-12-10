import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-start justify-center px-5 py-16">
      <p className="label text-accent">Page introuvable</p>
      <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,3.5rem)] uppercase leading-[0.9]">
        Cette page n&apos;existe pas.
      </h1>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-muted">
        Le lien est peut-être périmé. Reviens à l&apos;accueil, ou choisis un onglet.
      </p>
      <div className="mt-7 flex gap-3">
        <Link href="/" className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink">
          Accueil
        </Link>
        <Link href="/films" className="rounded-full border border-line px-4 py-2 text-sm text-fg">
          Films
        </Link>
        <Link href="/series" className="rounded-full border border-line px-4 py-2 text-sm text-fg">
          Séries
        </Link>
      </div>
    </main>
  );
}
