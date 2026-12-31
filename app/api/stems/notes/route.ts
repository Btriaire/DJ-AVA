import { NextRequest, NextResponse } from "next/server";
import { isModel } from "@/lib/stems";
import { readVocalPitch } from "@/lib/vocalPitch";
import { analyseStemNotes, readPassage, readStemNotes, upgradeStemNotes } from "@/lib/stemNotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The MIDI notes (synth, bass, drum attacks) of a prepared song: read from the cache, or made once from its stems.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const hash = q.get("hash") ?? "";
  const m = q.get("model") ?? "htdemucs";
  if (!/^[0-9a-f]{8,64}$/.test(hash) || !isModel(m)) return NextResponse.json({ notes: null }, { status: 400 });
  const o = { ultra: q.get("ultra") === "1", lossless: q.get("wav") === "1", denoiseVocals: q.get("denoise") === "1" };
  const stem = q.get("stem"); // stem&from&to&sense: this passage only, nothing is kept
  if (stem !== null) {
    const from = Number(q.get("from")), to = Number(q.get("to")), sense = Math.round(Number(q.get("sense")));
    if (!["drums", "bass", "vocals", "other", "guitar", "piano"].includes(stem) || !(from >= 0 && to > from && to - from <= 60) || !(Math.abs(sense) <= 2)) return NextResponse.json({ error: "passage invalide" }, { status: 400 });
    try { return NextResponse.json({ list: await readPassage(hash, m, o, stem, from, to, sense) }); }
    catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "lecture impossible" }, { status: 500 }); }
  }
  // read=1: the cache only (what a deck does when it loads); otherwise it is made once, here
  if (q.get("read") === "1") upgradeStemNotes(hash, m, o);
  const map = q.get("read") === "1" ? readStemNotes(hash, m, o) : await analyseStemNotes(hash, m, o, false, true, q.get("parts") === "1").catch(() => null);
  return NextResponse.json({ notes: map });
}

// which songs have what the real sounds of the VSTs are cut with: POST ?status=1&model&(ultra, wav, denoise) { hashes }
export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams, m = q.get("model") ?? "htdemucs";
  if (q.get("status") !== "1" || !isModel(m)) return NextResponse.json({ ready: [] }, { status: 400 });
  const o = { ultra: q.get("ultra") === "1", lossless: q.get("wav") === "1", denoiseVocals: q.get("denoise") === "1" }, body = (await req.json().catch(() => ({}))) as { hashes?: unknown };
  const hashes = Array.isArray(body.hashes) ? body.hashes.filter((h): h is string => typeof h === "string" && /^[0-9a-f]{8,64}$/.test(h)).slice(0, 2000) : [];
  return NextResponse.json({ ready: hashes.filter((h) => readStemNotes(h, m, o) && readVocalPitch(h, m, o)) });
}
