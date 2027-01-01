import { NextRequest, NextResponse } from "next/server";
import { CACHE, separating, toMp3 } from "@/lib/stems";
import { erase, lighten, spaceOf } from "@/lib/stemRoom";
import { fromApp } from "@/lib/serverMusicGen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The room of the stems on this Mac. It deletes files: only the app itself may ask (fromApp), by the hash of a song.
const no = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  return fromApp(req) ? NextResponse.json(await spaceOf(CACHE)) : no("Seulement dans l'application DJSynth.", 403);
}

export async function POST(req: NextRequest) {
  if (!fromApp(req)) return no("Seulement dans l'application DJSynth.", 403);
  const { what, hashes } = (await req.json().catch(() => ({}))) as { what?: unknown; hashes?: unknown };
  if ((what !== "light" && what !== "erase") || !Array.isArray(hashes) || !hashes.length || !hashes.every((h) => typeof h === "string" && /^[a-f0-9]{8,32}$/.test(h))) return no("Demande incomprise.", 400);
  try {
    let freed = 0;
    for (const h of hashes as string[]) {
      if (separating(h)) return no("séparation en cours", 409);
      freed += what === "light" ? await lighten(CACHE, h, (wav, mp3) => toMp3(wav, mp3, 10)) : await erase(CACHE, h);
    }
    return NextResponse.json({ freed });
  } catch (e) {
    console.error("[stems] space", e);
    return no("le disque a refusé", 500);
  }
}
