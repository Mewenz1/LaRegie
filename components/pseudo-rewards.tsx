import type { MediaKind } from "@/lib/types";

export type RewardTitleDisplay = { label: string; media: MediaKind };

/** Titre évolutif choisi, affiché en petit texte coloré sous le pseudo. */
export function PseudoRewards({
  title,
  size = "sm",
  className = "",
}: {
  title?: RewardTitleDisplay | null;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  if (!title) return null;
  const sizeText = size === "xs" ? "text-[9px]" : size === "sm" ? "text-[10px]" : "text-xs";
  return (
    <span className={`inline-flex min-w-0 max-w-full leading-none ${sizeText} ${className}`.trim()}>
      <span
        title={title.label}
        className={`truncate font-semibold ${
          title.media === "film" ? "text-accent" : "text-accent-2"
        }`}
      >
        {title.label}
      </span>
    </span>
  );
}
