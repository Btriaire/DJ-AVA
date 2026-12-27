import { NextRequest, NextResponse } from "next/server";
import { exploreSpotdl } from "@/lib/spotdl";
import { validAsk } from "@/lib/explore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 100;

// GET ?op=suggest|find|artist|map|album|playlist|radio|spotify&q=…
export async function GET(req: NextRequest) {
  const ask = validAsk(req.nextUrl.searchParams.get("op"), req.nextUrl.searchParams.get("q"));
  if (!ask) return NextResponse.json({ error: "Demande incomprise" }, { status: 400 });
  try {
    return NextResponse.json(await exploreSpotdl(ask.op, ask.q));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
