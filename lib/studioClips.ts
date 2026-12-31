// The blocks of the studio, as in Logic Pro: what is on the tracks, in beats, and every way to move, cut, repeat, copy and join them. Pure: nothing is changed in place.
import type { Shape } from "./studioBeats";

export interface Note { at: number; len: number; midi: number; vel: number }
export interface Clip { id: string; at: number; len: number; turn: number; name?: string; mute?: boolean; notes?: Note[]; src?: string; off?: number; gain?: number; up?: number; in?: number; out?: number; drum?: { beat: string; shape: Shape; seed: number } }
export interface Lane { id: string; clips: Clip[] }
export interface Section { id: string; label: string; at: number; len: number }
export interface Board { from: number; rows: { row: number; clip: Clip }[] }

export const newId = () => crypto.randomUUID();
const EPS = 1e-6;

type EditResult = { lanes: Lane[]; ids: string[] };
type SectionResult = { lanes: Lane[]; sections: Section[] };

const mod = (x: number, m: number): number => ((x % m) + m) % m;

const cloneClip = (c: Clip): Clip => {
  const r: Clip = { ...c };
  if (c.notes !== undefined) r.notes = c.notes.map(n => ({ ...n }));
  return r;
};

const moveAt = (c: Clip, at: number): Clip => {
  const r = cloneClip(c);
  r.at = at;
  return r;
};

const inSection = (c: Clip, s: Section): boolean =>
  c.at >= s.at - EPS && c.at < s.at + s.len - EPS;

const sectionOf = (c: Clip, sections: Section[]): number => {
  for (let i = 0; i < sections.length; i++) {
    if (inSection(c, sections[i])) return i;
  }
  return -1;
};

export function passes(c: Clip): { at: number; skip: number; len: number }[] {
  const out: { at: number; skip: number; len: number }[] = [];
  if (c.len <= EPS) return out;
  if (c.turn <= EPS) return [{ at: c.at, skip: 0, len: c.len }];
  let offset = 0;
  while (offset < c.len - EPS) {
    const seg = Math.min(c.turn, c.len - offset);
    out.push({ at: c.at + offset, skip: 0, len: seg });
    offset += seg;
    if (seg <= EPS) break;
  }
  return out;
}

export function cut(c: Clip, t: number): Clip[] {
  const start = c.at;
  const end = c.at + c.len;
  if (t <= start + EPS || t >= end - EPS) return [c];

  const d = t - start;

  // Left piece keeps the original id.
  const left = cloneClip(c);
  left.len = d;
  left.turn = Math.min(c.turn, d);
  delete left.out;

  // Right piece gets a new id.
  const right = cloneClip(c);
  right.id = newId();
  right.at = t;
  right.len = c.len - d;
  delete right.in;

  // Degenerate turn: treat as a single pass.
  if (c.turn <= EPS) {
    if (c.src !== undefined) {
      right.off = (c.off ?? 0) + d;
    } else if (c.notes !== undefined) {
      right.notes = c.notes.map(n => ({ ...n, at: n.at - d }));
    }
    right.turn = Math.max(0, c.turn - d);
    return [left, right];
  }

  // Audio content.
  if (c.src !== undefined) {
    const repeat = c.len > c.turn + EPS;
    const off = c.off ?? 0;

    if (!repeat) {
      right.off = off + d;
      right.turn = c.turn - d;
      return [left, right];
    }

    const rem = mod(d, c.turn);
    if (rem <= EPS || c.turn - rem <= EPS) {
      right.off = off;
      right.turn = c.turn;
      return [left, right];
    }

    const remainTurn = c.turn - rem;
    const totalRight = c.len - d;
    const firstLen = Math.min(remainTurn, totalRight);

    right.len = firstLen;
    right.turn = remainTurn;
    right.off = off + rem;

    const rest = totalRight - firstLen;
    if (rest <= EPS) return [left, right];

    const second = cloneClip(c);
    second.id = newId();
    second.at = t + firstLen;
    second.len = rest;
    second.turn = c.turn;
    second.off = off;
    delete second.in;

    return [left, right, second];
  }

  // Note content.
  const notes = c.notes;
  const repeat = c.len > c.turn + EPS;
  const rem = mod(d, c.turn);

  if (rem <= EPS || c.turn - rem <= EPS) {
    right.turn = c.turn;
    return [left, right];
  }

  if (!repeat) {
    right.turn = c.turn - d;
    if (notes !== undefined) {
      right.notes = notes.map(n => ({ ...n, at: n.at - d }));
    }
    return [left, right];
  }

  right.turn = c.turn;
  if (notes !== undefined) {
    right.notes = notes.map(n => ({ ...n, at: mod(n.at - d, c.turn) }));
  }
  return [left, right];
}

export function head(c: Clip, t: number): Clip {
  const end = c.at + c.len;
  if (Math.abs(t - c.at) < EPS || t >= end - EPS) return c;

  let d = t - c.at;
  const repeats = c.len > c.turn + EPS && c.turn > EPS;

  if (repeats) {
    const maxK = Math.floor((c.len - EPS) / c.turn);
    let k = Math.round(d / c.turn);
    if (k > maxK) k = maxK;
    if (k === 0) return c;
    const dd = k * c.turn;
    const r = cloneClip(c);
    r.at = c.at + dd;
    r.len = c.len - dd;
    return r;
  }

  if (c.src !== undefined) d = Math.max(d, -(c.off ?? 0)); // nothing exists before the start of the sound
  const r = cloneClip(c);
  r.at = c.at + d;
  r.len = c.len - d;
  r.turn = Math.max(0, c.turn - d);

  if (c.notes !== undefined) {
    r.notes = c.notes.map(n => ({ ...n, at: n.at - d }));
  }
  if (c.src !== undefined) {
    r.off = Math.max(0, (c.off ?? 0) + d);
  }
  return r;
}

export function tail(c: Clip, end: number): Clip {
  const len = Math.max(0.25, end - c.at);
  const r = cloneClip(c);
  r.len = len;
  r.turn = len;
  return r;
}

export function loopTo(c: Clip, end: number): Clip {
  const len = Math.max(0.25, end - c.at);
  const r = cloneClip(c);
  r.len = len;
  return r;
}

const unrollNotes = (c: Clip): Clip => {
  const len = c.len;
  const turn = c.turn;
  const notes: Note[] = [];
  const src = c.notes ?? [];
  const repeats = turn > EPS && len > turn + EPS;

  if (repeats) {
    for (const n of src) {
      const base = mod(n.at, turn);
      for (let at = base; at < len - EPS; at += turn) {
        const noteLen = Math.min(n.len, len - at);
        if (noteLen > EPS) {
          notes.push({ at, len: noteLen, midi: n.midi, vel: n.vel });
        }
      }
    }
  } else {
    for (const n of src) {
      if (n.at < -EPS || n.at >= len - EPS) continue;
      const at = Math.max(0, n.at);
      const noteLen = Math.min(n.len, len - at);
      if (noteLen > EPS) {
        notes.push({ at, len: noteLen, midi: n.midi, vel: n.vel });
      }
    }
  }

  const r = cloneClip(c);
  r.turn = len;
  r.notes = notes;
  return r;
};

const unrollAudio = (c: Clip): Clip[] => {
  const ps = passes(c);
  const out: Clip[] = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const r = cloneClip(c);
    if (i > 0) r.id = newId();
    r.at = p.at;
    r.len = p.len;
    r.turn = c.turn;
    out.push(r);
  }
  return out;
};

export function unroll(c: Clip): Clip[] {
  if (c.src !== undefined) return unrollAudio(c);
  return [unrollNotes(c)];
}

export function join(list: Clip[]): Clip | null {
  if (list.length === 0) return null;
  for (const c of list) {
    if (c.src !== undefined) return null;
  }

  let start = Infinity;
  let end = -Infinity;
  for (const c of list) {
    start = Math.min(start, c.at);
    end = Math.max(end, c.at + c.len);
  }
  if (!isFinite(start) || !isFinite(end)) return null;

  const notes: Note[] = [];
  for (const c of list) {
    const up = c.up ?? 0;
    const parts = unroll(c);
    for (const u of parts) {
      for (const n of u.notes ?? []) {
        const at = u.at + n.at - start;
        if (at < -EPS || at >= end - start - EPS) continue;
        const noteLen = Math.min(n.len, end - start - at);
        if (noteLen <= EPS) continue;
        notes.push({ at, len: noteLen, midi: n.midi + up, vel: n.vel });
      }
    }
  }

  notes.sort((a, b) => a.at - b.at || a.midi - b.midi);

  const base = list[0];
  const r = cloneClip(base);
  r.at = start;
  r.len = end - start;
  r.turn = end - start;
  r.notes = notes;
  delete r.up;
  delete r.src;
  return r;
}

export function shift(
  lanes: Lane[],
  ids: string[],
  dBeat: number,
  dRow: number,
  ok: (from: number, to: number) => boolean
): Lane[] {
  const idSet = new Set(ids);
  if (idSet.size === 0 || lanes.length === 0) return lanes;

  let minAt = Infinity;
  let minLane = Infinity;
  let maxLane = -Infinity;
  let any = false;

  for (let i = 0; i < lanes.length; i++) {
    for (const c of lanes[i].clips) {
      if (!idSet.has(c.id)) continue;
      any = true;
      minAt = Math.min(minAt, c.at);
      minLane = Math.min(minLane, i);
      maxLane = Math.max(maxLane, i);
    }
  }
  if (!any) return lanes;

  let dB = dBeat;
  const floor = Math.min(0, minAt); // a sound that starts before the first beat may stay there
  if (minAt + dB < floor) dB = floor - minAt;

  let dR = dRow;
  const minShift = -minLane;
  const maxShift = lanes.length - 1 - maxLane;
  if (dR < minShift) dR = minShift;
  if (dR > maxShift) dR = maxShift;

  if (dR !== 0) {
    let okAll = true;
    for (let i = 0; i < lanes.length && okAll; i++) {
      for (const c of lanes[i].clips) {
        if (!idSet.has(c.id)) continue;
        if (!ok(i, i + dR)) {
          okAll = false;
          break;
        }
      }
    }
    if (!okAll) dR = 0;
  }

  const out: Lane[] = lanes.map(l => ({ ...l, clips: [] as Clip[] }));
  for (let i = 0; i < lanes.length; i++) {
    for (const c of lanes[i].clips) {
      if (!idSet.has(c.id)) {
        out[i].clips.push(c);
      } else {
        const to = i + dR;
        out[to].clips.push(moveAt(c, c.at + dB));
      }
    }
  }

  for (const l of out) l.clips.sort((a, b) => a.at - b.at);
  return out;
}

export function copy(lanes: Lane[], ids: string[]): Board | null {
  const idSet = new Set(ids);
  const picked: { lane: number; clip: Clip }[] = [];

  for (let i = 0; i < lanes.length; i++) {
    for (const c of lanes[i].clips) {
      if (idSet.has(c.id)) picked.push({ lane: i, clip: c });
    }
  }
  if (picked.length === 0) return null;

  let from = Infinity;
  let minLane = Infinity;
  for (const p of picked) {
    from = Math.min(from, p.clip.at);
    minLane = Math.min(minLane, p.lane);
  }

  const rows = picked
    .map(p => ({ row: p.lane - minLane, clip: cloneClip(p.clip) }))
    .sort((a, b) => a.row - b.row || a.clip.at - b.clip.at);

  return { from, rows };
}

export function paste(
  lanes: Lane[],
  b: Board,
  at: number,
  row: number,
  ok: (clip: Clip, row: number) => boolean
): EditResult {
  const out: Lane[] = lanes.map(l => ({ ...l, clips: [...l.clips] }));
  const ids: string[] = [];

  for (const r of b.rows) {
    const target = row + r.row;
    if (target < 0 || target >= out.length) continue;

    const c = cloneClip(r.clip);
    c.id = newId();
    c.at = at + (r.clip.at - b.from);

    if (!ok(c, target)) continue;

    out[target].clips.push(c);
    ids.push(c.id);
  }

  for (const l of out) l.clips.sort((a, b) => a.at - b.at);
  return { lanes: out, ids };
}

export function again(lanes: Lane[], ids: string[], n: number): EditResult {
  const idSet = new Set(ids);
  const selected: { lane: number; clip: Clip }[] = [];
  let minAt = Infinity;
  let maxEnd = -Infinity;

  for (let i = 0; i < lanes.length; i++) {
    for (const c of lanes[i].clips) {
      if (!idSet.has(c.id)) continue;
      selected.push({ lane: i, clip: c });
      minAt = Math.min(minAt, c.at);
      maxEnd = Math.max(maxEnd, c.at + c.len);
    }
  }

  const count = Math.floor(n);
  if (selected.length === 0 || count <= 0) return { lanes, ids: [] };

  const span = maxEnd - minAt;
  if (span <= EPS) return { lanes, ids: [] };

  const out: Lane[] = lanes.map(l => ({ ...l, clips: [...l.clips] }));
  const newIds: string[] = [];

  for (let k = 1; k <= count; k++) {
    for (const s of selected) {
      const c = cloneClip(s.clip);
      c.id = newId();
      c.at = s.clip.at + k * span;
      out[s.lane].clips.push(c);
      newIds.push(c.id);
    }
  }

  for (const l of out) l.clips.sort((a, b) => a.at - b.at);
  return { lanes: out, ids: newIds };
}

export function drop(lanes: Lane[], ids: string[]): Lane[] {
  const idSet = new Set(ids);
  return lanes.map(l => ({ ...l, clips: l.clips.filter(c => !idSet.has(c.id)) }));
}

export function change(
  lanes: Lane[],
  ids: string[],
  f: (c: Clip) => Clip | Clip[]
): Lane[] {
  const idSet = new Set(ids);

  return lanes.map(l => {
    const clips: Clip[] = [];
    for (const c of l.clips) {
      if (!idSet.has(c.id)) {
        clips.push(c);
        continue;
      }
      const r = f(c);
      if (Array.isArray(r)) {
        for (const x of r) clips.push(x);
      } else {
        clips.push(r);
      }
    }
    clips.sort((a, b) => a.at - b.at);
    return { ...l, clips };
  });
}

// every clip that crosses one of these beats is cut there
const cutAt = (lanes: Lane[], ...points: number[]): Lane[] =>
  lanes.map(l => ({ ...l, clips: points.reduce<Clip[]>((all, t) => all.flatMap(c => cut(c, t)), l.clips) }));

export function window(lane: Lane, a: number, b: number): Clip[] {
  return cutAt([lane], a, b)[0].clips
    .filter(c => c.at >= a - EPS && c.at < b - EPS)
    .map(c => ({ ...cloneClip(c), id: newId() }));
}

export function hole(lanes: Lane[], a: number, b: number): Lane[] {
  if (b - a <= EPS) return lanes;
  return cutAt(lanes, a, b).map(l => ({
    ...l,
    clips: l.clips.flatMap(c => (c.at < a - EPS ? [c] : c.at < b - EPS ? [] : [moveAt(c, c.at - (b - a))])),
  }));
}

export function gap(lanes: Lane[], at: number, d: number): Lane[] {
  if (Math.abs(d) <= EPS) return lanes;
  return cutAt(lanes, at).map(l => ({ ...l, clips: l.clips.map(c => (c.at >= at - EPS ? moveAt(c, c.at + d) : c)) }));
}

export function moveSection(
  lanes: Lane[],
  sections: Section[],
  i: number,
  j: number
): SectionResult {
  const n = sections.length;
  if (i < 0 || i >= n || j < 0 || j >= n || i === j) return { lanes, sections };

  let anchor = Infinity;
  for (const s of sections) anchor = Math.min(anchor, s.at);

  const order: number[] = [];
  for (let k = 0; k < n; k++) {
    if (k !== i) order.push(k);
  }
  order.splice(j, 0, i);

  const delta = new Array<number>(n).fill(0);
  const resultSections: Section[] = [];
  let pos = anchor;

  for (const idx of order) {
    const s = sections[idx];
    delta[idx] = pos - s.at;
    resultSections.push({ ...s, at: pos });
    pos += s.len;
  }

  const outLanes = cutAt(lanes, ...sections.flatMap(x => [x.at, x.at + x.len])).map(lane => {
    const clips = lane.clips.map(c => {
      const idx = sectionOf(c, sections);
      if (idx < 0) return c;
      const d = delta[idx];
      if (Math.abs(d) <= EPS) return c;
      return moveAt(c, c.at + d);
    });
    clips.sort((a, b) => a.at - b.at);
    return { ...lane, clips };
  });

  return { lanes: outLanes, sections: resultSections };
}

export function twinSection(lanes: Lane[], sections: Section[], i: number): SectionResult {
  const s = sections[i];
  if (!s) return { lanes, sections };
  const end = s.at + s.len, copy = lanes.map(l => window(l, s.at, end).map(c => moveAt(c, c.at + s.len)));
  return {
    lanes: gap(lanes, end, s.len).map((l, k) => ({ ...l, clips: [...l.clips, ...copy[k]].sort((a, b) => a.at - b.at) })),
    sections: sections.flatMap((x, k) => (k === i ? [x, { ...x, id: newId(), at: end }] : [k > i ? { ...x, at: x.at + s.len } : x])),
  };
}

export function dropSection(lanes: Lane[], sections: Section[], i: number): SectionResult {
  const s = sections[i];
  if (!s) return { lanes, sections };
  return {
    lanes: hole(lanes, s.at, s.at + s.len),
    sections: sections.flatMap((x, k) => (k === i ? [] : [k > i ? { ...x, at: x.at - s.len } : x])),
  };
}

export const endOf = (lanes: Lane[]): number => Math.max(0, ...lanes.flatMap(l => l.clips.map(c => c.at + c.len)));

export function selfTest(): void {
  const bad=(m:string):never=>{throw new Error("studioClips: "+m)};
  const eq=(a:number,b:number,m:string)=>{if(Math.abs(a-b)>1e-6)bad(m)};
  const must=(c:boolean,m:string)=>{if(!c)bad(m)};
  const nl:Clip={id:"nl",at:10,len:12,turn:4,notes:[{at:0,len:1,midi:60,vel:1},{at:1,len:2,midi:62,vel:1},{at:3,len:1,midi:64,vel:1}]};
  const cl=cut(nl,11); must(cl.length===2,"cut notes parts"); eq(cl[0].len,1,"cut left len"); eq(cl[0].turn,1,"cut left turn"); eq(cl[1].at,11,"cut right at"); eq(cl[1].len,11,"cut right len"); eq(cl[1].turn,4,"cut right turn");
  eq(cl[1].notes!.find(n=>n.midi===60)!.at,3,"rot60"); eq(cl[1].notes!.find(n=>n.midi===62)!.at,0,"rot62"); eq(cl[1].notes!.find(n=>n.midi===64)!.at,2,"rot64");
  const al:Clip={id:"al",at:0,len:10,turn:4,src:"a",off:2};
  const ca=cut(al,1); must(ca.length===3&&ca.every(x=>x.src==="a"),"cut audio 3"); eq(ca[0].len,1,"ca0 len"); eq(ca[0].turn,1,"ca0 turn"); eq(ca[1].at,1,"ca1 at"); eq(ca[1].len,3,"ca1 len"); eq(ca[1].off??-1,3,"ca1 off"); eq(ca[2].at,4,"ca2 at"); eq(ca[2].len,6,"ca2 len"); eq(ca[2].off??-1,2,"ca2 off"); eq(ca[2].turn,4,"ca2 turn");
  const cm=cut(al,4); must(cm.length===2,"cut mult parts"); eq(cm[1].len,6,"cut mult len"); eq(cm[1].off??-1,2,"cut mult off");
  const nr:Clip={id:"nr",at:5,len:4,turn:10,notes:[{at:3,len:1,midi:70,vel:1}],src:"x",off:1};
  const cn=cut(nr,7); eq(cn[0].len,2,"cn left len"); eq(cn[1].len,2,"cn right len"); eq(cn[1].turn,8,"cn right turn"); eq(cn[1].off??-1,3,"cn right off");
  const c0:Clip={id:"c0",at:5,len:4,turn:4,notes:[{at:3,len:1,midi:61,vel:1}],src:"s",off:2};
  const hl=head(c0,2); eq(hl.at,3,"hl at"); eq(hl.len,6,"hl len"); eq(hl.turn,6,"hl turn"); const hm=head({...c0,src:undefined},2); eq(hm.at,2,"hm at"); eq(hm.notes![0].at,6,"hm note"); eq(hl.off??-1,0,"hl off");
  const hr=head(c0,7); eq(hr.at,7,"hr at"); eq(hr.len,2,"hr len"); eq(hr.turn,2,"hr turn"); eq(hr.notes![0].at,1,"hr note"); eq(hr.off??-1,4,"hr off");
  const tl=tail(c0,7); eq(tl.at,5,"tail at"); eq(tl.len,2,"tail len"); eq(tl.turn,2,"tail turn");
  const lt=loopTo({id:"q",at:0,len:2,turn:2,notes:[{at:0,len:1,midi:60,vel:1}]},7); eq(lt.at,0,"loopTo at"); eq(lt.len,7,"loopTo len"); eq(lt.turn,2,"loopTo turn");
  must(unroll(lt).length===1&&unroll(lt)[0].notes!.length===4,"unroll notes"); const un=unroll({...lt,notes:undefined,src:"s"}); must(un.length===4,"unroll count"); [2,2,2,1].forEach((l,i)=>eq(un[i].len,l,"unroll len"+i)); [0,2,4,6].forEach((a,i)=>eq(un[i].at,a,"unroll at"+i));
  must(join([])===null,"join empty"); const j=join([{...lt,len:2},{...lt,id:"q2",at:2,len:2}]); must(join(un)===null&&j?.notes?.length===2,"join notes"); must(j!==null,"join nonnull"); eq(j!.at,0,"join at"); eq(j!.len,4,"join len");
  const ps=passes({id:"p",at:0,len:2,turn:2,notes:[{at:0,len:1,midi:60,vel:1}]}); must(ps.length===1,"passes count"); eq(ps[0].len,2,"passes len"); eq(ps[0].skip,0,"passes skip");
  const l0:Lane={id:"L0",clips:[{...c0,at:0}]}; const l1:Lane={id:"L1",clips:[]};
  const sh=shift([l0,l1],["c0"],2,1,()=>true); must(sh[0].clips.length===0&&sh[1].clips.length===1,"shift rows"); eq(sh[1].clips[0].at,2,"shift at");
  const b=copy([l0],["c0"]); must(b!==null,"copy"); eq(b!.from,0,"copy from"); must(b!.rows.length===1&&b!.rows[0].row===0,"copy rows");
  const pr=paste([l0,l1],b!,10,1,()=>false); must(pr.ids.length===0&&pr.lanes[1].clips.length===0,"paste refused");
  const pa=paste([l0,l1],b!,10,1,()=>true); must(pa.ids.length===1&&pa.lanes[1].clips.length===1,"paste accepted"); eq(pa.lanes[1].clips[0].at,10,"paste at");
  const ag=again([{id:"A",clips:[{id:"x",at:0,len:2,turn:2}]}],["x"],3); const ac=ag.lanes[0].clips; must(ac.length===4,"again count"); [0,2,4,6].forEach((a,i)=>eq(ac[i].at,a,"again at"+i));
  const dr=drop([{id:"D",clips:[{id:"x",at:0,len:2,turn:2}]}],["x"]); must(dr[0].clips.length===0,"drop");
  const ch=change([{id:"C",clips:[{id:"x",at:0,len:2,turn:2,gain:1}]}],["x"],(c:Clip)=>({...c,gain:0.5})); eq(ch[0].clips[0].gain??-1,0.5,"change");
  const wn=window({id:"W",clips:[{id:"w",at:0,len:2,turn:2}]},0,2); must(wn.length===1&&wn[0].id!=="w","window");
  const hg=hole([{id:"H",clips:[{id:"h",at:10,len:2,turn:2},{id:"h0",at:0,len:1,turn:1}]}],3,5); eq(hg[0].clips.find(x=>x.id==="h")!.at,8,"hole"); eq(hg[0].clips.find(x=>x.id==="h0")!.at,0,"hole before");
  const gp=gap([{id:"G",clips:[{id:"g",at:10,len:2,turn:2},{id:"g0",at:0,len:1,turn:1}]}],8,2); eq(gp[0].clips.find(x=>x.id==="g")!.at,12,"gap"); eq(gp[0].clips.find(x=>x.id==="g0")!.at,0,"gap before");
  const hb=hole([{id:"H",clips:[al]}],1,2)[0].clips; must(hb.length===3,"hole in a loop"); eq(hb[1].at,1,"hole joins"); eq(hb[1].off!,4,"hole keeps the sound"); eq(endOf([{id:"H",clips:hb}]),9,"hole shortens");
  const secs:Section[]=[{id:"s0",label:"A",at:0,len:4},{id:"s1",label:"B",at:4,len:4},{id:"s2",label:"C",at:8,len:4}];
  const ml:Lane[]=[{id:"M",clips:[{id:"a0",at:1,len:2,turn:2},{id:"a1",at:5,len:2,turn:2},{id:"a2",at:9,len:2,turn:2}]}];
  const ms=moveSection(ml,secs,2,0); must(ms.sections.map(s=>s.id).join(",")==="s2,s0,s1","moveSection order"); [0,4,8].forEach((a,i)=>eq(ms.sections[i].at,a,"moveSection at"+i)); eq(ms.lanes[0].clips.find(c=>c.id==="a2")!.at,1,"moveSection clip");
  const tw=twinSection([{id:"M",clips:[{id:"a0",at:1,len:2,turn:2},{id:"a1",at:5,len:2,turn:2}]}],secs,0); must(tw.sections.length===4,"twin count"); [0,4,8,12].forEach((a,i)=>eq(tw.sections[i].at,a,"twin at"+i)); must(tw.lanes[0].clips.some(c=>Math.abs(c.at-1)<1e-6)&&tw.lanes[0].clips.some(c=>Math.abs(c.at-5)<1e-6),"twin clips");
  const ml3:Lane[]=[{id:"M",clips:[{id:"a0",at:1,len:2,turn:2},{id:"a1",at:5,len:2,turn:2},{id:"a2",at:9,len:2,turn:2}]}];
  const ds=dropSection(ml3,secs,1); must(ds.sections.length===2&&ds.sections.map(s=>s.id).join(",")==="s0,s2","dropSection secs"); must(ds.lanes[0].clips.length===2,"dropSection clips"); eq(ds.lanes[0].clips.find(c=>c.id==="a0")!.at,1,"dropSection a0"); eq(ds.lanes[0].clips.find(c=>c.id==="a2")!.at,5,"dropSection a2");
  eq(endOf([{id:"E",clips:[{id:"e0",at:0,len:2,turn:2},{id:"e1",at:5,len:3,turn:3}]}]),8,"endOf");
}
