import { NextResponse } from "next/server";
import { getViewer } from "@/lib/owner";

export const runtime = "nodejs";

/** État de connexion pour l'en-tête (bouton « Créer un compte » / « Mon compte »). */
export async function GET() {
  const viewer = await getViewer();
  return NextResponse.json({
    viewer: viewer
      ? {
          kind: viewer.kind,
          email: viewer.kind === "account" ? viewer.email ?? null : null,
          displayName: viewer.kind === "account" ? viewer.displayName ?? null : null,
        }
      : null,
  });
}
