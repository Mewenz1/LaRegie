"use client";

import { useId, type CSSProperties } from "react";

type Props = {
  score: number;
  size?: number;
  label?: boolean;
};

const R = 20;
const CIRCUMFERENCE = 2 * Math.PI * R;

/** Anneau de progression 3 px, 44 px, dégradé bleu -> magenta. */
export function ScoreRing({ score, size = 44, label = true }: Props) {
  const gradientId = useId();
  const clamped = Math.max(0, Math.min(100, score));
  const dash = (clamped / 100) * CIRCUMFERENCE;

  return (
    <span
      className="score-ring"
      style={{ "--ring-size": `${size}px` } as CSSProperties}
      title={`Score de correspondance : ${score} %`}
    >
      <svg className="score-ring-svg" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" />
            <stop offset="100%" stopColor="var(--color-accent-2)" />
          </linearGradient>
        </defs>
        <circle className="score-ring-track" cx="22" cy="22" r={R} />
        {clamped > 0 && (
          <circle
            className="score-ring-arc"
            cx="22"
            cy="22"
            r={R}
            stroke={`url(#${gradientId})`}
            strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
            transform="rotate(-90 22 22)"
          />
        )}
      </svg>
      {label && (
        <span className="score-ring-value" aria-hidden="true">
          {score}
        </span>
      )}
      <span className="sr-only">Score de correspondance : {score} pour cent</span>
    </span>
  );
}
