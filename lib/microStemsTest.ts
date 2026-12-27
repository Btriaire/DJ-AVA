// Fixed contract of the micro-stems: synthetic drums at 120 BPM (kick on 1 and 3, snare on 2 and 4, hats on the eighths) with bleed and room, the hits found and named, the groove read back, textures that loop
import { bestHits, classify, cutHit, grooveOf, groovesOf, hitsOf, hitsOfChunked, loopOf, onsetsOf, swingOf, texturesOf, type Hit, type HitKind } from "./microStems";

const SR = 22050;
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// one drum hit as samples
export function voice(kind: HitKind, vel: number, r: () => number): Float32Array {
  const n = Math.round(SR * (kind === "kick" ? 0.35 : kind === "snare" ? 0.25 : kind === "open" ? 0.3 : 0.08));
  const o = new Float32Array(n);
  let ph = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (kind === "kick") { const f = 50 + 90 * Math.exp(-t * 35); ph += (2 * Math.PI * f) / SR; o[i] = Math.sin(ph) * Math.exp(-t * 11) * vel; }
    else if (kind === "snare") { const nz = r() * 2 - 1; lp += 0.35 * (nz - lp); o[i] = (0.85 * (nz - 0.3 * lp) + 0.3 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t * 22) * vel; }
    else { const nz = r() * 2 - 1; lp += 0.2 * (nz - lp); o[i] = (nz - lp) * Math.exp(-t * (kind === "open" ? 9 : 70)) * vel * 0.7; }
  }
  return o;
}

// 4 bars at 120 BPM: kick 0 and 8, snare 4 and 12, hats on steps 2, 6, 10 and 14 (a hat under a kick or a snare is hidden by it, so it is not scored); the real labels come back with it
export function song(bleedDb: number, room: boolean, seed = 1): { x: Float32Array; labels: { t: number; kind: HitKind }[] } {
  const r = rng(seed), bars = 4, step = 60 / 120 / 4, n = Math.round(SR * (bars * 2 + 1));
  const x = new Float32Array(n), labels: { t: number; kind: HitKind }[] = [];
  const put = (k: HitKind, t: number, vel: number) => {
    labels.push({ t, kind: k });
    const v = voice(k, vel, r), a = Math.round(t * SR);
    for (let i = 0; i < v.length && a + i < n; i++) x[a + i] += v[i];
  };
  for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) {
    const t = (b * 16 + s) * step + 0.05;
    const vel = 0.6 + 0.4 * r();
    if (s === 0 || s === 8) put("kick", t, vel);
    if (s === 4 || s === 12) put("snare", t, vel);
    if (s % 4 === 2) put("hat", t, vel * 0.8);
  }
  // what a separated drum stem carries besides the drums: the bass leaking in, a sustained low note that changes every beat (bleedDb under the loudest hit)
  if (bleedDb > -60) { const amp = 0.9 * Math.pow(10, bleedDb / 20); for (let i = 0; i < n; i++) { const t = i / SR; const f = [55, 62, 49, 55][Math.floor(t / 0.5) % 4]; x[i] += amp * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * 2 * f * t)); } }
  if (room) { // a short room: three echoes
    const y = Float32Array.from(x);
    for (const [d, g] of [[0.011, 0.3], [0.023, 0.2], [0.041, 0.12]] as [number, number][]) { const o = Math.round(d * SR); for (let i = o; i < n; i++) y[i] += x[i - o] * g; }
    return { x: y, labels };
  }
  return { x, labels };
}

export async function microStemsChunkedTest(): Promise<string[]> {
  const { x } = song(-80, false), whole = hitsOf(x, SR), parts = await hitsOfChunked(x, SR, 3);
  const near = whole.filter((h) => parts.some((p) => Math.abs(p.start - h.start) < 0.01 && p.kind === h.kind)).length;
  return near >= whole.length - 1 && Math.abs(parts.length - whole.length) <= 1 ? [] : [`chunked: ${near}/${whole.length} same hits, ${parts.length} vs ${whole.length}`];
}

export function microStemsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  // onsets and classes on clean, bled and roomy drums: every labelled hit is found within 25 ms, and named right
  for (const [bleed, room, label] of [[-80, false, "clean"], [-18, false, "bleed -18 dB"], [-12, true, "bleed -12 dB + room"]] as [number, boolean, string][]) {
    const { x, labels } = song(bleed, room);
    const hits = hitsOf(x, SR);
    let found = 0, right = 0;
    const byKind: Record<string, { n: number; ok: number }> = { kick: { n: 0, ok: 0 }, snare: { n: 0, ok: 0 }, hat: { n: 0, ok: 0 } };
    for (const l of labels) {
      const h = hits.find((q) => Math.abs(q.start - l.t) < 0.025);
      byKind[l.kind].n++;
      if (h) { found++; if (h.kind === l.kind || (l.kind === "hat" && h.kind === "open")) { right++; byKind[l.kind].ok++; } }
    }
    const strict = bleed < -60; // the bass held underneath at -12 / -18 dB is a hard case: most of the hits must still come out
    check(found >= labels.length * (strict ? 0.9 : 0.8), `${label}: ${found}/${labels.length} hits found`);
    check(byKind.kick.ok >= byKind.kick.n * (strict ? 0.85 : 0.7), `${label}: kicks named right ${byKind.kick.ok}/${byKind.kick.n}`);
    check(byKind.snare.ok >= byKind.snare.n * (strict ? 0.75 : 0.6), `${label}: snares named right ${byKind.snare.ok}/${byKind.snare.n}`);
    check(byKind.hat.ok >= byKind.hat.n * (strict ? 0.75 : 0.65), `${label}: hats named right ${byKind.hat.ok}/${byKind.hat.n}`);
    check(hits.filter((h) => h.kind === "kick" && !labels.some((l) => l.kind === "kick" && Math.abs(l.t - h.start) < 0.04)).length <= 2, `${label}: no kick invented out of bleed`);
    void right;
  }

  // silence and a steady tone give no hits
  check(onsetsOf(new Float32Array(SR * 2), SR).length === 0, "silence: no onset");
  check(onsetsOf(Float32Array.from({ length: SR * 2 }, (_, i) => 0.4 * Math.sin(i * 0.2)), SR).length === 0, "a steady tone: no onset");

  // best hits: at most 6 a kind, half a second apart, sorted by score; cut as a short sample at -1 dBFS
  const { x, labels } = song(-80, false);
  const hits = hitsOf(x, SR);
  const best = bestHits(hits, 3, 0.5);
  check(best.kick.length >= 1 && best.snare.length >= 1 && best.hat.length >= 1, "a kick, a snare and a hat are offered");
  check(best.kick.length <= 3 && best.kick.every((h, i, a) => i === 0 || a[i - 1].score >= h.score) && best.kick.every((h, i, a) => a.slice(0, i).every((o) => Math.abs(o.start - h.start) >= 0.5)), "at most 3, best first, half a second apart");
  const cut = cutHit(x, SR, best.kick[0]);
  let pk = 0; for (const v of cut) pk = Math.max(pk, Math.abs(v));
  check(Math.abs(pk - 0.89) < 0.01 && cut.length > 0.03 * SR && cut.length < 0.5 * SR && Math.abs(cut[cut.length - 1]) < 0.05, "a cut hit: peak -1 dBFS, 30-500 ms, faded at the end");

  // the groove: kick 0 and 8, snare 4 and 12, hats on steps 2, 6, 10, 14
  const g = grooveOf(hits, 120, 0.05);
  const on = (row: boolean[]) => row.map((v, i) => (v ? i : -1)).filter((i) => i >= 0).join();
  check(on(g.kick) === "0,8", `groove kick: ${on(g.kick)}`);
  check(on(g.snare) === "4,12", `groove snare: ${on(g.snare)}`);
  check(on(g.hat) === "2,6,10,14", `groove hat: ${on(g.hat)}`);
  check(grooveOf(hits, 0, 0).kick.every((v) => !v), "no tempo, no groove");
  void labels;

  // classify by the rules
  check(classify({ low: 0.7, mid: 0.2, high: 0.05, centroid: 200, decay: 0.2 }) === "kick" && classify({ low: 0.1, mid: 0.3, high: 0.4, centroid: 2500, decay: 0.12 }) === "snare" && classify({ low: 0.02, mid: 0.05, high: 0.8, centroid: 6000, decay: 0.05 }) === "hat" && classify({ low: 0.02, mid: 0.05, high: 0.8, centroid: 6000, decay: 0.25 }) === "open" && classify({ low: 0.4, mid: 0.4, high: 0.1, centroid: 800, decay: 0.5 }) === "perc", "the rules: kick, snare, hat, open, and perc when unclear");
  check(classify({ low: 0.4, mid: 0.56, high: 0, centroid: 206, decay: 0.19 }) === "kick" && classify({ low: 0.3, mid: 0.5, high: 0.02, centroid: 240, decay: 0.6 }) === "perc", "a mid-bodied techno kick is a kick, a long low ring stays perc");

  // textures: a steady pad is picked over a stretch full of hits, and loops without a jump at the seam
  const secs = 24, pad = new Float32Array(SR * secs);
  for (let i = 0; i < pad.length; i++) pad[i] = 0.3 * Math.sin(i * 0.05) * (1 + 0.05 * Math.sin(i * 1e-4)) + 0.2 * Math.sin(i * 0.0731);
  for (let b = 0; b < 4; b++) for (let s = 0; s < 16; s++) { const v = voice("kick", 0.9, rng(b * 16 + s)); const a = Math.round((8 + (b * 16 + s) * 0.125) * SR); for (let i = 0; i < v.length && a + i < pad.length; i++) pad[a + i] += v[i]; } // seconds 8-16: busy
  const tex = texturesOf(pad, SR, 120, 0, [2], 2);
  check(tex.length === 2 && tex.every((t) => t.end <= 8 || t.start >= 16), "textures: the busy stretch is not chosen");
  check(tex.every((t, i, a) => a.slice(0, i).every((o) => t.start >= o.end || t.end <= o.start)) && tex.every((t, i, a) => i === 0 || a[i - 1].score >= t.score), "textures: apart, best first");
  const lp = loopOf(pad, SR, tex[0].start, tex[0].end);
  check(lp.length === Math.round(tex[0].end * SR) - Math.round(tex[0].start * SR), "loop: same length as the stretch");
  let maxStep = 0; for (let i = 1; i < lp.length; i++) maxStep = Math.max(maxStep, Math.abs(lp[i] - lp[i - 1]));
  check(Math.abs(lp[0] - pad[Math.round(tex[0].end * SR)]) < 1e-3 && Math.abs(lp[0] - lp[lp.length - 1]) <= 1.5 * maxStep + 0.02, "loop: the end flows into the start (no jump bigger than the signal's own steps)");
  check(texturesOf(new Float32Array(SR * 10), SR, 120, 0).length === 0 && texturesOf(pad, SR, 0, 0).length === 0, "textures: silence or no tempo gives none");
  // swing: hats on the sixteenths, the off ones played late by 0.3 of a step, are read back as about 0.3; straight hats read 0
  const hatAt = (t: number): Hit => ({ start: t, end: t + 0.05, kind: "hat", peak: 0.5, prominence: 20, score: 0.5, low: 0, mid: 0, high: 1, centroid: 5000, decay: 0.03 });
  const step = 60 / 120 / 4;
  const swung = Array.from({ length: 64 }, (_, i) => hatAt(i * step + (i % 2 === 1 ? 0.3 * step : 0) + 0.01));
  const straight = Array.from({ length: 64 }, (_, i) => hatAt(i * step + 0.01));
  check(Math.abs(swingOf(swung, 120, 0.01) - 0.3) < 0.06, `swing read back: ${swingOf(swung, 120, 0.01).toFixed(2)}`);
  check(swingOf(straight, 120, 0.01) === 0 && swingOf([], 120, 0) === 0 && swingOf(swung, 0, 0) === 0 && swingOf(swung.slice(0, 5), 120, 0.01) === 0, "straight hats, no hits, no tempo or too few hits: no swing");

  // groove sections: 8 bars of one groove, 8 of another, 8 of the first again: the groove of the whole song first, then the one that differs, a third of the song
  const mk = (kick: number[], snare: number[], bars: number, from: number): Hit[] => {
    const out: Hit[] = [];
    for (let b = 0; b < bars; b++) for (const s of kick) out.push({ ...hatAt((from + b) * 16 * step + s * step), kind: "kick" });
    for (let b = 0; b < bars; b++) for (const s of snare) out.push({ ...hatAt((from + b) * 16 * step + s * step), kind: "snare" });
    return out;
  };
  const sections = groovesOf([...mk([0, 4, 8, 12], [4, 12], 8, 0), ...mk([0, 10], [4, 12], 8, 8), ...mk([0, 4, 8, 12], [4, 12], 8, 16)], 120, 0);
  check(sections.length === 2 && sections[0].whole && sections[0].groove.kick.filter(Boolean).length === 4 && sections[1].groove.kick.filter(Boolean).length === 2 && Math.abs(sections[1].share - 1 / 3) < 0.01, `the whole groove, then the different one (${sections.map((x) => x.share.toFixed(2)).join()})`);
  // a groove that comes out slightly different every time (a missed hit here and there) is still one groove
  const noisy = [...mk([0, 4, 8, 12], [4, 12], 8, 0), ...mk([0, 4, 8], [4, 12], 8, 8), ...mk([0, 4, 8, 12], [4], 8, 16)];
  check(groovesOf(noisy, 120, 0).length === 1, "alike stretches are not offered as different grooves");
  check(groovesOf([], 120, 0).length === 0, "no hits, no groove");
  return fails;
}
