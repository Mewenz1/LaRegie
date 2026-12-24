import { SpaceSwitchInline } from "./space-switch-inline";
import type { MediaKind } from "@/lib/types";

/**
 * Choix Films / Séries en haut des pages, sur mobile seulement.
 * Sur ordinateur, les onglets de l'espace (Recommandations, Agenda…) sont dans l'en-tête du site.
 */
export function SpaceNav({
  kind,
  filmHref,
  tvHref,
}: {
  kind: MediaKind;
  active?: string;
  filmHref?: string;
  tvHref?: string;
}) {
  return <SpaceSwitchInline kind={kind} filmHref={filmHref} tvHref={tvHref} />;
}
