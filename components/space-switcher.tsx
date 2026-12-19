"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const SPACE_PAGES = ["/vus", "/notes", "/sans-compte", "/exclues", "/profil"];

function activeSpace(pathname: string, type: string | null): "film" | "tv" | null {
  if (pathname.startsWith("/series")) return "tv";
  if (pathname.startsWith("/films")) return "film";
  if (SPACE_PAGES.some((p) => pathname.startsWith(p))) {
    return type === "tv" || type === "series" ? "tv" : "film";
  }
  return null;
}

/** Même page, mais dans l'autre espace (films ↔ séries). */
function targetHref(space: "film" | "tv", pathname: string, params: URLSearchParams): string {
  const type = space === "tv" ? "tv" : "film";
  const base = space === "film" ? "/films" : "/series";

  if (pathname.startsWith("/films") || pathname.startsWith("/series")) {
    if (/^\/(films|series)\/\d+/.test(pathname)) return base;
    const rest = pathname.replace(/^\/(films|series)/, "");
    if (rest.startsWith("/genre/") || rest.startsWith("/pays/") || rest.startsWith("/continent/")) {
      const q = params.toString();
      return `${base}${rest}${q ? `?${q}` : ""}`;
    }
    return base;
  }
  if (pathname.startsWith("/vus")) {
    const q = new URLSearchParams();
    const tri = params.get("tri");
    if (tri) q.set("tri", tri);
    if (space === "tv") q.set("type", "tv");
    const s = q.toString();
    return s ? `/vus?${s}` : "/vus";
  }
  if (pathname.startsWith("/notes")) return `/notes?type=${type}`;
  if (pathname.startsWith("/sans-compte")) return `/sans-compte?type=${type}`;
  if (pathname.startsWith("/exclues")) return `/exclues?type=${type}`;
  if (pathname.startsWith("/profil")) return type === "tv" ? "/profil?type=tv" : "/profil";
  return base;
}

function Icon({ kind }: { kind: "film" | "tv" }) {
  if (kind === "film") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="18" height="12" rx="2" />
      <path d="M8 3l4 4 4-4" />
    </svg>
  );
}

/** Sélecteur flottant animé pour passer de l'espace films à l'espace séries. */
export function SpaceSwitcher() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const router = useRouter();
  const active = activeSpace(pathname, params.get("type"));
  const onHome = pathname === "/";
  if (!active && !onHome) return null;

  const search = new URLSearchParams(params.toString());
  const isTv = active === "tv";
  const showThumb = active !== null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <nav
        aria-label="Passer de l'espace films à l'espace séries"
        className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-line bg-nav p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <span
          aria-hidden="true"
          className="absolute bottom-1.5 left-1.5 top-1.5 w-[calc(50%-0.5rem)] rounded-full transition-transform duration-300 ease-out"
          style={{
            opacity: showThumb ? 1 : 0,
            transform: isTv ? "translateX(calc(100% + 0.25rem))" : "translateX(0)",
            backgroundImage: isTv
              ? "linear-gradient(90deg, #ff3d9a 0%, #a66bff 100%)"
              : "linear-gradient(90deg, #4c7dff 0%, #63c8ff 100%)",
            boxShadow: isTv ? "0 0 24px rgba(255, 61, 154, 0.45)" : "0 0 24px rgba(76, 125, 255, 0.45)",
          }}
        />
        {(
          [
            ["film", "Films"],
            ["tv", "Séries"],
          ] as const
        ).map(([key, label]) => {
          const isActive = active === key;
          return (
            <Link
              key={key}
              href={targetHref(key, pathname, search)}
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                if (isActive) router.refresh();
              }}
              className={`relative z-10 inline-flex min-w-[6.5rem] items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-300 ${
                isActive ? "text-ink" : "text-muted hover:text-fg"
              }`}
            >
              <Icon kind={key} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
