"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeMedal, badgeColor } from "./badge-icon";
import { Collapsible } from "./collapsible";
import type { RewardBadge, RewardTitle } from "@/lib/badges";
import type { MediaKind } from "@/lib/types";

type Choice = string; // "none" ou identifiant

function normalize(value: string | null): Choice {
  return value ? value : "none";
}

/** Choix du titre évolutif et du badge affichés à côté du pseudo (page Modifier mon profil). */
export function BadgeSettings({
  kind,
  titles,
  badges,
  initialTitle,
  initialBadge,
}: {
  kind: MediaKind;
  titles: RewardTitle[];
  badges: RewardBadge[];
  /** Titre et badge actuellement affichés : "" = aucun, sinon identifiant. */
  initialTitle: string | null;
  initialBadge: string | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState<Choice>(normalize(initialTitle));
  const [badge, setBadge] = useState<Choice>(normalize(initialBadge));
  const [busy, setBusy] = useState<"title" | "badge" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const earnedTitles = titles.filter((t) => t.earned);
  const earnedBadges = badges.filter((b) => b.earned);
  const earnedBadgeCount = earnedBadges.length;

  async function save(field: "title" | "badge", value: Choice, other: { title: Choice; badge: Choice }) {
    setBusy(field);
    setError(null);
    setOk(false);
    const toStored = (v: Choice) => (v === "none" ? "" : v);
    const nextTitle = field === "title" ? value : other.title;
    const nextBadge = field === "badge" ? value : other.badge;
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "badges",
          kind,
          title: toStored(nextTitle),
          badge: toStored(nextBadge),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Choix impossible à enregistrer.");
      if (field === "title") setTitle(value);
      else setBadge(value);
      setOk(true);
      // L'en-tête recharge tout de suite l'état du compte.
      window.dispatchEvent(new Event("regie:account-updated"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Choix impossible à enregistrer.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {ok && !busy && (
        <p className="text-xs text-accent" role="status">
          Choix enregistré.
        </p>
      )}

      <div>
        <p className="label text-faint">Titre affiché à côté du pseudo</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy !== null}
            aria-pressed={title === "none"}
            onClick={() => void save("title", "none", { title, badge })}
            className={`chip px-3 py-1.5 text-xs ${title === "none" ? "chip-active" : ""}`}
          >
            Aucun
          </button>
          {titles.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={busy !== null || !t.earned}
              aria-pressed={t.earned && title === t.id}
              title={t.earned ? undefined : "À débloquer"}
              onClick={() => {
                if (t.earned) void save("title", t.id, { title, badge });
              }}
              className={`chip px-3 py-1.5 text-xs ${
                t.earned && title === t.id ? "chip-active" : ""
              } ${t.earned ? "" : "cursor-default border-dashed opacity-55"}`}
            >
              {t.media === "film" ? "Cinéma" : "Séries"} · {t.label}
              <span className="ml-1 text-[10px] opacity-70">{t.months} mois</span>
              {!t.earned && <span className="ml-1 text-[10px] opacity-70">· à débloquer</span>}
            </button>
          ))}
        </div>
        {earnedTitles.length === 0 && (
          <p className="mt-2 text-[11px] text-muted">
            Atteins 3 mois d&apos;affilée au cinéma ou en séries pour débloquer le premier titre.
          </p>
        )}
      </div>

      <div>
        <p className="label text-faint">Badge affiché sur ton profil</p>
        <Collapsible
          title={`${badge === "none" ? "Aucun" : (badges.find((b) => b.id === badge)?.label ?? "Aucun")} · ${earnedBadgeCount}/${badges.length} obtenus`}
          className="mt-2"
        >
          <button
            type="button"
            disabled={busy !== null}
            aria-pressed={badge === "none"}
            onClick={() => void save("badge", "none", { title, badge })}
            className={`chip px-3 py-1.5 text-xs ${badge === "none" ? "chip-active" : ""}`}
          >
            Aucun
          </button>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {badges.map((b) => {
              const active = b.earned && badge === b.id;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    disabled={busy !== null || !b.earned}
                    aria-pressed={active}
                    title={b.earned ? undefined : "À débloquer"}
                    onClick={() => {
                      if (b.earned) void save("badge", b.id, { title, badge });
                    }}
                    className={`flex h-full w-full items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors duration-200 ${
                      b.earned
                        ? `cursor-pointer ${
                            active
                              ? "border-accent-2 ring-1 ring-accent-2"
                              : "border-line bg-raised hover:border-accent-2"
                          }`
                        : "cursor-default border-dashed border-line-soft bg-inset opacity-60"
                    }`}
                  >
                    <BadgeMedal id={b.id} earned={b.earned} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-xs font-semibold ${
                          b.earned ? badgeColor(b.id) : "text-muted"
                        }`}
                      >
                        {b.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-faint">
                        {b.earned ? b.description : `À débloquer : ${b.description}`}
                      </span>
                    </span>
                    {active && (
                      <span className="shrink-0 rounded-pill bg-accent-2 px-2 py-0.5 text-[9px] font-semibold text-ink">
                        Affiché
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {earnedBadgeCount === 0 && (
            <p className="mt-2 text-[11px] text-muted">
              Aucun badge obtenu pour l&apos;instant. Les badges grisés se débloquent plus tard.
            </p>
          )}
        </Collapsible>
      </div>
    </div>
  );
}
