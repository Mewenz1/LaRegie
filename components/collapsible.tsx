import type { ReactNode } from "react";

/** Bloc pliable / dépliable, replié par défaut pour prendre moins de place. */
export function Collapsible({
  title,
  defaultOpen = false,
  className = "",
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={`collapsible group ${className}`} open={defaultOpen || undefined}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-0.5 text-faint transition-colors duration-200 hover:text-fg">
        <span className="label">{title}</span>
        <svg
          viewBox="0 0 24 24"
          className="collapsible-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-200"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
