// npx tsx scripts/check-vst.ts [trim | logic] [vst or sound, ...]   (SHARD=1/4: a quarter of the sounds): plays every sound of the 33 synthesizers under Node and measures it: right note, no
// click when it ends, no silence, no overload, light enough. With "trim" it also writes lib/vstTrim.ts, so that one sound is as loud as the next.
import { readFileSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { drawbarWave, needsDrawbars, patchFor, waveTable, wavesOf, type Patch } from "../lib/vstModels";
import { ALL_VSTS, BASE_PARAMS, demoNotes, dmOf, PATTERN_PRESETS, VST_PRESETS, selfTest } from "../lib/vstPresets";
import { loopPlays, selfTest as steps } from "../lib/vstSeq";
import { selfTest as cuts } from "../lib/audio/vstCuts";
import { selfTest as grafts } from "../lib/audio/stemGraft";
import { selfTest as morphs } from "../lib/audio/vstMorph";
import { AS_RECORDED, smp as zones } from "../lib/audio/vstCore";
import { guitarSound } from "../lib/audio/guitarSound";
import { selfTest as controls } from "../lib/vstControls";
import { selfTest as depeche } from "../lib/vstDepeche";
import { selfTest as ideal } from "../lib/vstIdeal";
import { selfTest as finder } from "../lib/vstSounds";
import { DM_KIT, selfTest as drums } from "../lib/drumVoices";
import { DRUM_PATTERNS, selfTest as machine } from "../lib/audio/vstDrumCore";
import { measureLufsGently } from "../lib/audio/loudness";

export const SR = 48000, AIM = -17; // LUFS: a stem of a song
interface Core { bpm: number; own: Record<string, Float32Array>; smp: unknown; set(p: object): void; push(e: object): void; hush(): void; process(l: Float32Array, r: Float32Array, inp: Float32Array[][] | null, frame: number): void }
const box = {} as { VstCore: new (sr: number) => Core; TABS: Record<string, Float32Array> };
new Function("exportsBox", readFileSync("public/vst-worklet.js", "utf8"))(box);

export interface Ev { k: "on" | "off" | "duck" | "set"; at: number; m?: number; v?: number; d?: number; a?: number; l?: number; [k: string]: unknown }
export function play(p: Patch, events: Ev[], sec: number, bpm = 124, smp: unknown = zones(guitarSound(p)).smp): { l: Float32Array; r: Float32Array; ms: number } {
  for (const id of wavesOf(p)) box.TABS[id] ??= waveTable(id);
  const c = new box.VstCore(SR), n = Math.ceil((sec * SR) / 128) * 128, l = new Float32Array(n), r = new Float32Array(n);
  c.bpm = bpm; c.smp = smp; if (needsDrawbars(p)) c.own["organ:draw"] = drawbarWave(p.drawbars); c.set(p);
  for (const e of events) c.push({ ...e, f: Math.round(e.at * SR) });
  const t = performance.now(); for (let i = 0; i < n; i += 128) c.process(l.subarray(i, i + 128), r.subarray(i, i + 128), null, i);
  return { l, r, ms: performance.now() - t };
}
const peak = (b: Float32Array, a = 0, z = b.length) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(b[i])); return m; };
const rms = (b: Float32Array, a = 0, z = b.length) => { let s = 0; for (let i = a; i < z; i++) s += b[i] * b[i]; return Math.sqrt(s / Math.max(1, z - a)); };
const at = (b: Float32Array, f: number, a: number, n: number) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), t = (2 * Math.PI * f * i) / SR; x += b[a + i] * w * Math.cos(t); y += b[a + i] * w * Math.sin(t); } return (4 * Math.hypot(x, y)) / n; };
const db = (x: number) => 20 * Math.log10(x + 1e-9);
const dry = { unison: 1, detune: 0, delay: 0, reverb: 0, chorus: 0, toCut: 0, toPitch: 0, toAmp: 0, toPan: 0, toMorph: 0, drift: 0, tape: 0, xmod: 0, twin: 0, grain: 0 };

// everything but the sounds: the steps, the cuts, the drums, and twenty-six instruments that are not the same one repainted
function logic() {
  selfTest(); controls(); steps(); cuts(); morphs(); grafts(); drums(); machine();
  const byId = new Map(VST_PRESETS.map((s) => [s.id, dmOf(s)])); console.log(depeche(VST_PRESETS, (id) => byId.get(id) ?? 0, PATTERN_PRESETS, Object.fromEntries(DRUM_PATTERNS.map((p) => [p.id, p])), DM_KIT));
  console.log(ideal()); console.log(finder());
  for (const s of VST_PRESETS) for (const v of ["juno", "tb303", "organ"] as const) { const a = JSON.stringify(patchFor(s.vst, s.params)), b = JSON.stringify({ ...patchFor(v, { ...s.params, as: s.vst }), as: undefined }); if (a !== b) throw new Error(`${s.id} changes when ${v} borrows it`); }
  // the filter is heard, on both sides: a closed one takes the high notes of the wave away
  for (const vst of ["tb303", "moog", "juno", "ms20", "arp2600", "prophet"] as const) {
    const high = (cutoff: number) => { const o = play({ ...patchFor(vst, { ...BASE_PARAMS, wave: "saw", waveB: "saw", unison: 1, cutoff, resonance: 1, envDepth: 0, drive: 0, delay: 0, reverb: 0, chorus: 0, lfoDepth: 0, noiseLevel: 0, sustain: 1 }), trim: -6 }, [{ k: "on", at: 0, m: 45, v: 0.8, d: 0.6 }], 0.5); return [o.l, o.r].map((x) => db(at(x, 110 * 24, 9600, 9600)) - db(at(x, 110, 9600, 9600))); };
    const shut = high(250), open = high(9000); if (shut.some((x, i) => x > open[i] - 20)) throw new Error(`${vst}: its filter is not heard (${shut.map(Math.round)} / ${open.map(Math.round)} dB)`);
  }
  const same = { ...BASE_PARAMS, wave: "saw" as const, waveB: "square" as const, cutoff: 1400, resonance: 6, envDepth: 2600, decay: 0.35, sustain: 0.4, unison: 1, chorus: 0, reverb: 0, delay: 0, octave: 0 };
  const seen = ALL_VSTS.map((vst) => { // the same note with the same knobs: thirty bands of the sound of each, at three moments
    const { l } = play(patchFor(vst, same), [{ k: "on", at: 0.01, m: 57, v: 0.9, d: 0.6 }], 0.6), x: number[] = [];
    for (const a of [0.03, 0.16, 0.36]) for (let b = 0; b < 30; b++) x.push(at(l, 110 * 2 ** (b / 4.6), Math.round(a * SR), 4096));
    const e = Math.hypot(...x) || 1; return { vst, x: x.map((v) => v / e) };
  });
  let near = { d: 9, a: "", b: "" }; for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) { const d = Math.hypot(...seen[i].x.map((v, k) => v - seen[j].x[k])); if (d < near.d) near = { d, a: seen[i].vst, b: seen[j].vst }; }
  if (near.d < 0.015) throw new Error(`${near.a} and ${near.b} are the same instrument (${near.d.toFixed(4)})`);
  // a sound of a record: the same on the keys as on the record, on every instrument, and each key plays the nearest of its notes
  const tones = [220, 1500, 6000, 11000], zone = (root: number, k: number) => { const l = Float32Array.from({ length: SR }, (_, i) => tones.reduce((t, f) => t + 0.1 * Math.sin((2 * Math.PI * f * k * i) / SR), 0)); return { l, r: l, rate: SR, root, start: 0, end: SR, ls: 0, le: 0, xf: 0 }; };
  for (const vst of ALL_VSTS) {
    const p = { ...patchFor(vst, { ...BASE_PARAMS, ...AS_RECORDED }), sampleOn: 1 } as Patch, hear = (m: number) => play(p, [{ k: "on", at: 0, m, v: 0.9, d: 0.7 }], 0.7, 124, [zone(57, 1), zone(69, 0.5)]).l;
    const two = [zone(57, 1), { ...zone(57, 1), l: zone(57, 0.5).l }], twice = play(p, [{ k: "on", at: 0, m: 57, v: 0.9, d: 0.2 }, { k: "on", at: 0.5, m: 57, v: 0.9, d: 0.2 }], 0.8, 124, two).l; let apart = 0; for (let i = 0; i < 4000; i++) apart = Math.max(apart, Math.abs(twice[1000 + i] - twice[SR / 2 + 1000 + i])); // a repeated note changes of take
    if (apart < 0.05) throw new Error(`${vst}: the same take twice in a row`);
    const x = hear(57), lev = tones.map((f) => db(at(x, f, 9600, 16384))), gap = Math.max(...lev) - Math.min(...lev); if (gap > 2 || lev[0] < -60) throw new Error(`${vst}: a real sound is coloured (${lev.map((v) => v.toFixed(1))} dB)`);
    const y = hear(70), up = 2 ** (1 / 12); if (db(at(y, 750 * up, 9600, 16384)) < lev[1] - 3 || db(at(y, 6000 * 2 ** (13 / 12), 9600, 16384)) > lev[1] - 20) throw new Error(`${vst}: a key does not play the nearest real note`);
  }
  // a real sound gives way to a synthesizer while notes still ring: never a broken number, which would silence the whole page
  for (const x of VST_PRESETS) {
    const p = patchFor(x.vst, x.params), real = { ...patchFor(x.vst, { ...x.params, ...AS_RECORDED }), sampleOn: 1 } as Patch; for (const id of wavesOf(p)) box.TABS[id] ??= waveTable(id);
    const c = new box.VstCore(SR), l = new Float32Array(128), r = new Float32Array(128); if (needsDrawbars(p)) c.own["organ:draw"] = drawbarWave(p.drawbars); c.smp = [zone(57, 1)]; c.set(real); for (const m of [45, 57, 60]) c.push({ k: "on", m, v: 0.9, d: 0.5, f: 0 });
    for (let f = 0; f < 128 * 90; f += 128) { if (f === 128 * 40) { c.smp = null; c.set(p); } c.process(l, r, null, f); if (!Number.isFinite(l[127] + r[127])) throw new Error(`${x.id}: broken output after a real sound`); }
  }
  // Stop: held notes, echo and room fall silent at once, notes planned ahead never come, and the next key sounds as usual
  for (const vst of ALL_VSTS) {
    const p = patchFor(vst, { ...BASE_PARAMS, delay: 0.8, reverb: 0.9, release: 3, sustain: 1 }), c = new box.VstCore(SR), l = new Float32Array(128), r = new Float32Array(128), top = [0, 0, 0]; for (const id of wavesOf(p)) box.TABS[id] ??= waveTable(id);
    if (needsDrawbars(p)) c.own["organ:draw"] = drawbarWave(p.drawbars); c.smp = zones(guitarSound(p)).smp; c.set(p); for (const m of [45, 57, 60]) c.push({ k: "on", m, v: 0.9, f: 0 }); c.push({ k: "on", m: 64, v: 0.9, d: 0.4, f: SR });
    for (let k = 0, f = 0; f < SR * 2; f += 128, k++) { if (k === 200) c.hush(); if (f === 128 * 520) c.push({ k: "on", m: 57, v: 0.9, d: 0.4, f }); c.process(l, r, null, f); const z = k < 200 ? 0 : k < 208 ? -1 : k < 520 ? 1 : 2; if (z >= 0) for (const x of l) top[z] = Math.max(top[z], Math.abs(x)); }
    if (top[0] < 0.02 || top[1] > top[0] * 0.01 || top[2] < 0.02) throw new Error(`${vst}: Stop leaves ${db(top[1]).toFixed(0)} dB, before ${db(top[0]).toFixed(0)}, after ${db(top[2]).toFixed(0)}`);
  }
  const steps16 = loopPlays(PATTERN_PRESETS.acid.steps, same, { rootMidi: 57, intervals: [0, 2, 3, 5, 7, 8, 10] }, 124, 1); if (Math.abs(steps16.sec - (16 * 60) / 124 / 4) > 1e-6 && Math.abs(steps16.sec - (16 * 60) / 124 / 2) > 1e-6) throw new Error(`a loop of ${steps16.sec} s`);
  console.log(`logic ok, the two closest instruments: ${near.a} and ${near.b} (${near.d.toFixed(3)})`);
}

async function main() {
const args = process.argv.slice(2), trim = args.includes("trim"), only = args.filter((a) => a !== "trim" && a !== "logic"), [part, parts] = (process.env.SHARD ?? "0/1").split("/").map(Number);
if (args.includes("logic")) { logic(); return; }
const list = VST_PRESETS.filter((s, i) => i % parts === part && (!only.length || only.includes(s.vst) || only.includes(s.id)));
const fails: string[] = [], trims: Record<string, number> = {}; let worst = 0, worstName = "", total = 0, secs = 0;
for (const s of list) {
  const p = patchFor(s.vst, s.params, s.id), notes = demoNotes(s), short = p.attack < 0.1 && (p.src === "string" || (p.src === "metal" && p.decay < 1) || (p.sustain < 0.3 && p.decay < 0.6)), hold = p.attack > 0.5 ? 3 : 2, sec = hold + 1.4;
  // a phrase with the room: how loud it is, and what it costs. What is short is played as quavers, the rest is held.
  const phrase = play({ ...p, trim: trim ? -14 : p.trim }, notes.flatMap((m) => (short ? [0, 1, 2, 3, 4, 5, 6, 7] : [0]).map((i) => ({ k: "on" as const, at: 0.05 + i * 0.25, m, v: 0.85, d: short ? 0.2 : hold }))), sec);
  const pk = Math.max(peak(phrase.l), peak(phrase.r)), bad = !phrase.l.every(Number.isFinite) || !phrase.r.every(Number.isFinite), k = (100 * phrase.ms) / 1000 / sec; total += phrase.ms; secs += sec;
  const loud = await measureLufsGently({ sampleRate: SR, numberOfChannels: 2, length: Math.round((hold + 0.3) * SR), getChannelData: (c) => (c ? phrase.r : phrase.l) as Float32Array<ArrayBuffer> }, async () => {});
  if (k > worst) { worst = k; worstName = s.id; }
  if (bad) fails.push(`${s.id}: not a number`); if (!(pk > (trim ? 0.004 : 0.02))) fails.push(`${s.id}: silent (${pk.toFixed(4)})`);
  // one note alone, dry: its pitch, and how it ends
  const m = 69 - p.octave * 12, one = play({ ...p, ...dry }, [{ k: "on", at: 0.02, m, v: 0.9, d: 0.8 }], 2.2);
  const f = 440, a = Math.round(0.06 * SR), n = 16384; let near = 0, off = 0;
  for (const h of [0.5, 1, 1.5, 2, 3, 4, 5, 6]) { near += at(one.l, f * h, a, n) ** 2; for (const d of [2 ** (0.5 / 12), 2 ** (-0.5 / 12)]) off += at(one.l, f * h * d, a, n) ** 2 / 2; }
  const pitch = Math.sqrt(near / (off + 1e-12));
  // the end of the note: the biggest step from one sample to the next must not be bigger than those of the note itself
  const jump = (from: number, to: number) => { let j = 0; for (let i = from + 1; i < to; i++) j = Math.max(j, Math.abs(one.l[i] - 2 * one.l[i - 1] + one.l[Math.max(0, i - 2)])); return j; };
  const end = Math.round(0.82 * SR), body = jump(Math.round(0.1 * SR), end - 200), tail = jump(end - 100, end + Math.round(0.05 * SR)), left = rms(one.l, one.l.length - 4800) / (rms(one.l, a, a + n) + 1e-9);
  if (tail > body * 1.6 + 0.004) fails.push(`${s.id}: click at the end ${tail.toFixed(3)} > ${body.toFixed(3)}`);
  if (process.env.V) console.log(`${s.vst.padEnd(11)} ${s.id.padEnd(24)} lufs ${loud.toFixed(1).padStart(6)} pic ${db(pk).toFixed(1).padStart(6)} note ${pitch.toFixed(1).padStart(6)} fin ${left.toFixed(4)} cpu ${k.toFixed(1)}%`);
  if (pitch < 2.2 && p.src !== "metal" && !/^(Perc|FX)$/.test(s.category)) fails.push(`${s.id}: the note is not clear (${pitch.toFixed(2)}, ${p.src})`);
  trims[s.id] = Math.round(Math.max(-24, Math.min(20, AIM - loud - 14, -16 - db(pk))) * 2) / 2; // never so much that its peaks reach the limiter
  if (!trim && Math.abs(loud - AIM) > 2.5 && db(pk) < -3.5) fails.push(`${s.id}: ${loud.toFixed(1)} LUFS, far from the others`);
}
if (trim && process.env.TRIM_OUT) writeFileSync(process.env.TRIM_OUT, JSON.stringify(trims)); // a part of the sounds: scripts/trim-vst.sh puts the parts together
if (trim && !only.length && parts === 1) writeFileSync("lib/vstTrim.ts", `// Written by scripts/check-vst.ts trim: how many decibels each sound needs to be as loud as the others.\nexport const VST_TRIM: Record<string, number> = ${JSON.stringify(trims).replace(/"([a-z]\w*)":/g, "$1:").replace(/,/g, ", ")};\n`);
if (!only.length && parts === 1) logic();
console.log(`${list.length} sounds, average ${((100 * total) / 1000 / secs).toFixed(2)} % of one core, worst ${worst.toFixed(1)} % (${worstName})`);
for (const f of fails) console.log("FAIL", f);
if (fails.length) { console.log(`check-vst: ${fails.length} failures`); process.exit(1); }
console.log("check-vst: ok");
}
if (process.argv[1]?.includes("check-vst")) void main();
