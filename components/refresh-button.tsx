"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RefreshButton({ kind }: { kind: "film" | "tv" }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setState("loading");
    setError(null);
    try {
      const res = await fetch("/api/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
      if (!res.ok) throw new Error(json.error || "Actualisation impossible.");
      if (json.warning) setError(json.warning);
      setState("idle");
      router.refresh();
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Actualisation impossible.");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={refresh}
        disabled={state === "loading"}
        className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition-colors duration-200 hover:border-accent hover:text-fg disabled:opacity-60"
      >
        {state === "loading" ? "Actualisation…" : "Actualiser"}
      </button>
      {error && (
        <p className="max-w-xs text-[11px] text-accent-2" role="status">
          {error}
        </p>
      )}
    </div>
  );
}
