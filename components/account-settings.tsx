"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Formulaire du compte : pseudo, e-mail et mot de passe (page Modifier mon profil). */
export function AccountSettingsForm({ initialName, initialEmail }: { initialName: string; initialEmail: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    setName(initialName);
  }, [initialName]);
  useEffect(() => {
    setEmail(initialEmail);
  }, [initialEmail]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(false);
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
      setOk(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <div>
        <label htmlFor="edit-pseudo" className="label block text-faint">
          Pseudo
        </label>
        <input
          id="edit-pseudo"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setOk(false);
          }}
          required
          minLength={2}
          maxLength={30}
          autoComplete="nickname"
          className="field mt-1.5 w-full max-w-md px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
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
          onChange={(e) => {
            setEmail(e.target.value);
            setOk(false);
          }}
          required
          autoComplete="email"
          className="field mt-1.5 w-full max-w-md px-3 py-2 text-sm text-fg placeholder:text-faint/70 focus:outline-none"
        />
      </div>
      <div className="max-w-md border-t border-line-soft pt-3">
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
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60"
        >
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        {ok && (
          <span className="text-xs text-accent" role="status">
            Profil mis à jour.
          </span>
        )}
      </div>
    </form>
  );
}
