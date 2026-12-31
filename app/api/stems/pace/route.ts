import { NextRequest, NextResponse } from "next/server";
import { paceFor, writePace } from "@/lib/stemsPace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST ?playing=1&level=ok|warn|critical : said by the page while a deck plays
export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams, level = q.get("level");
  const pace = paceFor(q.get("playing") === "1", level === "warn" || level === "critical" ? level : "ok");
  writePace(pace);
  return NextResponse.json({ pace });
}
