import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { searchTitles } from "@/lib/tmdb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "tv" ? "tv" : "film";
    const q = url.searchParams.get("q") ?? "";
    const results = await searchTitles(kind, q);
    return NextResponse.json({ results });
  } catch (err) {
    console.error("[search]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
