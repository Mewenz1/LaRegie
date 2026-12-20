import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { getViewer } from "@/lib/owner";

export const metadata: Metadata = { title: "Mon compte" };
export const dynamic = "force-dynamic";

export default async function ComptePage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  if (viewer?.kind === "account") redirect("/profil");
  const initialMode = params.mode === "login" ? "login" : "signup";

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
        <AccountForm initialMode={initialMode} />
      </div>
    </main>
  );
}
