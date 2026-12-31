// A score laid on the bars of its song: where the beats are, notes pulled to them, names of the chords, MIDI files.
import type { Play } from "./vstSeq";
import type { Score } from "./audio/songMachine";
import { readMidi, writeMidi, type MidiPart } from "./midiFile";
import { bestLoop, vote } from "./midiVote";

type Note = MidiPart["notes"][number]; // in beats
export interface Grid { bpm: number; beat(sec: number): number; tempos: { t: number; bpm: number }[]; trust: number } // beat 0: the first bar line, trust: 0 the drums fall anywhere .. 1 on the lines
export interface Tidy { snap: number; div: number; key: boolean; vote?: boolean } // vote: the bars that are alike mend each other

const median = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1];
// The bars come from the reading of the pads (scripts/stem_samples_deep.py). On 192 real songs they are the right length but late by a constant: the drums say
// by how much (29 ms off the lines before, 17 ms after). Smoothing them or moving them bar by bar brought nothing.
export function gridOf(bars: readonly number[], bpm: number, drums: readonly Play[]): Grid {
  let b = bars.length > 7 ? [...bars] : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * 240) / bpm);
  // a machine keeps its tempo: one straight line through the bars, when none is further than 35 ms from it
  const n = b.length, mi = (n - 1) / 2, mb = b.reduce((x, y) => x + y, 0) / n;
  const slope = b.reduce((x, y, i) => x + (i - mi) * (y - mb), 0) / b.reduce((x, _, i) => x + (i - mi) ** 2, 0), line = b.map((_, i) => mb + slope * (i - mi));
  const steady = line.every((x, i) => Math.abs(x - b[i]) < 0.035); if (steady) b = line;
  const raw = (sec: number): number => { // in beats; the first and last bars go on beyond the song
    let lo = 0, hi = n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m] <= sec) lo = m; else hi = m - 1; }
    return 4 * (lo + (sec - b[lo]) / (b[lo + 1] - b[lo]));
  };
  const hits = drums.map((x) => ({ x: raw(x.at), w: x.v * (x.m <= 1 ? 2 : 1) })), all = hits.reduce((x, y) => x + y.w, 0) || 1;
  const v = [1, 2, 4].map((k) => hits.reduce((o, y) => { const a = 2 * Math.PI * k * y.x; return [o[0] + y.w * Math.cos(a), o[1] + y.w * Math.sin(a)]; }, [0, 0]));
  let late = 0, best = -Infinity;
  for (let i = -48; i < 48; i++) { const p = i / 96, s = [1, 2, 4].reduce((o, k, j) => o + [0.6, 0.8, 1][j] * (v[j][0] * Math.cos(2 * Math.PI * k * p) + v[j][1] * Math.sin(2 * Math.PI * k * p)), 0); if (s > best + 1e-9) { best = s; late = p; } }
  if (!hits.length) late = 0;
  const near = hits.reduce((o, y) => { const r = (y.x - late) * 4; return o + (Math.abs(r - Math.round(r)) < 0.2 ? y.w : 0); }, 0) / all; // 0.4 by chance
  const bar = 240 / median(b.slice(1).map((x, i) => x - b[i])), tempo = Math.round(bar * 100) / 100;
  const pre = Math.max(0, Math.ceil((late - raw(0)) / 4)) * 4; // whole bars before the first line: nothing before zero
  const tempos = steady ? [{ t: 0, bpm: tempo }] : b.slice(1).map((x, i) => ({ t: pre + i * 4, bpm: Math.round(24000 / (x - b[i])) / 100 }));
  if (tempos[0].t > 0) tempos.unshift({ t: 0, bpm: tempos[0].bpm });
  return { bpm: tempo, beat: (sec) => pre + raw(sec) - late, tempos, trust: hits.length < 16 ? 0 : Math.max(0, (near - 0.4) / 0.6) };
}

const inBeats = (plays: readonly Play[], grid: Grid): Note[] => plays.map((p) => { const t = grid.beat(p.at); return { t, d: Math.max(0.01, grid.beat(p.at + p.d) - t), m: Math.round(p.m), v: p.q ?? p.v }; });
// While the notes are mended their v is how sure they are; then each takes back how loud it is, one written from the other bars takes the loudness of its pitch.
function loudAgain(notes: readonly Note[], raw: readonly Note[], plays: readonly Play[]): Note[] {
  if (!plays.some((p) => p.q !== undefined)) return [...notes];
  const at = new Map<number, { t: number; v: number }[]>(); raw.forEach((n, i) => { const l = at.get(n.m); if (l) l.push({ t: n.t, v: plays[i].v }); else at.set(n.m, [{ t: n.t, v: plays[i].v }]); });
  const usual = median(plays.map((p) => p.v)), mid = new Map([...at].map(([m, l]) => [m, median(l.map((x) => x.v))]));
  return notes.map((n) => { let near: { t: number; v: number } | undefined; for (const x of at.get(n.m) ?? []) if (Math.abs(x.t - n.t) < Math.abs((near?.t ?? n.t + 0.26) - n.t)) near = x; return { ...n, v: near?.v ?? mid.get(n.m) ?? usual, c: n.v }; });
}
// pulled to the lines (snap), stray notes out of the key taken out when they are short and weak
export function tidy(notes: readonly Note[], o: Tidy, key: string | null, drums: boolean): Note[] {
  const step = 1 / o.div, scale = !drums && o.key ? scaleOf(key) : null, out = new Map<string, Note>();
  for (const p of notes) {
    const a = p.t, z = p.t + p.d, m = p.m;
    if (scale && !scale.has(((m % 12) + 12) % 12) && z - a < step * 1.25 && p.v < 0.65) continue;
    const t = Math.max(0, a + (Math.round(a / step) * step - a) * o.snap), d = o.snap < 1 ? Math.max(0.03, z - t) : Math.max(step / 2, Math.round((z - a) / step) * step);
    const id = `${m} ${t.toFixed(4)}`, had = out.get(id); // two notes on the same line are one
    out.set(id, had ? { t, m, d: Math.max(had.d, d), v: Math.max(had.v, p.v) } : { t, d, m, v: p.v });
  }
  return [...out.values()].sort((x, y) => x.t - y.t);
}

// Camelot code -> pitch classes (8B = C major; same set for A/B).
export function scaleOf(key: string | null): Set<number> | null {
  if (!key) return null;
  const m = /^(\d{1,2})\s*([AB])$/i.exec(key.trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 12) return null;
  const off = (((n - 8) * 7) % 12 + 12) % 12;
  const major = [0, 2, 4, 5, 7, 9, 11];
  return new Set(major.map((x) => (x + off) % 12));
}

// Chord marks per half bar (2 beats), bass weighted double.
export function chordsOf(plays: readonly Note[], bass: readonly Note[]): { t: number; text: string }[] {
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const quals: [string, number[]][] = [["", [0, 4, 7]], ["m", [0, 3, 7]], ["7", [0, 4, 7, 10]], ["m7", [0, 3, 7, 10]], ["sus4", [0, 5, 7]], ["dim", [0, 3, 6]]];
  const slots = Math.ceil([...plays, ...bass].reduce((x, p) => Math.max(x, p.t + p.d), 0) / 2);
  const out: { t: number; text: string }[] = [];
  let last = "";
  for (let i = 0; i < slots; i++) {
    const a = i * 2, z = a + 2;
    const w = new Array<number>(12).fill(0), bw = new Array<number>(12).fill(0);
    for (const p of plays) {
      const ov = Math.min(p.t + p.d, z) - Math.max(p.t, a);
      if (ov > 0) w[((p.m % 12) + 12) % 12] += ov * p.v;
    }
    for (const p of bass) {
      const ov = Math.min(p.t + p.d, z) - Math.max(p.t, a);
      if (ov > 0) { const c = ((p.m % 12) + 12) % 12; bw[c] += ov * p.v; w[c] += 2 * ov * p.v; }
    }
    const total = w.reduce((s, x) => s + x, 0);
    if (total <= 0.2) continue;
    let bRoot = -1, bMax = 0;
    for (let c = 0; c < 12; c++) if (bw[c] > bMax) { bMax = bw[c]; bRoot = c; }
    let bestText = "", bestScore = -Infinity;
    for (let r = 0; r < 12; r++) {
      for (const [suf, ints] of quals) {
        let inside = 0;
        for (const iv of ints) inside += w[(r + iv) % 12];
        let s = inside - 0.6 * (total - inside) - (ints.length - 3) * 0.05 * total;
        if (r === bRoot) s += 0.15 * total;
        if (s > bestScore) { bestScore = s; bestText = names[r] + suf; }
      }
    }
    if (bestScore > 0.25 * total && bestText !== last) {
      out.push({ t: i * 2, text: bestText });
      last = bestText;
    }
  }
  return out;
}

const DRUM_GM = [36, 38, 39, 37, 42, 46, 45, 49];
const PROGRAM: Record<string, number> = { drums: 0, bass: 38, chords: 90, melody: 81, guitar: 27, piano: 0, voice: 53, seq: 80 };

// the whole song in one file, its chords as markers, then one file per part
export interface MidiTrack { role: string; name: string; notes: Note[]; sure: number } // sure: share of its notes found again in another bar
export function midiNotes(score: Score, grid: Grid, o: Tidy): MidiTrack[] {
  return score.tracks.flatMap((t) => {
    const drums = t.role === "drums", raw = inBeats(t.plays, grid), v = vote(raw, { drums });
    if (raw.length < 24 && v.backed < 0.15 && score.sec > 60) return []; // an almost empty stem: a few leaks, not a part
    return [{ role: t.role, name: t.name, notes: loudAgain(tidy(o.vote ? v.notes : raw, o, score.key, drums), raw, t.plays), sure: v.backed }];
  });
}
export const LOOP_BARS = 4;
export function midiFiles(tracks: readonly MidiTrack[], grid: Grid): { file: string; bytes: Uint8Array }[] {
  const part = (t: MidiTrack, i: number, l: readonly Note[]): MidiPart => { const drums = t.role === "drums"; return { name: t.name, channel: drums ? 9 : i < 9 ? i : i + 1, drums, program: PROGRAM[t.role] ?? 0, notes: drums ? l.map((n) => ({ ...n, m: DRUM_GM[n.m] ?? 36 })) : [...l] }; };
  const parts = tracks.map((t, i) => part(t, i, t.notes)), of = (f: (r: string) => boolean) => tracks.filter((t) => f(t.role)).flatMap((t) => t.notes);
  const marks = chordsOf(of((r) => !["drums", "bass", "voice"].includes(r)), of((r) => r === "bass")), no = (i: number) => String(i).padStart(2, "0");
  const file = (l: MidiPart[]) => writeMidi({ bpm: grid.bpm, tempos: grid.tempos, parts: l, marks });
  const out = [{ file: "00 Tout le morceau.mid", bytes: file(parts) }, ...parts.map((p, i) => ({ file: `${no(i + 1)} ${p.name}.mid`, bytes: file([p]) }))];
  const best = grid.trust < 0.15 ? null : bestLoop(tracks.map((t) => ({ role: t.role, notes: t.notes })), LOOP_BARS); // no steady beat, no loop
  if (best) {
    const cut = tracks.map((t, i) => part(t, i, best.notes[i])), loop = (l: MidiPart[]) => writeMidi({ bpm: grid.bpm, parts: l, marks: marks.flatMap((m) => (m.t >= best.start && m.t < best.start + LOOP_BARS * 4 ? [{ ...m, t: m.t - best.start }] : [])) });
    out.push({ file: "Boucle 00 Ensemble.mid", bytes: loop(cut) }, ...cut.flatMap((p, i) => (p.notes.length ? [{ file: `Boucle ${no(i + 1)} ${p.name}.mid`, bytes: loop([p]) }] : [])));
  }
  return out;
}
export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`songMidi: ${m}`); };
  // 120 to the minute, bars read 30 ms late, first bar at 1 s; kick and snare on the beats, hats on the eighths, up to 6 ms off
  const bars = Array.from({ length: 20 }, (_, i) => 1.03 + i * 2), hits = Array.from({ length: 160 }, (_, i): Play => ({ at: 1 + i * 0.25 + ((i * 7) % 5 - 2) * 0.003, d: 0.1, m: i % 2 ? 4 : i % 4 ? 1 : 0, v: 0.9 }));
  const g = gridOf(bars, 120, hits);
  ok(g.tempos.length === 1 && Math.abs(g.bpm - 120) < 0.01 && g.trust > 0.95, `a steady song: ${g.bpm} ${g.trust}`);
  ok(Math.abs(g.beat(1) - 4) < 0.03 && Math.abs(g.beat(3) - 8) < 0.03, `the late bars are put back, one bar comes before: ${g.beat(1)}`);
  const slow = gridOf(Array.from({ length: 20 }, (_, i) => i * 2 + i * i * 0.01), 118, []);
  ok(slow.tempos.length > 10 && slow.tempos[0].bpm > slow.tempos.at(-1)!.bpm && Math.abs(slow.beat(2.01) - 4) < 1e-6, "a band that slows down keeps its own tempo");
  const t = tidy(inBeats([{ at: 1.02, d: 0.4, m: 57, v: 0.8 }, { at: 1.0, d: 0.2, m: 57, v: 0.5 }, { at: 1.26, d: 0.05, m: 58, v: 0.42 }, { at: 1.5, d: 0.5, m: 58, v: 0.9 }], g), { snap: 1, div: 4, key: true }, "8A", false);
  ok(t.map((n) => `${n.m}@${n.t}`).join() === "57@4,58@5", `one note per line, the stray one out, the strong one kept: ${t.map((n) => `${n.m}@${n.t}`).join()}`);
  ok(chordsOf([{ t: 0, d: 4, m: 60, v: 1 }, { t: 0, d: 4, m: 64, v: 1 }, { t: 0, d: 4, m: 57, v: 1 }, { t: 4, d: 2, m: 65, v: 1 }, { t: 4, d: 2, m: 69, v: 1 }, { t: 4, d: 2, m: 72, v: 1 }], [{ t: 0, d: 4, m: 33, v: 1 }, { t: 4, d: 2, m: 41, v: 1 }]).map((x) => `${x.t}${x.text}`).join() === "0Am,4F", "the chords, written when they change");
  const [soft, hard] = midiNotes({ name: "x", bpm: 120, grid: 4, sec: 41, key: null, year: 0, from: "stems", tracks: [{ id: "b", role: "bass", name: "Basse", plays: [{ at: 1, d: 0.4, m: 33, v: 0.3, q: 0.95 }, { at: 2, d: 0.4, m: 35, v: 0.9, q: 0.5 }] }] }, g, { snap: 1, div: 4, key: false })[0].notes;
  ok(soft.v === 0.3 && soft.c === 0.95 && hard.v === 0.9 && hard.c === 0.5, "a note keeps how loud it is and how sure it is, apart");
  const files = midiFiles(midiNotes({ name: "x", bpm: 120, grid: 4, sec: 41, key: null, year: 0, from: "stems", tracks: [{ id: "d", role: "drums", name: "Batterie", plays: hits }, { id: "b", role: "bass", name: "Basse", plays: [{ at: 1, d: 1, m: 33, v: 0.8 }] }] }, g, { snap: 1, div: 4, key: false }), g);
  const back = readMidi(files[0].bytes.slice().buffer);
  ok(files.map((f) => f.file).join() === "00 Tout le morceau.mid,01 Batterie.mid,02 Basse.mid,Boucle 00 Ensemble.mid,Boucle 01 Batterie.mid" && readMidi(files[4].bytes.slice().buffer).parts[0].notes.length === 32 && back.parts.length === 2 && back.parts[1].notes[0].t === 4 && back.parts[0].notes[0].m === 36 && Math.abs(back.bpm - 120) < 0.01, `written, then read again: ${files.map((f) => f.file).join()} ${files[4] && readMidi(files[4].bytes.slice().buffer).parts[0]?.notes.length}`);
}
