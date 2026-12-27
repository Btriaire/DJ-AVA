import { networkInterfaces } from "node:os";
import { hub, type Role } from "@/lib/remoteHub";

export const dynamic = "force-dynamic";
const roleOf = (x: unknown): Role | null => (x === "app" || x === "phone" ? x : null);

// without a room: the addresses of this machine on the local network. With one: the messages for this side, as they come
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, room = q.get("room"), role = roleOf(q.get("role"));
  if (!room) {
    const ips = Object.entries(networkInterfaces()).filter(([n]) => /^(en|eth|wl)/.test(n)).flatMap(([, a]) => a ?? []).filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")).map((a) => a.address);
    return Response.json({ ips });
  }
  if (!role) return new Response(null, { status: 400 });
  const enc = new TextEncoder();
  let leave: (() => void) | null = null, beat: ReturnType<typeof setInterval> | undefined;
  const end = () => { clearInterval(beat); leave?.(); leave = null; };
  const early: string[] = [];
  let ctl: ReadableStreamDefaultController<Uint8Array> | null = null;
  leave = hub().join(room, role, (t) => { if (ctl) ctl.enqueue(enc.encode(`data: ${t}\n\n`)); else early.push(t); });
  if (!leave) return new Response(null, { status: 404 });
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      ctl = c;
      for (const t of early) c.enqueue(enc.encode(`data: ${t}\n\n`));
      beat = setInterval(() => { try { c.enqueue(enc.encode(": \n\n")); } catch { end(); } }, 10_000);
    },
    cancel: end,
  });
  req.signal.addEventListener("abort", end, { once: true });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 4000) return new Response(null, { status: 413 });
  let o: { room?: unknown; role?: unknown; m?: unknown };
  try { o = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const role = roleOf(o?.role);
  if (!role || typeof o.room !== "string" || o.m === undefined) return new Response(null, { status: 400 });
  return new Response(null, { status: hub().tell(o.room, role, JSON.stringify({ m: o.m })) ? 204 : 404 });
}
