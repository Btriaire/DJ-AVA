"use client";
// The tracks of AVA Music Studio on their ruler: Logic Pro-style track selection, live Strip badges, interactive Volume Automation lane (A), and yellow cycle passage.
import { Menu } from "./Menu";
import type { RoleId } from "@/lib/studioCompose";
import type { Hit } from "@/lib/audio/vstDrumCore";
import { useEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { askText } from "@/lib/ask";
import { marks, snap } from "@/lib/studioSong";
import { CHANNELS, type Rack } from "@/lib/studioRack";
import type { Roll } from "@/lib/studioRoll";
import type { Layer } from "@/lib/studioVstRender";
import type { StudioMarker } from "@/lib/studioMaster";
import { evalAutomation, type AutoPoint, type ChannelStrip } from "@/lib/studioStrip";

export type TrackKind = "audio" | "stem" | "vst" | "drums" | "mic";

export interface Track {
  id: string;
  name: string;
  hue: number;
  buf: AudioBuffer;
  start: number;
  gain: number;
  mute: boolean;
  solo: boolean;
  redo: boolean;
  stem: boolean;
  free: boolean;
  kind?: TrackKind;
  locked?: boolean;
  rack?: Rack;
  roll?: Roll;
  strip?: ChannelStrip;
  role?: RoleId; // its place in the band (« Composer »)
  hits?: Hit[]; // a drum part read in a MIDI file
  layer?: Layer; // an instrument that plays with the song: its sound can be changed later
}

const KIND_TAG: Record<TrackKind, string> = {
  audio: "AUD",
  stem: "STM",
  vst: "VST",
  drums: "DRM",
  mic: "MIC",
};

function kindOfTrack(t: Track): TrackKind {
  if (t.kind) return t.kind;
  if (t.rack) return "drums";
  if (t.roll) return "vst";
  if (t.stem) return "stem";
  return "audio";
}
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
  if (!l.length) return "";
  const top = Math.max(...l.map((n) => n.midi)), row = Math.min(14, 88 / (top - Math.min(...l.map((n) => n.midi)) + 1)), x = 500 / (bars * 16);
  return Array.from({ length: Math.ceil(bars / long) }, (_, b) => l.map((n) => { const w = Math.max(0.6, n.len * x - 0.5).toFixed(2), h = (row * 0.85).toFixed(1); return `M${((b * long * 16 + n.at) * x).toFixed(2)},${(6 + (top - n.midi) * row).toFixed(1)}h${w}v${h}h-${w}z`; }).join("")).join("");
}

function Region({ t, total, bpm, showAuto, onMove, onNotes }: { t: Track; total: number; bpm: number; showAuto: boolean; onMove: (start: number) => void; onNotes: () => void }) {
  const { buf, roll, rack } = t, path = useMemo(() => (roll || rack ? motif(roll, rack, buf.duration, bpm) : shape(buf, 500)), [buf, roll, rack, bpm]), grab = useRef<{ x: number; start: number; w: number } | null>(null);
  const move = (e: PointerEvent) => { const g = grab.current; if (g) onMove(snap(g.start + ((e.clientX - g.x) / g.w) * total, bpm)); };
  const place = { left: `${(t.start / total) * 100}%`, width: `${(t.buf.duration / total) * 100}%` };
  const inner = <><b>{t.name}</b><svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg></>;
  if (!t.free || showAuto || t.locked) return <div className="lg-region" style={place}>{inner}</div>;
  return (
    <button type="button" className="lg-region lg-free" style={place} aria-label={`${t.name} : déplacer avec les flèches`} title={t.roll || t.rack ? "Glisse pour déplacer, double-clique pour changer le motif" : "Glisse pour déplacer"} onDoubleClick={onNotes}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, start: t.start, w: e.currentTarget.parentElement!.clientWidth }; }}
      onPointerMove={move} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
      onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); onMove(snap(t.start + d * (bpm > 0 ? 60 / bpm : 0.1), bpm)); } }}>{inner}</button>
  );
}

const EMPTY_AUTO: AutoPoint[] = [];

function AutoOverlay({
  track,
  total,
  onChange,
}: {
  track: Track;
  total: number;
  onChange: (pts: AutoPoint[]) => void;
}) {
  const pts = track.strip?.auto ?? EMPTY_AUTO;
  const yOf = (v: number) => 100 - (Math.max(0, Math.min(1.25, v)) / 1.25) * 92 - 4;
  const poly = useMemo(() => {
    if (!pts.length) return `0,${yOf(1)} 100,${yOf(1)}`;
    const firstY = yOf(evalAutomation(pts, 0));
    const lastY = yOf(evalAutomation(pts, total));
    const mid = pts.map((p) => `${((p.t / total) * 100).toFixed(2)},${yOf(p.v).toFixed(1)}`);
    return [`0,${firstY.toFixed(1)}`, ...mid, `100,${lastY.toFixed(1)}`].join(" ");
  }, [pts, total]);

  const handleClick = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    const v = Math.max(0, Math.min(1.25, Number(((1 - y) * 1.25).toFixed(2))));
    const nearIdx = pts.findIndex((p) => Math.abs(p.t - t) < Math.max(0.25, total * 0.015));
    const next = nearIdx >= 0
      ? pts.map((p, i) => (i === nearIdx ? { t: Number(t.toFixed(2)), v } : p))
      : [...pts, { t: Number(t.toFixed(2)), v }].sort((a, b) => a.t - b.t);
    onChange(next);
  };

  return (
    <div
      className="lg-auto-lane"
      title="Automation volume : clic pour poser/déplacer un point, clic sur un point pour le supprimer"
      onPointerDown={handleClick}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1={yOf(1)} x2="100" y2={yOf(1)} className="lg-auto-zero" />
        <polyline points={poly} className="lg-auto-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {pts.map((p, i) => (
        <button
          key={`${p.t}-${i}`}
          type="button"
          className="lg-auto-dot"
          style={{ left: `${(p.t / total) * 100}%`, top: `${yOf(p.v)}%` }}
          title={`${Math.round(p.v * 100)} % à ${Math.floor(p.t / 60)}:${String(Math.floor(p.t % 60)).padStart(2, "0")} — cliquer pour supprimer`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onChange(pts.filter((_, k) => k !== i));
          }}
        />
      ))}
    </div>
  );
}

interface Props {
  tracks: Track[];
  total: number;
  bpm: number;
  zoom: number;
  cycle: Cycle | null;
  markers?: StudioMarker[];
  selectedId?: string | null;
  showAuto?: boolean;
  position: () => number;
  onSeek: (t: number) => void;
  onCycle: (c: Cycle | null) => void;
  onSelect?: (id: string) => void;
  onTrack: (id: string, p: Partial<Track>) => void;
  onRemove: (id: string) => void;
  onDuplicate?: (t: Track) => void;
  onTileLoop?: (t: Track) => void;
  onSplit?: (id: string) => void;
  onAutomation?: (id: string, pts: AutoPoint[]) => void;
  onPattern: (t: Track) => void;
}

export function StudioTimeline({
  tracks,
  total,
  bpm,
  zoom,
  cycle,
  markers = [],
  selectedId,
  showAuto = false,
  position,
  onSeek,
  onCycle,
  onSelect,
  onTrack,
  onRemove,
  onDuplicate,
  onTileLoop,
  onSplit,
  onAutomation,
  onPattern,
}: Props) {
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
        <div className="lg-corner"><b>Pistes</b> {tracks.length}{showAuto ? " · Auto" : ""}</div>
        {tracks.map((t) => {
          const st = t.strip;
          const selected = selectedId === t.id;
          const hasEq = !!(st && (st.hpf > 22 || st.low !== 0 || st.mid !== 0 || st.high !== 0));
          const hasComp = !!(st && st.comp > 0.01);
          const hasFx = !!(st && (st.reverb > 0.01 || st.delay > 0.01));
          const hasAuto = !!(st?.auto?.length);
          const tk = kindOfTrack(t);
          return (
            <div
              key={t.id}
              className="lg-head"
              style={{ "--h": t.hue } as CSSProperties}
              data-off={t.mute || undefined}
              data-selected={selected || undefined}
              onClick={() => onSelect?.(t.id)}
            >
              <i aria-hidden="true" />
              <div className="flex min-w-0 items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className="shrink-0 rounded px-1 py-px font-mono text-[8px] font-black tracking-wider text-black"
                    style={{ background: `oklch(0.76 0.14 ${t.hue})` }}
                    title={`Type de piste : ${tk.toUpperCase()}`}
                  >
                    {KIND_TAG[tk]}
                  </span>
                  <strong
                    title={`${t.name} — cliquer pour ses réglages, double-cliquer pour renommer`}
                    onDoubleClick={async (e) => {
                      e.stopPropagation();
                      const next = await askText("Nouveau nom de la piste", t.name);
                      if (next && next.trim()) onTrack(t.id, { name: next.trim().slice(0, 48) });
                    }}
                  >
                    {t.name}
                  </strong>
                </div>
                {(hasEq || hasComp || hasFx || hasAuto || t.locked) && (
                  <span className="lg-badges" aria-label="Traitements actifs">
                    {t.locked && <b title="Piste verrouillée (Freeze)">L</b>}
                    {hasEq && <b title="Channel EQ actif">EQ</b>}
                    {hasComp && <b title="Compresseur actif">C</b>}
                    {hasFx && <b title="Bus Reverb/Delay actif">FX</b>}
                    {hasAuto && <b title="Automation volume active">A</b>}
                  </span>
                )}
              </div>
              <span className="lg-ms" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="hw-btn" aria-pressed={t.mute} aria-label={`Couper ${t.name}`} title="Couper le son" onClick={() => onTrack(t.id, { mute: !t.mute })}>M</button>
                <button type="button" className="hw-btn" aria-pressed={t.solo} aria-label={`Isoler ${t.name}`} title="Écouter seule" onClick={() => onTrack(t.id, { solo: !t.solo })}>S</button>
                {(t.roll || t.rack) && <button type="button" className="hw-btn" aria-label={`Changer le motif de ${t.name}`} title="Changer le motif, en bas" onClick={() => onPattern(t)}>Notes</button>}
                <Menu label="Plus" name="lg-track" title="Refaire, verrouiller, scinder, dupliquer, retirer">
                <button type="button" className="hw-btn lg-redo" aria-pressed={t.redo} aria-label={`Refaire ${t.name}`} title="À refaire dans un autre style" onClick={() => onTrack(t.id, { redo: !t.redo })}>À refaire dans un autre style</button>
                <button type="button" className="hw-btn" aria-pressed={!!t.locked} aria-label={`Verrouiller ${t.name}`} title="Verrouiller / Geler la piste (empêche les déplacements)" onClick={() => onTrack(t.id, { locked: !t.locked })}>Verrouiller</button>
                {onSplit && !t.locked && <button type="button" className="hw-btn" aria-label={`Scinder ${t.name} à la tête`} title="Scinder à la tête de lecture (touche T)" onClick={() => onSplit(t.id)}>Scinder à la tête</button>}
                {t.free && onDuplicate && <button type="button" className="hw-btn" aria-label={`Dupliquer ${t.name}`} title="Dupliquer cette piste à la suite" onClick={() => onDuplicate(t)}>Dupliquer à la suite</button>}
                {t.free && !t.locked && onTileLoop && <button type="button" className="hw-btn" aria-label={`Boucler ${t.name} sur tout le morceau`} title="Boucler cette piste sur toute la durée du morceau" onClick={() => onTileLoop(t)}>Répéter jusqu&apos;à la fin</button>}
                {t.free && !t.locked && <button type="button" className="hw-btn" aria-label={`Retirer ${t.name}`} title="Retirer la piste" onClick={() => onRemove(t.id)}>Retirer</button>}
                </Menu>
              </span>
              <input type="range" min={0} max={1.5} step={0.01} value={t.gain} aria-label={`Volume ${t.name}`} onClick={(e) => e.stopPropagation()} onChange={(e) => onTrack(t.id, { gain: +e.target.value })} onDoubleClick={() => onTrack(t.id, { gain: 1 })} />
            </div>
          );
        })}
      </div>
      <div className="lg-scroll">
        <div className="lg-lanes" style={{ width: `${zoom * 100}%`, "--bar": `${((marks(total, bpm, 700 * zoom)[1]?.at ?? total) / total) * 100}%` } as CSSProperties}>
          <div className="lg-ruler" ref={ruler} {...lane} title="Clique pour placer la lecture, glisse pour choisir un passage">
            {marks(total, bpm, 700 * zoom).map((m) => <span key={m.at} style={{ left: `${(m.at / total) * 100}%` }}>{m.label}</span>)}
            {markers.map((mk, idx) => (
              <button
                key={mk.id}
                type="button"
                className="lg-flag"
                style={{ left: `${Math.min(98, (mk.at / total) * 100)}%` }}
                title={`${mk.label} (${Math.floor(mk.at / 60)}:${String(Math.floor(mk.at % 60)).padStart(2, "0")}) — clic: aller, Maj+clic: sélectionner la section`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) {
                    const nextAt = markers[idx + 1]?.at ?? total;
                    if (nextAt - mk.at > 0.2) onCycle({ a: mk.at, b: nextAt });
                  } else {
                    onSeek(mk.at);
                  }
                }}
              >
                {mk.label}
              </button>
            ))}
            {cycle && <div className="lg-cycle" style={{ left: `${(cycle.a / total) * 100}%`, width: `${((cycle.b - cycle.a) / total) * 100}%` }} />}
          </div>
          {tracks.map((t) => (
            <div
              key={t.id}
              className="lg-lane"
              style={{ "--h": t.hue } as CSSProperties}
              data-off={t.mute || undefined}
              data-selected={selectedId === t.id || undefined}
              {...(showAuto ? {} : lane)}
              onClick={() => onSelect?.(t.id)}
            >
              <Region t={t} total={total} bpm={bpm} showAuto={showAuto} onMove={(start) => onTrack(t.id, { start })} onNotes={() => { if (t.roll || t.rack || t.layer) onPattern(t); }} />
              {showAuto && onAutomation && (
                <AutoOverlay track={t} total={total} onChange={(pts) => onAutomation(t.id, pts)} />
              )}
            </div>
          ))}
          {cycle && <div className="lg-pass" style={{ left: `${(cycle.a / total) * 100}%`, width: `${((cycle.b - cycle.a) / total) * 100}%` }} />}
          <div className="lg-playhead" ref={head} />
        </div>
      </div>
    </div>
  );
}
