"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Status = { state: "idle" | "loading" | "error" | "success"; message?: string };

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error || "Une erreur est survenue. Réessaie.");
  return json;
}

function ImportStatus({
  status,
  seconds,
  href,
  link,
}: {
  status: Status;
  seconds: number;
  href: string;
  link: string;
}) {
  if (status.state === "loading") {
    return (
      <p className="text-xs text-muted" role="status">
        Import en cours… {seconds} s. Un gros export peut prendre 1 à 2 min. Garde cet onglet ouvert.
      </p>
    );
  }
  if (status.state === "success") {
    return (
      <p className="text-xs text-accent" role="status">
        {status.message}{" "}
        <Link href={href} className="underline underline-offset-2">
          {link} →
        </Link>
      </p>
    );
  }
  if (status.state === "error") {
    return (
      <p className="text-xs text-accent-2" role="alert">
        {status.message}
      </p>
    );
  }
  return null;
}

type ImportKind = "letterboxd" | "tvtime" | "trakt";

export function SearchForm({ hasFilm, hasTv }: { hasFilm: boolean; hasTv: boolean }) {
  const router = useRouter();
  const [demoStatus, setDemoStatus] = useState<Status>({ state: "idle" });
  const [importStatus, setImportStatus] = useState<Status>({ state: "idle" });
  const [traktStatus, setTraktStatus] = useState<Status>({ state: "idle" });
  const [letterboxdImportStatus, setLetterboxdImportStatus] = useState<Status>({ state: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);
  const traktFileRef = useRef<HTMLInputElement>(null);
  const letterboxdFileRef = useRef<HTMLInputElement>(null);
  const [importSeconds, setImportSeconds] = useState(0);

  const importing =
    importStatus.state === "loading" ||
    traktStatus.state === "loading" ||
    letterboxdImportStatus.state === "loading";

  useEffect(() => {
    if (!importing) return;
    const started = Date.now();
    setImportSeconds(0);
    const id = setInterval(() => setImportSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [importing]);

  async function onDemo() {
    setDemoStatus({ state: "loading", message: "Préparation de la démo…" });
    try {
      await postJson("/api/demo", {});
      setDemoStatus({ state: "success" });
      router.push("/films");
      router.refresh();
    } catch (err) {
      setDemoStatus({ state: "error", message: err instanceof Error ? err.message : "Erreur de démo." });
    }
  }

  async function runImport(kind: ImportKind, file: File) {
    const isFilm = kind === "letterboxd";
    const set = isFilm ? setLetterboxdImportStatus : kind === "trakt" ? setTraktStatus : setImportStatus;
    const endpoint =
      kind === "letterboxd" ? "/api/import-letterboxd" : kind === "trakt" ? "/api/import-trakt" : "/api/import-tvtime";
    const noun = isFilm ? "film" : "série";
    set({ state: "loading", message: "Envoi du fichier…" });
    const data = new FormData();
    data.append("file", file);
    try {
      const res = await fetch(endpoint, { method: "POST", body: data });
      const json = (await res.json().catch(() => ({}))) as { error?: string; titles?: number };
      if (!res.ok) {
        throw new Error(json.error || `Import impossible (code ${res.status}). Réessaie.`);
      }
      const count = json.titles ?? 0;
      set({
        state: "success",
        message: `Import terminé : ${count} ${noun}${count > 1 ? "s" : ""} ${count > 1 ? "reconnus" : "reconnu"}, recommandations prêtes.`,
      });
      router.refresh();
    } catch (err) {
      const message =
        err instanceof TypeError
          ? "Connexion perdue pendant l'import. Réessaie."
          : err instanceof Error
            ? err.message
            : "Import impossible.";
      set({ state: "error", message });
    }
  }

  function onImportTvTime(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setImportStatus({ state: "error", message: "Choisis un fichier CSV ou ZIP TV Time." });
      return;
    }
    void runImport("tvtime", file);
  }

  function onImportTrakt(e: React.FormEvent) {
    e.preventDefault();
    const file = traktFileRef.current?.files?.[0];
    if (!file) {
      setTraktStatus({ state: "error", message: "Choisis le fichier ZIP de l'export Trakt." });
      return;
    }
    void runImport("trakt", file);
  }

  function onImportLetterboxd(e: React.FormEvent) {
    e.preventDefault();
    const file = letterboxdFileRef.current?.files?.[0];
    if (!file) {
      setLetterboxdImportStatus({ state: "error", message: "Choisis un fichier CSV ou ZIP Letterboxd." });
      return;
    }
    void runImport("letterboxd", file);
  }

  const busy =
    demoStatus.state === "loading" ||
    importStatus.state === "loading" ||
    traktStatus.state === "loading" ||
    letterboxdImportStatus.state === "loading";

  return (
    <div id="analyser" className="card-surface glow-primary p-6 sm:p-7">
      <form onSubmit={onImportLetterboxd} className="space-y-3">
        <div className="flex items-center justify-between">
          <label htmlFor="letterboxd-export" className="text-sm font-medium">
            Importer mon export Letterboxd
          </label>
          <span className="label text-faint">Films</span>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Dans Letterboxd : <strong className="text-fg">Settings → Data → Export your data</strong>. Choisis le
          fichier CSV ou ZIP téléchargé.
        </p>
        <input
          ref={letterboxdFileRef}
          id="letterboxd-export"
          name="file"
          type="file"
          accept=".csv,.zip,text/csv,application/zip"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (file) void runImport("letterboxd", file);
          }}
          className="block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-xs file:text-fg"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {letterboxdImportStatus.state === "loading" ? "Import en cours…" : "Importer mes films"}
        </button>
        <ImportStatus
          status={letterboxdImportStatus}
          seconds={importSeconds}
          href="/films"
          link="Voir mes films"
        />
      </form>

      <section className="mt-6 space-y-4 border-t border-line-soft pt-5" aria-label="Importer mes séries">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">Importer mon historique de séries</h2>
          <span className="label text-faint">Séries</span>
        </div>

        <form onSubmit={onImportTvTime} className="space-y-2 rounded-card border border-line bg-inset p-3">
          <label htmlFor="tvtime" className="block text-xs font-medium text-fg">
            Export TV Time (CSV ou ZIP)
          </label>
          <p className="text-[11px] leading-relaxed text-muted">
            TV Time a fermé le 15 juillet 2026 : utilise l&apos;export CSV ou ZIP que tu as téléchargé à l&apos;époque
            (sinon, passe par Trakt ci-dessous).
          </p>
          <input
            ref={fileRef}
            id="tvtime"
            name="file"
            type="file"
            accept=".csv,.zip,text/csv,application/zip"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void runImport("tvtime", file);
            }}
            className="block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-xs file:text-fg"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {importStatus.state === "loading" ? "Import…" : "Importer TV Time"}
          </button>
          <ImportStatus status={importStatus} seconds={importSeconds} href="/series" link="Voir mes séries" />
        </form>

        <form onSubmit={onImportTrakt} className="space-y-2 rounded-card border border-line bg-inset p-3">
          <label htmlFor="trakt-export" className="block text-xs font-medium text-fg">
            Export Trakt (ZIP)
          </label>
          <p className="text-[11px] leading-relaxed text-muted">
            Dans Trakt : <strong className="text-fg">Settings → Data → Raw Export → Export now</strong>. Trakt envoie
            un lien par e-mail vers un fichier ZIP à télécharger (sans le décompresser).
          </p>
          <input
            ref={traktFileRef}
            id="trakt-export"
            name="file"
            type="file"
            accept=".zip,.json,application/zip,application/json"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void runImport("trakt", file);
            }}
            className="block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-xs file:text-fg"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {traktStatus.state === "loading" ? "Import…" : "Importer Trakt"}
          </button>
          <ImportStatus status={traktStatus} seconds={importSeconds} href="/series" link="Voir mes séries" />
        </form>

        <p className="text-xs leading-relaxed text-faint">
          Aucune inscription, aucun mot de passe : on lit seulement le fichier que tu déposes. Pour les films,
          utilise l&apos;import Letterboxd ci-dessus.
        </p>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
        <button
          type="button"
          onClick={onDemo}
          disabled={busy}
          className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
        >
          {demoStatus.state === "loading" ? "Chargement…" : "Voir une démo"}
        </button>
        {(hasFilm || hasTv) && (
          <span className="text-xs text-faint">
            {hasFilm ? "Profil films enregistré. " : ""}
            {hasTv ? "Profil séries enregistré." : ""}
          </span>
        )}
      </div>
      {demoStatus.state === "error" && (
        <p className="mt-3 text-xs text-accent-2" role="alert">
          {demoStatus.message}
        </p>
      )}

      <div className="mt-6 border-t border-line-soft pt-5">
        <h2 className="text-sm font-medium">Sans compte</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Pas d&apos;export sous la main ? Note avec des étoiles les films et séries que tu as vus, ou règle chaque
          genre sur 10 (0 = tu ne veux pas, 10 = tu adores). Ensuite, « Actualiser les préférences » recalcule les
          propositions.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/notes"
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Noter ce que j&apos;ai vu
          </Link>
          <Link
            href="/sans-compte?type=film"
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            Films par genre
          </Link>
          <Link
            href="/sans-compte?type=tv"
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            Séries par genre
          </Link>
        </div>
        <p className="mt-3 text-xs text-faint">
          Compte éphémère : tes notes restent dans ce navigateur (30 jours).{" "}
          <Link href="/compte" className="underline underline-offset-2 transition-colors duration-200 hover:text-accent">
            Créer un compte pour les garder
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
