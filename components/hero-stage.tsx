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
  const [videoOn, setVideoOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Mobile : la vidéo reste arrêtée au départ. Ordinateur : lecture automatique.
  useEffect(() => {
    if (window.matchMedia("(min-width: 640px)").matches) setVideoOn(true);
  }, []);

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
            className="hero-drift absolute inset-0 h-full w-full object-cover"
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
        <div className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-accent/15 via-transparent to-accent-2/15" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent via-night/70 to-night" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
      </div>

      <div className="mx-auto max-w-5xl px-5">
        {children}
        <div className="home-rise mt-8 flex flex-wrap items-start justify-between gap-x-6 gap-y-3" style={{ animationDelay: "420ms" }}>
          <p className="max-w-3xl text-[11px] leading-relaxed text-fg/45">{credits}</p>
          <button
            type="button"
            onClick={() => setVideoOn((on) => !on)}
            className="chip shrink-0 px-3.5 py-1.5 text-xs text-fg/75 backdrop-blur-md hover:border-accent/60 hover:text-fg"
          >
            <span aria-hidden="true" className="grid h-4 w-4 place-items-center rounded-full bg-fg/10 text-[8px] leading-none">
              {videoOn ? "■" : "▶"}
            </span>
            {videoOn ? "Arrêter la vidéo" : "Relancer la vidéo"}
          </button>
        </div>
      </div>
    </section>
  );
}
