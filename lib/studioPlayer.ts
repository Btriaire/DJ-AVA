// Plays the tracks of ACE Music Studio together, at the sample; the cycle comes back without a gap.
export interface Part { id: string; buf: AudioBuffer; start: number; level: number }

export class StudioPlayer {
  private parts: Part[] = [];
  private gains = new Map<string, GainNode>();
  private live: { src: AudioBufferSourceNode; end: number; id: string }[] = [];
  private from = 0; // place in the song, in seconds, at the time t0 of the context
  private t0 = 0;
  private next = 0; // context time of the next pass of the cycle
  private cycle: { a: number; b: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  playing = false;

  constructor(private ctx: AudioContext, private out: AudioNode) {}

  private put(at: number, when: number, until: number, only?: string): void {
    for (const p of this.parts) {
      if (only && p.id !== only) continue;
      const a = Math.max(at, p.start), b = Math.min(until, p.start + p.buf.duration);
      if (b <= a) continue;
      let g = this.gains.get(p.id);
      if (!g) { g = this.ctx.createGain(); g.gain.value = p.level; g.connect(this.out); this.gains.set(p.id, g); }
      const src = this.ctx.createBufferSource();
      src.buffer = p.buf;
      src.connect(g);
      src.start(when + a - at, a - p.start, b - a);
      this.live.push({ src, end: when + b - at, id: p.id });
    }
  }

  play(parts: Part[], at: number, cycle: { a: number; b: number } | null): void {
    this.stop();
    void this.ctx.resume();
    this.parts = parts; this.cycle = cycle && at < cycle.b ? cycle : null; this.from = at; this.t0 = this.ctx.currentTime + 0.05; this.playing = true;
    this.put(at, this.t0, this.cycle ? this.cycle.b : Infinity);
    if (!this.cycle) return;
    this.next = this.t0 + this.cycle.b - at;
    this.timer = setInterval(() => {
      const c = this.cycle!, now = this.ctx.currentTime;
      this.live = this.live.filter((l) => l.end > now);
      if (this.next - now > 0.6) return;
      this.put(c.a, this.next, c.b);
      this.next += c.b - c.a;
    }, 150);
  }

  level(id: string, v: number): void {
    const p = this.parts.find((x) => x.id === id);
    if (p) p.level = v;
    this.gains.get(id)?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
  }

  swap(id: string, buf: AudioBuffer): void { // another sound for one part: the others go on without a gap
    const p = this.parts.find((x) => x.id === id), c = this.cycle;
    if (!p) return;
    p.buf = buf;
    if (!this.playing) return;
    const now = this.ctx.currentTime, when = Math.max(this.t0, now + 0.02);
    let at = this.position(now) + when - Math.max(this.t0, now);
    if (c && at >= c.b) at -= c.b - c.a;
    for (const { src } of this.live.filter((l) => l.id === id)) { try { src.stop(when); } catch { /* not started */ } }
    this.live = this.live.filter((l) => l.id !== id);
    this.put(at, when, c ? c.b : Infinity, id);
    if (c) for (let t = when + c.b - at; t < this.next - 0.001; t += c.b - c.a) this.put(c.a, t, c.b, id); // the passes already prepared
  }

  position(now = this.ctx.currentTime): number { // the clock moves between two readings: whoever compares gives the one it read
    if (!this.playing) return this.from;
    const t = this.from + Math.max(0, now - this.t0), c = this.cycle;
    return c && t >= c.b ? c.a + ((t - c.b) % (c.b - c.a)) : t;
  }

  stop(): void {
    this.from = this.position();
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const { src } of this.live) { try { src.stop(); } catch { /* not started */ } src.disconnect(); }
    this.gains.forEach((g) => g.disconnect());
    this.gains.clear(); this.live = [];
  }
}

export function selfTest(): void { // a sound changed in the middle: every moment of each part is played once, at the right place, by the new sound as soon as it can
  interface Src { buffer: { duration: number }; when: number; at: number; end: number }
  let all: Src[] = [];
  const ctx = { currentTime: 0, resume: async () => {}, createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }), createBufferSource: () => { const s = { buffer: { duration: 0 }, when: 0, at: 0, end: 0, connect() {}, start(when: number, at: number, len: number) { Object.assign(s, { when, at, end: when + len }); }, stop(t: number) { s.end = Math.min(s.end, t); } }; all.push(s); return s; } };
  const buf = (duration: number) => ({ duration }) as AudioBuffer;
  for (const [from, now, cycle] of [[2, 3.2, null], [9, 1.3, { a: 10, b: 14 }], [11, 3.04, { a: 10, b: 14 }]] as const) { // the last one: changed 10 ms before the cycle comes back
    ctx.currentTime = 0; all = [];
    const p = new StudioPlayer(ctx as unknown as AudioContext, {} as AudioNode);
    p.play([{ id: "a", buf: buf(60), start: 0, level: 1 }, { id: "b", buf: buf(40), start: 1, level: 1 }], from, cycle);
    if (p["timer"]) clearInterval(p["timer"]);
    ctx.currentTime = now;
    if (cycle) { p["put"](cycle.a, p["next"], cycle.b); p["next"] += 4; } // the next pass is ready
    p.swap("b", buf(50));
    for (let t = now + 0.001; t < Math.min(now + 6, cycle ? p["next"] : 99); t += 0.007) {
      const place = from + t - 0.05, want = cycle && place >= cycle.b ? cycle.a + ((place - cycle.b) % 4) : place;
      for (const [start, ...sounds] of [[0, 60], [1, t < now + 0.02 ? 40 : 50]]) { const on = all.filter((s) => t >= s.when && t < s.end && (start ? s.buffer.duration !== 60 : s.buffer.duration === 60)); if (on.length !== 1 || !sounds.includes(on[0].buffer.duration) || Math.abs(start + on[0].at + t - on[0].when - want) > 1e-6) throw new Error(`studioPlayer at ${t.toFixed(3)}, ${want.toFixed(3)} wanted: ${JSON.stringify(on)}`); }
    }
  }
}
