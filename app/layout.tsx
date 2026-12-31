import type { Metadata, Viewport } from "next";
import { Anton, Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { BackToTop } from "@/components/back-to-top";
import { DetailsAutoClose } from "@/components/details-autoclose";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SpaceSwitcher } from "@/components/space-switcher";
import { SpaceTheme } from "@/components/space-theme";
import { PosterOverridesProvider } from "@/components/poster-overrides";
import { getOwnerId } from "@/lib/owner";
import { loadPosterOverrides, posterOverrideMap } from "@/lib/poster-overrides";
import { loadUpcomingWeekCount } from "@/lib/upcoming";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "La Régie — recommandations films & séries",
    template: "%s · La Régie",
  },
  description:
    "Importe tes films Letterboxd et tes séries TV Time ou Trakt, note des titres et choisis des genres : recommandations de films et séries disponibles en France.",
  applicationName: "La Régie",
  appleWebApp: {
    capable: true,
    title: "La Régie",
    statusBarStyle: "black",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Mobile : pas de zoom au pincement ni de déplacement de la page de gauche à droite.
  maximumScale: 1,
  userScalable: false,
  themeColor: "#070B1A",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ownerId = await getOwnerId();
  const [posterOverridesRows, upcomingCount] = await Promise.all([
    loadPosterOverrides(ownerId),
    loadUpcomingWeekCount(ownerId).catch(() => 0),
  ]);
  const posterOverrides = posterOverrideMap(posterOverridesRows);
  return (
    <html lang="fr" className={`${inter.variable} ${anton.variable}`}>
      <body className="min-h-dvh text-fg">
        <PosterOverridesProvider initial={posterOverrides}>
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
        >
          Aller au contenu
        </a>
        <Suspense fallback={null}>
          <SpaceTheme />
        </Suspense>
        <Suspense fallback={null}>
          <SiteHeader upcomingCount={upcomingCount} />
        </Suspense>
        <DetailsAutoClose />
        <div id="contenu">{children}</div>
        <SiteFooter />
        <BackToTop />
        <Suspense fallback={null}>
          <SpaceSwitcher />
        </Suspense>
        </PosterOverridesProvider>
      </body>
    </html>
  );
}
