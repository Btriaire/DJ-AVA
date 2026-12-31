import { NOTES_REV } from "@/lib/stemNotesPure";
import { NextRequest, NextResponse } from "next/server";
import { listMidi, midiDir, readMidiFile, saveMidi, tracksOf } from "@/lib/serverMidi";
import { cleanFixes } from "@/lib/midiFix";
import { execFile } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jsonError = (message: string, status = 400): NextResponse =>
  NextResponse.json({ error: message }, { status });

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const readBody = async (
  req: NextRequest
): Promise<Record<string, unknown> | null> => {
  try {
    return asRecord(await req.json());
  } catch {
    return null;
  }
};

export async function GET(req: NextRequest): Promise<NextResponse> {
  const song = req.nextUrl.searchParams.get("song");
  const file = req.nextUrl.searchParams.get("file");

  if (song === null && file === null) {
    return NextResponse.json({ dir: midiDir(), list: listMidi() });
  }

  if (song === null || file === null || file.length === 0) {
    return jsonError("Fichier introuvable", 404);
  }

  const bytes = readMidiFile(song, file);
  if (bytes === null) {
    return jsonError("Fichier introuvable", 404);
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "audio/midi",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Content-Length": String(bytes.length),
    },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const params = req.nextUrl.searchParams;

  if (params.get("status") === "1") {
    return handleStatus(req);
  }
  if (params.get("open") === "1") {
    return handleOpen(req);
  }
  return handleSave(req);
}

async function handleStatus(req: NextRequest): Promise<NextResponse> {
  const body = await readBody(req);

  if (!body || !Array.isArray(body.hashes)) {
    return jsonError("Liste de hashes invalide");
  }

  const hashes = body.hashes as unknown[];
  const present = new Set<string>();

  for (const entry of listMidi()) {
    if (entry.hash !== null && entry.rev === NOTES_REV) { // made from an older reading: to do again
      present.add(entry.hash);
    }
  }

  const ready = hashes.filter(
    (h): h is string => typeof h === "string" && present.has(h)
  );

  return NextResponse.json({ ready });
}

async function handleOpen(req: NextRequest): Promise<NextResponse> {
  const body = await readBody(req);
  const song = body && typeof body.song === "string" ? body.song : null;

  const entries = listMidi();
  const matched =
    song !== null && entries.some((entry) => entry.song === song);

  const root = midiDir();
  let target = root;

  if (matched && song !== null) {
    const candidate = path.join(root, song);
    try {
      if (fs.statSync(candidate).isDirectory()) {
        target = candidate;
      }
    } catch {
      // keep root directory
    }
  }

  if (process.platform === "darwin") {
    try {
      execFile("open", [target], () => {});
    } catch {
      // ignore open failures
    }
  }

  return NextResponse.json({ ok: true });
}

async function handleSave(req: NextRequest): Promise<NextResponse> {
  const body = await readBody(req);
  if (!body) {
    return jsonError("Corps JSON invalide");
  }

  const song = body.song;
  const hash = body.hash;
  const bpm = body.bpm;
  const files = body.files;

  if (typeof song !== "string") {
    return jsonError("Morceau invalide");
  }
  if (typeof hash !== "string" || !/^[0-9a-f]{8,64}$/.test(hash)) {
    return jsonError("Hash invalide");
  }
  if (
    typeof bpm !== "number" ||
    !Number.isFinite(bpm) ||
    bpm < 20 ||
    bpm > 400
  ) {
    return jsonError("BPM invalide");
  }
  if (!Array.isArray(files) || files.length < 1 || files.length > 34) {
    return jsonError("Fichiers invalides");
  }

  const parsed: { file: string; bytes: Uint8Array }[] = [];

  for (const raw of files) {
    const rec = asRecord(raw);
    if (
      !rec ||
      typeof rec.file !== "string" ||
      typeof rec.b64 !== "string"
    ) {
      return jsonError("Fichier invalide");
    }

    if (rec.b64.length > 6_000_000) {
      return jsonError("Fichier base64 trop volumineux");
    }

    const buf = Buffer.from(rec.b64, "base64");

    if (
      buf.length < 4 ||
      buf[0] !== 0x4d ||
      buf[1] !== 0x54 ||
      buf[2] !== 0x68 ||
      buf[3] !== 0x64
    ) {
      return jsonError("Fichier MIDI invalide");
    }

    parsed.push({ file: rec.file, bytes: new Uint8Array(buf) });
  }

  const folder = saveMidi(song, { hash, bpm, shift: typeof body.shift === "number" && Number.isFinite(body.shift) ? body.shift : undefined, rev: typeof body.rev === "number" ? body.rev : undefined, others: Array.isArray(body.others) ? body.others.filter((h): h is string => typeof h === "string").slice(0, 50) : undefined, fixes: body.fixes === undefined ? undefined : cleanFixes(body.fixes), tracks: tracksOf(body.tracks) }, parsed);
  return NextResponse.json({ song: folder });
}
