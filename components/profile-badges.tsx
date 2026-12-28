import Link from "next/link";
import { Collapsible } from "./collapsible";
import { BadgeMedal, badgeColor } from "./badge-icon";
import type { AccountRewards } from "@/lib/account-badges";

const MEDIA_LABEL = {
  film: "Série cinéma",
  tv: "Série séries",
} as const;

/** Badge affiché sur le profil, puis dépliant avec tous les titres et badges. */
export function ProfileBadges({ rewards }: { rewards: AccountRewards }) {
  const earnedTitles = rewards.titles.filter((t) => t.earned).length;
  const earnedBadges = rewards.badges.filter((b) => b.earned).length;

  return (
    <section className="card-surface mt-6 p-5" aria-labelledby="badges-titre">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="label text-accent">Récompenses</p>
          <h2 id="badges-titre" className="mt-1 font-display text-2xl uppercase leading-none">
            Mes badges
          </h2>
        </div>
        <Link
          href="/profil/modifier"
          className="rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
        >
          Choisir titre et badge
        </Link>
      </div>

      {/* Badge choisi : bel affichage seul, le reste est dans le dépliant. */}
      <div className="mt-5 rounded-panel border border-line bg-inset p-4 sm:p-5">
        {rewards.badge ? (
          <div className="flex flex-wrap items-center gap-4">
            <BadgeMedal id={rewards.badge.id} earned size="lg" ribbon />
            <div className="min-w-0 flex-1">
              <p
                className={`break-words font-display text-[clamp(1.4rem,4vw,2rem)] uppercase leading-none ${badgeColor(
                  rewards.badge.id,
                )}`}
              >
                {rewards.badge.label}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{rewards.badge.description}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">Aucun badge affiché pour l&apos;instant.</p>
            <Link
              href="/profil/modifier"
              className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              Choisir un badge
            </Link>
          </div>
        )}
      </div>

      <Collapsible title="Mes titres et badges" className="mt-5">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <h3 className="label text-faint">Titres obtenus · {earnedTitles}</h3>
            {earnedTitles > 0 ? (
              (["film", "tv"] as const).map((media) => {
                const earned = rewards.titles.filter((t) => t.media === media && t.earned);
                if (earned.length === 0) return null;
                return (
                  <div key={media} className="mt-3">
                    <p className="text-[11px] font-medium text-muted">{MEDIA_LABEL[media]}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {earned.map((t) => {
                        const shown = rewards.title?.id === t.id;
                        return (
                          <li key={t.id}>
                            <span className="inline-flex items-center gap-1.5 rounded-pill border border-accent/40 bg-accent-soft px-2 py-1 text-[10px] leading-none text-accent">
                              <span className="tabular-nums">{t.months} mois</span>
                              <span className="font-semibold">{t.label}</span>
                              {shown && (
                                <span className="rounded-pill bg-accent px-1.5 py-0.5 text-[8px] font-bold uppercase text-ink">
                                  Affiché
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            ) : (
              <p className="mt-3 text-xs text-muted">Aucun titre obtenu pour l&apos;instant.</p>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="label text-faint">Badges obtenus · {earnedBadges}</h3>
            {earnedBadges > 0 ? (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {rewards.badges
                  .filter((b) => b.earned)
                  .map((b) => {
                    const shown = rewards.badge?.id === b.id;
                    return (
                      <li
                        key={b.id}
                        className="flex items-center justify-between gap-3 rounded-card border border-line bg-raised px-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <BadgeMedal id={b.id} earned size="sm" />
                          <span className="min-w-0">
                            <span className={`block text-xs font-semibold ${badgeColor(b.id)}`}>
                              {b.label}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-faint">
                              {b.description}
                            </span>
                          </span>
                        </span>
                        {shown && (
                          <span className="shrink-0 rounded-pill bg-accent-2 px-2 py-0.5 text-[9px] font-semibold text-ink">
                            Affiché
                          </span>
                        )}
                      </li>
                    );
                  })}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-muted">Aucun badge obtenu pour l&apos;instant.</p>
            )}
          </div>
        </div>
      </Collapsible>
    </section>
  );
}
