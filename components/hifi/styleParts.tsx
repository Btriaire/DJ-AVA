"use client";
// The controls every style of stereo is built with: they all drive the same amplifier and the same player.
import { useEffect, useReducer, useRef, type ReactNode } from "react";
import { Glyph } from "@/components/Icons";
import { Turntable } from "@/components/Turntable";
import { volumeDb, type Hifi, type HifiState } from "@/lib/audio/hifi";
import { scratch } from "@/lib/audio/scratch";
import type { DJEngine } from "@/lib/audio/engine";
import { TT, grooveOf } from "@/lib/turntable";
import { mmss, type PlayerActs, type PlayerState } from "./HifiPlayer";
import { HfKey, HfKnob, useFrames } from "./parts";
import "./styles/table.css";

export interface StyleProps { hifi: Hifi; s: HifiState; st: PlayerState; a: PlayerActs; deck: ReactNode }

export function Keys({ st, a }: { st: PlayerState; a: PlayerActs }) {
  const none = !st.songs.length;
  return (
    <div className="st-keys">
      <HfKey label="Précédent" disabled={none} onClick={a.prev}><Glyph k="prev" /></HfKey>
      <HfKey label={st.playing ? "Pause" : "Lecture"} disabled={none} onClick={st.playing ? a.pause : a.play}><Glyph k={st.playing ? "pause" : "play"} /></HfKey>
      <HfKey label="Stop" disabled={none} onClick={a.stop}><Glyph k="stop" /></HfKey>
      <HfKey label="Suivant" disabled={none} onClick={a.next}><Glyph k="next" /></HfKey>
    </div>
  );
}

export function Vol({ hifi, s, size }: { hifi: Hifi; s: HifiState; size: number }) {
  const db = volumeDb(s.volume), text = db === -Infinity ? "Muet" : db > -0.5 ? "0 dB" : `−${Math.abs(Math.round(db))} dB`;
  return <div className="st-vol"><HfKnob label="Volume" value={s.volume} min={0} max={1} def={0.85} size={size} text={text} caption={`Volume ${text}`} onChange={(volume) => hifi.set({ volume })} /></div>;
}

const TONES = { bass: ["Graves", 10], treble: ["Aigus", 10], balance: ["Balance", 1] } as const;
export function Tone({ k, hifi, s, size }: { k: keyof typeof TONES; hifi: Hifi; s: HifiState; size: number }) {
  const [name, top] = TONES[k], v = s[k];
  return <HfKnob label={name} value={v} min={-top} max={top} def={0} size={size} steps={21} text={k === "balance" ? (v ? `${v < 0 ? "Gauche" : "Droite"} ${Math.round(Math.abs(v) * 100)} %` : "Centre") : `${v > 0 ? "+" : ""}${v} dB`} caption={name} onChange={(x) => hifi.set({ [k]: x })} />;
}

const SWITCHES = { power: "Marche", loudness: "Loudness", direct: "Direct", muting: "Sourdine", subsonic: "Subsonique" } as const;
export function Sw({ k, hifi, s }: { k: keyof typeof SWITCHES; hifi: Hifi; s: HifiState }) {
  return <HfKey label={SWITCHES[k]} on={s[k]} lamp={k === "muting" || k === "power" ? "rouge" : "vert"} onClick={() => hifi.set({ [k]: !s[k] })} />;
}

// any drawing that follows the song: --p goes from 0 to 1, and a hand or the keyboard moves it
export function Place({ st, a, className, children }: { st: PlayerState; a: PlayerActs; className: string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), held = useRef(false);
  const show = (p: number) => box.current?.style.setProperty("--p", p.toFixed(4));
  useFrames(() => {
    if (held.current) return;
    const { pos, dur } = a.clock(), p = dur > 0 ? Math.min(1, pos / dur) : 0;
    show(p);
    if (input.current) input.current.value = String(Math.round(p * 1000));
  }, 8);
  return (
    <div ref={box} className={`st-place ${className}`}>
      {children}
      <input ref={input} type="range" min={0} max={1000} step={5} defaultValue={0} disabled={!st.running} aria-label="Position dans le titre"
        onPointerDown={() => { held.current = true; }} onPointerCancel={() => { held.current = false; }}
        onPointerUp={(e) => { held.current = false; a.seek(Number(e.currentTarget.value) / 1000); }}
        onChange={(e) => { const p = Number(e.currentTarget.value) / 1000; if (held.current) show(p); else a.seek(p); }} />
    </div>
  );
}

export function Clock({ st, a }: { st: PlayerState; a: PlayerActs }) {
  const el = useRef<HTMLSpanElement>(null);
  useFrames(() => { const { pos, dur } = a.clock(), t = !st.running ? "--:--" : st.remain ? `-${mmss(Math.max(0, dur - pos))}` : mmss(pos); if (el.current && el.current.textContent !== t) el.current.textContent = t; }, 5);
  return <span ref={el} className="st-clock">--:--</span>;
}

export function Title({ st }: { st: PlayerState }) {
  const x = st.running ? st.songs[st.index] : undefined;
  return <span className="st-title" title={x?.title}>{x ? `${x.title}${x.artist ? ` — ${x.artist}` : ""}` : st.setName || "Choisis un set"}</span>;
}

export function Leds({ hifi, n }: { hifi: Hifi; n: number }) {
  const box = useRef<HTMLDivElement>(null);
  useFrames(() => {
    const { l, r } = hifi.levels();
    box.current?.querySelectorAll<HTMLElement>("p").forEach((row, side) => {
      const lit = Math.round(((side ? r : l) + 42) / 36 * n);
      row.querySelectorAll<HTMLElement>("b").forEach((b, i) => { const on = String(i < lit); if (b.dataset.on !== on) b.dataset.on = on; });
    });
  }, 30);
  return <div ref={box} className="st-leds" aria-hidden="true">{[0, 1].map((k) => <p key={k}>{Array.from({ length: n }, (_, i) => <b key={i} data-on="false" />)}</p>)}</div>;
}

// the turntable of the Platines page, on the song the stereo is playing
export function Table({ engine, side, look, st, a }: { engine: DJEngine; side: "A" | "B"; look: string; st: PlayerState; a: PlayerActs }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const m = scratch(engine); m.atTable(true); return () => m.atTable(false); }, [engine]);
  const arm = useRef<HTMLElement>(null);
  // the straight arm of the flat stereo slides along its rail, square to the groove
  useFrames(() => { const { pos, dur } = a.clock(), mm = st.running && dur > 0 ? grooveOf(pos / dur) : TT.platter + 22; arm.current?.style.setProperty("--x", (((TT.cx + mm) / TT.w) * 100).toFixed(2)); }, 4);
  return <div className="hf-tt" data-look={look}><Turntable engine={engine} deck={side === "A" ? engine.deckA : engine.deckB} side={side} onChange={redraw} onStart={st.playing ? a.pause : a.play} />{look === "danois" && <div className="tt-tan" aria-hidden="true"><i className="tan-rail" /><b ref={arm} className="tan-arm" /></div>}</div>;
}
