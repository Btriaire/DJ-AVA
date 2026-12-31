import type { Note } from "./studioClips";
import { arpeggio, backwards, humanize, legato, loud, quantize, staccato, strum, transpose } from "./studioNotes";

export interface Retouch {
  grid: number;
  tight: number;
  swing: number;
  human: number;
  pitch: number;
  force: number;
  gate: number;
  legato: boolean;
  back: boolean;
  strum: number;
  arp: 0 | "up" | "down" | "updown" | "rand";
}

export const FLAT: Retouch = {
  grid: 0.25,
  tight: 0,
  swing: 0,
  human: 0,
  pitch: 0,
  force: 0,
  gate: 1,
  legato: false,
  back: false,
  strum: 0,
  arp: 0
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function allPick(n: number): ReadonlySet<number> {
  const s = new Set<number>();
  for (let i = 0; i < n; i++) s.add(i);
  return s;
}

export function isFlat(r: Retouch): boolean {
  return (
    r.grid === FLAT.grid &&
    r.tight === FLAT.tight &&
    r.swing === FLAT.swing &&
    r.human === FLAT.human &&
    r.pitch === FLAT.pitch &&
    r.force === FLAT.force &&
    r.gate === FLAT.gate &&
    r.legato === FLAT.legato &&
    r.back === FLAT.back &&
    r.strum === FLAT.strum &&
    r.arp === FLAT.arp
  );
}

export function retouch(notes: readonly Note[], turn: number, r: Retouch, seed: number, drums = false): Note[] {
  let out: Note[] = notes.map(n => ({ at: n.at, len: n.len, midi: n.midi, vel: n.vel }));
  const rand = mulberry32(seed);

  if (r.back) out = backwards(out, allPick(out.length), turn);

  if (!drums) {
    const arp = r.arp;
    if (arp !== 0) out = arpeggio(out, allPick(out.length), r.grid, arp, rand);
    if (r.pitch !== 0) out = transpose(out, allPick(out.length), r.pitch);
    if (r.legato) out = legato(out, allPick(out.length), turn);
    else if (r.gate !== 1) out = staccato(out, allPick(out.length), r.gate);
  }

  if (r.tight > 0) out = quantize(out, allPick(out.length), r.grid, r.tight, r.swing);
  if (!drums && r.strum !== 0) out = strum(out, allPick(out.length), r.strum);
  if (r.human !== 0) out = humanize(out, allPick(out.length), r.human * 0.06, r.human * 0.25, rand);
  if (r.force !== 0) out = loud(out, allPick(out.length), r.force);

  const maxAt = Math.max(0, turn - 0.01);
  out = out.map(n => ({
    at: Math.min(maxAt, Math.max(0, n.at)),
    len: Math.max(0.03, n.len),
    midi: n.midi,
    vel: n.vel
  }));
  out.sort((a, b) => a.at - b.at || a.midi - b.midi);
  return out;
}

export function loudSpans(data: ArrayLike<number>, per: number, o: { floor: number; hush: number; keep: number }): { at: number; len: number }[] {
  const n = data.length;
  if (n === 0 || !(per > 0)) return [];

  let max = 0;
  for (let i = 0; i < n; i++) {
    const v = data[i];
    if (v > max) max = v;
  }
  if (!(max > 0)) return [];

  const th = max * o.floor;
  const raw: { s: number; e: number }[] = [];
  let i = 0;
  while (i < n) {
    while (i < n && !(data[i] > th)) i++;
    if (i >= n) break;
    const s = i;
    while (i < n && data[i] > th) i++;
    raw.push({ s, e: i });
  }
  if (raw.length === 0) return [];

  const filled: { s: number; e: number }[] = [];
  for (const sp of raw) {
    if (filled.length > 0) {
      const last = filled[filled.length - 1];
      if ((sp.s - last.e) / per < o.hush) {
        last.e = sp.e;
        continue;
      }
    }
    filled.push({ s: sp.s, e: sp.e });
  }

  const kept = filled.filter(sp => (sp.e - sp.s) / per >= 0.1);
  if (kept.length === 0) return [];

  const total = n / per;
  const keep = Math.max(0, o.keep);
  const widened = kept.map(sp => {
    const at = Math.max(0, sp.s / per - keep);
    const end = Math.min(total, sp.e / per + keep);
    return { at, len: Math.max(0, end - at) };
  });

  const merged: { at: number; len: number }[] = [];
  for (const sp of widened) {
    if (merged.length > 0) {
      const last = merged[merged.length - 1];
      const end = last.at + last.len;
      if (sp.at <= end + 1e-12) {
        last.len = Math.max(end, sp.at + sp.len) - last.at;
        continue;
      }
    }
    merged.push({ at: sp.at, len: sp.len });
  }
  return merged;
}

export function hitTimes(data: ArrayLike<number>, per: number, sense: number, gap = 0.2): number[] {
  const n = data.length;
  if (n < 2 || !(per > 0)) return [];

  let max = 0;
  for (let i = 0; i < n; i++) {
    const v = data[i];
    if (v > max) max = v;
  }
  if (!(max > 0)) return [];

  const th = (1 - sense) * 0.5 * max;
  const end = n / per;
  const minGap = Math.max(0, gap);
  const hits: number[] = [];
  let last = -Infinity;

  for (let i = 1; i < n; i++) {
    const rise = data[i] - data[i - 1];
    if (!(rise > th)) continue;
    const t = i / per;
    if (t <= 0 || t >= end) continue;
    if (t - last < minGap - 1e-12) continue;
    hits.push(t);
    last = t;
  }
  return hits;
}

export function selfTest(): void {
  const chk = (ok: boolean, msg: string): void => {
    if (!ok) throw new Error(msg);
  };

  const base: Note[] = [
    { at: 0.12, len: 0.5, midi: 60, vel: 0.8 },
    { at: 1.03, len: 0.25, midi: 64, vel: 0.6 },
    { at: 2.48, len: 0.4, midi: 67, vel: 0.7 }
  ];
  const turn = 8;
  const snap = base.map(n => ({ ...n }));

  const flat = retouch(base, turn, FLAT, 7);
  chk(
    flat.length === base.length &&
      flat.every((n, i) => {
        const b = base[i];
        return n.at === b.at && n.len === b.len && n.midi === b.midi && n.vel === b.vel;
      }),
    "FLAT doit conserver les notes"
  );
  chk(isFlat(FLAT), "FLAT doit être plat");

  const changed = retouch(
    base,
    turn,
    { ...FLAT, pitch: 7, human: 0.5, force: 5, tight: 0.5, gate: 0.5, back: true, strum: 0.05, arp: "up" },
    3
  );
  chk(changed.length === base.length, "Le nombre de notes doit rester stable");
  chk(
    base.every((n, i) => {
      const b = snap[i];
      return n.at === b.at && n.len === b.len && n.midi === b.midi && n.vel === b.vel;
    }),
    "L'entrée ne doit pas changer"
  );

  const drumR: Retouch = { ...FLAT, pitch: 12, arp: "up", strum: 0.1, gate: 0.5, legato: true };
  const drums = retouch(base, turn, drumR, 5, true);
  const baseMidi = base.map(n => n.midi).sort((a, b) => a - b);
  const drumMidi = drums.map(n => n.midi).sort((a, b) => a - b);
  chk(baseMidi.length === drumMidi.length && baseMidi.every((m, i) => m === drumMidi[i]), "Batterie: midi conservé");

  const trans = retouch(base, turn, { ...FLAT, pitch: 5 }, 1);
  chk(trans.length === base.length && trans.every((n, i) => n.midi === base[i].midi + 5), "Transposition");

  const q = retouch(base, turn, { ...FLAT, tight: 1 }, 1);
  chk(q.every(n => Math.abs(n.at * 4 - Math.round(n.at * 4)) < 1e-9), "Quantification sur grille 0.25");

  const rnd: Retouch = { ...FLAT, human: 1, arp: "rand", strum: 0.05 };
  const a = retouch(base, turn, rnd, 42);
  const b = retouch(base, turn, rnd, 42);
  chk(
    a.length === b.length &&
      a.every((n, i) => {
        const m = b[i];
        return n.at === m.at && n.len === m.len && n.midi === m.midi && n.vel === m.vel;
      }),
    "Même graine, même résultat"
  );

  const per = 4;
  const data = [0.9, 0.9, 0, 0.9, 0.9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const spans = loudSpans(data, per, { floor: 0.5, hush: 0.5, keep: 0.25 });
  chk(
    spans.length === 1 && Math.abs(spans[0].at) < 1e-9 && Math.abs(spans[0].len - 1.5) < 1e-9,
    "Spans fusionnés et élargis"
  );

  const none = loudSpans([0, 0, 0, 0], per, { floor: 0.5, hush: 0.2, keep: 0.1 });
  chk(none.length === 0, "Silence => aucun span");

  const hitData = [0, 0.2, 0.9, 0.9, 0.1, 0.1, 1, 0.1, 0, 0];
  const hits = hitTimes(hitData, 10, 0.5, 0.2);
  chk(hits.length >= 2 && Math.abs(hits[0] - 0.2) < 1e-9 && Math.abs(hits[1] - 0.6) < 1e-9, "Hits détectés");
}
