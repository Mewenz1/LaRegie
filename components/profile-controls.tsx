"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePosterMap } from "./poster-overrides";
import { effectivePoster } from "@/lib/poster-key";
import type { FavouriteItem } from "@/lib/profile";
import type { MediaKind } from "@/lib/types";

type SearchResult = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
};

/** Bouton « Modifier » : pseudo, e-mail et mot de passe dans une fenêtre. */
export function ProfileEditor({
  initialName,
  initialEmail,
  autoOpen = false,
  closeHref,
  kind,
  list,
  suggestions,
}: {
  initialName: string;
  initialEmail: string;
  autoOpen?: boolean;
  closeHref?: string;
  kind: MediaKind;
  list: FavouriteItem[];
  suggestions: (FavouriteItem & { rating: number | null })[];
}) {
  const router = useRouter();
  const isFilm = kind === "film";
  const [open, setOpen] = useState(autoOpen);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(initialName);
  }, [initialName]);
  useEffect(() => {
    setEmail(initialEmail);
  }, [initialEmail]);
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
    if (closeHref) router.replace(closeHref);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        setOpen(false);
        setError(null);
        if (closeHref) router.replace(closeHref);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, closeHref, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "account",
          displayName: name.trim(),
          email: email.trim(),
          currentPassword,
          newPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Modification impossible.");
      setCurrentPassword("");
      setNewPassword("");
      setOpen(false);
      if (closeHref) router.replace(closeHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profil-modifier-titre"
        >
          <button
            type="button"
            onClick={close}
            aria-label="Fermer"
            className="fade-in absolute inset-0 cursor-default bg-overlay"
            tabIndex={-1}
          />
          <div className="quick-panel relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-panel border border-line bg-panel-solid p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="label text-accent">Mon compte</p>
                <h2 id="profil-modifier-titre" className="mt-1 font-display text-2xl uppercase leading-none">
                  Modifier mon profil
                </h2>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fermer la fenêtre"
                className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted transition-colors duration-200 hover:border-accent hover:text-fg"
              >
                ×
              </button>
            </div>
            <form onSubmit={onSubmit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="edit-pseudo" className="label block text-faint">
                  Pseudo
                </label>
                <input
                  id="edit-pseudo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={30}
                  autoComplete="nickname"
                  className="field mt-1.5 w-full px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
                  placeholder="Ton pseudo"
                />
              </div>
              <div>
                <label htmlFor="edit-email" className="label block text-faint">
                  E-mail
                </label>
                <input
                  id="edit-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="field mt-1.5 w-full px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
                />
              </div>
              <div className="border-t border-line-soft pt-3">
                <p className="text-[11px] leading-relaxed text-faint">
                  Indique ton mot de passe actuel seulement pour changer d&apos;e-mail ou de mot de passe.
                </p>
                <label htmlFor="edit-current" className="label mt-3 block text-faint">
                  Mot de passe actuel
                </label>
                <input
                  id="edit-current"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  className="field mt-1.5 w-full px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
                  placeholder="Si tu changes d'e-mail ou de mot de passe"
                />
                <label htmlFor="edit-new" className="label mt-3 block text-faint">
                  Nouveau mot de passe
                </label>
                <input
                  id="edit-new"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  className="field mt-1.5 w-full px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
                  placeholder="8 caractères minimum"
                />
              </div>
              {error && (
                <p className="text-xs text-accent-2" role="alert">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={close}
                  disabled={busy}
                  className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60"
                >
                  {busy ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
            <div className="mt-5 border-t border-line pt-4">
              <p className="label text-accent">Ma liste</p>
              <h3 className="mt-1 font-display text-xl uppercase leading-none">
                Liste de recommandations
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-faint">
                Jusqu&apos;à 10 {isFilm ? "films" : "séries"} affichés sous ton pseudo sur ton profil.
              </p>
              <FavouritesEditor
                key={kind}
                kind={kind}
                initial={list}
                suggestions={suggestions}
                max={10}
                action="list"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Choix des favoris du profil : jusqu'à 3 titres, parmi les titres notés ou par recherche. */
export function FavouritesEditor({
  kind,
  initial,
  suggestions,
  compact = false,
  max = 3,
  action = "favourites",
}: {
  kind: MediaKind;
  initial: FavouriteItem[];
  suggestions: (FavouriteItem & { rating: number | null })[];
  compact?: boolean;
  max?: number;
  action?: "favourites" | "list";
}) {
  const router = useRouter();
  const isFilm = kind === "film";
  const dense = compact || max > 3;
  const searchId = action === "list" ? "list-search" : "favourites-search";
  const noun = isFilm ? "film" : "série";
  const base = isFilm ? "/films" : "/series";
  const [items, setItems] = useState<FavouriteItem[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setItems(initial);
  }, [initial]);

  async function save(next: FavouriteItem[]) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind, items: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Favoris impossibles à enregistrer.");
      setItems(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Favoris impossibles à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  const posterMap = usePosterMap();

  function add(raw: FavouriteItem) {
    if (items.some((i) => i.tmdbId === raw.tmdbId)) return;
    if (items.length >= max) {
      setError(
        max > 3 ? `La liste est limitée à ${max} titres. Retire-en un avant d'en ajouter un autre.` : "Retire un favori avant d'en ajouter un autre.",
      );
      return;
    }
    setQuery("");
    setResults([]);
    void save([...items, { tmdbId: raw.tmdbId, title: raw.title, year: raw.year, poster: raw.poster }]);
  }

  function remove(tmdbId: number) {
    void save(items.filter((i) => i.tmdbId !== tmdbId));
  }

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setError("Tape au moins deux lettres.");
      return;
    }
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/search?kind=${kind}&q=${encodeURIComponent(q)}`);
      const json = (await res.json().catch(() => ({}))) as { results?: SearchResult[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Recherche impossible.");
      setResults(json.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche impossible.");
    } finally {
      setSearching(false);
    }
  }

  const slots: (FavouriteItem | null)[] = Array.from({ length: max }, (_, i) => items[i] ?? null);
  const remaining = suggestions.filter((s) => !items.some((i) => i.tmdbId === s.tmdbId)).slice(0, 12);

  return (
    <div className={dense ? "mt-3 space-y-3" : "mt-5 space-y-5"}>
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="text-xs text-muted" role="status">
          Enregistrement des favoris…
        </p>
      )}

      <ul
        className={`grid gap-2 ${max > 3 ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-3"} ${
          compact ? "max-w-[360px]" : max > 3 ? "" : "max-w-3xl gap-3 sm:gap-4"
        }`}
      >
        {slots.map((item, index) => (
          <li key={item ? item.tmdbId : `vide-${index}`}>
            {item ? (
              <div className="suggestion-card group overflow-hidden rounded-card border border-line bg-panel">
                <div className="relative block aspect-[2/3] overflow-hidden bg-raised">
                  {effectivePoster(posterMap, kind, item.tmdbId, item.poster) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={effectivePoster(posterMap, kind, item.tmdbId, item.poster) ?? ""} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="grid h-full w-full place-items-center px-2 text-center font-display text-sm uppercase text-faint">
                      {item.title}
                    </span>
                  )}
                </div>
                <div className={dense ? "px-2 pb-2 pt-2" : "px-2.5 pb-3 pt-2.5"}>
                  <p
                    className={`truncate font-display uppercase leading-tight text-fg ${
                      dense ? "text-[12px]" : "text-[15px]"
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className={`text-faint ${dense ? "mt-0.5 text-[10px]" : "label mt-1"}`}>{item.year ?? "—"}</p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(item.tmdbId)}
                    className={`rounded-full border border-line text-muted transition-colors duration-200 hover:border-accent-2 hover:text-accent-2 disabled:opacity-60 ${
                      dense ? "mt-1 px-2 py-0.5 text-[10px]" : "mt-2 px-2.5 py-1 text-[11px]"
                    }`}
                  >
                    Retirer
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid aspect-[2/3] place-items-center rounded-card border border-dashed border-line bg-inset p-2 text-center">
                <p className={`leading-relaxed text-faint ${dense ? "text-[10px]" : "text-[11px]"}`}>
                  {action === "list" ? `Choisis un${isFilm ? "" : "e"} ${noun} à recommander` : `Choisis un ${noun} préféré`}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className={dense ? "space-y-3" : "max-w-3xl space-y-4"}>
        <form onSubmit={onSearch} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={searchId} className="label block text-faint">
              Chercher un {noun}
            </label>
            <input
              id={searchId}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isFilm ? "Titre d'un film" : "Titre d'une série"}
              className={`field mt-1.5 w-full text-fg placeholder:text-faint/70 focus:outline-none ${
                dense ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm"
              }`}
            />
          </div>
          <button
            type="submit"
            disabled={searching || busy}
            className={`rounded-full bg-accent font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60 ${
              dense ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
            }`}
          >
            {searching ? "Cherche…" : "Chercher"}
          </button>
        </form>

        {results.length > 0 && (
          <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {results.map((r) => (
              <li key={r.tmdbId} className="flex items-center gap-3 rounded-card border border-line bg-inset p-2">
                {effectivePoster(posterMap, kind, r.tmdbId, r.poster) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={effectivePoster(posterMap, kind, r.tmdbId, r.poster) ?? ""}
                    alt=""
                    className={`shrink-0 rounded object-cover ${dense ? "h-12 w-8" : "h-16 w-11"}`}
                    loading="lazy"
                  />
                ) : (
                  <span className={`shrink-0 rounded bg-raised ${dense ? "h-12 w-8" : "h-16 w-11"}`} aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-fg ${dense ? "text-xs" : "text-sm"}`}>{r.title}</p>
                  <p className="text-[11px] text-faint">{r.year ?? "—"}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => add(r)}
                  className={`shrink-0 rounded-full border border-line text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60 ${
                    dense ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
                  }`}
                >
                  Choisir
                </button>
              </li>
            ))}
          </ul>
        )}

        {remaining.length > 0 && (
          <div>
            <p className="label text-faint">Parmi tes titres notés</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {remaining.map((s) => (
                <button
                  key={s.tmdbId}
                  type="button"
                  disabled={busy}
                  onClick={() => add(s)}
                  className={`chip disabled:opacity-60 ${dense ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"}`}
                >
                  {s.title}
                  {s.year ? ` (${s.year})` : ""}
                  {s.rating != null
                    ? ` · ${(s.rating / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}★`
                    : ""}
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-faint">
          <a href={base} className="underline underline-offset-2 hover:text-accent">
            Voir tous les {isFilm ? "films" : "séries"}
          </a>{" "}
          pour trouver d&apos;autres idées.
        </p>
      </div>
    </div>
  );
}

/** Rangée défilante de photos de fond, avec deux petites flèches gauche / droite. */
function BackdropRow({
  group,
  url,
  saving,
  onChoose,
}: {
  group: { title: string; urls: string[] };
  url: string | null;
  saving: boolean;
  onChoose: (next: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.75), behavior: "smooth" });
  };
  return (
    <div className="relative mt-2">
      <div
        ref={scroller}
        className="flex gap-2 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {group.urls.map((u) => (
          <button
            key={u}
            type="button"
            disabled={saving}
            onClick={() => onChoose(u)}
            aria-label={`Utiliser une image de ${group.title} comme fond`}
            aria-pressed={url === u}
            className={`relative w-44 shrink-0 overflow-hidden rounded-card border transition-colors duration-200 disabled:opacity-60 sm:w-56 ${
              url === u ? "border-accent" : "border-line hover:border-accent"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt="" className="aspect-video w-full object-cover" loading="lazy" />
            {url === u && (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-ink">
                Fond actuel
              </span>
            )}
          </button>
        ))}
      </div>
      {group.urls.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label={`Images précédentes de ${group.title}`}
            className="absolute left-1 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/90 text-fg shadow-lg backdrop-blur transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label={`Images suivantes de ${group.title}`}
            className="absolute right-1 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/90 text-fg shadow-lg backdrop-blur transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}

/** Choix de l'image de fond du profil parmi les photos TMDB de films ou séries. */
export function BackdropPicker({
  kind,
  current,
  favourites,
}: {
  kind: MediaKind;
  current: string | null;
  favourites: FavouriteItem[];
}) {
  const router = useRouter();
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(current);
  const [groups, setGroups] = useState<{ title: string; urls: string[] }[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setUrl(current);
  }, [current]);

  async function fetchBackdrops(tmdbId: number): Promise<string[]> {
    const res = await fetch(`/api/backdrops?kind=${kind}&tmdbId=${tmdbId}`);
    const json = (await res.json().catch(() => ({}))) as { backdrops?: string[]; error?: string };
    if (!res.ok) throw new Error(json.error || "Images indisponibles.");
    return json.backdrops ?? [];
  }

  async function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setError(null);
    if (!favourites.length || groups.length > 0) return;
    setLoading(true);
    try {
      const loaded = await Promise.all(
        favourites.map(async (f) => ({
          title: f.title,
          urls: await fetchBackdrops(f.tmdbId).catch(() => []),
        })),
      );
      setGroups(loaded.filter((g) => g.urls.length > 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Images indisponibles.");
    } finally {
      setLoading(false);
    }
  }

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setError("Tape au moins deux lettres.");
      return;
    }
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/search?kind=${kind}&q=${encodeURIComponent(q)}`);
      const json = (await res.json().catch(() => ({}))) as { results?: SearchResult[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Recherche impossible.");
      setResults(json.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche impossible.");
    } finally {
      setSearching(false);
    }
  }

  async function addTitle(title: string, tmdbId: number) {
    setLoading(true);
    setError(null);
    setResults([]);
    setQuery("");
    try {
      const urls = await fetchBackdrops(tmdbId);
      if (!urls.length) {
        setError(`Aucune image de fond pour « ${title} ».`);
        return;
      }
      setGroups((prev) => [{ title, urls }, ...prev.filter((g) => g.title !== title)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Images indisponibles.");
    } finally {
      setLoading(false);
    }
  }

  async function choose(next: string | null) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "backdrop", kind, url: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Fond impossible à enregistrer.");
      setUrl(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fond impossible à enregistrer.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void toggleOpen()}
          className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
        >
          {url ? "Changer le fond" : "Choisir un fond"}
        </button>
        {url && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void choose(null)}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition-colors duration-200 hover:border-accent-2 hover:text-accent-2 disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : "Retirer le fond"}
          </button>
        )}
      </div>

      {open && (
        <div className="card-surface mt-3 space-y-4 p-4">
          <p className="text-xs leading-relaxed text-muted">
            Choisis une image de {noun} pour l&apos;arrière-plan de ton profil. Les images viennent de TMDB.
          </p>
          <form onSubmit={onSearch} className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="backdrop-search" className="label block text-faint">
                Chercher un {noun} pour ses images
              </label>
              <input
                id="backdrop-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFilm ? "Titre d'un film" : "Titre d'une série"}
                className="field mt-1.5 w-full px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching || loading}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60"
            >
              {searching ? "Cherche…" : "Chercher"}
            </button>
          </form>
          {results.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {results.map((r) => (
                <li key={r.tmdbId}>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void addTitle(r.title, r.tmdbId)}
                    className="chip px-3 py-1.5 text-xs disabled:opacity-60"
                  >
                    {r.title}
                    {r.year ? ` (${r.year})` : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {loading && <p className="text-xs text-muted">Chargement des images…</p>}
          {error && (
            <p className="text-xs text-accent-2" role="alert">
              {error}
            </p>
          )}
          {!loading && !groups.length && !error && (
            <p className="text-xs text-muted">
              {favourites.length
                ? "Les images de tes favoris arrivent ici."
                : "Choisis d'abord un favori ou cherche un titre pour voir ses images."}
            </p>
          )}
          {groups.map((g) => (
            <div key={g.title}>
              <p className="label text-faint">{g.title}</p>
              <BackdropRow group={g} url={url} saving={saving} onChoose={(u) => void choose(u)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
