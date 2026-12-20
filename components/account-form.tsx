"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AccountForm({ initialMode = "signup" }: { initialMode?: "signup" | "login" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signup" | "login">(initialMode);
  const [email, setEmail] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(mode === "signup" ? "/api/account/signup" : "/api/account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(mode === "signup" ? { displayName: pseudo } : {}) }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Une erreur est survenue.");
      router.push("/profil");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface p-6 sm:p-7">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Créer un compte ou se connecter">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
          className={`${mode === "signup" ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
        >
          Créer un compte
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`${mode === "login" ? "chip chip-active" : "chip"} px-4 py-2 text-sm`}
        >
          Se connecter
        </button>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        {mode === "signup" && (
          <div>
            <label htmlFor="account-pseudo" className="block text-sm font-medium">
              Pseudo du profil
            </label>
            <input
              id="account-pseudo"
              type="text"
              required
              minLength={2}
              maxLength={30}
              autoComplete="nickname"
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              className="field mt-2 w-full px-3 py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
              placeholder="Ton pseudo"
            />
          </div>
        )}
        <div>
          <label htmlFor="account-email" className="block text-sm font-medium">
            Adresse e-mail
          </label>
          <input
            id="account-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field mt-2 w-full px-3 py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
            placeholder="toi@exemple.fr"
          />
        </div>
        <div>
          <label htmlFor="account-password" className="block text-sm font-medium">
            Mot de passe
          </label>
          <input
            id="account-password"
            type="password"
            required
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field mt-2 w-full px-3 py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
            placeholder={mode === "signup" ? "8 caractères minimum" : "Ton mot de passe"}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-accent px-4 py-3 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Un instant…" : mode === "signup" ? "Créer mon compte" : "Se connecter"}
        </button>
        {error && (
          <p className="text-xs text-accent-2" role="alert">
            {error}
          </p>
        )}
        <p className="text-xs leading-relaxed text-faint">
          {mode === "signup"
            ? "Ton compte garde tes notes, tes imports et tes préférences, même si tu changes d'appareil."
            : "Retrouve tes notes et tes préférences enregistrées."}
        </p>
      </form>
    </div>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/logout", { method: "POST" });
      if (!res.ok) throw new Error("Déconnexion impossible. Réessaie.");
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Déconnexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
      >
        {busy ? "Déconnexion…" : "Se déconnecter"}
      </button>
      {error && (
        <p className="text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
