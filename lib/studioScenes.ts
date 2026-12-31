import { cut, newId, type Clip, type Lane, type Section } from "./studioClips";

const EPS = 1e-9;
const NOW_EPS = 1e-6;

export interface Turn { at: number; lane: string; cell: number | null }
export type Now = Record<string, number | null>;

function sortTurns(ts: Turn[]): Turn[] {
  return ts.slice().sort((a, b) => a.at - b.at || (a.lane < b.lane ? -1 : a.lane > b.lane ? 1 : 0));
}

export function nextBar(beat: number, wait: number): number {
  if (wait <= 0) return beat;
  const n = Math.ceil((beat - 0.02) / wait);
  const v = n * wait;
  return Math.abs(v) < 1e-12 ? 0 : v;
}

export function nowAt(turns: readonly Turn[], beat: number): Now {
  const now: Now = {};
  const best: Record<string, number> = {};
  for (const t of turns) {
    if (t.at <= beat + NOW_EPS) {
      const prev: number | undefined = best[t.lane];
      if (prev === undefined || t.at >= prev) {
        best[t.lane] = t.at;
        now[t.lane] = t.cell;
      }
    }
  }
  return now;
}

export function launch(turns: readonly Turn[], lane: string, cell: number | null, at: number): Turn[] {
  const now = nowAt(turns, at);
  const had = Object.prototype.hasOwnProperty.call(now, lane);
  const current = now[lane];
  const effective = had && current === cell ? null : cell;
  const kept: Turn[] = [];
  for (const t of turns) {
    if (t.lane === lane && t.at >= at - EPS) continue;
    kept.push({ ...t });
  }
  kept.push({ at, lane, cell: effective });
  return sortTurns(kept);
}

export function scene(turns: readonly Turn[], lanes: readonly string[], cell: number, at: number): Turn[] {
  const set = new Set(lanes);
  const kept: Turn[] = [];
  for (const t of turns) {
    if (set.has(t.lane) && t.at >= at - EPS) continue;
    kept.push({ ...t });
  }
  for (const lane of set) kept.push({ at, lane, cell });
  return sortTurns(kept);
}

export function hush(turns: readonly Turn[], lanes: readonly string[], at: number): Turn[] {
  const set = new Set(lanes);
  const kept: Turn[] = [];
  for (const t of turns) {
    if (set.has(t.lane) && t.at >= at - EPS) continue;
    kept.push({ ...t });
  }
  for (const lane of set) kept.push({ at, lane, cell: null });
  return sortTurns(kept);
}

export function filled(lanes: readonly Lane[], sections: readonly Section[]): boolean[][] {
  const out: boolean[][] = [];
  for (const lane of lanes) {
    const row: boolean[] = [];
    for (const sec of sections) {
      let ok = false;
      const secEnd = sec.at + sec.len;
      for (const c of lane.clips) {
        if (c.mute === true) continue;
        const lo = Math.max(c.at, sec.at);
        const hi = Math.min(c.at + c.len, secEnd);
        if (hi - lo > 0.05) { ok = true; break; }
      }
      row.push(ok);
    }
    out.push(row);
  }
  return out;
}

function cutAt(c: Clip, t: number): Clip[] {
  if (t <= c.at + EPS || t >= c.at + c.len - EPS) return [c];
  return cut(c, t);
}

function sliceClip(c: Clip, a: number, b: number): Clip[] {
  const out: Clip[] = [];
  if (b - a <= EPS) return out;
  if (c.at + c.len <= a + EPS || c.at >= b - EPS) return out;
  for (const p of cutAt(c, a)) {
    for (const q of cutAt(p, b)) {
      const s = Math.max(q.at, a);
      const e = Math.min(q.at + q.len, b);
      if (e - s > EPS) out.push({ ...q, at: s, len: e - s });
    }
  }
  return out;
}

export function write(lanes: readonly Lane[], sections: readonly Section[], turns: readonly Turn[], end: number): Lane[] {
  const out: Lane[] = [];
  for (const lane of lanes) {
    const lt = turns.filter(t => t.lane === lane.id).slice().sort((a, b) => a.at - b.at);
    const written: Clip[] = [];
    for (let i = 0; i < lt.length; i++) {
      const tr = lt[i];
      if (tr.cell === null) continue;
      const sec = sections[tr.cell];
      if (!sec || sec.len <= EPS) continue;
      const nextAt = i + 1 < lt.length ? lt[i + 1].at : end;
      const from = Math.max(0, tr.at);
      const to = Math.min(end, nextAt);
      if (to - from <= EPS) continue;
      const pat: Clip[] = [];
      for (const c of lane.clips.slice().sort((a, b) => a.at - b.at)) {
        for (const p of sliceClip(c, sec.at, sec.at + sec.len)) {
          pat.push({ ...p, at: p.at - sec.at });
        }
      }
      if (pat.length === 0) continue;
      const period = sec.len;
      const count = Math.ceil((to - from) / period);
      for (let k = 0; k < count; k++) {
        const base = from + k * period;
        if (base >= to - EPS) break;
        for (const p of pat) {
          const at = base + p.at;
          if (at >= to - EPS) continue;
          const tmp: Clip = { ...p, id: newId(), at, len: p.len };
          for (const q of cutAt(tmp, to)) {
            const s = Math.max(q.at, at, 0);
            const e = Math.min(q.at + q.len, to, end);
            if (e - s > EPS) written.push({ ...q, id: newId(), at: s, len: e - s });
          }
        }
      }
    }
    written.sort((a, b) => a.at - b.at || a.len - b.len);
    out.push({ ...lane, clips: written });
  }
  return out;
}

// a loop that is late (the window froze) takes up again at its next turn, in time: never all the missed turns at once
export const caughtUp = (next: number, len: number, now: number): number => (next >= now - 0.05 ? next : next + Math.ceil((now - next) / len) * len);

export function selfTest(): void {
  if (caughtUp(10, 2, 9.5) !== 10 || caughtUp(10, 2, 15) !== 16 || caughtUp(10, 2, 10.02) !== 10) throw new Error("studioScenes: a late loop takes up again in time");
  const check = (ok: boolean, msg: string): void => {
    if (!ok) throw new Error(msg);
  };
  const mk = (at: number, len: number, mute?: boolean): Clip =>
    mute === undefined
      ? { id: newId(), at, len, turn: 0 }
      : { id: newId(), at, len, turn: 0, mute };

  check(nextBar(4.01, 4) === 4, "barre suivante 4.01");
  check(nextBar(4.1, 4) === 8, "barre suivante 4.1");
  check(nextBar(7, 0) === 7, "barre suivante sans attente");

  const base: Turn[] = [
    { at: 0, lane: "A", cell: 0 },
    { at: 8, lane: "A", cell: 1 },
    { at: 0, lane: "B", cell: null },
  ];
  const n4 = nowAt(base, 4);
  check(n4.A === 0 && n4.B === null, "maintenant 4");
  check(nowAt(base, 8).A === 1, "maintenant 8");

  let t = launch([], "A", 0, 0);
  check(nowAt(t, 0).A === 0, "lancement simple");
  t = launch(t, "A", 0, 4);
  check(nowAt(t, 4).A === null && t.length === 2, "bascule");

  let t2 = launch([], "A", 0, 0);
  t2 = launch(t2, "A", 1, 8);
  t2 = launch(t2, "A", 2, 4);
  check(nowAt(t2, 8).A === 2, "lancement remplace");
  check(t2.filter(x => x.lane === "A" && x.at >= 8).length === 0, "lancement supprime la suite");

  let t3 = launch([], "A", 0, 0);
  t3 = scene(t3, ["A", "B"], 0, 4);
  check(nowAt(t3, 4).A === 0 && nowAt(t3, 4).B === 0, "scene sans bascule");
  t3 = hush(t3, ["A", "B"], 8);
  const nh = nowAt(t3, 8);
  check(nh.A === null && nh.B === null, "silence");

  const secs: Section[] = [
    { id: newId(), label: "A", at: 0, len: 8 },
    { id: newId(), label: "B", at: 8, len: 8 },
    { id: newId(), label: "C", at: 16, len: 8 },
  ];
  const fillLane: Lane = { id: "F", clips: [mk(0, 8), mk(8, 8, true), mk(16, 0.04)] };
  const f = filled([fillLane], secs);
  check(f[0][0] === true && f[0][1] === false && f[0][2] === false, "rempli");

  const laneW: Lane = { id: "W", clips: [mk(0, 8)] };
  const original = laneW.clips[0];
  const wt = launch([], "W", 0, 0);
  const res = write([laneW], [secs[0]], wt, 20);
  const wc = res[0].clips;
  check(wc.length === 3, "ecriture 3 clips");
  check(wc[0].at === 0 && wc[0].len === 8, "ecriture clip 0");
  check(wc[1].at === 8 && wc[1].len === 8, "ecriture clip 1");
  check(wc[2].at === 16 && wc[2].len === 4, "ecriture clip 2");
  check(wc.every(c => c.id !== original.id), "ecriture nouveaux ids");
  let cursor = 0;
  let noHole = true;
  for (const c of wc) {
    if (Math.abs(c.at - cursor) > EPS) noHole = false;
    cursor = c.at + c.len;
    if (cursor > 20 + EPS) noHole = false;
  }
  check(noHole && Math.abs(cursor - 20) < EPS, "ecriture sans trou");
  check(laneW.clips.length === 1 && laneW.clips[0].id === original.id && wt.length === 1, "ecriture pure");

  const laneA: Lane = { id: "A", clips: [mk(0, 4)] };
  const laneB: Lane = { id: "B", clips: [mk(0, 4)] };
  const laneC: Lane = { id: "C", clips: [mk(0, 4)] };
  const sec4: Section = { id: newId(), label: "S", at: 0, len: 4 };
  let tt = launch([], "A", 0, 0);
  tt = launch(tt, "B", 0, 4);
  const r2 = write([laneA, laneB, laneC], [sec4], tt, 10);
  check(r2[0].clips.length === 3 && r2[1].clips.length === 2, "ecriture deux pistes");
  check(r2[1].clips[0].at === 4 && r2[2].clips.length === 0, "ecriture tours differents");
}
