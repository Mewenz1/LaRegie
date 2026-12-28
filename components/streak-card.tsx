import { TicketIcon } from "./ticket-icon";
import { formatWatchMonth, type CinemaStreak } from "@/lib/agenda";
import type { MediaKind } from "@/lib/types";

/** Clé « AAAA-MM » d'un mois reculé de n mois. */
function monthBack(key: string, n: number): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7)) - n;
  const date = new Date(y, m - 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** « mai », « juin »… à partir de « AAAA-MM ». */
function monthShort(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return new Intl.DateTimeFormat("fr-FR", { month: "short" })
    .format(new Date(y, m - 1, 1))
    .replace(".", "");
}

/** « mai », « décembre »… à partir de « AAAA-MM ». */
function monthLong(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(new Date(y, m - 1, 1));
}

function StreakIcon({ kind }: { kind: MediaKind }) {
  if (kind === "film") return <TicketIcon className="h-5 w-5" />;
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M10 9.5v5l4.5-2.5-4.5-2.5Z" />
    </svg>
  );
}

/**
 * Panneau « Streak » (films ou séries) : mois d'affilée avec au moins une
 * séance au cinéma (films) ou une saison vue (séries).
 */
export function StreakCard({
  kind,
  streak,
  footnote,
  className = "",
}: {
  kind: MediaKind;
  streak: CinemaStreak;
  /** Petite ligne de contexte sous le panneau (ex. « En 2026 : 1 séance »). */
  footnote?: string;
  className?: string;
}) {
  const isFilm = kind === "film";
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;
  const monthProgress = Math.min(100, Math.round((now.getDate() / daysInMonth) * 100));
  // Paliers de la série : le prochain donne un but à atteindre.
  const MILESTONES = [3, 6, 12, 18, 24];
  const nextGoal = MILESTONES.find((m) => m > streak.current) ?? Math.ceil((streak.current + 1) / 12) * 12;
  const goalProgress = nextGoal > 0 ? Math.min(100, Math.round((streak.current / nextGoal) * 100)) : 0;

  const label = isFilm ? "Streak cinéma" : "Streak séries";
  const doneText = isFilm ? "Séance faite ce mois-ci." : "Saison vue ce mois-ci.";
  const missingText = isFilm ? "Pas encore de séance en" : "Pas encore de saison en";
  const launchText = isFilm ? "une séance au cinéma ce mois-ci" : "une saison vue ce mois-ci";

  // Mois de la série en cours, du plus ancien au plus récent ; le mois en cours
  // apparaît en pointillés tant qu'il n'a pas d'activité.
  const endMonth = streak.thisMonth ? currentMonth : monthBack(currentMonth, 1);
  const months: { key: string; done: boolean }[] = [];
  for (let i = streak.current - 1; i >= 0; i -= 1) months.push({ key: monthBack(endMonth, i), done: true });
  if (!streak.thisMonth) months.push({ key: currentMonth, done: false });
  const shown = months.length > 12 ? months.slice(months.length - 12) : months;
  const hidden = months.length - shown.length;

  return (
    <section
      className={`card-surface relative overflow-hidden p-5 ${className}`.trim()}
      aria-label={label}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[image:var(--gradient-accent)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/10 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative grid gap-x-6 gap-y-4 md:grid-cols-[minmax(0,auto)_minmax(0,1fr)_auto] md:items-center">
        {/* Chiffre de la série */}
        <div className="flex items-center gap-3 sm:gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-card border border-accent/30 bg-accent-soft text-accent sm:h-12 sm:w-12">
            <StreakIcon kind={kind} />
          </span>
          <div className="min-w-0">
            <p className="label text-accent">{label}</p>
            <p className="mt-1 flex items-baseline gap-1.5 sm:mt-1.5 sm:gap-2">
              <span className="bg-[image:var(--gradient-accent)] bg-clip-text font-display text-[2.4rem] leading-[0.85] tabular-nums text-transparent sm:text-[2.75rem]">
                {streak.current}
              </span>
              <span className="whitespace-nowrap text-xs leading-none text-muted sm:text-[11px]">
                mois d&apos;affilée
              </span>
            </p>
          </div>
        </div>

        {/* Mois de la série et message du mois */}
        <div className="min-w-0 md:border-l md:border-line-soft md:pl-6">
          {shown.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-hidden="true">
              {hidden > 0 && <span className="text-[10px] tabular-nums text-faint">+{hidden}</span>}
              {shown.map((m) => (
                <span
                  key={m.key}
                  title={formatWatchMonth(m.key)}
                  className={`rounded-pill px-2 py-0.5 text-[10px] uppercase leading-tight tracking-wide ${
                    m.done
                      ? "border border-accent/40 bg-accent-soft text-accent"
                      : "border border-dashed border-accent/60 text-muted"
                  }`}
                >
                  {monthShort(m.key)}
                </span>
              ))}
            </div>
          )}

          <div className="mt-2.5">
            {streak.thisMonth ? (
              <p className="text-xs leading-relaxed text-fg">
                <span className="font-semibold text-accent">{doneText}</span>{" "}
                <span className="text-muted">Série assurée pour {monthLong(currentMonth)}.</span>
              </p>
            ) : streak.current > 0 ? (
              <>
                <p className="text-xs leading-relaxed text-fg">
                  {missingText} {monthLong(currentMonth)}.{" "}
                  <span className="font-semibold text-accent">
                    Plus que {daysLeft} jour{daysLeft > 1 ? "s" : ""} pour garder ta série.
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-pill bg-inset" aria-hidden="true">
                  <div className="h-full rounded-pill bg-accent/60" style={{ width: `${monthProgress}%` }} />
                </div>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-fg">
                <span className="font-semibold text-accent">Lance ta série :</span>{" "}
                <span className="text-muted">
                  {launchText} et le compteur démarre. Il reste {daysLeft} jour{daysLeft > 1 ? "s" : ""}.
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Prochain palier et meilleure série */}
        <div className="border-t border-line-soft pt-3 md:min-w-[132px] md:border-l md:border-t-0 md:border-line-soft md:pl-6 md:text-right">
          <p className="label text-faint">Prochain palier</p>
          <p className="mt-0.5 flex items-baseline gap-1 font-display text-xl leading-none tabular-nums text-fg md:justify-end">
            {nextGoal} <span className="font-sans text-[11px] font-medium text-muted">mois</span>
          </p>
          <div className="mt-1.5 flex items-center gap-2 md:justify-end">
            <div className="h-1.5 w-full max-w-[120px] overflow-hidden rounded-pill bg-inset md:order-2 md:w-24" aria-hidden="true">
              <div className="h-full rounded-pill bg-[image:var(--gradient-accent)]" style={{ width: `${goalProgress}%` }} />
            </div>
            <span className="shrink-0 text-[10px] tabular-nums text-faint md:order-1">
              {streak.current}/{nextGoal}
            </span>
          </div>
          <p className="mt-1.5 text-[10px] tabular-nums text-faint">Meilleure série : {streak.best} mois</p>
        </div>
      </div>

      {footnote && (
        <p className="relative mt-4 border-t border-line-soft pt-3 text-[11px] tabular-nums text-faint">{footnote}</p>
      )}
    </section>
  );
}
