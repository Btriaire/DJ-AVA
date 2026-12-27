// The step sequencer of the studio: seven channels of sixteen steps, on drums made here, laid on the real beats of the song.
import type { Stereo } from "@/lib/studioSong";

export const CHANNELS = [["kick", "Grosse caisse"], ["clap", "Clap"], ["snare", "Caisse claire"], ["hat", "Charley"], ["open", "Charley ouvert"], ["perc", "Percussion"], ["bass", "Basse 808"]] as const;
export type Channel = (typeof CHANNELS)[number][0];
export type Kit = "909" | "808" | "brut";
export interface Rack { steps: Record<Channel, boolean[]>; vol: Record<Channel, number>; kit: Kit; swing: number }
const line = (s: string) => Array.from({ length: 16 }, (_, i) => s[i] === "x");
const make = (kit: Kit, swing: number, p: Partial<Record<Channel, string>>): Rack => ({ kit, swing, steps: Object.fromEntries(CHANNELS.map(([k]) => [k, line(p[k] ?? "")])) as Rack["steps"], vol: { kick: 1, clap: 0.7, snare: 0.7, hat: 0.5, open: 0.5, perc: 0.5, bass: 0.7 } });
export const PATTERNS: [string, Rack][] = [
  ["Techno", make("909", 0, { kick: "x...x...x...x...", clap: "....x.......x...", hat: "x.xxx.xxx.xxx.xx", open: "..x...x...x...x." })],
  ["House", make("909", 0.2, { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x.", open: "..x...x...x...x.", perc: "...x..x....x..x.", bass: "..x..x..x.x..x.." })],
  ["Dub", make("808", 0.1, { kick: "x...x...x...x...", perc: "...x......x.....", open: "..x...x...x...x.", bass: "x.....x...x....." })],
  ["Électro", make("808", 0, { kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.xxx.", perc: ".......x......x.", bass: "x.....x...x....." })],
  ["Hip-hop", make("808", 0.35, { kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "x......x..x....." })],
  ["Breakbeat", make("brut", 0.15, { kick: "x.x.......xx....", snare: "....x..x.x..x..x", hat: "x.x.x.x.x.x.x.x." })],
  ["Vide", make("909", 0, {})],
];

export function hit(ch: Channel, kit: Kit, rate: number, hz: number): Float32Array {
  const long = kit === "808", raw = kit === "brut", secs = { kick: long ? 0.7 : 0.35, clap: 0.25, snare: 0.22, hat: 0.05, open: 0.3, perc: 0.12, bass: 0.45 }[ch], n = Math.round(secs * rate), o = new Float32Array(n);
  let s = 12345, ph = 0, hp = 0, was = 0;
  const noise = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 2147483648 - 1; }, high = (x: number, k: number) => { hp = k * (hp + x - was); was = x; return hp; };
  for (let i = 0; i < n; i++) {
    const t = i / rate, e = (d: number) => Math.exp(-t / d), osc = (f: number) => { ph += (2 * Math.PI * f) / rate; return Math.sin(ph); };
    let v = 0;
    if (ch === "kick") v = Math.tanh(osc((long ? 45 : 50) + (long ? 90 : 190) * e(0.025)) * e(long ? 0.25 : 0.12) * (raw ? 3 : 1.5)) + (i < rate * 0.004 ? noise() * 0.3 : 0);
    else if (ch === "bass") v = Math.tanh(osc(hz * (1 + 0.5 * e(0.012))) * Math.min(1, t / 0.003, (secs - t) / 0.03) * e(0.4) * 1.6);
    else if (ch === "clap") { const b = t < 0.03 ? Math.exp(-(t % 0.01) / 0.003) : Math.exp(-(t - 0.03) / 0.06); v = high(noise(), 0.88) * b; }
    else if (ch === "snare") v = osc((raw ? 210 : 185) + 60 * e(0.01)) * e(0.06) * 0.6 + high(noise(), 0.8) * e(raw ? 0.05 : 0.08) * 0.7;
    else if (ch === "perc") v = osc((long ? 540 : 800) + (raw ? 200 * e(0.01) : 0)) * e(0.035);
    else v = high(noise(), 0.35) * 1.6 * e(ch === "hat" ? 0.018 : 0.11);
    o[i] = v * Math.min(1, (n - i) / (0.003 * rate));
  }
  return o;
}

export function renderRack(r: Rack, beat: number, bars: number, rate: number, hz: number): Stereo {
  const step = beat / 4, n = Math.round(bars * 4 * beat * rate), out: Stereo = [new Float32Array(n), new Float32Array(n)], pan: Partial<Record<Channel, number>> = { hat: 0.25, open: -0.2, perc: -0.35 };
  for (const [ch] of CHANNELS) {
    if (!r.steps[ch].some(Boolean) || !r.vol[ch]) continue;
    const h = hit(ch, r.kit, rate, hz), p = pan[ch] ?? 0, g = r.vol[ch] * 0.55;
    for (let b = 0; b < bars; b++) for (let k = 0; k < 16; k++) if (r.steps[ch][k]) {
      const at = Math.round((b * 16 + k + (k % 2 ? r.swing * 0.5 : 0)) * step * rate);
      for (let i = 0; i < h.length && at + i < n; i++) { out[0][at + i] += h[i] * g * (1 - p); out[1][at + i] += h[i] * g * (1 + p); }
    }
  }
  for (const c of out) for (let i = 0; i < n; i++) c[i] = Math.tanh(c[i]);
  return out;
}

export function cleanRack(v: unknown): Rack { // what was kept from the last visit
  const r = (v && typeof v === "object" ? v : {}) as Partial<Rack>, d = PATTERNS[0][1];
  return {
    kit: (["909", "808", "brut"] as const).find((k) => k === r.kit) ?? d.kit, swing: typeof r.swing === "number" ? Math.min(0.6, Math.max(0, r.swing)) : 0,
    steps: Object.fromEntries(CHANNELS.map(([k]) => { const l = r.steps?.[k]; return [k, Array.isArray(l) && l.length === 16 ? l.map(Boolean) : d.steps[k]]; })) as Rack["steps"],
    vol: Object.fromEntries(CHANNELS.map(([k]) => { const x = r.vol?.[k]; return [k, typeof x === "number" ? Math.min(1, Math.max(0, x)) : d.vol[k]]; })) as Rack["vol"],
  };
}

export function selfTest(): void {
  const is = (ok: boolean, what: string) => { if (!ok) throw new Error(`studioRack ${what}`); };
  const rate = 8000, only = (p: Partial<Record<Channel, string>>, swing = 0): Rack => ({ ...PATTERNS[6][1], swing, steps: { ...PATTERNS[6][1].steps, ...Object.fromEntries(Object.entries(p).map(([k, s]) => [k, line(s)])) } });
  const first = (c: Float32Array, from: number) => { for (let i = from; i < c.length; i++) if (Math.abs(c[i]) > 0.01) return i; return -1; };
  const s = renderRack(only({ perc: "....x..........." }), 0.5, 2, rate, 55)[0]; is(s.length === 32000 && Math.abs(first(s, 0) - 4000) < 5 && Math.abs(first(s, 6000) - 20000) < 5, "on the step");
  is(first(renderRack(only({ perc: ".x" }, 0.5), 0.5, 1, rate, 55)[0], 0) > 1240, "swing"); is(first(renderRack(PATTERNS[6][1], 0.5, 1, rate, 55)[0], 0) === -1, "empty");
  for (const kit of ["909", "808", "brut"] as Kit[]) for (const [ch] of CHANNELS) { const h = hit(ch, kit, 48000, 55); let top = 0; for (const x of h) top = Math.max(top, Math.abs(x)); is(top > 0.2 && top < 2.5 && Math.abs(h[h.length - 1]) < 0.02, `${kit} ${ch} ${top}`); }
  is(JSON.stringify(cleanRack(JSON.parse(JSON.stringify(PATTERNS[1][1])))) === JSON.stringify(PATTERNS[1][1]) && cleanRack({ steps: 3, kit: "x" }).kit === "909", "clean");
}
