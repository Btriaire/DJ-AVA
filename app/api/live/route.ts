// En direct (ACE Music Studio): music that never stops. POST starts it and gives the sound, PUT steers it; closing the answer stops it.
import { NextRequest, NextResponse } from "next/server";
import { cleanOrder } from "@/lib/liveMusic";
import { fromApp } from "@/lib/serverMusicGen";
import { readSong } from "@/lib/serverStudio";
import { liveInstalled, play, tell } from "@/lib/serverLive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const no = (error: string, status: number) => NextResponse.json({ error }, { status });
const LOCAL = "La musique en direct marche seulement dans l'application DJSynth, sur ton Mac.";
const orderOf = async (req: NextRequest) => {
  const o = cleanOrder(await req.json().catch(() => null));
  return o && (await Promise.all(o.styles.map((s) => !s.song || readSong(s.song)))).every(Boolean) ? o : null;
};

export async function POST(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  if (!liveInstalled()) return no("Le moteur Magenta RealTime n'est pas installé.", 503);
  const o = await orderOf(req);
  return o ? new NextResponse(play(o, req.signal), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } }) : no("Choisis au moins un style.", 400);
}

export async function PUT(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  const o = await orderOf(req);
  if (!o) return no("Choisis au moins un style.", 400);
  return tell(o) ? NextResponse.json({ ok: true }) : no("La musique ne joue pas.", 409);
}
