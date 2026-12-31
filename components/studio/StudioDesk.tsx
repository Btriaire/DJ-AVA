"use client";
// Under the arrange window: the sound of the track, the mixer, the step sequencer, the piano roll, the instrument that plays the notes of the song.
import { useCallback, useEffect, useRef, useState } from "react";
import { toBuffer } from "@/lib/studioClient";
import { rootOf } from "@/lib/studioMelody";
import { CHANNELS, cleanRack, PATTERNS, renderRack, type Kit, type Rack } from "@/lib/studioRack";
import type { Stereo } from "@/lib/studioSong";
import type { Roll } from "@/lib/studioRoll";
import type { StemsReady } from "@/lib/studioStems";
import type { Insert } from "@/lib/fxPlugs";
import { VST_META } from "@/lib/vstPresets";
import type { AutoPreset, ChannelStrip } from "@/lib/studioStrip";
import { euclideanSteps } from "@/lib/studioTools";
import { PianoRoll } from "./PianoRoll";
import { StudioMixer } from "./StudioMixer";
import TrackSound from "./TrackSound";
import { topsOf } from "@/lib/lightSound";
import { VST_GATE } from "@/lib/vstGate";
import { StudioVstTrack, type LayerProps } from "./StudioVstTrack";
import type { Track } from "./track";
import { PatternKeys, useLoop, usePast, type Clock, type LoopOf, type PanelOf } from "./pattern";

const SAVE = "djsynth.acerack.v1";
const read = (): Rack => { try { return cleanRack(JSON.parse(localStorage.getItem(SAVE) ?? "null")); } catch { return cleanRack(null); } };

export type Pattern = Pick<Track, "rack" | "roll" | "layer">;
interface Props extends Omit<LoopOf, "clockRef"> {
  tracks: Track[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  songKey: string | null | undefined;
  stems: StemsReady[];
  sourceAt: number;
  first: () => number;
  edit: { id: string; of: Pattern } | null;
  heard: (t: Track) => number;
  busy: boolean;
  onTrack: (id: string, p: Partial<Track>) => void;
  onStrip: (id: string, patch: Partial<ChannelStrip>) => void;
  onResetStrip: (id: string) => void;
  onSplit: (id: string) => void;
  onPitch: (id: string, semitones: number) => void;
  onFlex: (id: string, speed: number) => void;
  onNormalizeTrack: (id: string) => void;
  onReverseTrack: (id: string) => void;
  onAutoPreset: (id: string, kind: AutoPreset) => void;
  onTracks?: (next: Track[]) => void;
  onHush: (ids: string) => void;
  onLay: (name: string, hue: number, make: (beat: number, bars: number) => Stereo, of: Pattern, at: number | null) => string | null;
  layer: Omit<LayerProps, "editing" | "busy" | "ready">;
  monoCheck?: boolean;
  onToggleMono?: () => void;
  onClubMaster?: () => void;
  onWidenMaster?: () => void;
  onBounceAll?: () => void;
  master: Insert[];
  plug: { id: string; uid: string } | null;
  onInserts: (id: string, l: Insert[]) => void; // id "": the whole mix
  onPlug: (id: string, uid: string) => void;
  onPattern: (t: Track) => void;
  tab: DeskTab;
  onTab: (t: DeskTab) => void;
}

function RackPanel({ hz, busy, taken, on, setOn, linked, onFree, onLay, onSync, ...loop }: PanelOf<Rack> & { hz: number }) {
  const { ctx } = loop, { now: rack, past, change: write, live, undo } = usePast<Rack>(read, taken), lamp = useRef<HTMLDivElement>(null), paint = useRef<boolean | null>(null), sync = useRef(onSync);
  const change = (p: Partial<Rack>) => write((r) => ({ ...r, ...p })), set = (ch: (typeof CHANNELS)[number][0], k: number, v: boolean) => (r: Rack) => (r.steps[ch][k] === v ? r : { ...r, steps: { ...r.steps, [ch]: r.steps[ch].map((x, i) => (i === k ? v : x)) } });
  const laid = useCallback((r: Rack): [string, (beat: number, bars: number) => Stereo, Rack] => ["Séquenceur", (beat, bars) => renderRack(r, beat, bars, ctx.sampleRate, hz), r], [ctx, hz]);
  useEffect(() => { sync.current = onSync; });
  useEffect(() => { try { localStorage.setItem(SAVE, JSON.stringify(rack)); } catch { /* full: it still plays */ } sync.current(...laid(rack)); }, [rack, laid]);
  const make = useCallback((beat: number) => renderRack(rack, beat, 1, ctx.sampleRate, hz), [rack, ctx, hz]);
  useLoop(loop, on, make, (at) => { const el = lamp.current; if (el) { el.dataset.step = String(Math.floor(at * 16)); el.style.setProperty("--at", el.dataset.step); } });

  const applyEuclidean = (pulses: number) => {
    onFree();
    write((r) => ({
      ...r,
      steps: {
        ...r.steps,
        kick: euclideanSteps(pulses === 3 ? 4 : pulses, 16, 0),
        clap: euclideanSteps(2, 16, 4),
        hat: euclideanSteps(Math.min(16, pulses * 2 + 2), 16, 1),
        perc: euclideanSteps(pulses, 16, 2),
        bass: euclideanSteps(pulses, 16, 0),
      },
    }));
  };

  const randomizeGroove = () => {
    onFree();
    const pick = (n: number) => euclideanSteps(n, 16, Math.floor(Math.random() * 4));
    write((r) => ({
      ...r,
      steps: {
        kick: pick(3 + Math.floor(Math.random() * 3)),
        clap: euclideanSteps(2, 16, 4),
        snare: Math.random() > 0.5 ? euclideanSteps(2, 16, 4) : new Array(16).fill(false),
        hat: pick(6 + Math.floor(Math.random() * 6)),
        open: euclideanSteps(4, 16, 2),
        perc: pick(3 + Math.floor(Math.random() * 4)),
        bass: pick(3 + Math.floor(Math.random() * 4)),
      },
    }));
  };

  return (
    <div className="lg-rack" onPointerUp={() => { paint.current = null; }} onPointerLeave={() => { paint.current = null; }}>
      <div className="lg-row">
        <PatternKeys on={on} setOn={setOn} linked={linked} busy={busy} onFree={onFree} onLay={() => onLay(...laid(rack), null)} />
        <label className="lg-line">Motif <select className="prep-input lg-field" value="" onChange={(e) => { const p = PATTERNS.find(([n]) => n === e.target.value); if (p) { onFree(); change(p[1]); } }}><option value="">Choisir…</option>{PATTERNS.map(([n]) => <option key={n}>{n}</option>)}</select></label>
        <label className="lg-line">Sons <select className="prep-input lg-field" value={rack.kit} onChange={(e) => change({ kit: e.target.value as Kit })}><option value="909">Type 909</option><option value="808">Type 808</option><option value="brut">Bruts</option></select></label>
        <label className="lg-line">Swing <input type="range" min={0} max={0.6} step={0.05} value={rack.swing} onChange={(e) => change({ swing: +e.target.value })} /></label>
        <span className="lg-qgroup">
          <b>Euclidien</b>
          {([3, 4, 5, 7] as const).map((k) => (
            <button key={k} type="button" className="hw-btn" title={`Génère un groove euclidien ${k}/16`} onClick={() => applyEuclidean(k)}>
              {k}/16
            </button>
          ))}
          <button type="button" className="hw-btn" title="Inventer un motif rythmique euclidien aléatoire" onClick={randomizeGroove}>
            Aléatoire
          </button>
        </span>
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

export type DeskTab = "smart" | "mixer" | "rack" | "roll" | "vst";
export const DESK_TABS: [DeskTab, string][] = [["smart", "Son"], ["mixer", "Mixage"], ["rack", "Pas à pas"], ["roll", "Motif"], ["vst", "Notes du morceau"]];
const thumbOf = (t: Track) => (t.layer ? `/module-thumbs/${VST_GATE[t.layer.vst]}.jpg` : t.kit ? "/module-thumbs/vstdrum.jpg" : undefined);
const lookOf = (t: Track) => ({ thumb: thumbOf(t), instrument: t.layer ? VST_META[t.layer.vst].title.replace(/ ·.*$/, "") : t.roll ? "Notes" : t.rack ? "Séquenceur" : undefined });
const scene = (l: Track[], s: "all" | "inst" | "vox" | "rhythm" | "break" | "reset"): Track[] => l.map((t) => ({ ...t, solo: false, mute: s === "inst" ? t.id === "vocals" : s === "vox" ? t.id !== "vocals" : s === "rhythm" ? t.id !== "drums" && t.id !== "bass" : s === "break" ? t.id === "drums" : false, ...(s === "reset" && { gain: 1, strip: undefined }) }));

export function StudioDesk({
  tracks,
  selectedId,
  onSelect,
  songKey,
  stems,
  sourceAt,
  first,
  edit,
  heard,
  busy,
  onTrack,
  onStrip,
  onResetStrip,
  onSplit,
  onPitch,
  onFlex,
  onNormalizeTrack,
  onReverseTrack,
  onAutoPreset,
  onTracks,
  onHush,
  onLay,
  layer,
  monoCheck,
  onToggleMono,
  onClubMaster,
  onWidenMaster,
  onBounceAll,
  master,
  plug,
  onInserts,
  onPlug,
  onPattern,
  from,
  tab,
  onTab: setTab,
  ...p
}: Props) {
  const [on, setOn] = useState({ rack: false, roll: false }), [laid, setLaid] = useState({ rack: { id: "", taken: null as { of: Rack } | null }, roll: { id: "", taken: null as { of: Roll } | null } }), [seen, setSeen] = useState(edit), clockRef = useRef<Clock>({ t0: 0, on: 0 });
  if (edit !== seen) { // its panel opens on it
    setSeen(edit);
    if (edit?.of.rack || edit?.of.roll) { const k = edit.of.roll ? "roll" : "rack"; setLaid((l) => ({ ...l, [k]: { id: edit.id, taken: { of: edit.of[k] } } })); }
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

  const activeTrack = tracks.find((t) => t.id === selectedId) ?? tracks[0] ?? null;

  return (
    <section className="lg-desk" aria-label="Réglages, mixage, rythme et notes">
      {tab === "smart" && <TrackSound track={activeTrack} look={activeTrack ? lookOf(activeTrack) : {}} busy={busy} plug={plug && plug.id === activeTrack?.id ? plug.uid : null}
        onStrip={(patch) => activeTrack && onStrip(activeTrack.id, patch)} onReset={() => activeTrack && onResetStrip(activeTrack.id)} onInserts={(l) => activeTrack && onInserts(activeTrack.id, l)} onPlug={(uid) => activeTrack && onPlug(activeTrack.id, uid)}
        onInstrument={() => { if (activeTrack?.layer) onPlug(activeTrack.id, "vst"); else if (activeTrack) onPattern(activeTrack); }} onSplit={() => activeTrack && onSplit(activeTrack.id)} onPitch={(st) => activeTrack && onPitch(activeTrack.id, st)} onFlex={(v) => activeTrack && onFlex(activeTrack.id, v)}
        onNormalize={() => activeTrack && onNormalizeTrack(activeTrack.id)} onReverse={() => activeTrack && onReverseTrack(activeTrack.id)} onAuto={(k) => activeTrack && onAutoPreset(activeTrack.id, k)} />}
      {tab === "mixer" && <StudioMixer tracks={tracks} selectedId={activeTrack?.id ?? null} onSelect={onSelect} onOpenSound={(id) => { onSelect(id); setTab("smart"); }} look={lookOf} onTrack={onTrack} onStrip={onStrip} hasStems={tracks.some((t) => t.stem)} onScene={(k) => onTracks?.(scene(tracks, k))}
        levels={() => { const at = p.position(); return tracks.map((t): [number, number] => { const g = heard(t); if (!g) return [0, 0]; const [l, r] = topsOf(t.buf, Math.floor((at - t.start) * t.buf.sampleRate), 1600), pan = t.strip?.pan ?? 0; return [l * g * Math.min(1, 1 - pan), r * g * Math.min(1, 1 + pan)]; }); }}
        {...{ master, plug, onInserts, onPlug }} onInstrument={(t) => (t.layer ? onPlug(t.id, "vst") : onPattern(t))} mono={!!monoCheck} onMono={() => onToggleMono?.()} onWiden={() => onWidenMaster?.()} onClub={() => onClubMaster?.()} onBounce={() => onBounceAll?.()} />}
      <div hidden={tab !== "rack"}><RackPanel {...of("rack")} clockRef={clockRef} taken={laid.rack.taken} hz={rootOf(songKey).hz / 2} /></div>
      <div hidden={tab !== "roll"}><PianoRoll {...of("roll")} clockRef={clockRef} taken={laid.roll.taken} songKey={songKey} stems={stems} sourceAt={sourceAt} first={first} shown={tab === "roll"} /></div>
      {tab === "vst" && <StudioVstTrack {...layer} editing={activeTrack?.layer ? activeTrack : null} busy={busy} ready={stems.length > 0} />}
    </section>
  );
}
