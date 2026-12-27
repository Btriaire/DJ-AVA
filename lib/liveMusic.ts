// Music that never stops, steered while it plays (Magenta RealTime 2, on this Mac): what can be asked, and the player of the stream.
import { ring, surfaceLevels, type Stereo } from "@/lib/studioSong";

const HEADERS = { "x-djsynth-ram": "1", "Content-Type": "application/json" }; // the header only this app can send (isLocalRequest)
export const LIVE_RATE = 48000, MAX_STYLES = 4, KEEP = 180; // seconds that can still be kept
export interface LiveStyle { words?: string; song?: string; weight: number }
export interface LiveOrder { styles: LiveStyle[]; drums: boolean; notes: number[]; wild: number }

const isSong = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
export function cleanOrder(v: unknown): LiveOrder | null {
  const o = (v ?? {}) as Partial<LiveOrder>, num = (x: unknown, a: number, b: number, or: number) => (Number.isFinite(x) ? Math.max(a, Math.min(b, x as number)) : or);
  const styles = (Array.isArray(o.styles) ? o.styles : []).slice(0, MAX_STYLES).flatMap((s): LiveStyle[] => {
    const words = typeof s?.words === "string" ? s.words.replace(/\s+/g, " ").trim().slice(0, 200) : "", weight = num(s?.weight, 0, 1, 1);
    return isSong(s?.song) ? [{ song: s.song, weight }] : words ? [{ words, weight }] : [];
  });
  if (!styles.length) return null;
  return { styles, drums: o.drums !== false, notes: (Array.isArray(o.notes) ? o.notes : []).filter((n) => Number.isInteger(n) && n >= 0 && n < 128).slice(0, 8), wild: num(o.wild, 0.5, 2, 1.3) };
}

// the six useful chords of a key ("A minor"), the root an octave lower for the bass
const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"], SAME: Record<string, string> = { Db: "C#", "D#": "Eb", Gb: "F#", Ab: "G#", "A#": "Bb" };
export function chordsOf(key: string): { name: string; notes: number[] }[] {
  const [n, mode] = key.split(" "), root = Math.max(0, NAMES.indexOf(SAME[n] ?? n)), minor = mode === "minor";
  const steps = minor ? [[0, 1], [3, 0], [5, 1], [7, 1], [8, 0], [10, 0]] : [[0, 0], [2, 1], [4, 1], [5, 0], [7, 0], [9, 1]];
  return steps.map(([up, m]) => { const r = 48 + ((root + up) % 12); return { name: NAMES[r % 12] + (m ? "m" : ""), notes: [r - 12, r, r + (m ? 3 : 4), r + 7] }; });
}

// 48 kHz to the rate of the sound card, without a seam between two pieces (cubic)
export function resampler(from: number, to: number): (x: Float32Array) => Float32Array {
  if (from === to) return (x) => x;
  const step = from / to;
  let tail: Float32Array = new Float32Array(3), at = 1; // the three last samples; the place in tail + x
  return (x) => {
    const a = new Float32Array(tail.length + x.length), out: number[] = [];
    a.set(tail); a.set(x, tail.length);
    for (; at + 2 < a.length; at += step) { const i = Math.floor(at), f = at - i, p = a[i - 1], q = a[i], r = a[i + 1], s = a[i + 2]; out.push(q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)))); }
    const drop = Math.max(0, Math.min(a.length - 3, Math.floor(at) - 1));
    tail = a.slice(drop); at -= drop;
    return Float32Array.from(out);
  };
}

interface Look { on: boolean; heard: boolean; seconds: number; late: boolean; msg: string }
const OFF: Look = { on: false, heard: false, seconds: 0, late: false, msg: "" };
export class LiveMusic {
  styles: { name: string; words?: string; song?: string }[] = [{ name: "Techno", words: "techno" }, { name: "Dub techno", words: "dub techno, deep chords" }];
  point = { x: 50, y: 50 }; drums = true; chord = ""; notes: number[] = []; wild = 1.3; level = 0.9;
  look: Look = OFF;
  private subs = new Set<() => void>();
  private stopIt: AbortController | null = null;
  private gain: GainNode | null = null;
  private kept: Stereo[] = [];
  private sent = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(private ctx: AudioContext, private out: AudioNode) {}

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getLook = () => this.look;
  private show(p: Partial<Look>) { this.look = { ...this.look, ...p }; this.subs.forEach((f) => f()); }

  private order(): string {
    const w = surfaceLevels(this.point, ring(this.styles.length));
    return JSON.stringify({ styles: this.styles.map((s, i) => ({ words: s.words, song: s.song, weight: this.styles.length > 1 ? +w[i].toFixed(3) : 1 })), drums: this.drums, notes: this.notes, wild: this.wild });
  }
  set(p: Partial<Pick<LiveMusic, "styles" | "point" | "drums" | "chord" | "notes" | "wild" | "level">>): void {
    Object.assign(this, p);
    this.gain?.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.02);
    this.show({});
    if (this.look.on && !this.timer) this.timer = setTimeout(() => { this.timer = null; void this.tell(); }, 100); // a finger moves faster than the music can follow
  }
  private async tell(): Promise<void> {
    const body = this.order();
    if (!this.look.on || body === this.sent) return;
    this.sent = body;
    try { const r = await fetch("/api/live", { method: "PUT", headers: HEADERS, body }); if (!r.ok) this.sent = ""; } catch { this.sent = ""; }
  }

  async start(): Promise<void> {
    this.stop();
    const ac = (this.stopIt = new AbortController()), ctx = this.ctx, gain = (this.gain = ctx.createGain()), body = (this.sent = this.order());
    this.kept = []; gain.gain.value = this.level; gain.connect(this.out);
    this.show({ ...OFF, on: true });
    void ctx.resume();
    let msg = "La musique s'est arrêtée.";
    try {
      const r = await fetch("/api/live", { method: "POST", headers: HEADERS, body, signal: ac.signal });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? "Le moteur ne démarre pas.");
      void this.tell(); // what was changed while it was starting
      const reader = r.body.getReader(), sides = [resampler(LIVE_RATE, ctx.sampleRate), resampler(LIVE_RATE, ctx.sampleRate)];
      let rest = new Uint8Array(0), next = 0, last = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done || ac.signal.aborted) break;
        const all = new Uint8Array(rest.length + value.length);
        all.set(rest); all.set(value, rest.length);
        const n = Math.floor(all.length / 4);
        if (n < LIVE_RATE / 10) { rest = all; continue; } // a tenth of a second at a time
        rest = all.slice(n * 4);
        const pcm = new DataView(all.buffer), part = sides.map((s, c) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = pcm.getInt16(i * 4 + c * 2, true) / 32768; return s(x); }) as Stereo;
        const buf = ctx.createBuffer(2, part[0].length, ctx.sampleRate), src = ctx.createBufferSource(), now = ctx.currentTime;
        part.forEach((x, c) => buf.copyToChannel(x as Float32Array<ArrayBuffer>, c));
        if (next < now + 0.01) { if (next) last = now; next = now + 0.25; }
        src.buffer = buf; src.connect(gain); src.start(next); src.onended = () => src.disconnect();
        next += buf.duration;
        this.kept.push(part);
        while (this.kept.length > 1 && this.length() - this.kept[0][0].length > KEEP * ctx.sampleRate) this.kept.shift();
        this.show({ heard: true, seconds: Math.floor(this.length() / ctx.sampleRate), late: last > 0 && now - last < 8 });
      }
    } catch (e) { if (!ac.signal.aborted) msg = e instanceof Error ? e.message : msg; }
    if (!ac.signal.aborted) { gain.disconnect(); this.stopIt = null; this.gain = null; this.show({ on: false, msg }); }
  }
  private length = () => this.kept.reduce((n, p) => n + p[0].length, 0);

  stop(): void {
    this.stopIt?.abort(); this.stopIt = null;
    const g = this.gain;
    if (g) { g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06); setTimeout(() => g.disconnect(), 500); }
    this.gain = null;
    if (this.look.on) this.show({ on: false, late: false, msg: "" });
  }

  // what was played, the last three minutes at most
  take(): AudioBuffer | null {
    const n = this.length();
    if (n < this.ctx.sampleRate) return null;
    const buf = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
    let at = 0;
    for (const p of this.kept) { p.forEach((x, c) => buf.copyToChannel(x as Float32Array<ArrayBuffer>, c, at)); at += p[0].length; }
    return buf;
  }
}

export function selfTest(): void {
  const is = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`liveMusic ${what}: ${JSON.stringify(a)}`); };
  is(chordsOf("A minor").map((c) => c.name), ["Am", "C", "Dm", "Em", "F", "G"], "chords");
  is([chordsOf("A minor")[0].notes, chordsOf("Db major")[0].name, chordsOf("C major")[5].name], [[45, 57, 60, 64], "C#", "Am"], "notes");
  is([cleanOrder({ styles: [] }), cleanOrder(null), cleanOrder({ styles: [{ song: "../../etc" }] })], [null, null, null], "refused");
  is(cleanOrder({ styles: [{ words: " a \n b ", weight: 7 }, { song: "0".repeat(32) }], notes: [60, 300, 1.5], wild: "x" }), { styles: [{ words: "a b", weight: 1 }, { song: "0".repeat(32), weight: 1 }], drums: true, notes: [60], wild: 1.3 }, "cleaned");
  const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 20)), whole = resampler(48000, 44100)(sine), r = resampler(48000, 44100), cut = [0, 7, 9, 1000, 1001, 4800].flatMap((b, i, l) => (i ? [...r(sine.slice(l[i - 1], b))] : []));
  is([cut.length === whole.length, cut.every((v, i) => Math.abs(v - whole[i]) < 1e-5), Math.abs(whole.length - 4410) < 4], [true, true, true], "no seam");
  is([...whole].slice(10).every((v, i) => Math.abs(v - Math.sin(((i + 10) * 48000 / 44100 - 2) / 20)) < 1e-3), true, "right pitch");
}
