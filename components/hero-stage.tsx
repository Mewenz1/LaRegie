"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type HeroStageProps = {
  credits: string;
  children: ReactNode;
};

/**
 * Haut de l'accueil : vidéo d'extraits en fond, remplaçable par une image fixe.
 * Le bouton coupe la vidéo et affiche l'image fixe, puis relance la lecture.
 */
export function HeroStage({ credits, children }: HeroStageProps) {
  const [videoOn, setVideoOn] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoOn) return;
    video.play().catch(() => {});
  }, [videoOn]);

  return (
    <section className="relative isolate -mt-16 overflow-hidden pb-14 pt-32 sm:pt-40">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {videoOn ? (
          <video
            ref={videoRef}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          >
            <source src="/accueil-extraits.mp4" type="video/mp4" />
          </video>
        ) : (
          // Mobile : bande 16:9 pleine largeur, non zoomée. Ordinateur : plein cadre.
          <div className="absolute inset-x-0 top-0 aspect-video w-full overflow-hidden sm:inset-0 sm:aspect-auto sm:h-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/accueil-fixe.jpg" alt="" className="h-full w-full object-cover" />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-night" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/55 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-accent/15 via-transparent to-accent-2/15" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent via-night/70 to-night" />
      </div>

      <div className="mx-auto max-w-5xl px-5">
        {children}
        <div className="mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <p className="max-w-3xl text-[11px] leading-relaxed text-faint">{credits}</p>
          <button
            type="button"
            onClick={() => setVideoOn((on) => !on)}
            className="chip shrink-0 px-3 py-1.5 text-xs text-muted hover:text-fg"
          >
            <span aria-hidden="true" className="text-[10px] leading-none">
              {videoOn ? "■" : "▶"}
            </span>
            {videoOn ? "Arrêter la vidéo" : "Relancer la vidéo"}
          </button>
        </div>
      </div>
    </section>
  );
}
