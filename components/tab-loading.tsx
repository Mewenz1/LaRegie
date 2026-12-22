"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "./page-loading";

function Loader({ film, tv }: { film: string; tv: string }) {
  const isTv = useSearchParams().get("type") === "tv";
  return <PageLoading label={isTv ? tv : film} tone={isTv ? "tv" : "film"} />;
}

/** Écran de chargement des onglets Vus, Noter, Par genre et Exclus, dans la couleur de l'espace. */
export function TabLoading({ film, tv }: { film: string; tv: string }) {
  return (
    <Suspense fallback={<PageLoading label={film} />}>
      <Loader film={film} tv={tv} />
    </Suspense>
  );
}
