// The songs of ACE Music Studio. Only from the app itself, on the user's Mac.
import { NextRequest, NextResponse } from "next/server";
import { canEncode, fromApp } from "@/lib/serverMusicGen";
import { addSong, changeSong, cleanSources, listSongs, removeSong, songWav } from "@/lib/serverStudio";
import type { Song, SongOp } from "@/lib/studioSong";
import { isSongId } from "@/lib/musicGenPlan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 400 * 1024 * 1024, ADDED: SongOp[] = ["import", "stems", "crop", "cut", "inspired"];
const no = (error: string, status: number) => NextResponse.json({ error }, { status });
const LOCAL = "Le studio marche seulement dans l'application DJSynth, sur ton Mac.";

export async function GET(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  const id = req.nextUrl.searchParams.get("wav");
  if (!id) return NextResponse.json({ songs: await listSongs(), encoder: canEncode() });
  const wav = await songWav(id).catch(() => null);
  return wav ? new NextResponse(wav, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } }) : no("Cette chanson n'existe plus.", 404);
}

export async function POST(req: NextRequest) { // body: form with the card and the sound
  if (!fromApp(req)) return no(LOCAL, 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return no("Ce fichier est trop gros.", 413);
  try {
    const form = await req.formData(), file = form.get("sound"), r = JSON.parse(String(form.get("about"))) as Partial<Song>;
    if (!(file instanceof Blob) || file.size > MAX) return no("Aucun son reçu.", 400);
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
    const song = await addSong(Buffer.from(await file.arrayBuffer()), {
      title: text(r.title, 80).trim() || "Morceau", op: ADDED.find((o) => o === r.op) ?? "import", parent: isSongId(r.parent) ? r.parent : null, style: text(r.style, 400), lyrics: text(r.lyrics, 2000),
      language: /^[a-z]{2}$/.test(String(r.language)) ? String(r.language) : "unknown", bpm: Math.max(0, Math.min(300, Math.round(Number(r.bpm) || 0))), key: text(r.key, 12),
      sources: cleanSources(r.sources), sourceAt: Math.max(0, Number(r.sourceAt) || 0),
    });
    return NextResponse.json({ song });
  } catch { return no("Ce son ne se lit pas.", 400); }
}

export async function PATCH(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  const song = await changeSong(req.nextUrl.searchParams.get("id") ?? "", await req.json().catch(() => ({})));
  return song ? NextResponse.json({ song }) : no("Cette chanson n'existe plus.", 404);
}

export async function DELETE(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  return (await removeSong(req.nextUrl.searchParams.get("id") ?? "")) ? NextResponse.json({ ok: true }) : no("Cette chanson n'existe plus.", 404);
}
