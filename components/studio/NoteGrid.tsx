"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Note } from "@/lib/studioClips";

type Tool = "draw" | "erase" | "pick";

type Row = {
  midi: number;
  name: string;
  black?: boolean;
  home?: boolean;
  out?: boolean;
};

type Props = {
  notes: Note[];
  ghosts?: { hue: number; notes: Note[] }[];
  size: number;
  rows: Row[];
  drums?: boolean;
  step: number;
  zoom: number;
  hue: number;
  tool: Tool;
  picked: ReadonlySet<number>;
  onPicked: (s: Set<number>) => void;
  onNotes: (l: Note[]) => void;
  onHear: (midi: number, vel: number, on: boolean) => void;
  onSize?: (beats: number) => void;
  playhead: () => number | null;
};

type CSSVars = CSSProperties & {
  "--beat"?: string;
  "--bar"?: string;
  "--v"?: number;
  "--h"?: number;
};

type GestureKind = "move" | "resize" | "draw" | "erase" | "marquee" | "vel";

type Gesture = {
  kind: GestureKind;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startTime: number;
  startRow: number;
  lastTime: number;
  lastRow: number;
  ids: number[];
  leadId: number;
  orig: Map<number, Note>;
  origRows: Map<number, number>;
  work: Note[];
  dirty: boolean;
  alt: boolean;
  additive: boolean;
  moved: boolean;
  lastHearMidi: number | null;
};

type Clip = { notes: Note[]; minAt: number };

// Internal clipboard for this module only.
let clipboard: Clip | null = null;

const KEY_W = 64;
const RULER_H = 18;
const VEL_H = 54;
const TAIL = 40;
const EDGE = 7;

const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const cloneNotes = (l: Note[]): Note[] => l.map((n) => ({ ...n }));

const midiLabel = (midi: number): string => {
  const names = ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
  const idx = ((midi % 12) + 12) % 12;
  return `${names[idx]}${Math.floor(midi / 12) - 1}`;
};

const fmtBeat = (t: number): string => String(Math.round(t * 100) / 100);

export default function NoteGrid({
  notes,
  ghosts,
  size,
  rows,
  drums = false,
  step,
  zoom,
  hue,
  tool,
  picked,
  onPicked,
  onNotes,
  onHear,
  onSize,
  playhead,
}: Props) {
  const rowH = drums ? 26 : 15;
  const rowsH = rows.length * rowH;
  const areaW = size * zoom + TAIL;
  const totalW = KEY_W + areaW;

  const [draft, setDraft] = useState<Note[] | null>(null);
  const [box, setBox] = useState<{ t0: number; t1: number; r0: number; r1: number } | null>(null);

  const viewRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const velRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const lastLenRef = useRef<number>(drums ? 0.25 : 1);
  const hearTimerRef = useRef<number | null>(null);
  const hearLastRef = useRef<{ midi: number; vel: number } | null>(null);
  const didCenterRef = useRef(false);

  const playheadRef = useRef(playhead);
  const hearRef = useRef(onHear);
  useEffect(() => { hearRef.current = onHear; });
  const zoomRef = useRef(zoom);
  useEffect(() => { playheadRef.current = playhead; zoomRef.current = zoom; });

  const rowByMidi = new Map<number, number>();
  const nameByMidi = new Map<number, string>();
  rows.forEach((r, i) => {
    rowByMidi.set(r.midi, i);
    nameByMidi.set(r.midi, r.name);
  });

  // Center content on first display.
  useLayoutEffect(() => {
    if (didCenterRef.current) return;
    const view = viewRef.current;
    if (!view) return;
    didCenterRef.current = true;

    const map = new Map<number, number>();
    rows.forEach((r, i) => map.set(r.midi, i));

    let centerTime = 0;
    let centerRow = map.get(60) ?? 0;
    let hasNote = false;
    let minAt = Infinity;
    let maxAt = -Infinity;
    let minR = Infinity;
    let maxR = -Infinity;

    for (const n of notes) {
      const r = map.get(n.midi);
      if (r === undefined) continue;
      hasNote = true;
      minAt = Math.min(minAt, n.at);
      maxAt = Math.max(maxAt, n.at + n.len);
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
    }

    if (hasNote) {
      centerTime = (minAt + maxAt) / 2;
      centerRow = (minR + maxR) / 2;
    }

    const left = KEY_W + centerTime * zoom - view.clientWidth / 2;
    const top = RULER_H + centerRow * rowH + rowH / 2 - view.clientHeight / 2;
    view.scrollLeft = Math.max(0, left);
    view.scrollTop = Math.max(0, top);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when it opens

  // Playhead loop without React state.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = lineRef.current;
      if (el) {
        const t = playheadRef.current();
        if (t == null) {
          el.style.visibility = "hidden";
        } else {
          el.style.visibility = "visible";
          el.style.transform = `translateX(${t * zoomRef.current}px)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    return () => {
      if (hearTimerRef.current != null) {
        window.clearTimeout(hearTimerRef.current);
        hearTimerRef.current = null;
      }
      const last = hearLastRef.current;
      if (last) {
        hearRef.current(last.midi, last.vel, false);
        hearLastRef.current = null;
      }
    };
  }, []);

  const playHear = (midi: number, vel: number) => {
    if (hearLastRef.current) {
      onHear(hearLastRef.current.midi, hearLastRef.current.vel, false);
      hearLastRef.current = null;
    }
    if (hearTimerRef.current != null) {
      window.clearTimeout(hearTimerRef.current);
      hearTimerRef.current = null;
    }
    onHear(midi, vel, true);
    hearLastRef.current = { midi, vel };
    hearTimerRef.current = window.setTimeout(() => {
      onHear(midi, vel, false);
      if (
        hearLastRef.current &&
        hearLastRef.current.midi === midi &&
        hearLastRef.current.vel === vel
      ) {
        hearLastRef.current = null;
      }
      hearTimerRef.current = null;
    }, 180);
  };

  const applyNotes = (next: Note[], nextPicked?: Set<number>) => {
    onNotes(next);
    if (nextPicked) onPicked(nextPicked);
    if (onSize) {
      let maxEnd = 0;
      for (const n of next) {
        if (n.len > 0) maxEnd = Math.max(maxEnd, n.at + n.len);
      }
      if (maxEnd > size + 1e-6) {
        onSize(Math.ceil(maxEnd / 4) * 4);
      }
    }
  };

  const eraseAt = (g: Gesture, t: number, r: number) => {
    for (let i = 0; i < g.work.length; i++) {
      const n = g.work[i];
      if (n.len <= 0) continue;
      const nr = rowByMidi.get(n.midi);
      if (nr !== r) continue;
      const widthPx = drums
        ? Math.max(1, Math.min(zoom * 0.25 - 2, 22))
        : Math.max(1, n.len * zoom - 1);
      const endT = n.at + widthPx / zoom;
      if (t >= n.at - 0.02 && t <= endT + 0.02) {
        n.len = 0;
        g.dirty = true;
      }
    }
  };

  const cancelGesture = () => {
    const g = gestureRef.current;
    if (g) {
      const area = areaRef.current;
      if (area && area.hasPointerCapture(g.pointerId)) {
        area.releasePointerCapture(g.pointerId);
      }
      const vel = velRef.current;
      if (vel && vel.hasPointerCapture(g.pointerId)) {
        vel.releasePointerCapture(g.pointerId);
      }
    }
    gestureRef.current = null;
    setDraft(null);
    setBox(null);
  };

  const startErase = (
    e: ReactPointerEvent<HTMLDivElement>,
    area: HTMLDivElement,
    time: number,
    row: number,
    current: Note[],
    idx: number,
  ) => {
    const work = cloneNotes(current);
    const g: Gesture = {
      kind: "erase",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: time,
      startRow: row,
      lastTime: time,
      lastRow: row,
      ids: [],
      leadId: -1,
      orig: new Map(),
      origRows: new Map(),
      work,
      dirty: false,
      alt: false,
      additive: false,
      moved: false,
      lastHearMidi: null,
    };
    gestureRef.current = g;
    area.setPointerCapture(e.pointerId);
    eraseAt(g, time, row);
    if (idx >= 0 && g.work[idx] && g.work[idx].len > 0) {
      g.work[idx].len = 0;
      g.dirty = true;
    }
    if (g.dirty) setDraft([...g.work]);
    else setDraft(null);
  };

  const startMarquee = (
    e: ReactPointerEvent<HTMLDivElement>,
    area: HTMLDivElement,
    time: number,
    row: number,
    additive: boolean,
  ) => {
    const g: Gesture = {
      kind: "marquee",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: time,
      startRow: row,
      lastTime: time,
      lastRow: row,
      ids: [],
      leadId: -1,
      orig: new Map(),
      origRows: new Map(),
      work: [],
      dirty: false,
      alt: false,
      additive,
      moved: false,
      lastHearMidi: null,
    };
    gestureRef.current = g;
    area.setPointerCapture(e.pointerId);
    setDraft(null);
    setBox({ t0: time, t1: time, r0: row, r1: row });
  };

  const startMove = (
    e: ReactPointerEvent<HTMLDivElement>,
    area: HTMLDivElement,
    time: number,
    row: number,
    current: Note[],
    sel: Set<number>,
    lead: number,
    alt: boolean,
  ) => {
    const work = cloneNotes(current);
    const ids = Array.from(sel)
      .filter((i) => i >= 0 && i < work.length && work[i].len > 0)
      .sort((a, b) => a - b);
    if (ids.length === 0) return;

    let gestureIds = ids;
    let leadId = lead;

    if (alt) {
      const copies: number[] = [];
      for (const id of ids) {
        const c = { ...work[id] };
        copies.push(work.length);
        work.push(c);
      }
      gestureIds = copies;
      const pos = ids.indexOf(lead);
      leadId = pos >= 0 ? copies[pos] : copies[0];
    }

    const orig = new Map<number, Note>();
    const origRows = new Map<number, number>();
    for (const id of gestureIds) {
      const n = work[id];
      orig.set(id, { ...n });
      origRows.set(id, rowByMidi.get(n.midi) ?? 0);
    }

    const leadNote = work[leadId];
    const g: Gesture = {
      kind: "move",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: time,
      startRow: row,
      lastTime: time,
      lastRow: row,
      ids: gestureIds,
      leadId,
      orig,
      origRows,
      work,
      dirty: false,
      alt,
      additive: false,
      moved: false,
      lastHearMidi: leadNote ? leadNote.midi : null,
    };
    gestureRef.current = g;
    area.setPointerCapture(e.pointerId);
    setDraft([...work]);
  };

  const startResize = (
    e: ReactPointerEvent<HTMLDivElement>,
    area: HTMLDivElement,
    time: number,
    row: number,
    current: Note[],
    sel: Set<number>,
    lead: number,
  ) => {
    const work = cloneNotes(current);
    const ids = Array.from(sel)
      .filter((i) => i >= 0 && i < work.length && work[i].len > 0)
      .sort((a, b) => a - b);
    if (ids.length === 0) return;

    const orig = new Map<number, Note>();
    for (const id of ids) {
      orig.set(id, { ...work[id] });
    }

    const g: Gesture = {
      kind: "resize",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: time,
      startRow: row,
      lastTime: time,
      lastRow: row,
      ids,
      leadId: lead,
      orig,
      origRows: new Map(),
      work,
      dirty: false,
      alt: false,
      additive: false,
      moved: false,
      lastHearMidi: null,
    };
    gestureRef.current = g;
    area.setPointerCapture(e.pointerId);
    setDraft([...work]);
  };

  const startDraw = (
    e: ReactPointerEvent<HTMLDivElement>,
    area: HTMLDivElement,
    time: number,
    row: number,
    current: Note[],
  ) => {
    const work = cloneNotes(current);
    const unit = step > 0 ? step : 0.25;
    const at = Math.max(0, Math.floor(time / unit) * unit);
    const midi = rows[row]?.midi ?? 60;
    const len = drums ? 0.25 : Math.max(unit, lastLenRef.current);
    const vel = 0.8;
    const note: Note = { at, len, midi, vel };
    const id = work.length;
    work.push(note);

    const orig = new Map<number, Note>();
    orig.set(id, { ...note });
    const origRows = new Map<number, number>();
    origRows.set(id, row);

    const g: Gesture = {
      kind: "draw",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: time,
      startRow: row,
      lastTime: time,
      lastRow: row,
      ids: [id],
      leadId: id,
      orig,
      origRows,
      work,
      dirty: true,
      alt: false,
      additive: false,
      moved: false,
      lastHearMidi: midi,
    };
    gestureRef.current = g;
    area.setPointerCapture(e.pointerId);
    setDraft([...work]);
    playHear(midi, vel);
  };

  const onAreaPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (rows.length === 0 || gestureRef.current) return;
    const area = areaRef.current;
    if (!area) return;

    viewRef.current?.focus({ preventScroll: true });

    const rect = area.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const time = Math.max(0, x / zoom);
    const row = clamp(Math.floor(y / rowH), 0, rows.length - 1);

    const current = draft ?? notes;
    const targetEl =
      e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-note]") : null;
    const rawIdx = targetEl ? Number(targetEl.dataset.note) : -1;
    const idx =
      Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < current.length ? rawIdx : -1;
    const note = idx >= 0 ? current[idx] : undefined;

    const rightClick = e.button === 2;
    const pickMode = e.shiftKey || tool === "pick";
    const eraseMode = !rightClick && !pickMode && tool === "erase";

    if (rightClick) {
      e.preventDefault();
      startErase(e, area, time, row, current, idx);
      return;
    }

    if (pickMode) {
      e.preventDefault();
      if (note && idx >= 0) {
        if (e.shiftKey) {
          const next = new Set(picked);
          if (next.has(idx)) next.delete(idx);
          else next.add(idx);
          onPicked(next);
        } else {
          onPicked(new Set([idx]));
        }
        return;
      }
      startMarquee(e, area, time, row, e.shiftKey);
      return;
    }

    if (eraseMode) {
      e.preventDefault();
      startErase(e, area, time, row, current, idx);
      return;
    }

    // Draw tool.
    if (note && idx >= 0) {
      e.preventDefault();
      if (drums) {
        startErase(e, area, time, row, current, idx);
        return;
      }

      let sel: Set<number>;
      if (picked.has(idx)) {
        sel = new Set(picked);
      } else {
        sel = new Set([idx]);
        onPicked(sel);
      }

      const right = note.at * zoom + note.len * zoom - 1;
      const isEdge = x >= right - EDGE;
      if (isEdge) {
        startResize(e, area, time, row, current, sel, idx);
      } else {
        startMove(e, area, time, row, current, sel, idx, e.altKey);
      }
      return;
    }

    e.preventDefault();
    startDraw(e, area, time, row, current);
  };

  const onAreaPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || g.kind === "vel") return;
    const area = areaRef.current;
    if (!area) return;

    const rect = area.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const time = Math.max(0, x / zoom);
    const row = clamp(Math.floor(y / rowH), 0, rows.length - 1);

    if (g.kind === "marquee") {
      g.lastTime = time;
      g.lastRow = row;
      setBox({ t0: g.startTime, t1: time, r0: g.startRow, r1: row });
      return;
    }

    if (g.kind === "erase") {
      const dx = (time - g.lastTime) * zoom;
      const dy = (row - g.lastRow) * rowH;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 4));
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const tt = g.lastTime + (time - g.lastTime) * f;
        const rr = Math.round(g.lastRow + (row - g.lastRow) * f);
        eraseAt(g, tt, rr);
      }
      g.lastTime = time;
      g.lastRow = row;
      if (g.dirty) setDraft([...g.work]);
      return;
    }

    if (g.kind === "move") {
      const rawDelta = time - g.startTime;
      let delta = step > 0 ? Math.round(rawDelta / step) * step : rawDelta;

      let minAt = Infinity;
      for (const id of g.ids) {
        const o = g.orig.get(id);
        if (o) minAt = Math.min(minAt, o.at);
      }
      if (!Number.isFinite(minAt)) return;
      if (delta < -minAt) delta = -minAt;

      let minR = Infinity;
      let maxR = -Infinity;
      for (const id of g.ids) {
        const r = g.origRows.get(id);
        if (r !== undefined) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
        }
      }

      let dRow = row - g.startRow;
      if (Number.isFinite(minR)) {
        if (dRow < -minR) dRow = -minR;
        const maxShift = rows.length - 1 - maxR;
        if (dRow > maxShift) dRow = maxShift;
      }

      let changed = false;
      for (const id of g.ids) {
        const o = g.orig.get(id);
        const n = g.work[id];
        const r0 = g.origRows.get(id);
        if (!o || !n || r0 === undefined) continue;
        const nr = clamp(r0 + dRow, 0, rows.length - 1);
        const newAt = Math.max(0, o.at + delta);
        const newMidi = rows[nr]?.midi ?? o.midi;
        if (n.at !== newAt || n.midi !== newMidi) changed = true;
        n.at = newAt;
        n.midi = newMidi;
      }

      g.dirty = changed;
      setDraft([...g.work]);

      const lead = g.work[g.leadId];
      if (lead && g.lastHearMidi !== lead.midi) {
        g.lastHearMidi = lead.midi;
        playHear(lead.midi, lead.vel);
      }
      return;
    }

    if (g.kind === "resize") {
      const rawDelta = time - g.startTime;
      const unit = step > 0 ? step : 0.25;
      const delta = step > 0 ? Math.round(rawDelta / step) * step : rawDelta;
      let changed = false;
      for (const id of g.ids) {
        const o = g.orig.get(id);
        const n = g.work[id];
        if (!o || !n) continue;
        const newLen = Math.max(unit, o.len + delta);
        if (n.len !== newLen) changed = true;
        n.len = newLen;
      }
      g.dirty = changed;
      setDraft([...g.work]);
      return;
    }

    if (g.kind === "draw") {
      const id = g.leadId;
      const o = g.orig.get(id);
      const n = g.work[id];
      if (!o || !n) return;
      if (!drums) {
        const horizMoved = Math.abs(e.clientX - g.startClientX) > 2;
        if (horizMoved) {
          g.moved = true;
          const unit = step > 0 ? step : 0.25;
          const rawLen = time - o.at;
          const newLen = Math.max(unit, Math.round(rawLen / unit) * unit);
          n.len = newLen;
        }
      }
      g.dirty = true;
      setDraft([...g.work]);
    }
  };

  const onAreaPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || g.kind === "vel") return;
    const area = areaRef.current;
    if (area && area.hasPointerCapture(e.pointerId)) {
      area.releasePointerCapture(e.pointerId);
    }
    gestureRef.current = null;

    if (g.kind === "marquee") {
      const t0 = Math.min(g.startTime, g.lastTime);
      const t1 = Math.max(g.startTime, g.lastTime);
      const r0 = Math.min(g.startRow, g.lastRow);
      const r1 = Math.max(g.startRow, g.lastRow);
      const sel = new Set<number>(g.additive ? picked : []);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n.len <= 0) continue;
        const r = rowByMidi.get(n.midi);
        if (r === undefined || r < r0 || r > r1) continue;
        const widthPx = drums
          ? Math.max(1, Math.min(zoom * 0.25 - 2, 22))
          : Math.max(1, n.len * zoom - 1);
        const endT = n.at + widthPx / zoom;
        if (n.at <= t1 && endT >= t0) sel.add(i);
      }
      onPicked(sel);
      setBox(null);
      setDraft(null);
      return;
    }

    if (g.kind === "erase") {
      if (!g.dirty) {
        setDraft(null);
        return;
      }
      const kept: Note[] = [];
      const map = new Map<number, number>();
      g.work.forEach((n, i) => {
        if (n.len > 0) {
          map.set(i, kept.length);
          kept.push(n);
        }
      });
      const nextPicked = new Set<number>();
      picked.forEach((i) => {
        const ni = map.get(i);
        if (ni !== undefined) nextPicked.add(ni);
      });
      setDraft(null);
      applyNotes(kept, nextPicked);
      return;
    }

    if (g.kind === "draw") {
      if (g.dirty) {
        const lead = g.work[g.leadId];
        if (!drums && lead) lastLenRef.current = Math.max(0.01, lead.len);
        setDraft(null);
        applyNotes(g.work);
      } else {
        setDraft(null);
      }
      return;
    }

    if (g.kind === "resize") {
      if (g.dirty) {
        const lead = g.work[g.leadId];
        if (lead) lastLenRef.current = Math.max(0.01, lead.len);
        setDraft(null);
        applyNotes(g.work);
      } else {
        setDraft(null);
      }
      return;
    }

    if (g.kind === "move") {
      if (g.dirty) {
        setDraft(null);
        if (g.alt) applyNotes(g.work, new Set(g.ids));
        else applyNotes(g.work);
      } else {
        setDraft(null);
      }
    }
  };

  const onAreaPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    cancelGesture();
  };

  const onAreaDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (gestureRef.current) return;
    const el =
      e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-note]") : null;
    if (!el) return;
    const idx = Number(el.dataset.note);
    if (!Number.isInteger(idx) || idx < 0 || idx >= notes.length) return;
    e.preventDefault();
    e.stopPropagation();

    const kept = notes.filter((_, i) => i !== idx).map((n) => ({ ...n }));
    const nextPicked = new Set<number>();
    picked.forEach((i) => {
      if (i === idx) return;
      nextPicked.add(i > idx ? i - 1 : i);
    });
    setDraft(null);
    applyNotes(kept, nextPicked);
  };

  const onAreaContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const velFromY = (clientY: number): number => {
    const el = velRef.current;
    if (!el) return 0.5;
    const rect = el.getBoundingClientRect();
    return clamp((rect.bottom - clientY) / VEL_H, 0.05, 1);
  };

  const onVelPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || gestureRef.current) return;
    const el = velRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - KEY_W;

    const current = draft ?? notes;
    const ids: number[] = [];
    for (let i = 0; i < current.length; i++) {
      const n = current[i];
      if (n.len <= 0) continue;
      if (picked.size > 0 && !picked.has(i)) continue;
      if (Math.abs(n.at * zoom - x) <= 6) ids.push(i);
    }
    if (ids.length === 0) return;

    e.preventDefault();
    el.setPointerCapture(e.pointerId);

    const work = cloneNotes(current);
    const orig = new Map<number, Note>();
    ids.forEach((i) => orig.set(i, { ...work[i] }));

    const vel = velFromY(e.clientY);
    let dirty = false;
    for (const i of ids) {
      if (work[i].vel !== vel) dirty = true;
      work[i].vel = vel;
    }

    const g: Gesture = {
      kind: "vel",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: 0,
      startRow: 0,
      lastTime: 0,
      lastRow: 0,
      ids,
      leadId: ids[0],
      orig,
      origRows: new Map(),
      work,
      dirty,
      alt: false,
      additive: false,
      moved: false,
      lastHearMidi: null,
    };
    gestureRef.current = g;
    setDraft([...work]);
  };

  const onVelPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.kind !== "vel" || g.pointerId !== e.pointerId) return;
    const vel = velFromY(e.clientY);
    let changed = false;
    for (const i of g.ids) {
      const o = g.orig.get(i);
      const n = g.work[i];
      if (!n) continue;
      n.vel = vel;
      if (o && n.vel !== o.vel) changed = true;
    }
    g.dirty = changed;
    setDraft([...g.work]);
  };

  const onVelPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.kind !== "vel" || g.pointerId !== e.pointerId) return;
    const el = velRef.current;
    if (el && el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
    gestureRef.current = null;
    if (g.dirty) {
      setDraft(null);
      applyNotes(g.work);
    } else {
      setDraft(null);
    }
  };

  const onVelPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.kind !== "vel" || g.pointerId !== e.pointerId) return;
    cancelGesture();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (rows.length === 0) return;
    const key = e.key;
    const mod = e.metaKey || e.ctrlKey;

    if (gestureRef.current) {
      if (key === "Escape") {
        cancelGesture();
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };

    const k = key.toLowerCase();

    if (mod && k === "a") {
      const all = new Set<number>();
      notes.forEach((_, i) => all.add(i));
      onPicked(all);
      handled();
      return;
    }

    if (mod && k === "c") {
      if (picked.size === 0) return;
      const sel = Array.from(picked)
        .filter((i) => i >= 0 && i < notes.length)
        .sort((a, b) => a - b);
      if (sel.length === 0) return;
      const copied = sel.map((i) => ({ ...notes[i] }));
      clipboard = { notes: copied, minAt: Math.min(...copied.map((n) => n.at)) };
      handled();
      return;
    }

    if (mod && k === "x") {
      if (picked.size === 0) return;
      const sel = Array.from(picked)
        .filter((i) => i >= 0 && i < notes.length)
        .sort((a, b) => a - b);
      if (sel.length === 0) return;
      const copied = sel.map((i) => ({ ...notes[i] }));
      clipboard = { notes: copied, minAt: Math.min(...copied.map((n) => n.at)) };
      const kept = notes
        .filter((_, i) => !picked.has(i))
        .map((n) => ({ ...n }));
      applyNotes(kept, new Set());
      handled();
      return;
    }

    if (mod && k === "v") {
      if (!clipboard) return;
      const ph = playhead();
      let anchor = 0;
      if (ph != null) {
        anchor = Math.max(0, ph);
      } else {
        picked.forEach((i) => {
          const n = notes[i];
          if (n) anchor = Math.max(anchor, n.at + n.len);
        });
      }
      const base = clipboard;
      const pasted = base.notes.map((n) => ({
        ...n,
        at: anchor + (n.at - base.minAt),
      }));
      const next = [...notes.map((n) => ({ ...n })), ...pasted];
      const nextPicked = new Set<number>();
      for (let i = 0; i < pasted.length; i++) nextPicked.add(notes.length + i);
      applyNotes(next, nextPicked);
      handled();
      return;
    }

    if (mod && k === "d") {
      if (picked.size === 0) return;
      const sel = Array.from(picked)
        .filter((i) => i >= 0 && i < notes.length && notes[i].len > 0)
        .sort((a, b) => a - b);
      if (sel.length === 0) return;
      let minAt = Infinity;
      let maxEnd = 0;
      for (const i of sel) {
        minAt = Math.min(minAt, notes[i].at);
        maxEnd = Math.max(maxEnd, notes[i].at + notes[i].len);
      }
      const offset = maxEnd - minAt;
      if (!Number.isFinite(offset) || offset <= 0) return;
      const copies = sel.map((i) => ({ ...notes[i], at: notes[i].at + offset }));
      const next = [...notes.map((n) => ({ ...n })), ...copies];
      const nextPicked = new Set<number>();
      for (let i = 0; i < copies.length; i++) nextPicked.add(notes.length + i);
      applyNotes(next, nextPicked);
      handled();
      return;
    }

    if (key === "Delete" || key === "Backspace") {
      if (picked.size === 0) return;
      const next = notes
        .filter((_, i) => !picked.has(i))
        .map((n) => ({ ...n }));
      applyNotes(next, new Set());
      handled();
      return;
    }

    if (key === "Escape") {
      onPicked(new Set());
      setBox(null);
      handled();
      return;
    }

    if (
      key === "ArrowLeft" ||
      key === "ArrowRight" ||
      key === "ArrowUp" ||
      key === "ArrowDown"
    ) {
      if (picked.size === 0) return;
      const sel = Array.from(picked)
        .filter((i) => i >= 0 && i < notes.length && notes[i].len > 0)
        .sort((a, b) => a - b);
      if (sel.length === 0) return;

      const unit = step > 0 ? step : 0.25;
      let dt = 0;
      let dRow = 0;
      let dSemi = 0;

      if (key === "ArrowLeft") dt = -unit;
      else if (key === "ArrowRight") dt = unit;
      else if (key === "ArrowUp") {
        if (e.shiftKey) dSemi = 12;
        else dRow = -1;
      } else if (key === "ArrowDown") {
        if (e.shiftKey) dSemi = -12;
        else dRow = 1;
      }

      const next = cloneNotes(notes);
      let changed = false;

      if (dt !== 0) {
        let minAt = Infinity;
        for (const i of sel) minAt = Math.min(minAt, notes[i].at);
        const eff = Math.max(dt, -minAt);
        if (eff !== 0) {
          for (const i of sel) {
            next[i].at = Math.max(0, notes[i].at + eff);
            changed = true;
          }
        }
      } else if (dRow !== 0) {
        let minR = Infinity;
        let maxR = -Infinity;
        for (const i of sel) {
          const r = rowByMidi.get(notes[i].midi);
          if (r === undefined) continue;
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
        }
        if (Number.isFinite(minR)) {
          let dr = dRow;
          if (dr < -minR) dr = -minR;
          const maxShift = rows.length - 1 - maxR;
          if (dr > maxShift) dr = maxShift;
          if (dr !== 0) {
            for (const i of sel) {
              const r = rowByMidi.get(notes[i].midi);
              if (r === undefined) continue;
              next[i].midi = rows[clamp(r + dr, 0, rows.length - 1)].midi;
              changed = true;
            }
          }
        }
      } else if (dSemi !== 0) {
        let ok = true;
        const targets = new Map<number, number>();
        for (const i of sel) {
          const nm = notes[i].midi + dSemi;
          if (!rowByMidi.has(nm)) {
            ok = false;
            break;
          }
          targets.set(i, nm);
        }
        if (ok) {
          for (const i of sel) {
            next[i].midi = targets.get(i) ?? notes[i].midi;
            changed = true;
          }
        }
      }

      if (changed) applyNotes(next);
      handled();
      return;
    }
  };

  const shown = draft ?? notes;

  const areaStyle: CSSVars = {
    gridColumn: "2",
    gridRow: "2",
    position: "relative",
    width: areaW,
    height: rowsH,
    overflow: "hidden",
    touchAction: "none",
    cursor: tool === "erase" ? "crosshair" : tool === "pick" ? "default" : "text",
    backgroundImage:
      "repeating-linear-gradient(to right, rgba(255,255,255,0.06) 0 1px, transparent 1px var(--beat)), repeating-linear-gradient(to right, rgba(255,255,255,0.13) 0 1px, transparent 1px var(--bar))",
    "--beat": `${zoom}px`,
    "--bar": `${zoom * 4}px`,
  };

  const maxLabelBeat = Math.max(0, Math.ceil(size));

  return (
    <div
      className="ng"
      role="group"
      aria-label="Grille de notes"
      style={{
        width: "100%",
        height: "100%",
        background: "#111",
        color: "#ddd",
        fontFamily: "system-ui, sans-serif",
        fontSize: 11,
        userSelect: "none",
      }}
    >
      <div
        className="ng-view"
        ref={viewRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        style={{
          overflow: "auto",
          width: "100%",
          height: "100%",
          outline: "none",
          position: "relative",
        }}
      >
        <div
          className="ng-sheet"
          style={{
            position: "relative",
            width: totalW,
            display: "grid",
            gridTemplateColumns: `${KEY_W}px 1fr`,
            gridTemplateRows: `${RULER_H}px ${rowsH}px ${VEL_H}px`,
          }}
        >
          <div
            className="ng-ruler"
            style={{
              gridColumn: "1 / -1",
              gridRow: "1",
              position: "sticky",
              top: 0,
              height: RULER_H,
              width: totalW,
              background: "#1a1a1a",
              borderBottom: "1px solid #333",
              zIndex: 10,
              overflow: "hidden",
            }}
          >
            {Array.from({ length: maxLabelBeat + 1 }, (_, b) => {
              const measure = Math.floor(b / 4) + 1;
              const beat = (b % 4) + 1;
              if (zoom <= 90 && beat !== 1) return null;
              const text = beat === 1 ? String(measure) : `${measure}.${beat}`;
              return (
                <span
                  key={b}
                  style={{
                    position: "absolute",
                    left: KEY_W + b * zoom,
                    top: 0,
                    height: RULER_H,
                    lineHeight: `${RULER_H}px`,
                    paddingLeft: 4,
                    fontSize: 10,
                    color: beat === 1 ? "#bbb" : "#777",
                    whiteSpace: "nowrap",
                    pointerEvents: "none",
                  }}
                >
                  {text}
                </span>
              );
            })}
          </div>

          <div
            className="ng-keys"
            style={{
              gridColumn: "1",
              gridRow: "2",
              position: "sticky",
              left: 0,
              zIndex: 8,
              width: KEY_W,
              height: rowsH,
              background: "#181818",
              borderRight: "1px solid #333",
              overflow: "hidden",
            }}
          >
            {rows.map((row) => (
              <button
                key={row.midi}
                type="button"
                data-black={row.black ? "true" : undefined}
                data-home={row.home ? "true" : undefined}
                style={{
                  display: "block",
                  width: "100%",
                  height: rowH,
                  lineHeight: `${rowH}px`,
                  border: 0,
                  borderBottom: "1px solid #222",
                  padding: "0 4px",
                  textAlign: "right",
                  background: row.black ? "#202020" : row.home ? "#f2f2f2" : "#dedede",
                  color: row.black ? "#ddd" : "#222",
                  fontSize: 10,
                  cursor: "pointer",
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                }}
                onPointerDown={(ev) => {
                  ev.preventDefault();
                  onHear(row.midi, 0.8, true);
                }}
                onPointerUp={() => onHear(row.midi, 0.8, false)}
                onPointerLeave={() => onHear(row.midi, 0.8, false)}
                onPointerCancel={() => onHear(row.midi, 0.8, false)}
              >
                {drums || row.home ? row.name : ""}
              </button>
            ))}
          </div>

          <div
            className="ng-area"
            ref={areaRef}
            style={areaStyle}
            onPointerDown={onAreaPointerDown}
            onPointerMove={onAreaPointerMove}
            onPointerUp={onAreaPointerUp}
            onPointerCancel={onAreaPointerCancel}
            onDoubleClick={onAreaDoubleClick}
            onContextMenu={onAreaContextMenu}
          >
            {rows.map((row, i) => (
              <div
                key={row.midi}
                className="ng-row"
                data-black={row.black ? "true" : undefined}
                data-out={row.out ? "true" : undefined}
                style={{
                  position: "absolute",
                  left: 0,
                  top: i * rowH,
                  width: "100%",
                  height: rowH,
                  background: row.out
                    ? "rgba(255,80,80,0.04)"
                    : row.black
                      ? "rgba(0,0,0,0.22)"
                      : "transparent",
                  borderBottom: "1px solid rgba(255,255,255,0.04)",
                  pointerEvents: "none",
                }}
              />
            ))}

            {ghosts?.map((g, gi) =>
              g.notes.map((n, ni) => {
                if (n.len <= 0) return null;
                const r = rowByMidi.get(n.midi);
                if (r === undefined) return null;
                const w = drums
                  ? Math.max(1, Math.min(zoom * 0.25 - 2, 22))
                  : Math.max(1, n.len * zoom - 1);
                const h = drums ? w : rowH - 1;
                const top = drums ? r * rowH + (rowH - h) / 2 : r * rowH;
                return (
                  <div
                    key={`g-${gi}-${ni}`}
                    className="ng-ghost"
                    style={{
                      position: "absolute",
                      left: n.at * zoom,
                      top,
                      width: w,
                      height: h,
                      background: `hsla(${g.hue}, 70%, 55%, 0.22)`,
                      border: `1px solid hsla(${g.hue}, 70%, 60%, 0.55)`,
                      borderRadius: drums ? 2 : 3,
                      pointerEvents: "none",
                    }}
                  />
                );
              }),
            )}

            {shown.map((n, i) => {
              if (n.len <= 0) return null;
              const r = rowByMidi.get(n.midi);
              if (r === undefined) return null;
              const w = drums
                ? Math.max(1, Math.min(zoom * 0.25 - 2, 22))
                : Math.max(1, n.len * zoom - 1);
              const h = drums ? w : rowH - 1;
              const top = drums ? r * rowH + (rowH - h) / 2 : r * rowH;
              const on = picked.has(i);
              const name = nameByMidi.get(n.midi) ?? midiLabel(n.midi);
              const title = `${name} · ${fmtBeat(n.at)} · ${Math.round(n.vel * 100)} %`;
              const noteStyle: CSSVars = {
                position: "absolute",
                left: n.at * zoom,
                top,
                width: w,
                height: h,
                padding: 0,
                margin: 0,
                border: on ? "1px solid #fff" : "1px solid rgba(0,0,0,0.55)",
                borderRadius: drums ? 2 : 3,
                background: `hsl(${hue} 68% ${38 + n.vel * 28}%)`,
                color: "transparent",
                overflow: "hidden",
                cursor: "pointer",
                pointerEvents: "auto",
                touchAction: "none",
                boxShadow: on ? "0 0 0 1px rgba(255,255,255,0.6)" : undefined,
                "--v": n.vel,
                "--h": hue,
              };
              return (
                <button
                  key={i}
                  type="button"
                  className="ng-note"
                  data-note={i}
                  data-on={on ? "true" : undefined}
                  tabIndex={-1}
                  title={title}
                  style={noteStyle}
                />
              );
            })}
          </div>

          <div
            className="ng-vel"
            ref={velRef}
            onPointerDown={onVelPointerDown}
            onPointerMove={onVelPointerMove}
            onPointerUp={onVelPointerUp}
            onPointerCancel={onVelPointerCancel}
            style={{
              gridColumn: "1 / -1",
              gridRow: "3",
              position: "sticky",
              bottom: 0,
              height: VEL_H,
              width: totalW,
              background: "#141414",
              borderTop: "1px solid #333",
              zIndex: 9,
              overflow: "hidden",
              touchAction: "none",
              cursor: "ns-resize",
            }}
          >
            {shown.map((n, i) => {
              if (n.len <= 0) return null;
              const on = picked.has(i);
              return (
                <i
                  key={i}
                  className="ng-bar"
                  data-on={on ? "true" : undefined}
                  style={{
                    position: "absolute",
                    left: KEY_W + n.at * zoom,
                    bottom: 0,
                    width: 5,
                    height: `${clamp(n.vel, 0.05, 1) * 100}%`,
                    background: on ? "#fff" : `hsl(${hue} 70% 60%)`,
                    opacity: 0.85,
                    pointerEvents: "none",
                  }}
                />
              );
            })}
          </div>

          {box && (
            <div
              className="ng-box"
              style={{
                position: "absolute",
                left: KEY_W + Math.min(box.t0, box.t1) * zoom,
                top: RULER_H + Math.min(box.r0, box.r1) * rowH,
                width: Math.abs(box.t1 - box.t0) * zoom,
                height: (Math.abs(box.r1 - box.r0) + 1) * rowH,
                border: "1px solid #7cf",
                background: "rgba(80,180,255,0.15)",
                pointerEvents: "none",
                zIndex: 7,
              }}
            />
          )}

          <i
            className="ng-line"
            ref={lineRef}
            style={{
              position: "absolute",
              left: KEY_W,
              top: RULER_H,
              width: 1,
              height: rowsH,
              background: "#ff5c5c",
              pointerEvents: "none",
              zIndex: 6,
              visibility: "hidden",
              transform: "translateX(0px)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
