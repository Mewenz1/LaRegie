import { NextResponse } from "next/server";
import { loadDemo } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST() {
  try {
    const ids = await loadDemo();
    return NextResponse.json({ ok: true, ...ids });
  } catch (err) {
    console.error("[demo]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
