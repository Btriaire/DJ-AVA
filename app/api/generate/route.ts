// Créer (Atelier): a sound made by a music model of this Mac. Only from the app itself, like the user's instruments.
import { NextRequest, NextResponse } from "next/server";
import { cleanPlan } from "@/lib/musicGenPlan";
import { cancel, fromApp, installed, jobOf, start } from "@/lib/serverMusicGen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SOURCE = 80 * 1024 * 1024; // six minutes of stereo at 48 kHz are 69 MB
const no = (error: string, status: number) => NextResponse.json({ error }, { status });
const LOCAL = "La création se fait seulement dans l'application DJSynth, sur ton Mac.";

export async function GET(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  const q = req.nextUrl.searchParams, id = q.get("job");
  if (!id) return NextResponse.json({ installed: installed() });
  const j = jobOf(id);
  if (!j) return no("Cette création n'existe plus.", 404);
  if (!q.has("wav")) return NextResponse.json({ state: j.state, pct: j.pct, error: j.error });
  if (!j.wav) return no("Le son n'est pas prêt.", 409);
  const wav = new Uint8Array(j.wav);
  cancel(id); // handed over: not kept in memory
  return new NextResponse(wav, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_SOURCE) return no("Le son de départ est trop long.", 413);
  try {
    const form = await req.formData(), plan = cleanPlan(JSON.parse(String(form.get("plan")))), file = form.get("source");
    if (!plan) return no("Décris le son à créer.", 400);
    if (!installed()[plan.engine]) return no("Ce moteur n'est pas installé.", 503);
    const source = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : null;
    if (source && (source.length > MAX_SOURCE || source.toString("latin1", 0, 4) !== "RIFF")) return no("Le son de départ ne se lit pas.", 400);
    return NextResponse.json({ job: start(plan, source) });
  } catch { return no("Demande illisible.", 400); }
}

export async function DELETE(req: NextRequest) {
  if (!fromApp(req)) return no(LOCAL, 403);
  cancel(req.nextUrl.searchParams.get("job") ?? "");
  return NextResponse.json({ ok: true });
}
