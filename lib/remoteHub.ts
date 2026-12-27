// The relay between the app and the phone: a room is named by a secret drawn by the app and shown in its QR code. Nothing is stored.
export type Role = "app" | "phone";
type Send = (text: string) => void;
interface Room { app: Set<Send>; phone: Set<Send> }
const MAX_ROOMS = 12, MAX_PHONES = 6;
export const ROOM = /^[A-Za-z0-9_-]{20,40}$/;

export class Hub {
  private rooms = new Map<string, Room>();
  // a phone enters only a room the app holds open; gives back how to leave, or null
  join(name: string, role: Role, send: Send): (() => void) | null {
    if (!ROOM.test(name)) return null;
    let r = this.rooms.get(name);
    if (!r) { if (role === "phone" || this.rooms.size >= MAX_ROOMS) return null; r = { app: new Set(), phone: new Set() }; this.rooms.set(name, r); }
    if (role === "phone" && (r.phone.size >= MAX_PHONES || !r.app.size)) return null;
    const room = r;
    room[role].add(send);
    this.count(room);
    return () => { room[role].delete(send); if (!room.app.size && !room.phone.size) { if (this.rooms.get(name) === room) this.rooms.delete(name); } else this.count(room); };
  }
  private count(r: Room): void { this.give(r.app, JSON.stringify({ phones: r.phone.size })); this.give(r.phone, JSON.stringify({ app: r.app.size > 0 })); }
  private give(to: Set<Send>, text: string): void { for (const s of [...to]) try { s(text); } catch { to.delete(s); } }
  // false: nobody is there
  tell(name: string, from: Role, text: string): boolean {
    const r = this.rooms.get(name), to = r?.[from === "app" ? "phone" : "app"];
    if (!to?.size) return false;
    this.give(to, text);
    return true;
  }
}
const g = globalThis as { djRemoteHub?: Hub };
export const hub = (): Hub => (g.djRemoteHub ??= new Hub());

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`remoteHub: ${what}`); };
  const h = new Hub(), room = "a".repeat(24), app: string[] = [], phone: string[] = [];
  must(h.join(room, "phone", () => {}) === null && h.join("short", "app", () => {}) === null, "no way in without the app and its code");
  const bye = h.join(room, "app", (t) => app.push(t)), out = h.join(room, "phone", (t) => phone.push(t));
  must(!!bye && !!out && app.at(-1) === '{"phones":1}', "the app knows a phone came");
  must(h.tell(room, "phone", "x") && app.at(-1) === "x" && h.tell(room, "app", "y") && phone.at(-1) === "y", "both ways");
  must(!h.tell("b".repeat(24), "phone", "x"), "another code reaches nobody");
  bye!(); must(phone.at(-1) === '{"app":false}' && !h.tell(room, "phone", "x") && h.join(room, "phone", () => {}) === null, "the app has left");
}
