"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { passes, type Clip, type Section } from "@/lib/studioClips";
import type { Track } from "./track";

export type Tool = "pick" | "pen" | "cut" | "erase" | "mute";

export interface Act {
  label: string;
  keys?: string;
  off?: boolean;
  danger?: boolean;
  run: () => void;
}

interface Peaks {
  per: number;
  data: Float32Array;
}

interface Props {
  tracks: Track[];
  clipsOf: (t: Track) => Clip[];
  peaksOf: (src: string) => Peaks | null;
  size: number;
  zoom: number;
  tall: number;
  step: number;
  tool: Tool;
  picked: ReadonlySet<string>;
  onPicked: (s: Set<string>) => void;
  selected: string | null;
  onSelect: (id: string) => void;
  onShow: (t: Track) => void; // one click on the head of a track: its instrument, full size
  sections: Section[];
  onSection: (i: number, what: "cycle" | "left" | "right" | "twin" | "drop" | "name") => void;
  cycle: { a: number; b: number } | null;
  onCycle: (c: { a: number; b: number } | null) => void;
  position: () => number;
  follow: boolean;
  onSeek: (beat: number) => void;
  onShift: (ids: string[], dBeat: number, dRow: number, copy: boolean) => void;
  onHead: (id: string, beat: number) => void;
  onTail: (id: string, beat: number) => void;
  onLoop: (id: string, beat: number) => void;
  onCut: (id: string, beat: number) => void;
  onErase: (ids: string[]) => void;
  onMute: (ids: string[]) => void;
  onNew: (track: string, beat: number) => void;
  onOpen: (clip: Clip, t: Track) => void;
  acts: (ids: string[], track: string, beat: number) => Act[];
  renderHead: (t: Track) => ReactNode;
  onOrder: (id: string, to: number) => void;
  overlay?: (t: Track) => ReactNode;
  foot?: ReactNode;
  chords?: ReactNode; // a lane under the names of the parts
}

let opening: ReturnType<typeof setTimeout> | undefined;
// one click only: a double click renames the track
function afterClick(clicks: number, show: () => void) {
  clearTimeout(opening);
  if (clicks === 1) opening = setTimeout(show, 220);
}

const HEAD_W = 272;
const RULER_H = 30;
const PARTS_H = 24;
const TOP_H = RULER_H + PARTS_H;
export const CHORDS_H = 30;
export { HEAD_W };
const topOf = (p: Pick<Props, "chords">) => TOP_H + (p.chords ? CHORDS_H : 0);
const EDGE = 7;
const MIN_LEN = 0.25;
const BAR = 4;

type VarStyle = CSSProperties & { [key: `--${string}`]: string | number };

interface NoteRect {
  x: number;
  y: number;
  w: number;
  h: number;
  o: number;
}

interface Geom {
  w: number;
  h: number;
  notes: NoteRect[];
  wave: string | null;
  turns: number[];
  fadeIn: number;
  fadeOut: number;
}

interface MoveItem {
  id: string;
  at: number;
  row: number;
  len: number;
}

type DragState =
  | {
      kind: "move";
      items: MoveItem[];
      clickId: string;
      shift: boolean;
      sx: number;
      sy: number;
      moved: boolean;
      dBeat: number;
      dRow: number;
      copy: boolean;
    }
  | {
      kind: "box"; left?: number; top?: number;
      sx: number;
      sy: number;
      x: number;
      y: number;
      moved: boolean;
      beat: number;
      row: number;
      shift: boolean;
    }
  | { kind: "head"; id: string; row: number; at: number; end: number; sx: number; beat: number; moved: boolean }
  | { kind: "tail"; id: string; row: number; at: number; end: number; sx: number; beat: number; moved: boolean }
  | {
      kind: "loop";
      id: string;
      row: number;
      at: number;
      end: number;
      sx: number;
      startBeat: number;
      beat: number;
      moved: boolean;
    }
  | { kind: "cycle"; anchor: number; cur: number; moved: boolean; unit: number }
  | { kind: "seek" }
  | { kind: "order"; id: string; from: number; to: number };

function clampBeat(b: number, size: number): number {
  return Math.max(0, Math.min(size, b));
}

function snapBeat(step: number, b: number): number {
  return step > 0 ? Math.round(b / step) * step : b;
}

function snapUnit(b: number, unit: number): number {
  return Math.round(b / unit) * unit;
}

function laneStyle(t: Track, tall: number): VarStyle {
  return { height: tall, position: "relative", overflow: "hidden", "--h": String(t.hue) };
}

// Build the drawing model of one clip (notes, waveform, loop marks, fades)
function buildGeom(clip: Clip, zoom: number, h: number, peaks: Peaks | null): Geom {
  const w = Math.max(1, clip.len * zoom - 1);
  const H = Math.max(4, h);
  const ps = passes({ ...clip, at: 0 });

  const turns: number[] = [];
  for (const p of ps) {
    if (p.at > 0) turns.push(p.at * zoom);
  }

  const notes: NoteRect[] = [];
  const ns = clip.notes ?? [];
  if (ns.length > 0) {
    let lo = 127;
    let hi = 0;
    for (const n of ns) {
      if (n.midi < lo) lo = n.midi;
      if (n.midi > hi) hi = n.midi;
    }
    if (hi <= lo) hi = lo + 1;
    const span = hi - lo;
    const pad = 2;
    const inner = Math.max(1, H - pad * 2);
    const nh = Math.max(1.5, Math.min(7, (inner / (span + 1)) * 0.85));
    for (const p of ps) {
      for (const n of ns) {
        if (n.at >= p.len) continue;
        const left = (p.at + n.at) * zoom;
        const right = (p.at + Math.min(p.len, n.at + n.len)) * zoom;
        const ww = Math.max(1, right - left - 0.5);
        const t = (hi - n.midi) / span;
        const y = pad + t * (inner - nh);
        const vel = n.vel;
        notes.push({ x: left, y, w: ww, h: nh, o: Math.max(0.25, Math.min(1, vel)) });
      }
    }
  }

  let wave: string | null = null;
  if (peaks && clip.src) {
    const { per, data } = peaks;
    const n = data.length;
    const mid = H / 2;
    const amp = Math.max(0.5, mid - 1);
    const off = clip.off ?? 0;
    const parts: string[] = [];
    for (const p of ps) {
      const x0 = p.at * zoom;
      const x1 = Math.min(w, (p.at + p.len) * zoom);
      if (x1 - x0 < 0.5) continue;
      const count = Math.min(2048, Math.max(1, Math.round(x1 - x0)));
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / zoom;
        const idx = Math.floor((off + t) * per);
        const v = idx >= 0 && idx < n ? data[idx] : 0;
        const a = Math.max(0, Math.min(1, v)) * amp;
        xs.push(x0 + ((i + 0.5) * (x1 - x0)) / count);
        ys.push(mid - a);
      }
      let d = `M${x0.toFixed(2)} ${mid.toFixed(2)}`;
      for (let i = 0; i < count; i++) d += `L${xs[i].toFixed(2)} ${ys[i].toFixed(2)}`;
      d += `L${x1.toFixed(2)} ${mid.toFixed(2)}`;
      for (let i = count - 1; i >= 0; i--) d += `L${xs[i].toFixed(2)} ${(2 * mid - ys[i]).toFixed(2)}`;
      d += "Z";
      parts.push(d);
    }
    if (parts.length > 0) wave = parts.join(" ");
  }

  const fadeIn = Math.max(0, Math.min(clip.len, clip.in ?? 0)) * zoom;
  const fadeOut = Math.max(0, Math.min(clip.len, clip.out ?? 0)) * zoom;

  return { w, h: H, notes, wave, turns, fadeIn, fadeOut };
}

interface ClipBoxProps {
  clip: Clip;
  row: number;
  zoom: number;
  height: number;
  on: boolean;
  peaks: Peaks | null;
  onDown: (e: ReactPointerEvent<HTMLDivElement>, clip: Clip, row: number) => void;
  onDbl: (e: ReactMouseEvent<HTMLDivElement>, clip: Clip, row: number) => void;
  onCtx: (e: ReactMouseEvent<HTMLDivElement>, clip: Clip, row: number) => void;
}

// One clip block, memoized so drags do not redraw every waveform
const ClipBox = memo(function ClipBox({
  clip,
  row,
  zoom,
  height,
  on,
  peaks,
  onDown,
  onDbl,
  onCtx,
}: ClipBoxProps) {
  const g = useMemo(() => buildGeom(clip, zoom, height, peaks), [clip, zoom, height, peaks]);
  const drums = clip.notes !== undefined && clip.notes.length > 0;

  return (
    <div
      className="ar-clip"
      role="button"
      tabIndex={-1}
      aria-label={clip.name ?? "Clip"}
      data-on={on ? "true" : undefined}
      data-mute={clip.mute ? "true" : undefined}
      data-drums={drums ? "true" : undefined}
      style={{ position: "absolute", left: clip.at * zoom, top: 2, width: g.w, height }}
      onPointerDown={(e) => onDown(e, clip, row)}
      onDoubleClick={(e) => onDbl(e, clip, row)}
      onContextMenu={(e) => onCtx(e, clip, row)}
    >
      <b
        className="ar-name"
        style={{ position: "absolute", left: 6, top: 1, zIndex: 1, pointerEvents: "none" }}
      >
        {clip.name ?? ""}
      </b>
      <svg
        className="ar-graph"
        viewBox={`0 0 ${g.w.toFixed(2)} ${g.h.toFixed(2)}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        {g.wave && <path className="ar-wave" d={g.wave} fill="currentColor" fillOpacity={0.35} />}
        {g.notes.map((n, i) => (
          <rect
            key={i}
            className="ar-note"
            x={n.x}
            y={n.y}
            width={n.w}
            height={n.h}
            fill="currentColor"
            fillOpacity={n.o}
          />
        ))}
        {g.turns.map((x, i) => (
          <line
            key={`t${i}`}
            className="ar-turn"
            x1={x}
            y1={0}
            x2={x}
            y2={g.h}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {g.fadeIn > 0 && (
          <polygon
            className="ar-fade"
            points={`0,0 ${g.fadeIn},0 0,${g.h}`}
            fill="currentColor"
            fillOpacity={0.25}
          />
        )}
        {g.fadeOut > 0 && (
          <polygon
            className="ar-fade"
            points={`${g.w},0 ${g.w},${g.h} ${g.w - g.fadeOut},0`}
            fill="currentColor"
            fillOpacity={0.25}
          />
        )}
      </svg>
    </div>
  );
});

// The line of the playhead: moved on its own, nothing else is drawn again
function Needle({ position, zoom }: { position: () => number; zoom: number }) {
  const line = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let id = 0, was = -1;
    const tick = () => { id = requestAnimationFrame(tick); const x = Math.max(0, position() * zoom); if (Math.abs(x - was) > 0.2 && line.current) line.current.style.transform = `translateX(${(was = x)}px)`; };
    tick();
    return () => cancelAnimationFrame(id);
  }, [position, zoom]);
  return <i ref={line} className="ar-playhead" style={{ left: HEAD_W }} />;
}

export default function Arrange(props: Props) {
  const {
    tracks,
    size,
    zoom,
    tall,
    step,
    picked,
    selected,
    sections,
    cycle,
    renderHead,
    overlay,
    foot,
  } = props;

  // Keep the latest props for stable callbacks and the animation frame
  const latest = useRef<Props>(props);
  useEffect(() => { latest.current = props; });

  const viewRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const put = useCallback((d: DragState | null) => {
    dragRef.current = d;
    setDrag(d);
  }, []);

  const [menu, setMenu] = useState<{ x: number; y: number; acts: Act[] } | null>(null);

  const peakFor = (src?: string): Peaks | null => (src ? props.peaksOf(src) : null);

  // The view follows the playhead while it plays
  useEffect(() => {
    const id = setInterval(() => {
      const P = latest.current, v = viewRef.current;
      if (!P.follow || !v || dragRef.current) return;
      const x = P.position() * P.zoom, wide = v.clientWidth - HEAD_W;
      if (x > v.scrollLeft + wide * 0.9 || x < v.scrollLeft) v.scrollLeft = Math.max(0, x - wide * 0.1);
    }, 120);
    return () => clearInterval(id);
  }, []);

  // Close the context menu on outside click or Escape
  useEffect(() => {
    if (!menu) return;
    const onDown = (ev: PointerEvent) => {
      const el = menuRef.current;
      if (el && ev.target instanceof Node && el.contains(ev.target)) return;
      setMenu(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  // Clip gestures (stable callbacks for the memoized blocks)
  const clipDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, clip: Clip, row: number) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const P = latest.current;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (P.tool === "erase" || P.tool === "mute") {
        const ids = P.picked.has(clip.id) ? Array.from(P.picked) : [clip.id];
        if (P.tool === "erase") P.onErase(ids);
        else P.onMute(ids);
        return;
      }
      if (P.tool === "cut") {
        const beat = clampBeat(snapBeat(P.step, clip.at + x / P.zoom), P.size);
        P.onCut(clip.id, beat);
        return;
      }
      if (P.tool === "pen") return;

      // pick tool: resize zones, loop cursor, or move
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture failures
      }
      if (x < EDGE) {
        put({
          kind: "head",
          id: clip.id,
          row,
          at: clip.at,
          end: clip.at + clip.len,
          sx: e.clientX,
          beat: clip.at,
          moved: false,
        });
        return;
      }
      if (x > rect.width - EDGE) {
        if (y > rect.height / 2) {
          put({
            kind: "tail",
            id: clip.id,
            row,
            at: clip.at,
            end: clip.at + clip.len,
            sx: e.clientX,
            beat: clip.at + clip.len,
            moved: false,
          });
        } else {
          const b = clampBeat(clip.at + x / P.zoom, P.size);
          put({
            kind: "loop",
            id: clip.id,
            row,
            at: clip.at,
            end: clip.at + clip.len,
            sx: e.clientX,
            startBeat: b,
            beat: b,
            moved: false,
          });
        }
        return;
      }
      const ids = P.picked.has(clip.id)
        ? new Set(P.picked)
        : e.shiftKey
          ? new Set([...P.picked, clip.id])
          : new Set([clip.id]);
      const items: MoveItem[] = [];
      for (let r = 0; r < P.tracks.length; r++) {
        for (const c of P.clipsOf(P.tracks[r])) {
          if (ids.has(c.id)) items.push({ id: c.id, at: c.at, row: r, len: c.len });
        }
      }
      put({
        kind: "move",
        items,
        clickId: clip.id,
        shift: e.shiftKey,
        sx: e.clientX,
        sy: e.clientY,
        moved: false,
        dBeat: 0,
        dRow: 0,
        copy: false,
      });
    },
    [put],
  );

  const clipDbl = useCallback((e: ReactMouseEvent<HTMLDivElement>, clip: Clip, row: number) => {
    e.stopPropagation();
    const P = latest.current;
    P.onOpen(clip, P.tracks[row]);
  }, []);

  const clipCtx = useCallback((e: ReactMouseEvent<HTMLDivElement>, clip: Clip, row: number) => {
    e.preventDefault();
    e.stopPropagation();
    const P = latest.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const beat = clampBeat(snapBeat(P.step, clip.at + (e.clientX - rect.left) / P.zoom), P.size);
    let ids: string[];
    if (P.picked.has(clip.id)) {
      ids = Array.from(P.picked);
    } else {
      ids = [clip.id];
      P.onPicked(new Set(ids));
    }
    const list = P.acts(ids, P.tracks[row].id, beat);
    if (list.length > 0) setMenu({ x: e.clientX, y: e.clientY, acts: list });
  }, []);

  // Lane background gestures
  const laneDown = (e: ReactPointerEvent<HTMLDivElement>, row: number) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget) return;
    const P = latest.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = clampBeat((e.clientX - rect.left) / P.zoom, P.size);
    if (P.tool === "pen") {
      P.onNew(P.tracks[row].id, clampBeat(snapBeat(P.step, raw), P.size));
      return;
    }
    if (P.tool !== "pick") return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failures
    }
    put({
      kind: "box",
      sx: e.clientX,
      sy: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      beat: raw,
      row,
      shift: e.shiftKey,
    });
  };

  const laneMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const P = latest.current;
    const z = P.zoom;

    if (d.kind === "box") {
      const moved = d.moved || Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 4;
      const o = sheetRef.current?.getBoundingClientRect();
      put({ ...d, x: e.clientX, y: e.clientY, moved, left: o?.left, top: o?.top });
      return;
    }

    if (d.kind === "move") {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) <= 4) return;
      const primary = d.items.find((it) => it.id === d.clickId) ?? d.items[0];
      if (!primary) return;
      const rawD = dx / z;
      let dBeat =
        P.step > 0 ? Math.round((primary.at + rawD) / P.step) * P.step - primary.at : rawD;
      let minAt = Infinity;
      for (const it of d.items) minAt = Math.min(minAt, it.at + dBeat);
      if (minAt < 0) dBeat -= minAt;
      let minRow = Infinity;
      let maxRow = -Infinity;
      for (const it of d.items) {
        minRow = Math.min(minRow, it.row);
        maxRow = Math.max(maxRow, it.row);
      }
      let dRow = Math.round(dy / P.tall);
      if (minRow + dRow < 0) dRow = -minRow;
      if (maxRow + dRow > P.tracks.length - 1) dRow = P.tracks.length - 1 - maxRow;
      put({ ...d, moved: true, dBeat, dRow, copy: e.altKey });
      return;
    }

    if (d.kind === "head") {
      const raw = d.at + (e.clientX - d.sx) / z;
      let b = clampBeat(snapBeat(P.step, raw), P.size);
      if (b > d.end - MIN_LEN) b = d.end - MIN_LEN;
      if (b < 0) b = 0;
      put({ ...d, moved: true, beat: b });
      return;
    }

    if (d.kind === "tail") {
      const raw = d.end + (e.clientX - d.sx) / z;
      let b = clampBeat(snapBeat(P.step, raw), P.size);
      if (b < d.at + MIN_LEN) b = d.at + MIN_LEN;
      put({ ...d, moved: true, beat: b });
      return;
    }

    if (d.kind === "loop") {
      const raw = d.startBeat + (e.clientX - d.sx) / z;
      let b = snapBeat(P.step, raw);
      b = Math.max(d.at, Math.min(d.end, b));
      const moved = d.moved || Math.abs(e.clientX - d.sx) > 2;
      put({ ...d, moved, beat: b });
    }
  };

  const laneUp = () => {
    const d = dragRef.current;
    if (!d) return;
    put(null);
    const P = latest.current;

    if (d.kind === "move") {
      if (!d.moved) {
        if (d.shift) {
          const s = new Set(P.picked);
          s.add(d.clickId);
          P.onPicked(s);
        } else {
          P.onPicked(new Set([d.clickId]));
        }
        return;
      }
      if (d.dBeat !== 0 || d.dRow !== 0 || d.copy) P.onShift(d.items.map((it) => it.id), d.dBeat, d.dRow, d.copy);
      return;
    }
    if (d.kind === "head" || d.kind === "tail" || d.kind === "loop") {
      if (d.moved) (d.kind === "head" ? P.onHead : d.kind === "tail" ? P.onTail : P.onLoop)(d.id, d.beat);
      else P.onPicked(new Set([d.id]));
      return;
    }
    if (d.kind === "box") {
      if (!d.moved) { if (!d.shift) P.onPicked(new Set()); P.onSelect(P.tracks[d.row].id); P.onSeek(snapBeat(P.step, d.beat)); return; }
      const sheet = sheetRef.current?.getBoundingClientRect();
      if (!sheet) return;
      const [x1, x2] = [Math.min(d.sx, d.x), Math.max(d.sx, d.x)].map((x) => (x - sheet.left - HEAD_W) / P.zoom), [y1, y2] = [Math.min(d.sy, d.y), Math.max(d.sy, d.y)].map((y) => (y - sheet.top - topOf(P)) / P.tall);
      P.onPicked(new Set([...(d.shift ? P.picked : []), ...P.tracks.flatMap((t, r) => (r + 1 > y1 && r < y2 ? P.clipsOf(t).filter((c) => c.at < x2 && c.at + c.len > x1).map((c) => c.id) : []))]));
    }
  };

  // The ruler: its top half draws the passage, its lower half moves the playhead
  const rulerBeat = (e: ReactPointerEvent<HTMLElement>) => clampBeat((e.clientX - e.currentTarget.getBoundingClientRect().left) / zoom, size);
  const rulerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const b = rulerBeat(e), unit = step >= 1 ? step : BAR;
    if (e.clientY - e.currentTarget.getBoundingClientRect().top < RULER_H / 2) put({ kind: "cycle", anchor: Math.floor(b / unit) * unit, cur: b, moved: false, unit });
    else { put({ kind: "seek" }); props.onSeek(snapBeat(step, b)); }
  };
  const rulerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d?.kind === "seek") props.onSeek(snapBeat(step, rulerBeat(e)));
    if (d?.kind === "cycle") { const cur = snapUnit(rulerBeat(e), d.unit); if (cur !== d.cur) put({ ...d, cur, moved: d.moved || cur !== d.anchor }); }
  };
  const rulerUp = () => {
    const d = dragRef.current;
    put(null);
    if (d?.kind === "cycle") props.onCycle(d.moved && d.cur !== d.anchor ? { a: Math.min(d.anchor, d.cur), b: Math.max(d.anchor, d.cur) } : null);
  };
  const gripMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current, sheet = sheetRef.current;
    if (d?.kind !== "order" || !sheet) return;
    const to = Math.max(0, Math.min(tracks.length - 1, Math.floor((e.clientY - sheet.getBoundingClientRect().top - topOf(props)) / tall)));
    if (to !== d.to) put({ ...d, to });
  };

  const every = [1, 2, 4, 8, 16, 32].find((n) => n * BAR * zoom >= 44) ?? 64;
  const pass = drag?.kind === "cycle" && drag.moved ? { a: Math.min(drag.anchor, drag.cur), b: Math.max(drag.anchor, drag.cur) } : cycle;
  const moving = drag?.kind === "move" && drag.moved ? new Map(drag.items.map((it) => [it.id, it])) : null;
  const rows = tracks.map((t) => props.clipsOf(t));
  const shown = rows.map((l, r) => {
    const here: { clip: Clip; from: number }[] = l.flatMap((c) => {
      if (moving?.has(c.id) && drag?.kind === "move") return drag.copy || drag.dRow === 0 ? [...(drag.copy ? [{ clip: c, from: r }] : []), ...(drag.dRow === 0 ? [{ clip: { ...c, at: c.at + drag.dBeat }, from: r }] : [])] : [];
      if ((drag?.kind === "tail" || drag?.kind === "loop") && drag.id === c.id) return [{ clip: { ...c, len: drag.beat - c.at }, from: r }];
      if (drag?.kind === "head" && drag.id === c.id) return [{ clip: { ...c, at: drag.beat, len: c.at + c.len - drag.beat }, from: r }];
      return [{ clip: c, from: r }];
    });
    if (moving && drag?.kind === "move" && drag.dRow !== 0 && rows[r - drag.dRow]) here.push(...rows[r - drag.dRow].filter((c) => moving.has(c.id)).map((c) => ({ clip: { ...c, at: c.at + drag.dBeat }, from: r - drag.dRow })));
    return here;
  });
  const open = (e: ReactMouseEvent, list: Act[]) => { e.preventDefault(); if (list.length) setMenu({ x: e.clientX, y: e.clientY, acts: list }); };

  return (
    <div className="ar" ref={viewRef} data-tool={props.tool}>
      <div className="ar-sheet" ref={sheetRef} style={{ width: HEAD_W + size * zoom }}>
        <div className="ar-top" style={{ height: topOf(props) }}>
          <div className="ar-corner" style={{ width: HEAD_W, height: TOP_H }}><b>{tracks.length} piste{tracks.length > 1 ? "s" : ""}</b></div>
          <div className="ar-ruler" style={{ width: size * zoom, height: RULER_H }} title="En haut : glisse pour choisir un passage. En bas : clique pour déplacer la tête de lecture." onPointerDown={rulerDown} onPointerMove={rulerMove} onPointerUp={rulerUp} onPointerCancel={() => put(null)}>
            {Array.from({ length: Math.ceil(size / BAR / every) }, (_, i) => <span key={i} className="ar-num" style={{ left: i * every * BAR * zoom }}>{i * every + 1}</span>)}
            {pass && <i className="ar-cycle" style={{ left: pass.a * zoom, width: (pass.b - pass.a) * zoom }} />}
          </div>
          <div className="ar-parts" style={{ left: HEAD_W, top: RULER_H, width: size * zoom, height: PARTS_H }}>
            {sections.map((s, i) => (
              <button key={s.id} type="button" className="ar-part" style={{ left: s.at * zoom, width: Math.max(8, s.len * zoom - 1) }} title={`${s.label} : clique pour en faire le passage, double-clique pour la nommer, clic droit pour la déplacer`}
                onClick={() => props.onSection(i, "cycle")} onDoubleClick={() => props.onSection(i, "name")}
                onContextMenu={(e) => open(e, [
                  { label: "Avancer cette partie", off: i === 0, run: () => props.onSection(i, "left") }, { label: "Reculer cette partie", off: i === sections.length - 1, run: () => props.onSection(i, "right") },
                  { label: "Doubler cette partie", run: () => props.onSection(i, "twin") }, { label: "Nommer…", run: () => props.onSection(i, "name") }, { label: "Enlever cette partie du morceau", danger: true, run: () => props.onSection(i, "drop") },
                ])}>{s.label}</button>
            ))}
          </div>
          {props.chords && <div className="ar-chords" style={{ top: TOP_H, height: CHORDS_H }}>{props.chords}</div>}
        </div>

        {tracks.map((t, row) => (
          <div className="ar-row" key={t.id} data-on={selected === t.id || undefined} data-off={t.mute || undefined} data-drop={(drag?.kind === "order" && drag.to === row && drag.from !== row) || undefined} style={{ height: tall }}>
            <div className="ar-head" style={{ width: HEAD_W, "--h": String(t.hue) } as VarStyle} onPointerDown={() => props.onSelect(t.id)}
              onClick={(e) => { if (!(e.target as Element).closest("button, input, .ar-grip")) afterClick(e.detail, () => props.onShow(t)); }}>
              <span className="ar-grip" title="Glisser pour changer l'ordre des pistes" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); put({ kind: "order", id: t.id, from: row, to: row }); }} onPointerMove={gripMove} onPointerUp={() => { const d = dragRef.current; put(null); if (d?.kind === "order" && d.to !== d.from) props.onOrder(d.id, d.to); }} onPointerCancel={() => put(null)} />
              {renderHead(t)}
            </div>
            <div className="ar-lane" style={{ ...laneStyle(t, tall), width: size * zoom, backgroundSize: `${BAR * zoom}px 100%, ${zoom < 9 ? BAR * zoom : zoom}px 100%` }}
              onPointerDown={(e) => laneDown(e, row)} onPointerMove={laneMove} onPointerUp={laneUp} onPointerCancel={() => put(null)}
              onDoubleClick={(e) => { if (e.target === e.currentTarget && props.tool === "pick") props.onNew(t.id, Math.floor(((e.clientX - e.currentTarget.getBoundingClientRect().left) / zoom) / BAR) * BAR); }}
              onContextMenu={(e) => { if (e.target !== e.currentTarget) return; props.onSelect(t.id); open(e, props.acts([], t.id, clampBeat(snapBeat(step, (e.clientX - e.currentTarget.getBoundingClientRect().left) / zoom), size))); }}>
              {shown[row].map(({ clip, from }, i) => <ClipBox key={`${clip.id}:${from}:${i}`} clip={clip} row={from} zoom={zoom} height={tall - 5} on={picked.has(clip.id)} peaks={peakFor(clip.src)} onDown={clipDown} onDbl={clipDbl} onCtx={clipCtx} />)}
              {overlay?.(t)}
            </div>
          </div>
        ))}
        {pass && <i className="ar-pass" style={{ left: HEAD_W + pass.a * zoom, width: (pass.b - pass.a) * zoom, top: topOf(props), height: tracks.length * tall }} />}
        {drag?.kind === "box" && drag.moved && drag.left !== undefined && drag.top !== undefined && <i className="ar-box" style={{ left: Math.min(drag.sx, drag.x) - drag.left, top: Math.min(drag.sy, drag.y) - drag.top, width: Math.abs(drag.x - drag.sx), height: Math.abs(drag.y - drag.sy) }} />}
        <Needle position={props.position} zoom={zoom} />
      </div>
      {foot && <div className="ar-foot">{foot}</div>}
      {menu && (
        <div ref={menuRef} className="ar-menu" role="menu" style={{ left: Math.min(menu.x, window.innerWidth - 300), top: Math.max(8, Math.min(menu.y, window.innerHeight - 30 * menu.acts.length - 24)) }}>
          {menu.acts.map((a) => <button key={a.label} type="button" role="menuitem" disabled={a.off} data-danger={a.danger || undefined} onClick={() => { setMenu(null); a.run(); }}><span>{a.label}</span>{a.keys && <kbd>{a.keys}</kbd>}</button>)}
        </div>
      )}
    </div>
  );
}
