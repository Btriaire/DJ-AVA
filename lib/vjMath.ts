// The VJ screen, the parts without a picture: when to change it, and which one comes next
// a drop: the bass comes back at once after at least a second and a half without it
export class DropSpotter {
  private usual = 0;
  private quiet = 0;
  private last = -1;
  feed(bass: number, now: number): boolean {
    const dt = this.last < 0 ? 0 : Math.min(0.2, now - this.last);
    this.last = now;
    if (bass > this.usual) this.usual += (bass - this.usual) * Math.min(1, dt * 2); else this.usual *= Math.exp(-dt / 25);
    if (this.usual < 0.05) return false;
    if (bass < this.usual * 0.55) { this.quiet += dt; return false; }
    const drop = this.quiet > 1.5 && bass > this.usual * 0.8;
    if (bass > this.usual * 0.8) this.quiet = 0;
    return drop;
  }
}
// not twice the same among the last ones, never one that was put aside
export function nextOf(all: string[], past: string[], never: string[], only: string[] | null, rnd = Math.random): string | null {
  const may = (only?.length ? only : all).filter((k) => all.includes(k) && !never.includes(k)), fresh = may.filter((k) => !past.slice(-Math.min(20, Math.floor(may.length / 2))).includes(k));
  const from = fresh.length ? fresh : may;
  return from.length ? from[Math.floor(rnd() * from.length)] : null;
}
export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`vjMath: ${what}`); };
  const s = new DropSpotter(), hits: number[] = [];
  for (let t = 0; t < 30; t += 1 / 30) { const kick = (t * 2) % 1 < 0.3 ? 0.8 : 0.5; if (s.feed(t > 10 && t < 14 ? 0.1 : kick, t)) hits.push(t); }
  must(hits.length === 1 && Math.abs(hits[0] - 14) < 0.1, `one drop, when the bass is back (${hits})`);
  const silent = new DropSpotter(); let any = false; for (let t = 0; t < 5; t += 0.03) any ||= silent.feed(0, t); must(!any, "silence");
  const all = ["a", "b", "c", "d"];
  must(nextOf(all, ["d", "a"], ["c"], null, () => 0) === "b" && nextOf(all, ["a"], [], ["a"]) === "a" && nextOf(all, [], all, null) === null && nextOf(all, [], [], ["z"]) === null, "next picture");
}
