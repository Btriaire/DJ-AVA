"use client";
// Under the playlist: Step Sequencer (with Euclidean grooves), Piano Roll, Logic Pro Console Mixer (EQ mini-curve, Pan, Comp, Bus Reverb/Delay, Dual VU + Stereo Out), and Smart Controls.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { toBuffer } from "@/lib/studioClient";
import { rootOf } from "@/lib/studioMelody";
import { CHANNELS, cleanRack, PATTERNS, renderRack, type Kit, type Rack } from "@/lib/studioRack";
import type { Stereo } from "@/lib/studioSong";
import type { Roll } from "@/lib/studioRoll";
import type { StemsReady } from "@/lib/studioStems";
import { DEFAULT_STRIP, STRIP_PRESETS, stripOf, type AutoPreset, type ChannelStrip } from "@/lib/studioStrip";
import { euclideanSteps } from "@/lib/studioTools";
import { PianoRoll } from "./PianoRoll";
import { EqCurveSvg, SmartControls } from "./SmartControls";
import { StudioVstTrack } from "./StudioVstTrack";
import type { Track } from "./StudioTimeline";
import { PatternKeys, useLoop, usePast, type Clock, type LoopOf, type PanelOf } from "./pattern";

const SAVE = "djsynth.acerack.v1";
const read = (): Rack => { try { return cleanRack(JSON.parse(localStorage.getItem(SAVE) ?? "null")); } catch { return cleanRack(null); } };

export type Pattern = Pick<Track, "rack" | "roll">;
interface Props extends Omit<LoopOf, "clockRef"> {
  tracks: Track[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  bpm: number;
  head: number;
  cycle: { a: number; b: number } | null;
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
  onAddVstTrack?: (name: string, stereo: Stereo) => void;
  monoCheck?: boolean;
  onToggleMono?: () => void;
  onClubMaster?: () => void;
  onWidenMaster?: () => void;
  onBounceAll?: () => void;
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

const fmtPanShort = (p: number) => (Math.abs(p) < 0.03 ? "C" : p < 0 ? `L${Math.round(-p * 100)}` : `R${Math.round(p * 100)}`);

function Mixer({
  tracks,
  selectedId,
  onSelect,
  onOpenSmart,
  position,
  heard,
  onTrack,
  onStrip,
  onTracks,
  monoCheck,
  onToggleMono,
  onClubMaster,
  onWidenMaster,
  onBounceAll,
}: Pick<Props, "tracks" | "selectedId" | "onSelect" | "position" | "heard" | "onTrack" | "onStrip" | "onTracks" | "monoCheck" | "onToggleMono" | "onClubMaster" | "onWidenMaster" | "onBounceAll"> & { onOpenSmart: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), now = useRef({ tracks, position, heard });
  useEffect(() => { now.current = { tracks, position, heard }; });
  useEffect(() => { // live stereo L/R VU metering per strip + Stereo Out master bus
    const id = setInterval(() => {
      if (document.hidden || !box.current) return;
      const { tracks: l, position: at, heard: lv } = now.current, t = at();
      let masterL = 0;
      let masterR = 0;
      box.current.querySelectorAll<HTMLElement>("[data-vu-track]").forEach((stripEl, i) => {
        const k = l[i];
        if (!k) return;
        const c0 = k.buf.getChannelData(0);
        const c1 = k.buf.numberOfChannels > 1 ? k.buf.getChannelData(1) : c0;
        const p = Math.floor((t - k.start) * k.buf.sampleRate);
        let topL = 0;
        let topR = 0;
        for (let j = Math.max(0, p - 1200); j < Math.min(c0.length, p + 1200); j += 4) {
          topL = Math.max(topL, Math.abs(c0[j]));
          topR = Math.max(topR, Math.abs(c1[j]));
        }
        const gain = lv(k);
        const pan = k.strip?.pan ?? 0;
        const gL = gain * Math.min(1, 1 - pan);
        const gR = gain * Math.min(1, 1 + pan);
        const outL = topL * gL;
        const outR = topR * gR;
        masterL += outL;
        masterR += outR;
        const bars = stripEl.querySelectorAll<HTMLElement>(".lg-vu i");
        if (bars[0]) bars[0].style.height = `${Math.min(100, Math.sqrt(outL) * 100).toFixed(0)}%`;
        if (bars[1]) bars[1].style.height = `${Math.min(100, Math.sqrt(outR) * 100).toFixed(0)}%`;
      });
      const mBars = box.current.querySelectorAll<HTMLElement>("[data-vu-master] .lg-vu i");
      if (mBars[0]) mBars[0].style.height = `${Math.min(100, Math.sqrt(Math.min(1.5, masterL)) * 100).toFixed(0)}%`;
      if (mBars[1]) mBars[1].style.height = `${Math.min(100, Math.sqrt(Math.min(1.5, masterR)) * 100).toFixed(0)}%`;
    }, 60);
    return () => clearInterval(id);
  }, []);

  const hasStems = tracks.some((t) => t.stem);
  const applyScene = (scene: "all" | "inst" | "vox" | "rhythm" | "break" | "reset") => {
    const next = tracks.map((t) => {
      if (scene === "reset") return { ...t, gain: 1, mute: false, solo: false, strip: undefined };
      if (scene === "all") return { ...t, mute: false, solo: false };
      if (scene === "inst") return { ...t, mute: t.id === "vocals", solo: false };
      if (scene === "vox") return { ...t, mute: t.id !== "vocals", solo: false };
      if (scene === "rhythm") return { ...t, mute: t.id !== "drums" && t.id !== "bass", solo: false };
      return { ...t, mute: t.id === "drums", solo: false };
    });
    if (onTracks) onTracks(next);
    else next.forEach((t) => onTrack(t.id, { gain: t.gain, mute: t.mute, solo: t.solo, strip: t.strip }));
  };

  return (
    <div className="flex flex-col">
      {tracks.length > 0 && (
        <div className="lg-quickbar" role="group" aria-label="Scènes de mixage">
          <span className="lg-qgroup">
            <b>Scènes Console</b>
            <button type="button" className="hw-btn" onClick={() => applyScene("all")}>Tout</button>
            {hasStems && (
              <>
                <button type="button" className="hw-btn" onClick={() => applyScene("inst")}>Instrumental</button>
                <button type="button" className="hw-btn" onClick={() => applyScene("vox")}>Acapella</button>
                <button type="button" className="hw-btn" onClick={() => applyScene("rhythm")}>Batterie + Basse</button>
                <button type="button" className="hw-btn" onClick={() => applyScene("break")}>Break sans batterie</button>
              </>
            )}
            <button type="button" className="hw-btn" onClick={() => applyScene("reset")}>Reset Console</button>
          </span>
          <span className="lg-hints">Clique sur la courbe EQ d&apos;une tranche pour ouvrir ses Smart Controls</span>
        </div>
      )}
      <div className="lg-mixer" ref={box}>
        {tracks.map((t) => {
          const st = stripOf(t.strip);
          return (
            <div
              key={t.id}
              data-vu-track=""
              data-selected={selectedId === t.id || undefined}
              className="lg-strip lg-strip-pro"
              role="group"
              aria-label={`Tranche ${t.name}`}
              style={{ "--h": t.hue } as CSSProperties}
              data-off={t.mute || undefined}
              onClick={() => onSelect(t.id)}
            >
              <strong title={t.name}>{t.name}</strong>
              <div className="flex items-center justify-center gap-1" role="group" aria-label={`Couleur de ${t.name}`} onClick={(e) => e.stopPropagation()}>
                {[245, 145, 75, 300, 195, 22].map((hue) => (
                  <button
                    key={hue}
                    type="button"
                    aria-label={`Couleur ${hue}`}
                    title="Changer la couleur de piste (style Logic Pro)"
                    className="h-2.5 w-2.5 rounded-full transition-transform hover:scale-125"
                    style={{
                      background: `oklch(0.75 0.16 ${hue})`,
                      outline: t.hue === hue ? "2px solid #fff" : "none",
                      outlineOffset: 1,
                    }}
                    onClick={() => onTrack(t.id, { hue })}
                  />
                ))}
              </div>
              <select
                className="prep-input w-full px-1 py-0.5 text-[10px]"
                aria-label={`Preset de ${t.name}`}
                value={st.preset ?? ""}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const p = STRIP_PRESETS.find((x) => x.id === e.target.value);
                  if (p) onStrip(t.id, { ...DEFAULT_STRIP, ...p.patch, preset: p.id, auto: st.auto });
                }}
              >
                <option value="">Preset…</option>
                {STRIP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>

              <EqCurveSvg
                strip={st}
                mini
                onClick={() => onOpenSmart(t.id)}
              />

              <label className="lg-strip-ctl" onClick={(e) => e.stopPropagation()}>
                <span><b>Comp</b><i>{Math.round(st.comp * 100)}%</i></span>
                <input type="range" min={0} max={1} step={0.05} value={st.comp} aria-label={`Compresseur ${t.name}`} onDoubleClick={() => onStrip(t.id, { comp: 0, preset: "" })} onChange={(e) => onStrip(t.id, { comp: +e.target.value, preset: "" })} />
              </label>
              <label className="lg-strip-ctl" onClick={(e) => e.stopPropagation()}>
                <span><b>Rev</b><i>{Math.round(st.reverb * 100)}%</i></span>
                <input type="range" min={0} max={1} step={0.05} value={st.reverb} aria-label={`Reverb ${t.name}`} onDoubleClick={() => onStrip(t.id, { reverb: 0, preset: "" })} onChange={(e) => onStrip(t.id, { reverb: +e.target.value, preset: "" })} />
              </label>
              <label className="lg-strip-ctl" onClick={(e) => e.stopPropagation()}>
                <span><b>Dly</b><i>{Math.round(st.delay * 100)}%</i></span>
                <input type="range" min={0} max={1} step={0.05} value={st.delay} aria-label={`Delay ${t.name}`} onDoubleClick={() => onStrip(t.id, { delay: 0, preset: "" })} onChange={(e) => onStrip(t.id, { delay: +e.target.value, preset: "" })} />
              </label>
              <label className="lg-strip-ctl" onClick={(e) => e.stopPropagation()}>
                <span><b>Pan</b><i>{fmtPanShort(st.pan)}</i></span>
                <input type="range" min={-1} max={1} step={0.05} value={st.pan} aria-label={`Panoramique ${t.name}`} onDoubleClick={() => onStrip(t.id, { pan: 0 })} onChange={(e) => onStrip(t.id, { pan: +e.target.value })} />
              </label>

              <div className="lg-fader" onClick={(e) => e.stopPropagation()}>
                <div className="lg-vu-pair" aria-hidden="true">
                  <div className="lg-vu"><i /></div>
                  <div className="lg-vu"><i /></div>
                </div>
                <input type="range" min={0} max={1.5} step={0.01} value={t.gain} aria-label={`Fader ${t.name}`} aria-orientation="vertical" className="dj-fader-v" onChange={(e) => onTrack(t.id, { gain: +e.target.value })} onDoubleClick={() => onTrack(t.id, { gain: 1 })} />
              </div>
              <output>{t.gain > 0.001 ? `${(20 * Math.log10(t.gain)).toFixed(1)} dB` : "coupé"}</output>
              <span className="lg-ms" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="hw-btn" aria-pressed={t.mute} aria-label={`Couper ${t.name}, table`} onClick={() => onTrack(t.id, { mute: !t.mute })}>M</button>
                <button type="button" className="hw-btn" aria-pressed={t.solo} aria-label={`Isoler ${t.name}, table`} onClick={() => onTrack(t.id, { solo: !t.solo })}>S</button>
                <button type="button" className="hw-btn" aria-pressed={st.phase} aria-label={`Phase ${t.name}`} title="Inverser la phase" onClick={() => onStrip(t.id, { phase: !st.phase })}>Ø</button>
              </span>
            </div>
          );
        })}

        {/* Logic Pro Stereo Out Master Bus Strip (Interactive Pol Design) */}
        <div className="lg-strip lg-strip-pro lg-master-strip" data-vu-master="" role="group" aria-label="Sortie Stéréo Master">
          <strong>Stereo Out</strong>
          <span className="text-[10px] text-neutral-400">Bus 1 · Reverb</span>
          <span className="text-[10px] text-neutral-400">Bus 2 · Delay</span>
          <div className="mt-1 flex w-full flex-col gap-1">
            {onToggleMono && (
              <button
                type="button"
                className={`hw-btn w-full py-1 text-[10px] font-bold ${monoCheck ? "hw-btn-on" : ""}`}
                aria-pressed={monoCheck}
                title="Écoute Mono pour vérifier la phase club"
                onClick={onToggleMono}
              >
                {monoCheck ? "MONO ON" : "MONO"}
              </button>
            )}
            {onWidenMaster && (
              <button
                type="button"
                className="hw-btn w-full py-1 text-[10px] font-bold"
                title="Élargir l'image stéréo du mix (+25%)"
                onClick={onWidenMaster}
              >
                Stéréo +25%
              </button>
            )}
            {onClubMaster && (
              <button
                type="button"
                className="hw-btn w-full py-1 text-[10px] font-bold"
                title="Appliquer le traitement Club Master (EQ + Limiter)"
                onClick={onClubMaster}
              >
                Club Master
              </button>
            )}
            {onBounceAll && (
              <button
                type="button"
                className="hw-go w-full py-1 text-[10px] font-black"
                title="Fusionner toutes les pistes (EQ, Comp, FX, Automation)"
                onClick={onBounceAll}
              >
                Bounce
              </button>
            )}
          </div>
          <div className="lg-fader mt-auto">
            <div className="lg-vu-pair" aria-hidden="true">
              <div className="lg-vu"><i /></div>
              <div className="lg-vu"><i /></div>
            </div>
          </div>
          <output>{monoCheck ? "MONO" : "L / R"}</output>
          <span className="text-[10px] font-bold text-led">MASTER</span>
        </div>
      </div>
    </div>
  );
}

type Tab = "smart" | "mixer" | "rack" | "roll" | "vst";
const TABS: [Tab, string][] = [
  ["smart", "Smart Controls & EQ"],
  ["mixer", "Console Logic"],
  ["rack", "Séquenceur à pas"],
  ["roll", "Piano roll"],
  ["vst", "VST & MIDI"],
];

export function StudioDesk({
  tracks,
  selectedId,
  onSelect,
  bpm,
  head,
  cycle,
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
  onAddVstTrack,
  monoCheck,
  onToggleMono,
  onClubMaster,
  onWidenMaster,
  onBounceAll,
  from,
  ...p
}: Props) {
  const [tab, setTab] = useState<Tab>("smart"), [on, setOn] = useState({ rack: false, roll: false }), [laid, setLaid] = useState({ rack: { id: "", taken: null as { of: Rack } | null }, roll: { id: "", taken: null as { of: Roll } | null } }), [seen, setSeen] = useState(edit), clockRef = useRef<Clock>({ t0: 0, on: 0 });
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

  const activeTrack = tracks.find((t) => t.id === selectedId) ?? tracks[0] ?? null;

  return (
    <section className="lg-desk" aria-label="Smart Controls, Console Logic, Séquenceur et Piano roll">
      <div className="lg-win" role="group" aria-label="Panneau du bas">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className="hw-btn"
            aria-pressed={tab === k}
            data-live={((k === "rack" || k === "roll") && on[k]) || undefined}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "smart" && (
        <SmartControls
          track={activeTrack}
          bpm={bpm}
          head={head}
          cycle={cycle}
          busy={busy}
          onStrip={(patch) => { if (activeTrack) onStrip(activeTrack.id, patch); }}
          onResetStrip={() => { if (activeTrack) onResetStrip(activeTrack.id); }}
          onSplit={() => { if (activeTrack) onSplit(activeTrack.id); }}
          onPitch={(st) => { if (activeTrack) onPitch(activeTrack.id, st); }}
          onFlex={(sp) => { if (activeTrack) onFlex(activeTrack.id, sp); }}
          onNormalize={() => { if (activeTrack) onNormalizeTrack(activeTrack.id); }}
          onReverse={() => { if (activeTrack) onReverseTrack(activeTrack.id); }}
          onAutoPreset={(kind) => { if (activeTrack) onAutoPreset(activeTrack.id, kind); }}
        />
      )}
      {tab === "mixer" && (
        <Mixer
          tracks={tracks}
          selectedId={activeTrack?.id ?? null}
          onSelect={onSelect}
          onOpenSmart={(id) => {
            onSelect(id);
            setTab("smart");
          }}
          position={p.position}
          heard={heard}
          onTrack={onTrack}
          onStrip={onStrip}
          onTracks={onTracks}
          monoCheck={monoCheck}
          onToggleMono={onToggleMono}
          onClubMaster={onClubMaster}
          onWidenMaster={onWidenMaster}
          onBounceAll={onBounceAll}
        />
      )}
      <div hidden={tab !== "rack"}><RackPanel {...of("rack")} clockRef={clockRef} taken={laid.rack.taken} hz={rootOf(songKey).hz / 2} /></div>
      <div hidden={tab !== "roll"}><PianoRoll {...of("roll")} clockRef={clockRef} taken={laid.roll.taken} songKey={songKey} stems={stems} sourceAt={sourceAt} first={first} shown={tab === "roll"} /></div>
      {tab === "vst" && onAddVstTrack && (
        <StudioVstTrack bpm={bpm} songKey={songKey} busy={busy} onAddVstTrack={onAddVstTrack} />
      )}
    </section>
  );
}
