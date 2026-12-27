"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { FADERS, PHONE_FX, STEM_MODES, type Msg, type PhoneState } from "@/lib/audio/remoteShared";
import "./telephone.css";

type Side = "A" | "B";
const EQ_NAMES = ["Volume", "Graves", "Médiums", "Aigus", "Filtre"];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// a fader for the thumb: it moves by as much as the finger does, so touching it never makes the sound jump
function Slide({ label, value, onChange, wide = false, middle = false }: { label: string; value: number; onChange: (v: number) => void; wide?: boolean; middle?: boolean }) {
  const [own, setOwn] = useState<number | null>(null), from = useRef<{ at: number; v: number } | null>(null), tap = useRef(0), v = own ?? value;
  const at = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); return wide ? e.clientX / (r.width - 32) : -e.clientY / (r.height - 36); }; // only its moves count, in lengths of travel: the page may shift under the finger
  const set = (x: number) => { const n = clamp(middle && Math.abs(x - 0.5) < 0.03 ? 0.5 : x); setOwn(n); onChange(n); };
  const end = () => { from.current = null; setTimeout(() => { if (!from.current) setOwn(null); }, 600); };
  const key = (e: KeyboardEvent) => { const d = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key]; if (d) { e.preventDefault(); set(v + d); end(); } };
  return (
    <div className={`t-slide${wide ? " t-wide" : ""}`}>
      <div role="slider" className={`fd-hand ${wide ? "fd-cross" : "fd-v"} ${middle ? "fd-rest" : ""}`} style={{ "--fd-p": v } as CSSProperties} tabIndex={0} aria-label={label} aria-orientation={wide ? "horizontal" : "vertical"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} onKeyDown={key}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { at: at(e), v }; if (middle && e.timeStamp - tap.current < 300) { set(0.5); from.current.v = 0.5; } tap.current = e.timeStamp; }}
        onPointerMove={(e) => { if (from.current) set(from.current.v + at(e) - from.current.at); }} onPointerUp={end} onPointerCancel={end}>
        <i className="fd-slot" /><i className="fd-cap" />
      </div>
      <span>{label}</span>
    </div>
  );
}

export default function Telephone() {
  const [st, setSt] = useState<PhoneState | null>(null);
  const [link, setLink] = useState<"wait" | "on" | "off" | "none">("wait");
  const [side, setSide] = useState<Side>("A");
  const [fx, setFx] = useState(PHONE_FX[0]);
  const [dot, setDot] = useState<{ x: number; y: number } | null>(null);
  const room = useRef(""), queue = useRef(new Map<string, Msg>()), busy = useRef(false), held = useRef("");

  useEffect(() => {
    let es: EventSource | null = null, again: ReturnType<typeof setTimeout>;
    const open = () => {
      room.current = location.hash.slice(1);
      if (!room.current) { setLink("none"); return; }
      es = new EventSource(`/api/remote?role=phone&room=${encodeURIComponent(room.current)}`);
      es.onmessage = ({ data }) => { const o = JSON.parse(data); if (o.app === false) setLink("off"); else setLink("on"); if (o.m) setSt(o.m); };
      es.onerror = () => { setLink("off"); es?.close(); again = setTimeout(open, 2000); };
    };
    again = setTimeout(open, 0);
    return () => { clearTimeout(again); es?.close(); };
  }, []);
  // one request at a time, always with the latest value of each control: a slow network never lags behind the finger
  const flush = async () => {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.size) {
      const m = [...queue.current.values()].slice(0, 20); for (const x of m) queue.current.delete(x[0]);
      try { await fetch("/api/remote", { method: "POST", body: JSON.stringify({ room: room.current, role: "phone", m }) }); } catch { setLink("off"); }
    }
    busy.current = false;
  };
  const send = (id: string, v: number, x?: number) => { queue.current.delete(id); queue.current.set(id, [id, Math.round(v * 1000) / 1000, x]); void flush(); };
  const hit = (id: string) => { navigator.vibrate?.(12); send(id, 1); };
  const play = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width), y = clamp(1 - (e.clientY - r.top) / r.height); setDot({ x, y }); send(held.current, Math.max(0.02, y), x); };
  const letGo = () => { if (held.current) send(held.current, 0); held.current = ""; setDot(null); };

  if (link === "none" || !st) return (
    <main className="tel"><div className="t-empty"><h1>DJ-AVA</h1><p>{link === "none" ? "Ouvre cette page en scannant le code du module Téléphone, dans DJSynth." : link === "off" ? "Pas de réponse. Ouvre le module Téléphone dans DJSynth et scanne à nouveau son code." : "Connexion au mix…"}</p></div></main>
  );
  const d = st.d[side], cp = st.busy === "wait" || st.busy === "mix";
  return (
    <main className="tel" data-side={side}>
      {link === "off" && <p role="alert" className="t-alert">Liaison perdue, je réessaie. Si DJSynth a redémarré, scanne le nouveau code.</p>}
      <div className="t-decks">
        {(["A", "B"] as const).map((s) => (
          <button key={s} type="button" data-side={s} aria-pressed={side === s} onClick={() => { letGo(); setSide(s); }}>
            <b>{s}</b><span>{st.d[s].name || "Vide"}</span><em>{st.d[s].on ? "Joue" : "Arrêté"}{st.d[s].bpm ? ` · ${st.d[s].bpm} BPM` : ""}</em><i style={{ width: `${st.d[s].at * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="t-row">
        <button type="button" className="t-play" aria-pressed={d.on} onClick={() => hit(`${side}.play`)}>{d.on ? "Pause" : "Lecture"}</button>
        <button type="button" onClick={() => hit(`${side}.cue`)}>Cue</button>
        <button type="button" onClick={() => hit(`${side}.sync`)}>Sync</button>
      </div>
      <div className="t-row">{STEM_MODES.map(([id, name]) => <button key={id} type="button" disabled={!d.stems} aria-pressed={d.mode === id} onClick={() => hit(`${side}.mode:${id}`)}>{name}</button>)}</div>
      {!d.stems && <p className="t-note">Les stems de ce morceau ne sont pas prêts.</p>}
      <div className="t-row t-fx">{PHONE_FX.map((f) => <button key={f.id} type="button" aria-pressed={fx.id === f.id} onClick={() => { letGo(); setFx(f); }}>{f.name}</button>)}</div>
      <div className="t-pad" role="application" aria-label={`Surface d'effet ${fx.name} : de bas en haut la force, de gauche à droite ${fx.x}`} data-on={dot ? "" : undefined}
        onPointerDown={(e) => { if (held.current) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = `${side}.fx:${fx.id}`; play(e); }}
        onPointerMove={(e) => { if (held.current && e.isPrimary) play(e); }} onPointerUp={letGo} onPointerCancel={letGo}>
        <span>{dot ? `${fx.name} ${Math.round(dot.y * 100)} %` : `Pose le doigt : ${fx.name}. Lève-le : il s'arrête.`}</span><em>{fx.x} →</em>
        {dot && <i style={{ left: `${dot.x * 100}%`, bottom: `${dot.y * 100}%` }} />}
      </div>
      <div className="t-faders">{FADERS.map((f, i) => <Slide key={side + f} label={EQ_NAMES[i]} value={d.f[i]} middle={f !== "volume"} onChange={(v) => send(`${side}.${f}`, v)} />)}</div>
      <Slide wide middle label="De A vers B" value={st.xf} onChange={(v) => send("xf", v)} />
      <div className="t-row">
        <button type="button" aria-pressed={cp} onClick={() => hit("cpmix")}>{st.busy === "wait" ? "Annuler le mix" : st.busy === "mix" ? "Mix en cours" : "Mixer le suivant"}</button>
        {st.hasGel && <><button type="button" aria-pressed={st.busy === "gel"} onClick={() => hit("gel")}>{st.busy === "gel" ? "Lâcher le gel" : "Geler"}</button><button type="button" aria-pressed={st.busy === "gelpass"} onClick={() => hit("gelpass")}>Passer par le gel</button></>}
      </div>
    </main>
  );
}
