import type { ProfileView } from "@/lib/types";

/** Affiché à la place des suggestions quand l'historique n'a pas été lu en entier. */
export function HistoryIncomplete({ profile }: { profile: ProfileView }) {
  const read = profile.historyRead;
  const total = profile.totalCount;
  const count =
    total && total > 0
      ? `Seulement ${read} titre${read > 1 ? "s" : ""} lu${read > 1 ? "s" : ""} sur ${total}.`
      : `Seulement ${read} titre${read > 1 ? "s" : ""} lu${read > 1 ? "s" : ""}.`;

  return (
    <section className="card-surface p-6 sm:p-7" role="status">
      <p className="label text-accent-2">Historique incomplet</p>
      <h2 className="mt-2 font-display text-[28px] uppercase leading-none">
        Recommandations en pause
      </h2>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
        {count} L&apos;historique n&apos;a pas pu être lu en entier, donc aucun titre n&apos;est proposé
        pour éviter de te montrer un film déjà vu.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-faint">
        {profile.source === "serializd"
          ? "Réessaie dans quelques minutes. Serializd ne propose pas d'export : l'historique est relu depuis ton profil public, vérifie qu'il est bien public."
          : "Réessaie dans quelques minutes. Si le problème reste, importe un export CSV de ta source."}
      </p>
    </section>
  );
}
