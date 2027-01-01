import { NextResponse } from "next/server";
import { cacheThere, listCached } from "@/lib/stems";
import { qsOf } from "@/lib/stemPrep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lightweight: returns every content hash that already has cached stems, so the
// library can badge tracks whose stems exist (no audio is re-read or hashed).
export async function GET() {
  try {
    return NextResponse.json({ ...listCached(qsOf(true), qsOf(false)), disk: cacheThere() });
  } catch (e) {
    return NextResponse.json({ hashes: [], prepared: {}, error: (e as Error).message }, { status: 500 });
  }
}
