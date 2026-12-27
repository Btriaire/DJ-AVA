import { NextRequest, NextResponse } from "next/server";
import { isVideoId } from "@/lib/audioCache";
import { clipFile } from "@/lib/clip";
import { readFile } from "node:fs/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET ?id=<video>&dur=<seconds>: a minute and a half from the heart of the song, to listen before choosing
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!isVideoId(id)) return new NextResponse("bad id", { status: 400 });
  const file = await clipFile(id, Number(req.nextUrl.searchParams.get("dur")) || 0);
  if (!file) return new NextResponse("Extrait introuvable", { status: 502 });
  return new NextResponse(new Uint8Array(await readFile(file)), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" } });
}
