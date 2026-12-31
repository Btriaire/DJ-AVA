// The user's own instruments: the list, one instrument, one sound, an import. Only on the Mac that runs DJSynth and only from the app itself.
import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { isLocalRequest } from "@/lib/ramOptimizer";
import { importFile, instrumentsDir, KONTRA_APP, listDrums, listInstruments, readInstrument, readSample } from "@/lib/serverInstruments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const allowed = (req: NextRequest) => process.platform === "darwin" && process.env.STEMS_CACHE_DIR == null && isLocalRequest(req.headers.get("host"), req.headers.get("origin"), req.headers.get("x-djsynth-ram"));
const no = () => NextResponse.json({ error: "Tes instruments se lisent seulement dans l'application DJSynth, sur ton Mac." }, { status: 403 });
const failed = (e: unknown) => NextResponse.json({ error: e instanceof Error && !("code" in e) ? e.message : "Le dossier des instruments ne se lit pas." }, { status: 422 });

export async function GET(req: NextRequest) {
  if (!allowed(req)) return no();
  const q = req.nextUrl.searchParams, id = q.get("id"), sample = q.get("s");
  try {
    if (sample) { const s = await readSample(sample); return new NextResponse(new Uint8Array(s.bytes), { headers: { "Content-Type": s.type, "Cache-Control": "no-store" } }); }
    if (q.has("drums")) return NextResponse.json({ paths: listDrums() });
    return NextResponse.json(id ? readInstrument(id) : await listInstruments());
  } catch (e) { return failed(e); }
}

export async function POST(req: NextRequest) {
  if (!allowed(req)) return no();
  try {
    const name = req.nextUrl.searchParams.get("name");
    if (!name) { execFile("/usr/bin/open", [req.nextUrl.searchParams.has("app") ? KONTRA_APP : instrumentsDir()]); return NextResponse.json({ ok: true }); }
    if (!req.body) return NextResponse.json({ error: "Fichier vide." }, { status: 400 });
    return NextResponse.json({ result: await importFile(name, req.body) });
  } catch (e) { return failed(e); }
}
