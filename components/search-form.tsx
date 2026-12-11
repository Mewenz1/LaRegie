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

export function SearchForm({ hasFilm, hasTv }: { hasFilm: boolean; hasTv: boolean }) {
  const router = useRouter();
  const [letterboxd, setLetterboxd] = useState("");
  const [serializd, setSerializd] = useState("");
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [demoStatus, setDemoStatus] = useState<Status>({ state: "idle" });
  const [importStatus, setImportStatus] = useState<Status>({ state: "idle" });
  const [letterboxdImportStatus, setLetterboxdImportStatus] = useState<Status>({ state: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);
  const letterboxdFileRef = useRef<HTMLInputElement>(null);
  const [showImport, setShowImport] = useState(false);
  const [showLetterboxdImport, setShowLetterboxdImport] = useState(false);
  const [importSeconds, setImportSeconds] = useState(0);

  const importing =
    importStatus.state === "loading" || letterboxdImportStatus.state === "loading";

  useEffect(() => {
    if (!importing) return;
    const started = Date.now();
    setImportSeconds(0);
    const id = setInterval(() => setImportSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [importing]);

  async function onAnalyze(e: React.FormEvent) {
    e.preventDefault();
    const filmUser = letterboxd.trim();
    const tvUser = serializd.trim();
    if (!filmUser && !tvUser) {
      setStatus({ state: "error", message: "Renseigne au moins un nom d'utilisateur." });
      return;
    }
    setStatus({ state: "loading", message: "Lecture des profils, puis analyse des goûts…" });
    try {
      if (filmUser) {
        setStatus({ state: "loading", message: "Lecture de ton profil Letterboxd (1 requête/seconde)…" });
        await postJson("/api/analyze", { kind: "film", source: "letterboxd", username: filmUser });
      }
      if (tvUser) {
        setStatus({ state: "loading", message: "Lecture de ton profil Serializd, puis recommandations…" });
        await postJson("/api/analyze", { kind: "tv", source: "serializd", username: tvUser });
      }
      setStatus({ state: "success", message: "Analyse terminée." });
      router.push(filmUser ? "/films" : "/series");
      router.refresh();
    } catch (err) {
      setStatus({ state: "error", message: err instanceof Error ? err.message : "Une erreur est survenue." });
    }
  }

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

  async function runImport(kind: "letterboxd" | "tvtime", file: File) {
    const isFilm = kind === "letterboxd";
    const set = isFilm ? setLetterboxdImportStatus : setImportStatus;
    const endpoint = isFilm ? "/api/import-letterboxd" : "/api/import-tvtime";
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

  function onImport(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setImportStatus({ state: "error", message: "Choisis un fichier CSV ou ZIP TV Time." });
      return;
    }
    void runImport("tvtime", file);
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
    status.state === "loading" ||
    demoStatus.state === "loading" ||
    importStatus.state === "loading" ||
    letterboxdImportStatus.state === "loading";

  return (
    <div id="analyser" className="card-surface glow-primary p-6 sm:p-7">
      <form onSubmit={onAnalyze} className="space-y-5" aria-describedby="form-note">
        <div>
          <label htmlFor="letterboxd" className="flex items-center justify-between text-sm font-medium">
            <span>Nom d&apos;utilisateur Letterboxd</span>
            <span className="label text-faint">Films</span>
          </label>
          <div className="field mt-2 flex items-center px-3">
            <span className="text-sm text-faint">letterboxd.com/</span>
            <input
              id="letterboxd"
              name="letterboxd"
              value={letterboxd}
              onChange={(e) => setLetterboxd(e.target.value)}
              placeholder="tonpseudo"
              autoComplete="username"
              spellCheck={false}
              className="w-full bg-transparent py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="serializd" className="flex items-center justify-between text-sm font-medium">
            <span>Nom d&apos;utilisateur Serializd</span>
            <span className="label text-faint">Séries</span>
          </label>
          <div className="field mt-2 flex items-center px-3">
            <span className="text-sm text-faint">serializd.com/user/</span>
            <input
              id="serializd"
              name="serializd"
              value={serializd}
              onChange={(e) => setSerializd(e.target.value)}
              placeholder="tonpseudo"
              autoComplete="username"
              spellCheck={false}
              className="w-full bg-transparent py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {status.state === "loading" ? "Analyse en cours…" : "Analyser mes goûts"}
        </button>

        <p id="form-note" className="text-xs leading-relaxed text-faint">
          Aucune inscription, aucun mot de passe. Les profils doivent être publics. Films : Letterboxd.
          Séries : Serializd ou import TV Time.
        </p>
      </form>

      {status.state === "loading" && (
        <p className="mt-4 rounded-card border border-line bg-inset px-3 py-2 text-xs text-muted" role="status">
          {status.message}
        </p>
      )}
      {status.state === "error" && (
        <p className="mt-4 rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {status.message}
        </p>
      )}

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

      <div className="mt-4">
        <button
          type="button"
          onClick={() => setShowLetterboxdImport((v) => !v)}
          className="text-xs text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-accent"
          aria-expanded={showLetterboxdImport}
        >
          Pas de compte Letterboxd ? Importer un export CSV/ZIP
        </button>
        {showLetterboxdImport && (
          <form onSubmit={onImportLetterboxd} className="mt-3 space-y-2 rounded-card border border-line bg-inset p-3">
            <label htmlFor="letterboxd-export" className="block text-xs text-muted">
              Fichier CSV ou ZIP de l&apos;export Letterboxd (watched, ratings, reviews)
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
              className="block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-xs file:text-fg"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent disabled:opacity-60"
            >
              {letterboxdImportStatus.state === "loading" ? "Import…" : "Importer"}
            </button>
            <ImportStatus
              status={letterboxdImportStatus}
              seconds={importSeconds}
              href="/films"
              link="Voir mes films"
            />
          </form>
        )}

        <button
          type="button"
          onClick={() => setShowImport((v) => !v)}
          className="mt-4 text-xs text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-accent"
          aria-expanded={showImport}
        >
          Pas de Serializd ? Importer un export TV Time
        </button>
        {showImport && (
          <form onSubmit={onImport} className="mt-3 space-y-2 rounded-card border border-line bg-inset p-3">
            <label htmlFor="tvtime" className="block text-xs text-muted">
              Fichier CSV ou ZIP de l&apos;export TV Time
            </label>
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
              className="rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent disabled:opacity-60"
            >
              {importStatus.state === "loading" ? "Import…" : "Importer"}
            </button>
            <ImportStatus status={importStatus} seconds={importSeconds} href="/series" link="Voir mes séries" />
          </form>
        )}
      </div>
    </div>
  );
}
