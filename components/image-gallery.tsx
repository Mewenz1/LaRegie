"use client";

import { useEffect, useRef, useState } from "react";

type Shot = {
  src: string;
  full: string;
  download: string;
  alt: string;
  kind: "photo" | "affiche";
};

type Props = { title: string; backdrops: string[]; posters: string[] };

/** Remplace la taille TMDB d'une image (w780 -> w1280 -> original). */
function atSize(src: string, size: "w1280" | "w780" | "original") {
  return src.replace(/\/w\d+(\/)/, `/${size}$1`);
}

function slug(text: string) {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "film"
  );
}

/** Télécharge l'image ; si le navigateur bloque, ouvre l'image dans un onglet. */
async function saveImage(shot: Shot, title: string, position: number) {
  const name = `${slug(title)}-${shot.kind}-${position + 1}.jpg`;
  try {
    const res = await fetch(shot.download, { mode: "cors" });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch {
    window.open(shot.download, "_blank", "noopener,noreferrer");
  }
}

const iconClass = "h-4 w-4";

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={iconClass}>
      <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={iconClass}>
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="h-5 w-5">
      <path d={direction === "left" ? "M15 5 8 12l7 7" : "M9 5l7 7-7 7"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Galerie des images du film : clic pour zoomer, bouton pour télécharger. */
export function ImageGallery({ title, backdrops, posters }: Props) {
  const shots: Shot[] = [
    ...backdrops.map((src, i) => ({
      src,
      full: atSize(src, "w1280"),
      download: atSize(src, "original"),
      alt: `Photo ${i + 1} de ${title}`,
      kind: "photo" as const,
    })),
    ...posters.map((src, i) => ({
      src,
      full: atSize(src, "w780"),
      download: atSize(src, "original"),
      alt: `Affiche ${i + 1} de ${title}`,
      kind: "affiche" as const,
    })),
  ];

  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const count = shots.length;

  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
      else if (event.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % count));
      else if (event.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + count) % count));
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, count]);

  async function download(shot: Shot, index: number) {
    setSaving(true);
    try {
      await saveImage(shot, title, index);
    } finally {
      setSaving(false);
    }
  }

  if (count === 0) return <p className="mt-3 text-sm text-muted">Aucune photo disponible.</p>;

  const current = open === null ? null : shots[open];

  return (
    <>
      {backdrops.length > 0 && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {backdrops.map((src, i) => (
            <li key={src} className="group relative overflow-hidden rounded-card border border-line bg-raised">
              <button
                type="button"
                onClick={() => setOpen(i)}
                aria-label={`Agrandir ${shots[i].alt}`}
                className="block w-full cursor-zoom-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={shots[i].alt} loading="lazy" className="aspect-video w-full object-cover" />
              </button>
              <button
                type="button"
                onClick={() => void download(shots[i], i)}
                aria-label={`Télécharger ${shots[i].alt}`}
                title="Télécharger l'image"
                className="chip absolute right-2 top-2 p-2 text-fg opacity-90 transition-opacity duration-200 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
              >
                <DownloadIcon />
              </button>
            </li>
          ))}
        </ul>
      )}

      {posters.length > 0 && (
        <div className="scroll-x mt-4" aria-label="Affiches">
          {posters.map((src, i) => {
            const index = backdrops.length + i;
            return (
              <span
                key={src}
                className="group relative w-24 shrink-0 overflow-hidden rounded-card border border-line bg-raised"
              >
                <button
                  type="button"
                  onClick={() => setOpen(index)}
                  aria-label={`Agrandir ${shots[index].alt}`}
                  className="block w-full cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={shots[index].alt} loading="lazy" className="aspect-[2/3] w-full object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => void download(shots[index], index)}
                  aria-label={`Télécharger ${shots[index].alt}`}
                  title="Télécharger l'affiche"
                  className="chip absolute right-1 top-1 p-1.5 text-fg opacity-90 transition-opacity duration-200 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                >
                  <DownloadIcon />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${current.alt} en grand`}
          className="fade-in fixed inset-0 z-50 flex flex-col bg-night/95 backdrop-blur-sm"
          onClick={() => setOpen(null)}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <p className="label text-faint">
              {current.alt} · {(open ?? 0) + 1}/{count}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void download(current, open ?? 0);
                }}
                disabled={saving}
                className="chip px-3 py-1.5 text-xs disabled:opacity-60"
              >
                <DownloadIcon />
                {saving ? "Téléchargement…" : "Télécharger"}
              </button>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(null)}
                aria-label="Fermer"
                className="chip p-2"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-2 sm:px-16">
            {count > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen((i) => (i === null ? i : (i - 1 + count) % count));
                }}
                aria-label="Image précédente"
                className="chip absolute left-2 z-10 p-2 sm:left-4"
              >
                <ChevronIcon direction="left" />
              </button>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.full}
              alt={current.alt}
              onClick={(event) => event.stopPropagation()}
              className="max-h-full max-w-full rounded-card border border-line object-contain shadow-2xl"
            />
            {count > 1 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen((i) => (i === null ? i : (i + 1) % count));
                }}
                aria-label="Image suivante"
                className="chip absolute right-2 z-10 p-2 sm:right-4"
              >
                <ChevronIcon direction="right" />
              </button>
            )}
          </div>

          <p className="px-4 pb-4 text-center text-[11px] text-faint sm:px-6">
            Échap pour fermer · flèches pour changer d&apos;image
          </p>
        </div>
      )}
    </>
  );
}
