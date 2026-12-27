"use client";
// The tracks of the studio on their ruler: the yellow cycle marks the passage the tools work on.
import { useEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { marks, snap } from "@/lib/studioSong";
import { CHANNELS, type Rack } from "@/lib/studioRack";
import type { Roll } from "@/lib/studioRoll";

export interface Track { id: string; name: string; hue: number; buf: AudioBuffer; start: number; gain: number; mute: boolean; solo: boolean; redo: boolean; stem: boolean; free: boolean; rack?: Rack; roll?: Roll }
export interface Cycle { a: number; b: number }

function shape(buf: AudioBuffer, n: number): string { // the outline of the sound, mirrored
  const c = buf.getChannelData(0), step = c.length / n, top: string[] = [], low: string[] = [];
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let k = Math.floor(i * step), e = Math.min(c.length, Math.floor((i + 1) * step)), s = Math.max(1, Math.floor(step / 200)); k < e; k += s) m = Math.max(m, Math.abs(c[k]));
    top.push(`${i},${(50 - m * 46).toFixed(1)}`); low.unshift(`${i},${(50 + m * 46).toFixed(1)}`);
  }
  return `M${top.join("L")}L${low.join("L")}Z`;
}

function motif(roll: Roll | undefined, rack: Rack | undefined, seconds: number, bpm: number): string { // the notes of a pattern, as small bars
  const l = roll?.notes ?? CHANNELS.flatMap(([ch], i) => (rack?.steps[ch] ?? []).flatMap((v, at) => (v ? [{ at, len: 0.8, midi: -i }] : []))), long = roll?.bars ?? 1, bars = Math.max(1, Math.round((seconds * (bpm > 0 ? bpm : 124)) / 240));
  const top = Math.max(...l.map((n) => n.midi)), row = Math.min(14, 88 / (top - Math.min(...l.map((n) => n.midi)) + 1)), x = 500 / (bars * 16);
  return Array.from({ length: Math.ceil(bars / long) }, (_, b) => l.map((n) => { const w = Math.max(0.6, n.len * x - 0.5).toFixed(2), h = (row * 0.85).toFixed(1); return `M${((b * long * 16 + n.at) * x).toFixed(2)},${(6 + (top - n.midi) * row).toFixed(1)}h${w}v${h}h-${w}z`; }).join("")).join("");
}

function Region({ t, total, bpm, onMove, onNotes }: { t: Track; total: number; bpm: number; onMove: (start: number) => void; onNotes: () => void }) {
  const { buf, roll, rack } = t, path = useMemo(() => (roll || rack ? motif(roll, rack, buf.duration, bpm) : shape(buf, 500)), [buf, roll, rack, bpm]), grab = useRef<{ x: number; start: number; w: number } | null>(null);
  const move = (e: PointerEvent) => { const g = grab.current; if (g) onMove(snap(g.start + ((e.clientX - g.x) / g.w) * total, bpm)); };
  const place = { left: `${(t.start / total) * 100}%`, width: `${(t.buf.duration / total) * 100}%` };
  const inner = <><b>{t.name}</b><svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg></>;
  if (!t.free) return <div className="lg-region" style={place}>{inner}</div>;
  return (
    <button type="button" className="lg-region lg-free" style={place} aria-label={`${t.name} : déplacer avec les flèches`} title={t.roll || t.rack ? "Glisse pour déplacer, double-clique pour changer le motif" : "Glisse pour déplacer"} onDoubleClick={onNotes}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, start: t.start, w: e.currentTarget.parentElement!.clientWidth }; }}
      onPointerMove={move} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
      onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); onMove(snap(t.start + d * (bpm > 0 ? 60 / bpm : 0.1), bpm)); } }}>{inner}</button>
  );
}

interface Props { tracks: Track[]; total: number; bpm: number; zoom: number; cycle: Cycle | null; position: () => number; onSeek: (t: number) => void; onCycle: (c: Cycle | null) => void; onTrack: (id: string, p: Partial<Track>) => void; onRemove: (id: string) => void; onPattern: (t: Track) => void }

export function StudioTimeline({ tracks, total, bpm, zoom, cycle, position, onSeek, onCycle, onTrack, onRemove, onPattern }: Props) {
  const head = useRef<HTMLDivElement>(null), ruler = useRef<HTMLDivElement>(null), from = useRef<number | null>(null), pos = useRef(position);
  useEffect(() => { pos.current = position; });
  useEffect(() => { // the playhead follows the sound, outside React
    let id = 0;
    const draw = () => { if (head.current && !document.hidden) head.current.style.left = `${Math.min(100, (pos.current() / total) * 100)}%`; id = requestAnimationFrame(draw); };
    draw();
    return () => cancelAnimationFrame(id);
  }, [total]);
  const at = (e: PointerEvent) => { const r = ruler.current!.getBoundingClientRect(); return Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total)); };
  const down = (e: PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); };
  const drag = (e: PointerEvent) => { const a = from.current; if (a === null) return; const b = at(e); if (Math.abs(b - a) > total / 150) { const x = snap(Math.min(a, b), bpm), y = Math.min(total, snap(Math.max(a, b), bpm)); if (y - x > 0.2) onCycle({ a: x, b: y }); } };
  const up = (e: PointerEvent) => { const a = from.current; from.current = null; if (a !== null && Math.abs(at(e) - a) <= total / 150) onSeek(a); };
  const lane = { onPointerDown: down, onPointerMove: drag, onPointerUp: up, onPointerCancel: () => { from.current = null; } };
  return (
    <div className="lg-arrange">
      <div className="lg-heads">
        <div className="lg-corner"><b>Playlist</b> {tracks.length} piste{tracks.length > 1 ? "s" : ""}</div>
        {tracks.map((t) => (
          <div key={t.id} className="lg-head" style={{ "--h": t.hue } as CSSProperties} data-off={t.mute || undefined}>
            <i aria-hidden="true" /><strong title={t.name}>{t.name}</strong>
            <span className="lg-ms">
              <button type="button" className="hw-btn" aria-pressed={t.mute} aria-label={`Couper ${t.name}`} title="Couper le son" onClick={() => onTrack(t.id, { mute: !t.mute })}>M</button>
              <button type="button" className="hw-btn" aria-pressed={t.solo} aria-label={`Isoler ${t.name}`} title="Écouter seule" onClick={() => onTrack(t.id, { solo: !t.solo })}>S</button>
              <button type="button" className="hw-btn lg-redo" aria-pressed={t.redo} aria-label={`Refaire ${t.name}`} title="À refaire dans un autre style" onClick={() => onTrack(t.id, { redo: !t.redo })}>R</button>
              {(t.roll || t.rack) && <button type="button" className="hw-btn" aria-label={`Changer le motif de ${t.name}`} title="Changer le motif, en bas" onClick={() => onPattern(t)}>N</button>}
              {t.free && <button type="button" className="hw-btn" aria-label={`Retirer ${t.name}`} title="Retirer la piste" onClick={() => onRemove(t.id)}>×</button>}
            </span>
            <input type="range" min={0} max={1.5} step={0.01} value={t.gain} aria-label={`Volume ${t.name}`} onChange={(e) => onTrack(t.id, { gain: +e.target.value })} onDoubleClick={() => onTrack(t.id, { gain: 1 })} />
          </div>
        ))}
      </div>
      <div className="lg-scroll">
        <div className="lg-lanes" style={{ width: `${zoom * 100}%`, "--bar": `${((marks(total, bpm, 700 * zoom)[1]?.at ?? total) / total) * 100}%` } as CSSProperties}>
          <div className="lg-ruler" ref={ruler} {...lane} title="Clique pour placer la lecture, glisse pour choisir un passage">
            {marks(total, bpm, 700 * zoom).map((m) => <span key={m.at} style={{ left: `${(m.at / total) * 100}%` }}>{m.label}</span>)}
            {cycle && <div className="lg-cycle" style={{ left: `${(cycle.a / total) * 100}%`, width: `${((cycle.b - cycle.a) / total) * 100}%` }} />}
          </div>
          {tracks.map((t) => <div key={t.id} className="lg-lane" style={{ "--h": t.hue } as CSSProperties} data-off={t.mute || undefined} {...lane}><Region t={t} total={total} bpm={bpm} onMove={(start) => onTrack(t.id, { start })} onNotes={() => { if (t.roll || t.rack) onPattern(t); }} /></div>)}
          {cycle && <div className="lg-pass" style={{ left: `${(cycle.a / total) * 100}%`, width: `${((cycle.b - cycle.a) / total) * 100}%` }} />}
          <div className="lg-playhead" ref={head} />
        </div>
      </div>
    </div>
  );
}
