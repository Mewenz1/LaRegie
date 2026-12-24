import { NextResponse } from "next/server";
import { hasTmdbKey, searchPersonByName } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

/** Identifiant TMDB d'une personne à partir de son nom : GET ?name=Christopher+Nolan */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim() ?? "";
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ id: null }, { status: 400 });
  }
  if (!hasTmdbKey()) return NextResponse.json({ id: null });
  const id = await searchPersonByName(name).catch(() => null);
  return NextResponse.json({ id });
}
