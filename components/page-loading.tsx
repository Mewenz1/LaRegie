/** Écran de chargement des pages films / séries : un retour visible en moins d'une seconde. */
export function PageLoading({ label = "Chargement de la sélection…", tone = "film" }: { label?: string; tone?: "film" | "tv" }) {
  return (
    <main className="mx-auto max-w-6xl px-5 pb-10 pt-12" aria-busy="true">
      <div className="flex items-center gap-3 text-[12px] text-muted" role="status" aria-live="polite">
        <span
          aria-hidden="true"
          className={`h-4 w-4 animate-spin rounded-full border-2 border-line-strong ${tone === "tv" ? "border-t-loading-tv" : "border-t-loading"}`}
        />
        <span>{label}</span>
      </div>

      <div className="mt-6 space-y-3">
        <div className="h-3 w-24 animate-pulse rounded-full bg-raised" />
        <div className="h-12 w-64 max-w-full animate-pulse rounded-card bg-raised" />
        <div className="h-3 w-96 max-w-full animate-pulse rounded-full bg-raised" />
      </div>

      <div className="mt-8 h-16 animate-pulse rounded-card bg-surface" />

      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className="aspect-[2/3] rounded-card bg-surface" />
            <div className="mt-3 h-3 w-3/4 rounded-full bg-surface" />
            <div className="mt-2 h-3 w-1/2 rounded-full bg-surface" />
          </div>
        ))}
      </div>
    </main>
  );
}
