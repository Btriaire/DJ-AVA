"use client";
// Under the playlist: the step sequencer, the piano roll and the mixer.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { toBuffer } from "@/lib/studioClient";
import { rootOf } from "@/lib/studioMelody";
import { CHANNELS, cleanRack, PATTERNS, renderRack, type Kit, type Rack } from "@/lib/studioRack";
import type { Stereo } from "@/lib/studioSong";
import type { Roll } from "@/lib/studioRoll";
import type { StemsReady } from "@/lib/studioStems";
import { PianoRoll } from "./PianoRoll";
import type { Track } from "./StudioTimeline";
import { PatternKeys, useLoop, usePast, type Clock, type LoopOf, type PanelOf } from "./pattern";

const SAVE = "djsynth.acerack.v1";
const read = (): Rack => { try { return cleanRack(JSON.parse(localStorage.getItem(SAVE) ?? "null")); } catch { return cleanRack(null); } };

export type Pattern = Pick<Track, "rack" | "roll">;
interface Props extends Omit<LoopOf, "clockRef"> {
  tracks: Track[]; songKey: string | null | undefined; stems: StemsReady[]; sourceAt: number; first: () => number; edit: { id: string; of: Pattern } | null; heard: (t: Track) => number; busy: boolean; // edit: a laid pattern taken up again
  onTrack: (id: string, p: Partial<Track>) => void; onHush: (ids: string) => void; onLay: (name: string, hue: number, make: (beat: number, bars: number) => Stereo, of: Pattern, at: number | null) => string | null;
}

function RackPanel({ hz, busy, taken, on, setOn, linked, onFree, onLay, onSync, ...loop }: PanelOf<Rack> & { hz: number }) {
  const { ctx } = loop, { now: rack, past, change: write, live, undo } = usePast<Rack>(read, taken), lamp = useRef<HTMLDivElement>(null), paint = useRef<boolean | null>(null), sync = useRef(onSync);
  const change = (p: Partial<Rack>) => write((r) => ({ ...r, ...p })), set = (ch: (typeof CHANNELS)[number][0], k: number, v: boolean) => (r: Rack) => (r.steps[ch][k] === v ? r : { ...r, steps: { ...r.steps, [ch]: r.steps[ch].map((x, i) => (i === k ? v : x)) } });
  const laid = useCallback((r: Rack): [string, (beat: number, bars: number) => Stereo, Rack] => ["Séquenceur", (beat, bars) => renderRack(r, beat, bars, ctx.sampleRate, hz), r], [ctx, hz]);
  useEffect(() => { sync.current = onSync; });
  useEffect(() => { try { localStorage.setItem(SAVE, JSON.stringify(rack)); } catch { /* full: it still plays */ } sync.current(...laid(rack)); }, [rack, laid]);
  const make = useCallback((beat: number) => renderRack(rack, beat, 1, ctx.sampleRate, hz), [rack, ctx, hz]);
  useLoop(loop, on, make, (at) => { const el = lamp.current; if (el) { el.dataset.step = String(Math.floor(at * 16)); el.style.setProperty("--at", el.dataset.step); } });
  return (
    <div className="lg-rack" onPointerUp={() => { paint.current = null; }} onPointerLeave={() => { paint.current = null; }}>
      <div className="lg-row">
        <PatternKeys on={on} setOn={setOn} linked={linked} busy={busy} onFree={onFree} onLay={() => onLay(...laid(rack), null)} />
        <label className="lg-line">Motif <select className="prep-input lg-field" value="" onChange={(e) => { const p = PATTERNS.find(([n]) => n === e.target.value); if (p) { onFree(); change(p[1]); } }}><option value="">Choisir…</option>{PATTERNS.map(([n]) => <option key={n}>{n}</option>)}</select></label>
        <label className="lg-line">Sons <select className="prep-input lg-field" value={rack.kit} onChange={(e) => change({ kit: e.target.value as Kit })}><option value="909">Type 909</option><option value="808">Type 808</option><option value="brut">Bruts</option></select></label>
        <label className="lg-line">Swing <input type="range" min={0} max={0.6} step={0.05} value={rack.swing} onChange={(e) => change({ swing: +e.target.value })} /></label>
        <button type="button" className="hw-btn lg-key" disabled={!past.length} onClick={undo}>Annuler</button>
      </div>
      <div className="lg-steps" ref={lamp} data-on={on || undefined}>
        {CHANNELS.map(([ch, name]) => (
          <div key={ch} className="lg-chan" role="group" aria-label={name}>
            <input type="range" min={0} max={1} step={0.05} value={rack.vol[ch]} aria-label={`Volume ${name}`} onChange={(e) => change({ vol: { ...rack.vol, [ch]: +e.target.value } })} />
            <button type="button" className="hw-btn lg-chname" title="Vider cette ligne" onClick={() => change({ steps: { ...rack.steps, [ch]: rack.steps[ch].map(() => false) } })}>{name}</button>
            {rack.steps[ch].map((v, k) => <button key={k} type="button" className="hw-step lg-step" data-beat={Math.floor(k / 4) % 2 || undefined} aria-pressed={v} aria-label={`${name}, pas ${k + 1}`}
              onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); paint.current = !v; write(set(ch, k, !v)); }} onPointerEnter={() => { if (paint.current !== null) live(set(ch, k, paint.current)); }} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); write(set(ch, k, !v)); } }} />)}
          </div>
        ))}
        {on && <i className="lg-lamp" aria-hidden="true" />}
      </div>
    </div>
  );
}

function Mixer({ tracks, position, heard, onTrack }: Pick<Props, "tracks" | "position" | "heard" | "onTrack">) {
  const box = useRef<HTMLDivElement>(null), now = useRef({ tracks, position, heard });
  useEffect(() => { now.current = { tracks, position, heard }; });
  useEffect(() => { // the level is read in the sound itself, at the playhead
    const id = setInterval(() => {
      if (document.hidden || !box.current) return;
      const { tracks: l, position: at, heard: lv } = now.current, t = at();
      box.current.querySelectorAll<HTMLElement>(".lg-vu i").forEach((el, i) => { const k = l[i]; if (!k) return; const c = k.buf.getChannelData(0), p = Math.floor((t - k.start) * k.buf.sampleRate); let top = 0; for (let j = Math.max(0, p - 1200); j < Math.min(c.length, p + 1200); j += 3) top = Math.max(top, Math.abs(c[j])); el.style.height = `${Math.min(100, Math.sqrt(top * lv(k)) * 100).toFixed(0)}%`; });
    }, 60);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="lg-mixer" ref={box}>
      {tracks.map((t) => (
        <div key={t.id} className="lg-strip" role="group" aria-label={`Tranche ${t.name}`} style={{ "--h": t.hue } as CSSProperties} data-off={t.mute || undefined}>
          <strong title={t.name}>{t.name}</strong>
          <div className="lg-fader"><div className="lg-vu" aria-hidden="true"><i /></div><input type="range" min={0} max={1.5} step={0.01} value={t.gain} aria-label={`Fader ${t.name}`} aria-orientation="vertical" className="dj-fader-v" onChange={(e) => onTrack(t.id, { gain: +e.target.value })} onDoubleClick={() => onTrack(t.id, { gain: 1 })} /></div>
          <output>{t.gain > 0.001 ? `${(20 * Math.log10(t.gain)).toFixed(1)} dB` : "coupé"}</output>
          <span className="lg-ms"><button type="button" className="hw-btn" aria-pressed={t.mute} aria-label={`Couper ${t.name}, table`} onClick={() => onTrack(t.id, { mute: !t.mute })}>M</button><button type="button" className="hw-btn" aria-pressed={t.solo} aria-label={`Isoler ${t.name}, table`} onClick={() => onTrack(t.id, { solo: !t.solo })}>S</button></span>
        </div>
      ))}
    </div>
  );
}

type Tab = "rack" | "roll" | "mixer";
const TABS: [Tab, string][] = [["rack", "Séquenceur à pas"], ["roll", "Piano roll"], ["mixer", "Table de mixage"]];
export function StudioDesk({ tracks, songKey, stems, sourceAt, first, edit, heard, busy, onTrack, onHush, onLay, from, ...p }: Props) {
  const [tab, setTab] = useState<Tab>("rack"), [on, setOn] = useState({ rack: false, roll: false }), [laid, setLaid] = useState({ rack: { id: "", taken: null as { of: Rack } | null }, roll: { id: "", taken: null as { of: Roll } | null } }), [seen, setSeen] = useState(edit), clockRef = useRef<Clock>({ t0: 0, on: 0 });
  if (edit !== seen) { // its panel opens on it
    setSeen(edit);
    if (edit) { const k = edit.of.roll ? "roll" : "rack"; setTab(k); setLaid((l) => ({ ...l, [k]: { id: edit.id, taken: { of: edit.of[k] } } })); }
  }
  const linkOf = (k: "rack" | "roll") => tracks.find((t) => t.id === laid[k].id && t[k]);
  const of = (k: "rack" | "roll") => {
    const mine = linkOf(k), link = (id: string) => setLaid((l) => (l[k].id === id ? l : { ...l, [k]: { ...l[k], id } }));
    return {
      ...p, busy, on: on[k], linked: !!mine, from: mine ? mine.start : from, setOn: (v: boolean) => setOn((o) => ({ ...o, [k]: v })), onFree: () => link(""),
      onLay: (name: string, make: (beat: number, bars: number) => Stereo, r: Rack | Roll, at: number | null) => { const id = onLay(name, k === "roll" ? 165 : 55, make, { [k]: r }, at); if (id) link(id); },
      onSync: (name: string, make: (beat: number, bars: number) => Stereo, r: Rack | Roll) => { // at the same place and as long
        if (!mine || JSON.stringify(mine[k]) === JSON.stringify(r)) return;
        const { beat } = p.grid();
        onTrack(mine.id, { name, [k]: r, buf: toBuffer(p.ctx, make(beat, Math.max(1, Math.round(mine.buf.duration / (4 * beat))))) });
      },
    };
  };
  const hush = (["rack", "roll"] as const).map((k) => (on[k] ? (linkOf(k)?.id ?? "") : "")).join(" "); // a pattern that turns here is not played by its track as well
  useEffect(() => { onHush(hush); return () => onHush(""); }, [hush, onHush]);
  return (
    <section className="lg-desk" aria-label="Séquenceur, piano roll et table de mixage">
      <div className="lg-win" role="group" aria-label="Panneau du bas">{TABS.map(([k, l]) => <button key={k} type="button" className="hw-btn" aria-pressed={tab === k} data-live={(k !== "mixer" && on[k]) || undefined} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div hidden={tab !== "rack"}><RackPanel {...of("rack")} clockRef={clockRef} taken={laid.rack.taken} hz={rootOf(songKey).hz / 2} /></div>
      <div hidden={tab !== "roll"}><PianoRoll {...of("roll")} clockRef={clockRef} taken={laid.roll.taken} songKey={songKey} stems={stems} sourceAt={sourceAt} first={first} shown={tab === "roll"} /></div>
      {tab === "mixer" && <Mixer tracks={tracks} position={p.position} heard={heard} onTrack={onTrack} />}
    </section>
  );
}
