import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { isCached, isModel, MODEL_STEMS, StemModel, stemPath, StemOpts } from "@/lib/stems";

export const runtime = "nodejs";

// Serve one cached stem. The stems for a track live at
// /api/stems/<hash>/<stem>?model=<model>[&ultra=1][&wav=1][&denoise=1].
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ hash: string; stem: string }> }
) {
  const { hash, stem } = await params;
  const name = stem.replace(/\.(mp3|wav)$/, "");
  const modelParam = req.nextUrl.searchParams.get("model") || "htdemucs";
  const model: StemModel = isModel(modelParam) ? modelParam : "htdemucs";
  const q = req.nextUrl.searchParams;
  const opts: StemOpts = {
    ultra: q.get("ultra") === "1",
    lossless: q.get("wav") === "1",
    denoiseVocals: q.get("denoise") === "1",
  };
  if (!MODEL_STEMS[model].includes(name) || !/^[a-f0-9]{8,32}$/.test(hash)) {
    return new NextResponse("bad request", { status: 400 });
  }
  if (!isCached(hash, model, opts)) return new NextResponse("not separated", { status: 404 });
  try {
    // sent as it is read: whole files held in memory (40 MB each, copied twice) made the server keep 500 MB
    const file = stemPath(hash, model, name, opts), { size } = await stat(file), type = opts.lossless ? "audio/wav" : "audio/mpeg";
    const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") ?? ""); // a few seconds of it, for a sound of the synthesizers, or the rest of it, for a player that jumps
    if (part) {
      const start = +part[1], end = Math.min(part[2] ? +part[2] : size - 1, size - 1);
      if (start > end) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      return new NextResponse(Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream<Uint8Array>, { status: 206, headers: { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}`, "Cache-Control": "no-store" } });
    }
    return new NextResponse(Readable.toWeb(createReadStream(file)) as unknown as ReadableStream<Uint8Array>, {
      headers: {
        "Content-Type": type,
        "Accept-Ranges": "bytes",
        "Content-Length": String(size),
        // on the Mac the file is already on this disk: no second copy in the window's cache
        "Cache-Control": process.env.STEMS_CACHE_DIR ? "public, max-age=31536000, immutable" : "no-store",
      },
    });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  }
}
