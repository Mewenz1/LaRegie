"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Status = { state: "idle" | "loading" | "error" | "success"; message?: string };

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

const FILE_INPUT =
  "block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-xs file:text-fg";

export function SearchForm({ hasFilm, hasTv }: { hasFilm: boolean; hasTv: boolean }) {
  const router = useRouter();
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
    importStatus.state === "loading" ||
    traktStatus.state === "loading" ||
    letterboxdImportStatus.state === "loading";

  return (
    <div id="analyser" className="grid scroll-mt-20 gap-5 lg:grid-cols-3">
      {/* 1. Films : import Letterboxd */}
      <div className="card-surface flex flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="label text-accent">01 · Films</p>
          {hasFilm && <span className="label text-faint">Profil enregistré</span>}
        </div>
        <h3 className="mt-2 font-display text-[26px] uppercase leading-none">Importer Letterboxd</h3>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Dans Letterboxd : <strong className="text-fg">Settings → Data → Export your data</strong>. Choisis le
          fichier CSV ou ZIP téléchargé.
        </p>
        <form onSubmit={onImportLetterboxd} className="mt-4 space-y-2.5">
          <label htmlFor="letterboxd-export" className="sr-only">
            Export Letterboxd
          </label>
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
            className={FILE_INPUT}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {letterboxdImportStatus.state === "loading" ? "Import en cours…" : "Importer mes films"}
          </button>
          <ImportStatus status={letterboxdImportStatus} seconds={importSeconds} href="/films" link="Voir mes films" />
        </form>

        <div className="mt-auto pt-5">
          <div className="border-t border-line-soft pt-4">
            <p className="text-[11px] text-faint">Sans export sous la main :</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/notes?type=film" className="chip px-3 py-1.5 text-xs">
                Noter des films
              </Link>
              <Link href="/sans-compte?type=film" className="chip px-3 py-1.5 text-xs">
                Films par genre
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Séries : import Trakt ou ancien export TV Time */}
      <div className="card-surface flex flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="label text-accent">02 · Séries</p>
          {hasTv && <span className="label text-faint">Profil enregistré</span>}
        </div>
        <h3 className="mt-2 font-display text-[26px] uppercase leading-none">Importer Trakt</h3>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Dans Trakt : <strong className="text-fg">Settings → Data → Raw Export → Export now</strong>. Trakt envoie un
          lien par e-mail vers un fichier ZIP à télécharger (sans le décompresser).
        </p>
        <form onSubmit={onImportTrakt} className="mt-4 space-y-2.5">
          <label htmlFor="trakt-export" className="sr-only">
            Export Trakt
          </label>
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
            className={FILE_INPUT}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {traktStatus.state === "loading" ? "Import en cours…" : "Importer mes séries (Trakt)"}
          </button>
          <ImportStatus status={traktStatus} seconds={importSeconds} href="/series" link="Voir mes séries" />
        </form>

        <form onSubmit={onImportTvTime} className="mt-4 space-y-2 rounded-card border border-line bg-inset p-3">
          <label htmlFor="tvtime" className="block text-xs font-medium text-fg">
            Ou un ancien export TV Time (CSV ou ZIP)
          </label>
          <p className="text-[11px] leading-relaxed text-muted">
            TV Time a fermé le 15 juillet 2026 : utilise l&apos;export CSV ou ZIP que tu as téléchargé à
            l&apos;époque.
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
            className={FILE_INPUT}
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

        <div className="mt-auto pt-5">
          <div className="border-t border-line-soft pt-4">
            <p className="text-[11px] text-faint">Sans export sous la main :</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/notes?type=tv" className="chip px-3 py-1.5 text-xs">
                Noter des séries
              </Link>
              <Link href="/sans-compte?type=tv" className="chip px-3 py-1.5 text-xs">
                Séries par genre
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Sans compte : étoiles et genres sur 10 */}
      <div className="card-surface flex flex-col p-5 sm:p-6">
        <p className="label text-accent">03 · Sans compte</p>
        <h3 className="mt-2 font-display text-[26px] uppercase leading-none">Noter ou choisir des genres</h3>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Note les films et séries que tu as vus avec des étoiles : ils quittent les propositions. Ou règle chaque
          genre sur 10 (0 = tu ne veux pas, 5 = neutre, 10 = tu adores). Une croix sur une carte exclut un titre ;
          retrouve-le dans « Exclus » pour le noter ou l&apos;enlever. « Actualiser les préférences » recalcule ensuite le
          classement.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href="/notes"
            className="w-full rounded-full bg-accent px-4 py-2.5 text-center text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Noter ce que j&apos;ai vu
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href="/sans-compte?type=film" className="chip px-3 py-1.5 text-xs">
              Films par genre
            </Link>
            <Link href="/sans-compte?type=tv" className="chip px-3 py-1.5 text-xs">
              Séries par genre
            </Link>
          </div>
        </div>
        <div className="mt-auto pt-5">
          <div className="border-t border-line-soft pt-4">
            <p className="text-[11px] leading-relaxed text-faint">
              Compte éphémère : tes notes restent dans ce navigateur (30 jours).{" "}
              <Link href="/compte" className="underline underline-offset-2 transition-colors duration-200 hover:text-accent">
                Créer un compte pour les garder
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
