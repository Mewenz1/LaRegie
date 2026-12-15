import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm, LogoutButton } from "@/components/account-form";
import { getViewer } from "@/lib/owner";

export const metadata: Metadata = { title: "Mon compte" };
export const dynamic = "force-dynamic";

export default async function ComptePage() {
  const viewer = await getViewer();

  if (viewer?.kind === "account") {
    return (
      <main className="mx-auto max-w-3xl px-5 pb-10 pt-12">
        <p className="label text-accent">Mon compte</p>
        <h1 className="mt-3 font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
          Tes données sont gardées.
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
          Connecté avec <span className="text-fg">{viewer.email}</span>. Tes notes, tes imports et tes préférences
          sont enregistrés sur ce compte.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/notes"
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Mes notes
          </Link>
          <Link
            href="/films"
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            Mes films
          </Link>
          <Link
            href="/series"
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            Mes séries
          </Link>
          <LogoutButton />
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-5 pb-10 pt-12">
      <p className="label text-accent">Compte</p>
      <h1 className="mt-3 font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
        Garde tes données.
      </h1>
      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
        Sans compte, tes notes et tes préférences restent dans ce navigateur (compte éphémère) et peuvent
        disparaître. Crée un compte pour les garder. Tes notes déjà données sont reprises automatiquement.
      </p>
      <div className="mt-8">
        <AccountForm />
      </div>
    </main>
  );
}
