// Route handler for local-only DJSynth real sound index and FLAC sample delivery.
import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { isLocalRequest } from "@/lib/ramOptimizer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Zone = {
  f: string;
  root: number;
  v: number;
  ls?: number;
  le?: number;
  xf?: number;
};

type SoundEntry = {
  name: string;
  family: string;
  maker: string;
  zones: Zone[];
};

type SoundIndex = Record<string, SoundEntry>;

const SOUNDS_DIR =
  process.env.REAL_SOUNDS_DIR ||
  "/Volumes/AI_STUDIO/audio_samples/djsynth_vrais_sons/pack";
const INDEX_FILE = join(SOUNDS_DIR, "index.json");

const FORBIDDEN_MESSAGE =
  "Les vrais sons se lisent seulement dans l'application DJSynth, sur ton Mac.";
const NOT_FOUND_MESSAGE = "Ce son n'est pas sur le disque.";

let cachedIndex: SoundIndex | null = null;
let cachedMtimeMs: number | null = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIndex(raw: string): SoundIndex | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;

    for (const entry of Object.values(parsed)) {
      if (!isPlainObject(entry)) return null;
    }

    return parsed as SoundIndex;
  } catch {
    return null;
  }
}

async function loadIndex(): Promise<SoundIndex | null> {
  try {
    const info = await stat(INDEX_FILE);

    if (cachedIndex !== null && cachedMtimeMs === info.mtimeMs) {
      return cachedIndex;
    }

    const raw = await readFile(INDEX_FILE, "utf8");
    const parsed = parseIndex(raw);

    if (parsed === null) {
      cachedIndex = null;
      cachedMtimeMs = null;
      return null;
    }

    cachedIndex = parsed;
    cachedMtimeMs = info.mtimeMs;
    return parsed;
  } catch {
    cachedIndex = null;
    cachedMtimeMs = null;
    return null;
  }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (
    !isLocalRequest(
      req.headers.get("host"),
      req.headers.get("origin"),
      req.headers.get("x-djsynth-ram"),
    )
  ) {
    return NextResponse.json(
      { error: FORBIDDEN_MESSAGE },
      { status: 403 },
    );
  }

  const id = req.nextUrl.searchParams.get("id");
  if (id !== null) {
    if (!/^[a-z]+-[a-z]+$/.test(id)) {
      return NextResponse.json(
        { error: NOT_FOUND_MESSAGE },
        { status: 404 },
      );
    }

    const index = await loadIndex();
    if (index === null || !Object.prototype.hasOwnProperty.call(index, id)) {
      return NextResponse.json(
        { error: NOT_FOUND_MESSAGE },
        { status: 404 },
      );
    }

    return NextResponse.json(index[id]);
  }

  const f = req.nextUrl.searchParams.get("f");
  if (f !== null) {
    if (!/^[a-z]+-[a-z]+\/\d{1,3}\.flac$/.test(f)) {
      return NextResponse.json(
        { error: "Ce fichier n'est pas valide." },
        { status: 400 },
      );
    }

    try {
      const bytes = await readFile(join(SOUNDS_DIR, f));
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          "Content-Type": "audio/flac",
          "Cache-Control": "private, max-age=86400",
        },
      });
    } catch {
      return NextResponse.json(
        { error: NOT_FOUND_MESSAGE },
        { status: 404 },
      );
    }
  }

  const index = await loadIndex();
  return NextResponse.json({
    ids: index === null ? [] : Object.keys(index).sort(),
  });
}
