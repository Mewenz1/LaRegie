import { FetchError } from "./fetchPage";

/** Message lisible en français, jamais de trace technique côté client. */
export function userMessage(err: unknown): string {
  if (err instanceof FetchError) {
    if (err.kind === "private") return "Ce profil est privé. Passe-le en public, ou utilise un import de fichier.";
    if (err.kind === "notfound") return "Ce profil n'existe pas. Vérifie l'orthographe du nom d'utilisateur.";
    if (err.kind === "blocked") return "La source nous bloque momentanément. Réessaie dans quelques minutes.";
    if (err.kind === "changed") return "La source a changé sa page, réessaie plus tard.";
  }
  if (err instanceof Error && err.message) return err.message;
  return "Une erreur inattendue est survenue. Réessaie dans un instant.";
}
