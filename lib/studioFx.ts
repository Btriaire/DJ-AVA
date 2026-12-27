// The remix tools of the studio: what they do to a passage of a track, in time with the song. No model, written at once.
import type { Stereo } from "@/lib/studioSong";

export const FX = [
  ["pump", "Pompage", "Le son s'efface à chaque temps, comme sous une grosse caisse."], ["gate", "Hachoir", "Découpe le son en doubles croches."], ["chop", "Saccade 1/8", "Découpe syncopée club en croches."], ["shuffle", "Remanier", "Rejoue les tranches de chaque mesure dans un autre ordre."], ["stutter", "Bégaiement", "Répète un éclat à la fin de chaque mesure."], ["half", "Demi-vitesse", "Deux fois plus lent et plus grave, mesure par mesure."],
  ["reverse", "À l'envers", "Joue le passage à l'envers."], ["rise", "Montée", "Les graves disparaissent peu à peu."], ["open", "Ouverture", "Le son étouffé s'ouvre peu à peu."], ["wash", "Nappe / Reverb", "Reverb diffuse qui monte progressivement sur le passage."], ["echo", "Écho", "Des répétitions en croches pointées, d'un côté à l'autre."], ["chorus", "Chorus stéréo", "Élargissement analogique riche type synthé/voix Logic."], ["saturate", "Chaleur bande", "Saturation analogique douce qui épaissit le signal."], ["phaser", "Phaser", "Balayage de phase psychédélique synchronisé au tempo."], ["autopan", "Auto-Pan", "Mouvement stéréo gauche-droite calé sur le rythme."], ["octave", "Octave bas", "Ajoute une sous-octave lourde sur le passage."], ["lofi", "Lo-fi", "Un vieil échantillonneur."], ["tape", "Arrêt de bande", "Ralentit jusqu'à l'arrêt à la fin du passage."],
] as const;
export type FxKind = (typeof FX)[number][0];
export interface Grid { beat: number; phase: number } // seconds; phase: where a beat falls after 0

// where the beats really fall: the tempo of the card is a whole number, the song is not
export function beatGrid(c: Float32Array, rate: number, bpm: number): Grid {
  const hop = Math.round(rate / 200), n = Math.min(Math.floor(c.length / hop), 200 * 60), env = new Float32Array(n), k = 1 - Math.exp((-2 * Math.PI * 160) / rate), beat = 60 / (bpm > 0 ? bpm : 120);
  let low = 0, was = 0;
  for (let i = 0; i < n; i++) { let e = 0; for (let j = i * hop; j < (i + 1) * hop; j++) { low += (c[j] - low) * k; e += low * low; } e = Math.sqrt(e / hop); env[i] = Math.max(0, e - was); was = e; }
  let best = { beat, phase: 0 }, top = 0;
  const seconds = n / 200, step = 0.004 / Math.max(4, seconds / beat);
  for (let d = -0.012 * beat; d <= 0.012 * beat; d += step) for (let p = 0; p < beat; p += 0.005) {
    let v = 0;
    for (let t = p; t < seconds; t += beat + d) v += env[Math.round(t * 200)] ?? 0;
    if (v > top * 1.0001) { top = v; best = { beat: beat + d, phase: p }; }
  }
  return best;
}

export function applyFx(s: Stereo, kind: FxKind, amount: number, rate: number, grid: Grid, seed = 1): Stereo { // grid.phase: from the start of s
  const n = s[0].length, beat = grid.beat * rate, bar = beat * 4, first = grid.phase * rate, out: Stereo = [new Float32Array(n), new Float32Array(n)], a = Math.min(1, Math.max(0, amount));
  const each = (f: (i: number) => number) => { for (let i = 0; i < n; i++) { const g = f(i); out[0][i] = s[0][i] * g; out[1][i] = s[1][i] * g; } };
  const from = (f: (i: number) => number, soft: (i: number) => number = () => 1) => { for (let i = 0; i < n; i++) { const p = f(i), k = Math.floor(p), x = p - k, g = soft(i); for (let c = 0; c < 2; c++) out[c][i] = k < 0 || k >= n ? 0 : ((s[c][k] ?? 0) * (1 - x) + (s[c][k + 1] ?? 0) * x) * g; } };
  const inBeat = (i: number) => { const b = (i - first) / beat; return b - Math.floor(b); }, edge = 0.002 * rate, slice = (pos: number, len: number) => Math.min(1, pos / edge, (len - pos) / edge); // no click where slices meet
  const sweep = (hz: (x: number) => number, high: boolean) => { // state variable filter, 12 dB per octave
    for (let c = 0; c < 2; c++) { let x1 = 0, x2 = 0, g = 0, a1 = 0; for (let i = 0; i < n; i++) { if (i % 64 === 0) { g = Math.tan((Math.PI * Math.min(hz(i / n), rate * 0.45)) / rate); a1 = 1 / (1 + g * (g + 1.2)); } const v3 = s[c][i] - x2, v1 = a1 * (x1 + g * v3), v2 = x2 + g * v1; x1 = 2 * v1 - x1; x2 = 2 * v2 - x2; out[c][i] = high ? s[c][i] - 1.2 * v1 - v2 : v2; } }
  };
  if (kind === "pump") each((i) => 1 - a * (1 - Math.min(1, inBeat(i) / 0.65)) ** 1.5);
  else if (kind === "gate") { let g = 1; const on = [1, 0, 1, 1, 1, 0, 1, 0]; each((i) => { const q = inBeat(i) * 4, b = Math.floor((i - first) / beat) & 1; g += ((on[b * 4 + Math.floor(q)] && q % 1 < 0.7 ? 1 : 1 - a) - g) * 0.01; return g; }); }
  else if (kind === "chop") { let g = 1; const pat = [1, 0, 1, 1, 0, 1, 1, 0]; each((i) => { const step = Math.floor(((i - first) / (beat / 2)) % 8 + 8) % 8; g += ((pat[step] ? 1 : 1 - a * 0.95) - g) * 0.015; return g; }); }
  else if (kind === "wash") {
    const d1 = Math.max(1, Math.round(rate * 0.037)), d2 = Math.max(1, Math.round(rate * 0.059)), d3 = Math.max(1, Math.round(rate * 0.083));
    const bufL = new Float32Array(n), bufR = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const wet = a * (0.25 + 0.75 * (i / Math.max(1, n)));
      const fbL = (i >= d1 ? bufL[i - d1] * 0.45 : 0) + (i >= d3 ? bufR[i - d3] * 0.38 : 0);
      const fbR = (i >= d2 ? bufR[i - d2] * 0.45 : 0) + (i >= d1 ? bufL[i - d1] * 0.38 : 0);
      bufL[i] = Math.tanh(s[0][i] + fbL);
      bufR[i] = Math.tanh(s[1][i] + fbR);
      out[0][i] = s[0][i] * (1 - wet * 0.5) + bufL[i] * wet * 0.7;
      out[1][i] = s[1][i] * (1 - wet * 0.5) + bufR[i] * wet * 0.7;
    }
  } else if (kind === "octave") {
    for (let i = 0; i < n; i++) {
      const p = i * 0.5, k = Math.floor(p), x = p - k;
      for (let c = 0; c < 2; c++) {
        const sub = (s[c][k] ?? 0) * (1 - x) + (s[c][k + 1] ?? 0) * x;
        out[c][i] = s[c][i] * (1 - 0.35 * a) + sub * (0.75 * a);
      }
    }
  }
  else if (kind === "half") from((i) => { const b = i - first, at = Math.floor(b / bar) * bar; return first + at + (b - at) / 2; }, (i) => { const b = (i - first) / bar; return slice((b - Math.floor(b)) * bar, bar); });
  else if (kind === "reverse") from((i) => n - 1 - i);
  else if (kind === "stutter") from((i) => { const b = (i - first) / bar, at = Math.floor(b), x = (b - at) * 4, start = a > 0.5 ? 2 : 3; return x < start ? i : first + (at * 4 + start) * beat + (((x - start) * beat) % (beat / 4)); }, (i) => { const b = (i - first) / bar, x = (b - Math.floor(b)) * 4; return x < (a > 0.5 ? 2 : 3) ? 1 : slice((x * beat) % (beat / 4), beat / 4); });
  else if (kind === "shuffle") { // eight slices per bar, the first one stays
    const eighth = beat / 2, order = new Map<number, number>(), pick = (k: number) => { let v = order.get(k); if (v === undefined) { let h = Math.imul(k + 1, 2654435761) ^ Math.imul(seed, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); const r = (h >>> 0) / 4294967296; v = ((k % 8) + 8) % 8 && r < 0.25 + 0.65 * a ? Math.floor(k / 8) * 8 + (h >>> 5) % 8 : k; order.set(k, v); } return v; };
    from((i) => { const k = Math.floor((i - first) / eighth), p = first + pick(k) * eighth + (i - first - k * eighth); return p < 0 || p >= n ? i : p; }, (i) => { const x = (i - first) / eighth; return slice((x - Math.floor(x)) * eighth, eighth); });
  } else if (kind === "rise") sweep((x) => 20 * (1 + a * 250) ** x, true);
  else if (kind === "open") sweep((x) => { const low = 2000 * (0.05 ** a); return low * (18000 / low) ** x; }, false);
  else if (kind === "echo") { const d = Math.round(beat * 0.75), l = new Float32Array(n), r = new Float32Array(n); for (let i = 0; i < n; i++) { l[i] = (s[0][i] + s[1][i]) * 0.5 * a + (i >= d ? r[i - d] * 0.55 : 0); r[i] = i >= d ? l[i - d] * 0.8 : 0; out[0][i] = s[0][i] + (i >= d ? l[i - d] : 0) * 0.7; out[1][i] = s[1][i] + r[i] * 0.7; } }
  else if (kind === "chorus") {
    const base = 0.014 * rate, depth = 0.006 * rate * a;
    for (let i = 0; i < n; i++) {
      const lfoL = Math.sin((2 * Math.PI * 0.65 * i) / rate);
      const lfoR = Math.sin((2 * Math.PI * 0.65 * i) / rate + Math.PI * 0.66);
      const pL = i - (base + depth * lfoL), pR = i - (base + depth * lfoR);
      const kL = Math.floor(pL), kR = Math.floor(pR);
      const wL = kL >= 0 && kL + 1 < n ? s[0][kL] * (1 - (pL - kL)) + s[0][kL + 1] * (pL - kL) : 0;
      const wR = kR >= 0 && kR + 1 < n ? s[1][kR] * (1 - (pR - kR)) + s[1][kR + 1] * (pR - kR) : 0;
      out[0][i] = s[0][i] * (1 - 0.35 * a) + wL * (0.65 * a);
      out[1][i] = s[1][i] * (1 - 0.35 * a) + wR * (0.65 * a);
    }
  } else if (kind === "saturate") {
    const drive = 1 + a * 6.5;
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      out[0][i] = Math.tanh(s[0][i] * drive) / norm;
      out[1][i] = Math.tanh(s[1][i] * drive) / norm;
    }
  } else if (kind === "phaser") {
    for (let c = 0; c < 2; c++) {
      let y1 = 0, y2 = 0, y3 = 0, y4 = 0, x1 = 0, x2 = 0, x3 = 0, x4 = 0;
      for (let i = 0; i < n; i++) {
        const lfo = 0.5 + 0.5 * Math.sin((2 * Math.PI * (i - first)) / (bar * 2) + c * 0.7);
        const f = 300 + lfo * 2400;
        const w = Math.tan((Math.PI * Math.min(f, rate * 0.4)) / rate);
        const ap = (1 - w) / (1 + w);
        const x0 = s[c][i];
        const a1 = -ap * x0 + x1 + ap * y1; x1 = x0; y1 = a1;
        const a2 = -ap * a1 + x2 + ap * y2; x2 = a1; y2 = a2;
        const a3 = -ap * a2 + x3 + ap * y3; x3 = a2; y3 = a3;
        const a4 = -ap * a3 + x4 + ap * y4; x4 = a3; y4 = a4;
        out[c][i] = x0 * (1 - 0.45 * a) + a4 * (0.65 * a);
      }
    }
  } else if (kind === "autopan") {
    for (let i = 0; i < n; i++) {
      const pan = Math.sin((2 * Math.PI * (i - first)) / (beat * 2)) * a;
      out[0][i] = s[0][i] * (1 - Math.max(0, pan) * 0.85);
      out[1][i] = s[1][i] * (1 - Math.max(0, -pan) * 0.85);
    }
  }
  else if (kind === "lofi") { const hold = 1 + Math.round(a * 9), q = 2 ** (12 - a * 7), k = 1 - 0.5 * a; for (let c = 0; c < 2; c++) { let v = 0, y = 0; for (let i = 0; i < n; i++) { if (i % hold === 0) v = Math.round(s[c][i] * q) / q; y += (v - y) * k; out[c][i] = y; } } }
  else { const len = Math.min(n, beat * (1 + 3 * a)), at = n - len; from((i) => { const x = i - at; return x < 0 ? i : at + x - (x * x) / (2 * len); }, (i) => (i < at ? 1 : Math.min(1, (3 * (n - i)) / len))); }
  let top = 0; for (const c of out) for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(c[i]));
  if (top > 1) for (const c of out) for (let i = 0; i < n; i++) c[i] /= top;
  return out;
}

// a passage of a sound changed, its ends crossed with what is around
export function onPassage(s: Stereo, from: number, to: number, change: (p: Stereo) => Stereo, rate: number): Stereo {
  const a = Math.max(0, from), b = Math.min(s[0].length, to);
  if (b - a < 2) return s;
  const next = change(s.map((c) => c.slice(a, b)) as Stereo), f = Math.min(Math.round(rate * 0.004), (b - a) >> 1);
  return s.map((c, k) => { const o = c.slice(), p = next[k]; for (let i = 0; i < b - a; i++) { const w = Math.min(1, a > 0 ? (i + 1) / f : 1, b < c.length ? (b - a - i) / f : 1); o[a + i] = p[i] * w + c[a + i] * (1 - w); } return o; }) as Stereo;
}

export function selfTest(): void {
  const is = (ok: boolean, what: string) => { if (!ok) throw new Error(`studioFx ${what}`); };
  const rate = 8000, n = rate * 20, clicks = new Float32Array(n), period = 60 / 129.4;
  for (let t = 0.21; t < 20; t += period) for (let i = 0; i < 400; i++) clicks[Math.round(t * rate) + i] = Math.sin((2 * Math.PI * 60 * i) / rate) * Math.exp(-i / 120);
  const g = beatGrid(clicks, rate, 129), off = Math.abs(g.phase - 0.21);
  is(Math.abs(g.beat - period) < 0.0006 && Math.min(off, period - off) < 0.02, `grid ${g.beat} ${g.phase}`);
  const tone = (): Stereo => { const c = Float32Array.from({ length: rate * 8 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * (200 + 100 * Math.floor(i / 2000)) * i) / rate)); return [c, c.slice()]; }, grid = { beat: 0.5, phase: 0 };
  for (const [k] of FX) for (const a of [0, 0.5, 1]) { const o = applyFx(tone(), k, a, rate, grid), src = tone(); let top = 0, moved = 0; for (let i = 0; i < o[0].length; i++) { is(Number.isFinite(o[0][i]) && Number.isFinite(o[1][i]), `${k} finite`); top = Math.max(top, Math.abs(o[0][i])); moved += Math.abs(o[0][i] - src[0][i]); } is(o[0].length === src[0].length && top > 0.1 && top <= 1 && (a < 1 || moved > 100), `${k} ${a} ${top} ${moved}`); }
  const p = applyFx([new Float32Array(8000).fill(1), new Float32Array(8000).fill(1)], "pump", 1, rate, grid)[0]; is(p[0] < 0.01 && p[3900] > 0.99 && p[4000] < 0.01, "pump falls on the beat");
  const r = applyFx([Float32Array.from([1, 2, 3, 4]).map((x) => x / 8), new Float32Array(4)], "reverse", 1, rate, grid)[0]; is(r[0] === 0.5 && r[3] === 0.125, "reverse");
  const part = onPassage([new Float32Array(1000).fill(1), new Float32Array(1000).fill(1)], 300, 700, (x) => x.map((c) => c.map(() => 0)) as Stereo, rate)[0]; is(part[299] === 1 && part[500] === 0 && part[700] === 1 && part[301] > 0.5, "passage");
}
