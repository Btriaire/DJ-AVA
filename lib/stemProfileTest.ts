// Fixed contract of the stem profile: rests found where a voice is silent, tails that follow them, a pad is steady and hits are not, the strip of bars
import { barStrip, profileOf, restAt, restsOf, voiceEntry, voiceTail } from "./stemProfile";

const SR = 8000;
// a "voice": a tone on and off, each part given as [from, to] seconds
function voice(parts: [number, number][], secs: number): Float32Array {
  const x = new Float32Array(Math.round(secs * SR));
  for (const [a, b] of parts) for (let i = Math.round(a * SR); i < Math.round(b * SR) && i < x.length; i++) { const k = Math.min(1, (i - a * SR) / 80, (b * SR - i) / 80); x[i] = 0.4 * Math.sin(i * 0.31) * Math.max(0, k); }
  return x;
}

export function stemProfileTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const v = voice([[0, 1.0], [1.4, 2.6], [3.0, 4.0]], 4.5);
  const rests = restsOf(v, SR);
  check(rests.length === 3 && Math.abs(rests[0].start - 1.0) < 0.05 && Math.abs(rests[0].end - 1.4) < 0.05 && Math.abs(rests[1].start - 2.6) < 0.05 && rests[2].start > 3.9, `three rests found where the voice stops: ${rests.map((r) => r.start.toFixed(2) + "-" + r.end.toFixed(2)).join(" ")}`);
  check(restsOf(voice([[0, 1.0], [1.05, 2.0]], 2.5), SR).filter((r) => r.end < 2.0).length === 0, "a 50 ms gap is not a rest (a breath is not a cut)");
  check(restsOf(new Float32Array(SR), SR).length === 0 && restsOf(new Float32Array(0), SR).length === 0, "silence everywhere: no verdict, no rests");
  // restAt
  check(restAt(rests, 1.2).inRest && Math.abs(restAt(rests, 1.2).until - 0.2) < 0.05, "inside a rest, and how long it lasts");
  const ra = restAt(rests, 0.8);
  check(!ra.inRest && ra.next !== null && Math.abs(ra.until - 0.2) < 0.05, "singing, and a rest 0.2 s away");
  check(restAt(rests, 2.0, 0.3).next === null && restAt([], 1).next === null, "no rest soon: none offered");
  // voiceTail: silent already, resting soon (ends the word), nothing near, no map
  check(voiceTail(rests, 1.2).out === 0.12, "cut inside a rest: a short fade");
  const soon = voiceTail(rests, 0.8);
  check(Math.abs(soon.out - 0.28) < 0.06 && soon.inn === 0.15, `rest 0.2 s ahead: the tail ends there (${soon.out.toFixed(2)})`);
  check(voiceTail(rests, 1.5).out === 0.35 && voiceTail(null, 1.5).out === 0.35 && voiceTail([], 1.5).out === 0.35, "no rest near, or no map: the usual tail");
  check(voiceTail([{ start: 5, end: 6 }], 4.9).out <= 0.7 && voiceTail([{ start: 5.9, end: 6.3 }], 5.0).out === 0.35, "a tail never longer than 0.7 s, and a rest further than 0.8 s is ignored");

  check(voiceEntry(rests, 1.2) === 0.05 && voiceEntry(rests, 0.8) === 0.05 && voiceEntry(rests, 1.7) === 0.15 && voiceEntry(null, 1) === 0.15, "the incoming voice enters at once in or just before a rest, else over 150 ms");
  // profile: a held pad vs hits
  const pad = Float32Array.from({ length: SR * 6 }, (_, i) => 0.3 * Math.sin(i * 0.2) * (1 + 0.03 * Math.sin(i * 1e-3)));
  const hits = new Float32Array(SR * 6);
  for (let k = 0; k < 24; k++) for (let i = 0; i < SR * 0.05; i++) hits[Math.round(k * 0.25 * SR) + i] = (Math.random() * 2 - 1) * 0.8 * Math.exp(-i / (SR * 0.01));
  const pp = profileOf("other", pad, SR), ph = profileOf("drums", hits, SR);
  check(pp.coverage > 0.95 && pp.steadiness > 0.7 && pp.tags.includes("nappes") && pp.tags.includes("toujours là"), `a held pad: covers the song, steady, "nappes" (${pp.tags.join()}, steady ${pp.steadiness.toFixed(2)})`);
  check(ph.onsetRate > 3 && ph.steadiness < pp.steadiness && ph.tags.some((t) => t === "régulière" || t === "dense"), `hits: attacks counted, less steady, a rhythm tag (${ph.tags.join()}, ${ph.onsetRate.toFixed(1)}/s)`);
  const vp = profileOf("vocals", v, SR);
  check(vp.coverage > 0.6 && vp.coverage < 0.95 && vp.tags.includes("chantée presque partout"), `the voice sings most of the time (${vp.coverage.toFixed(2)}, ${vp.tags.join()})`);
  const none = profileOf("bass", new Float32Array(SR), SR);
  check(none.coverage === 0 && none.tags[0] === "absente", "a silent stem is absent");
  // the strip of bars: 120 BPM = 2 s a bar; loud then silent bars
  const strip = barStrip(voice([[0, 2], [2, 4], [8, 10]], 12), SR, 120, 0);
  check(strip.length === 6 && strip[0] > -6 && strip[1] > -6 && strip[2] === -60 && strip[3] === -60 && strip[4] > -6 && strip[5] === -60, `strip of bars: loud, loud, silent, silent, loud, silent (${strip.join()})`);
  check(barStrip(pad, SR, 0, 0).length === 0, "no tempo, no strip");
  return fails;
}
