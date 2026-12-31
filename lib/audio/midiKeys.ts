// Pure MIDI-key routing logic. No Web Audio, no React, no DOM.

export type Target = string; // "auto" | "off" | "synth" | "sampler" | "drum" | "sfx" | "deckfx:A" | "deckfx:B" | "vst:<kind>"
export interface Voice { press(note: number, vel: number): void; lift(note: number): void; bend?(x: number): void; mod?(x: number): void; knob?(slot: number, n: number): string | null; stop?(): void }
export interface Zone { lo: number; hi: number; to: Target; oct: number } // notes 0..127, oct -3..3
export type Touch = "soft" | "normal" | "hard" | "fixed";
export type Layout = "one" | "two" | "three";
export const KNOBS = 9; // slots 0..7: the eight front knobs, 8: volume

function num(v: unknown): v is number { return typeof v === "number" && Number.isFinite(v); }
function rec(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null; }
function clampInt(v: number, lo: number, hi: number): number { const n = Math.round(Number.isFinite(v) ? v : lo); return n < lo ? lo : n > hi ? hi : n; }

export function velocityOf(raw: number, t: Touch): number {
  if (t === "fixed") return 0.85;
  const r = raw < 0 ? 0 : raw > 1 ? 1 : raw;
  const c = t === "soft" ? Math.pow(r, 0.6) : t === "hard" ? Math.pow(r, 1.6) : r;
  return 0.05 + c * 0.95;
}

const SPANS: Record<Layout, readonly number[]> = { one: [0, 127], two: [0, 59, 60, 127], three: [0, 47, 48, 71, 72, 127] };
const DEF_TO: readonly Target[] = ["auto", "auto", "sfx"];

export function zonesOf(l: Layout, was: readonly Zone[]): Zone[] {
  const s = SPANS[l], out: Zone[] = [];
  for (let i = 0; i * 2 + 1 < s.length; i++) {
    const old = was[i];
    out.push({ lo: s[i * 2], hi: s[i * 2 + 1], to: old ? old.to : DEF_TO[i] ?? "auto", oct: old ? old.oct : 0 });
  }
  return out;
}

export function moveSplit(z: readonly Zone[], i: number, note: number): Zone[] {
  const a = z[i], b = z[i + 1];
  if (!a || !b) return z.map(x => ({ ...x }));
  const n = clampInt(note, a.lo + 1, b.hi); // one note minimum per side
  return z.map((x, k) => (k === i ? { ...x, hi: n - 1 } : k === i + 1 ? { ...x, lo: n } : { ...x }));
}

interface Playing { voice: Voice; note: number; to: Target }
const PREF = new Map<number, number>([[74, 0], [71, 1], [73, 3], [72, 4], [93, 5], [94, 6], [91, 7], [7, 8]]);
const SKIP = new Set<number>([0, 6, 32, 38, 98, 99, 100, 101, 121]);

export class MidiKeys {
  zones: Zone[];
  pads: Target = "sampler";
  padZone = { lo: 36, hi: 51 }; // default notes of the pads (channel 10)
  touch: Touch = "normal";
  learning: number | null = null;
  on = true;
  readonly down = new Set<number>(); // physically held keys, to light them on screen
  last: { note: number; vel: number; to: Target } | null = null;
  lastKnob: { cc: number; slot: number; name: string; n: number } | null = null;
  pedal = false;
  version = 0;
  private live = new Map<number, Playing>(); // channel*128+note -> what really sounds
  private sus = new Map<number, Playing>(); // released while the pedal is down
  private ccTo = new Map<number, number>();
  private slotTo: (number | null)[] = new Array<number | null>(KNOBS).fill(null);
  private subs = new Set<() => void>();
  constructor(private reach: (t: Target) => Voice | null) { this.zones = zonesOf("one", []); }
  subscribe(fn: () => void): () => void { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  touched(): void { this.version++; this.subs.forEach(f => f()); }
  receive(data: ArrayLike<number>): boolean {
    if (!this.on || data.length < 2) return false;
    const st = data[0] & 0xf0, ch = data[0] & 0x0f, d1 = data[1] & 0x7f, pad = ch === 9;
    const d2 = data.length > 2 ? data[2] & 0x7f : 0;
    if (st === 0x90) { if (d2 > 0) this.press(ch, d1, d2, pad); else this.lift(ch, d1, pad); return true; }
    if (st === 0x80) { this.lift(ch, d1, pad); return true; }
    if (st === 0xb0) return this.cc(d1, d2);
    if (st === 0xe0) { if (data.length < 3) return false; this.send(v => v.bend?.((((d2 << 7) | d1) - 8192) / 8192)); return true; }
    if (st === 0xd0) { this.send(v => v.mod?.(d1 / 127)); return true; }
    return false;
  }
  private send(fn: (v: Voice) => void): void { // once per distinct target
    const seen = new Set<Target>();
    for (const z of this.zones) {
      if (seen.has(z.to)) continue;
      seen.add(z.to);
      const v = this.reach(z.to);
      if (v) fn(v);
    }
  }
  private press(ch: number, note: number, raw: number, pad: boolean): void {
    const vel = velocityOf(raw / 127, this.touch), key = ch * 128 + note;
    this.down.add(note);
    const old = this.live.get(key);
    if (old) { this.live.delete(key); old.voice.lift(old.note); }
    const wait = this.sus.get(key);
    if (wait) { this.sus.delete(key); wait.voice.lift(wait.note); }
    const z = pad ? null : this.zones.find(x => note >= x.lo && note <= x.hi);
    const to = pad ? this.pads : z ? z.to : null;
    const played = pad ? note : z ? note + 12 * z.oct : -1;
    if (to !== null && played >= 0 && played <= 127) {
      const voice = this.reach(to);
      if (voice) {
        voice.press(played, vel);
        this.live.set(key, { voice, note: played, to });
        this.last = { note: played, vel, to };
      }
    }
    this.touched();
  }
  private lift(ch: number, note: number, pad: boolean): void {
    const key = ch * 128 + note;
    this.down.delete(note);
    const p = this.live.get(key);
    if (p) {
      this.live.delete(key);
      if (this.pedal && !pad) this.sus.set(key, p); else p.voice.lift(p.note);
    }
    this.touched();
  }
  private cc(cc: number, val: number): boolean {
    if (cc === 64) {
      const on = val >= 64;
      if (on !== this.pedal) {
        this.pedal = on;
        if (!on) { this.sus.forEach(p => p.voice.lift(p.note)); this.sus.clear(); }
        this.touched();
      }
      return true;
    }
    if (cc === 120 || cc === 123) { this.panic(); return true; }
    if (cc === 1) { this.send(v => v.mod?.(val / 127)); return true; }
    if (SKIP.has(cc)) return true;
    let slot: number | undefined;
    if (this.learning !== null) { // bind this CC to the learned slot
      const s = this.learning;
      this.learning = null;
      if (s >= 0 && s < KNOBS) {
        const prevCc = this.slotTo[s];
        if (prevCc !== null && prevCc !== cc) this.ccTo.delete(prevCc);
        const prevSlot = this.ccTo.get(cc);
        if (prevSlot !== undefined && prevSlot !== s) this.slotTo[prevSlot] = null;
        this.ccTo.set(cc, s); this.slotTo[s] = cc; slot = s;
      }
    }
    if (slot === undefined) {
      slot = this.ccTo.get(cc);
      if (slot === undefined) { // automatic mapping
        const pref = PREF.get(cc);
        if (pref !== undefined && this.slotTo[pref] === null) slot = pref;
        else for (let s = 0; s < 8; s++) if (this.slotTo[s] === null) { slot = s; break; }
        if (slot === undefined) return false;
        this.ccTo.set(cc, slot); this.slotTo[slot] = cc;
      }
    }
    const n = val / 127, v = this.zones.map((z) => this.reach(z.to)).find((x) => x?.knob);
    const name = v?.knob?.(slot, n) ?? null;
    if (name !== null) this.lastKnob = { cc, slot, name, n };
    this.touched();
    return true;
  }
  panic(): void {
    const voices = new Set<Voice>();
    this.live.forEach(p => { voices.add(p.voice); p.voice.lift(p.note); });
    this.sus.forEach(p => { voices.add(p.voice); p.voice.lift(p.note); });
    this.live.clear(); this.sus.clear(); this.down.clear();
    this.pedal = false;
    voices.forEach(v => v.stop?.());
    this.touched();
  }
  setLayout(l: Layout): void { this.zones = zonesOf(l, this.zones); this.touched(); }
  setSplit(i: number, note: number): void { this.zones = moveSplit(this.zones, i, note); this.touched(); }
  setPads(t: Target): void { this.pads = t; this.touched(); }
  setTouch(t: Touch): void { this.touch = t; this.touched(); }
  learn(slot: number | null): void { this.learning = slot; this.touched(); }
  knobCc(slot: number): number | null { return this.slotTo[slot] ?? null; }
  forgetKnobs(): void { this.ccTo.clear(); this.slotTo = new Array<number | null>(KNOBS).fill(null); this.learning = null; this.touched(); }
  setZone(i: number, patch: Partial<Zone>): void {
    const z = this.zones[i];
    if (!z) return;
    const lo = patch.lo === undefined ? z.lo : clampInt(patch.lo, 0, 127);
    const hi = patch.hi === undefined ? z.hi : clampInt(patch.hi, 0, 127);
    const oct = patch.oct === undefined ? z.oct : clampInt(patch.oct, -3, 3);
    this.zones[i] = { lo: Math.min(lo, hi), hi: Math.max(lo, hi), to: patch.to === undefined ? z.to : patch.to, oct };
    this.touched();
  }
  snapshot(): Record<string, unknown> {
    return {
      zones: this.zones.map(z => ({ lo: z.lo, hi: z.hi, to: z.to, oct: z.oct })),
      pads: this.pads, padZone: { lo: this.padZone.lo, hi: this.padZone.hi },
      touch: this.touch, knobs: this.slotTo.slice(),
    };
  }
  restore(o: Record<string, unknown> | undefined): void {
    if (!rec(o)) return;
    const rz = o["zones"];
    if (Array.isArray(rz)) {
      const list: unknown[] = rz, parsed: Zone[] = [];
      for (const it of list) { const z = parseZone(it); if (!z) { parsed.length = 0; break; } parsed.push(z); }
      if (parsed.length > 0) this.zones = parsed;
    }
    const pads = o["pads"];
    if (typeof pads === "string" && pads !== "") this.pads = pads;
    const pz = o["padZone"];
    if (rec(pz)) {
      const a = pz["lo"], b = pz["hi"];
      if (num(a) && num(b)) { const lo = clampInt(a, 0, 127), hi = clampInt(b, 0, 127); if (lo <= hi) this.padZone = { lo, hi }; }
    }
    const t = o["touch"];
    if (t === "soft" || t === "normal" || t === "hard" || t === "fixed") this.touch = t;
    const rk = o["knobs"];
    if (Array.isArray(rk)) {
      const list: unknown[] = rk;
      this.ccTo.clear();
      this.slotTo = new Array<number | null>(KNOBS).fill(null);
      for (let s = 0; s < KNOBS && s < list.length; s++) {
        const cc = list[s];
        if (num(cc) && cc >= 0 && cc <= 127 && !this.ccTo.has(cc)) { this.ccTo.set(cc, s); this.slotTo[s] = cc; }
      }
    }
    this.touched();
  }
}

function parseZone(v: unknown): Zone | null {
  if (!rec(v)) return null;
  const lo = v["lo"], hi = v["hi"], to = v["to"], oct = v["oct"];
  if (!num(lo) || !num(hi) || typeof to !== "string" || to === "" || !num(oct)) return null;
  const a = Math.round(lo), b = Math.round(hi), c = Math.round(oct);
  if (a < 0 || b > 127 || a > b || c < -3 || c > 3) return null;
  return { lo: a, hi: b, to, oct: c };
}

export function selfTest(): void {
  const log: string[] = [];
  const voices = new Map<Target, Voice>();
  const make = (t: Target): Voice => {
    const v = voices.get(t);
    if (v) return v;
    const nv: Voice = {
      press(note: number): void { log.push(`press:${t}:${note}`); },
      lift(note: number): void { log.push(`lift:${t}:${note}`); },
      bend(x: number): void { log.push(`bend:${t}:${x}`); },
      knob(slot: number): string | null { log.push(`knob:${t}:${slot}`); return `k${slot}`; },
      stop(): void { log.push(`stop:${t}`); },
    };
    voices.set(t, nv);
    return nv;
  };
  const fail = (m: string): never => { throw new Error("MidiKeys.selfTest: " + m + " | log=" + log.join(",")); };
  const has = (s: string, m: string): void => { if (!log.includes(s)) fail(m + " (manque " + s + ")"); };
  const no = (s: string, m: string): void => { if (log.includes(s)) fail(m + " (interdit " + s + ")"); };
  const eq = (a: unknown, b: unknown, m: string): void => { if (a !== b) fail(m + " (attendu " + String(b) + ", obtenu " + String(a) + ")"); };
  const mk = new MidiKeys(make);
  const reset = (): void => { mk.panic(); log.length = 0; };

  reset(); mk.setLayout("two"); mk.setZone(0, { to: "synth", oct: 0 }); mk.setZone(1, { to: "sampler", oct: 0 });
  mk.receive([0x90, 59, 100]); mk.receive([0x90, 60, 100]);
  has("press:synth:59", "zone 0 note 59"); has("press:sampler:60", "zone 1 note 60");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 1 });
  mk.receive([0x90, 60, 100]); mk.setZone(0, { to: "sampler", oct: 2 }); mk.receive([0x80, 60, 0]);
  has("press:synth:72", "octave +1"); has("lift:synth:72", "relache voix et note d'origine"); no("lift:sampler:84", "pas de recalcul");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 0 });
  mk.receive([0x90, 60, 100]); mk.receive([0xb0, 64, 127]); mk.receive([0x80, 60, 0]);
  no("lift:synth:60", "pedale retient"); mk.receive([0xb0, 64, 0]); has("lift:synth:60", "pedale relache");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 0 });
  mk.receive([0xe0, 0, 64]); has("bend:synth:0", "bend centre 0");
  mk.receive([0xe0, 0, 0]); has("bend:synth:-1", "bend min -1");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 0 });
  mk.receive([0xb0, 74, 64]); has("knob:synth:0", "CC74 slot 0");
  mk.receive([0xb0, 20, 64]); has("knob:synth:1", "CC20 premier libre 1");
  mk.learn(5); mk.receive([0xb0, 20, 64]); has("knob:synth:5", "learn 5 -> slot 5");
  mk.receive([0xb0, 21, 64]); has("knob:synth:1", "slot 1 libere");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 0 });
  mk.receive([0x99, 40, 100]); has("press:sampler:40", "canal 10 pads");

  reset(); mk.setLayout("one"); mk.setZone(0, { to: "synth", oct: 0 });
  mk.receive([0x90, 60, 100]); mk.panic();
  has("lift:synth:60", "panic relache"); has("stop:synth", "panic stop");

  reset(); mk.setLayout("two"); mk.setZone(0, { to: "synth", oct: 0 }); mk.setZone(1, { to: "sampler", oct: 0 });
  mk.restore({ zones: "x", pads: 4, touch: "y", knobs: [999] });
  mk.receive([0x90, 59, 100]); mk.receive([0x90, 60, 100]); mk.receive([0x99, 40, 100]);
  has("press:synth:59", "restore garde zone0"); has("press:sampler:60", "restore garde zone1"); has("press:sampler:40", "restore garde pads");

  const z = zonesOf("two", []);
  const a = moveSplit(z, 0, 0); eq(a[0]?.hi, 0, "split gauche min"); eq(a[1]?.lo, 1, "split gauche 1 note");
  const b = moveSplit(z, 0, 127); eq(b[0]?.hi, 126, "split droit max"); eq(b[1]?.lo, 127, "split droit 1 note");
}
