"use client";
import { Glyph } from "./Icons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import { Deck } from "@/lib/audio/Deck";
import { FxName } from "@/lib/audio/FXRack";
import { scratch } from "@/lib/audio/scratch";
import { Turntable } from "./Turntable";
import { HwKnob } from "./hw/HwKnob";

interface Props {
  engine: DJEngine;
}

// Restrained, realistic hardware palette — graphite metal + a single warm amber
// for status LEDs / the desk lamp. The only tri-colour element is the VU meter.

const fmt = (s: number) =>
  `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;

type PadMode = "loop" | "cue" | "fx";
const LOOP_BEATS = [1, 2, 4, 8];
const FX_PADS: { name: FxName; label: string }[] = [
  { name: "echo", label: "Echo" },
  { name: "reverb", label: "Rev" },
  { name: "flanger", label: "Flng" },
  { name: "crush", label: "Crsh" },
];

export function PlatineView({ engine }: Props) {
  const { deckA, deckB } = engine;

  const [, force] = useState(0);
  const rerender = useCallback(() => force((n) => (n + 1) % 1e6), []);

  const [cross, setCross] = useState(engine.getCrossfade());
  const [autoMix, setAutoMix] = useState(false);

  // per-deck pad state (mode selector + hot cues + active loop)
  const [modeA, setModeA] = useState<PadMode>("loop");
  const [modeB, setModeB] = useState<PadMode>("loop");
  const cuesA = useRef<(number | null)[]>([null, null, null, null]);
  const cuesB = useRef<(number | null)[]>([null, null, null, null]);
  const [loopA, setLoopA] = useState(0); // active loop length in beats (0 = none)
  const [loopB, setLoopB] = useState(0);

  const crossRef = useRef(cross);
  useLayoutEffect(() => { crossRef.current = cross; });
  const autoMixRef = useRef(autoMix);
  useLayoutEffect(() => { autoMixRef.current = autoMix; });
  const fadeRef = useRef<number | null>(null);
  const fadingRef = useRef(false);
  const armedRef = useRef(true);

  const autoFade = useCallback(
    (to: "A" | "B", secs = 4) => {
      const incoming = to === "B" ? deckB : deckA;
      if (incoming.name && !incoming.playing) incoming.play();
      const target = to === "B" ? 1 : 0;
      const start = engine.getCrossfade();
      if (Math.abs(target - start) < 0.001) return;
      const t0 = performance.now();
      if (fadeRef.current) cancelAnimationFrame(fadeRef.current);
      fadingRef.current = true;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / (secs * 1000));
        const x = start + (target - start) * k;
        engine.setCrossfade(x);
        setCross(x);
        if (k < 1) fadeRef.current = requestAnimationFrame(step);
        else {
          fadeRef.current = null;
          fadingRef.current = false;
        }
      };
      fadeRef.current = requestAnimationFrame(step);
    },
    [deckA, deckB, engine]
  );

  useEffect(() => {
    let raf = 0;
    let frame = 0;
    const loop = () => {
      if (autoMixRef.current && !fadingRef.current) {
        const x = crossRef.current;
        const front = x < 0.5 ? deckA : deckB;
        const other = x < 0.5 ? deckB : deckA;
        const frontIsB = x >= 0.5;
        if (front.playing && other.name) {
          const remain = front.duration - front.position();
          if (remain > 0 && remain < 8 && armedRef.current) {
            armedRef.current = false;
            autoFade(frontIsB ? "A" : "B", 6);
          }
        }
        if (x < 0.02 || x > 0.98) armedRef.current = true;
      }
      if (++frame % 6 === 0) rerender();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (fadeRef.current) cancelAnimationFrame(fadeRef.current);
    };
  }, [deckA, deckB, autoFade, rerender]);

  // on this page the record can be taken by hand, even when the Scratch module is closed
  useEffect(() => { const m = scratch(engine); m.atTable(true); return () => m.atTable(false); }, [engine]);

  // Short tap = ENGAGE only (loop on / fx on / cue set+jump). Re-tapping a lit
  // LOOP or FX pad does nothing — no accidental "easy release".
  const shortPad = (side: "A" | "B", i: number) => {
    const deck = side === "A" ? deckA : deckB;
    const mode = side === "A" ? modeA : modeB;
    if (!deck.name) return;
    if (mode === "loop") {
      const beats = LOOP_BEATS[i];
      const active = side === "A" ? loopA : loopB;
      if (active !== beats) {
        deck.setBeatLoop(beats);
        if (side === "A") {
          setLoopA(beats);
        } else {
          setLoopB(beats);
        }
      }
      // already active → keep it; release is a long-press only
    } else if (mode === "cue") {
      const cues = side === "A" ? cuesA.current : cuesB.current;
      if (cues[i] == null) cues[i] = deck.position();
      else deck.seek(cues[i]!);
    } else {
      const fx = FX_PADS[i];
      if (deck.getFxWet(fx.name) === 0) deck.setFxWet(fx.name, 0.45);
      // already on → keep it; release is a long-press only
    }
    rerender();
  };

  // Long-press (≈450 ms) = the deliberate RELEASE: clear the loop / kill the FX /
  // wipe the hot cue. This is the only way to turn LOOP & FX back off.
  const longPad = (side: "A" | "B", i: number) => {
    const deck = side === "A" ? deckA : deckB;
    const mode = side === "A" ? modeA : modeB;
    if (!deck.name) return;
    if (mode === "loop") {
      deck.clearLoop();
      if (side === "A") {
        setLoopA(0);
      } else {
        setLoopB(0);
      }
    } else if (mode === "cue") {
      const cues = side === "A" ? cuesA.current : cuesB.current;
      cues[i] = null;
    } else {
      deck.setFxWet(FX_PADS[i].name, 0);
    }
    rerender();
  };

  const playBoth = () => {
    engine.togglePlayAll();
    rerender();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* ===== turntable, mixer, turntable ===== */}
      <div className="hw-panel grid grid-cols-1 items-start gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_232px_minmax(0,1fr)]">
        <DeckColumn engine={engine} deck={deckA} side="A" mode={modeA} setMode={setModeA} onChange={rerender} />
        <div className="ttm" role="group" aria-label="Table de mixage">
          <button onClick={playBoth} className="hw-btn hw-btn-on w-full px-3" title="Lancer / arrêter les deux platines">
            {engine.anyPlaying ? "Pause A+B" : "Lecture A+B"}
          </button>
          <div className="ttm-strips">
            <Strip deck={deckA} side="A" onChange={rerender} />
            <VUMeter deck={deckA} />
            <VUMeter deck={deckB} />
            <Strip deck={deckB} side="B" onChange={rerender} />
          </div>
          <div className="ttm-cross">
            <input type="range" min={0} max={1} step={0.01} value={cross} aria-label="Crossfader" title="Crossfader : A à gauche, B à droite"
              onChange={(e) => { const v = parseFloat(e.target.value); setCross(v); engine.setCrossfade(v); }} className="dj-fader fd-cross w-full" />
            <div className="mt-1 flex w-full justify-between text-[11px] font-bold"><span>A</span><span>B</span></div>
          </div>
          <div className="flex w-full gap-1">
            <button onClick={() => autoFade("A", 4)} className="hw-btn flex-1 px-2" title="Fondu automatique vers la platine A (4 s)">Vers A</button>
            <button onClick={() => autoFade("B", 4)} className="hw-btn flex-1 px-2" title="Fondu automatique vers la platine B (4 s)">Vers B</button>
          </div>
          <button onClick={() => setAutoMix((a) => !a)} aria-pressed={autoMix} className={`hw-btn w-full px-3 ${autoMix ? "hw-btn-on" : ""}`} title="Enchaîne tout seul vers l'autre platine en fin de morceau">
            Autoplay
          </button>
        </div>
        <DeckColumn engine={engine} deck={deckB} side="B" mode={modeB} setMode={setModeB} onChange={rerender} />
      </div>

      {/* ===== bottom: realistic performance pads (A | B) ===== */}
      <div className="hw-panel grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
        <PadBank side="A" deck={deckA} mode={modeA} loop={loopA} cues={cuesA} onShort={shortPad} onLong={longPad} />
        <PadBank side="B" deck={deckB} mode={modeB} loop={loopB} cues={cuesB} onShort={shortPad} onLong={longPad} />
      </div>

      <p className="text-center text-xs text-neutral-600">
        Charge des morceaux depuis la <b>Console</b> (boutons A et B de la bibliothèque), puis joue : platines,
        crossfader, Autoplay et pads (Loop, Cue, FX, Répéter).
      </p>
    </div>
  );
}

/* ------------------------------------------ one channel of the mixer: EQ and volume */
function Strip({ deck, side, onChange }: { deck: Deck; side: "A" | "B"; onChange: () => void }) {
  return (
    <div className="ttm-strip">
      <b>{side}</b>
      {([["high", "Aigu"], ["mid", "Médium"], ["low", "Grave"]] as const).map(([band, name]) => (
        <HwKnob key={band} label={`${name} ${side}`} skin="black" size={42} min={-26} max={12} defaultValue={0} value={deck.eqDb(band)} format={(v) => `${v.toFixed(0)} dB`} onChange={(v) => { deck.setEQ(band, v); onChange(); }} />
      ))}
      <input type="range" min={0} max={1.5} step={0.01} value={deck.volumeValue} aria-label={`Volume platine ${side}`} title={`Volume platine ${side}`} className="dj-fader dj-fader-v" onChange={(e) => { deck.setVolume(parseFloat(e.target.value)); onChange(); }} />
    </div>
  );
}

/* ----------------------------------------------- luminous green/yellow/red VU */
function VUMeter({ deck }: { deck: Deck }) {
  const SEG = 16;
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const lvl = Math.min(1, deck.getLevel() * 1.7);
      const lit = Math.round(lvl * SEG);
      for (let i = 0; i < SEG; i++) {
        const el = refs.current[i];
        if (!el) continue;
        const fromBottom = SEG - i; // i=0 is the top segment
        const on = fromBottom <= lit;
        // top 3 = red, next 4 = yellow, rest = green
        const base = i < 3 ? "#ff3b30" : i < 7 ? "#ffcc00" : "#33d35e";
        el.style.background = on ? base : "#0e0f0e";
        el.style.boxShadow = on ? `0 0 6px ${base}, inset 0 0 2px rgba(255,255,255,0.5)` : "none";
        el.style.opacity = on ? "1" : "0.55";
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [deck]);
  return (
    <div
      className="flex h-full w-5 flex-col gap-[2px] rounded p-[3px]"
      style={{
        background: "var(--sk-well)",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06), inset 0 2px 6px rgba(0,0,0,0.8)" }}
      title="Niveau de sortie"
    >
      {Array.from({ length: SEG }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="flex-1 rounded-[1px]"
        />
      ))}
    </div>
  );
}

/* ----------------------------------- one deck column: disc + small fn pads */
function DeckColumn({
  engine,
  deck,
  side,
  mode,
  setMode,
  onChange,
}: {
  engine: DJEngine;
  deck: Deck;
  side: "A" | "B";
  mode: PadMode;
  setMode: (m: PadMode) => void;
  onChange: () => void;
}) {
  const loaded = !!deck.name;
  const pos = deck.position();
  const dur = deck.duration;
  const nudge = (d: number) => {
    deck.setPitch(Math.max(-8, Math.min(8, deck.pitchPct + d)));
    onChange();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between px-1">
        <span className="hw-title2 flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--sk-led)" }} />
          Platine {side}
        </span>
        <span className="font-mono text-xs text-neutral-500">
          {deck.effectiveBPM ? `${deck.effectiveBPM.toFixed(1)} BPM` : "— BPM"}
        </span>
      </div>

      <Turntable engine={engine} deck={deck} side={side} onChange={onChange} />

      {/* track meta + seek */}
      <div className="mt-2 min-h-[2rem] w-full text-center">
        <div className="truncate text-sm font-bold text-neutral-200">{deck.name || "— vide —"}</div>
        <div className="font-mono text-[11px] text-neutral-500">
          {fmt(pos)} / {fmt(dur)}
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={dur || 1}
        step={0.1}
        value={Math.min(pos, dur || 1)}
        disabled={!loaded}
        onChange={(e) => {
          deck.seek(parseFloat(e.target.value));
          onChange();
        }}
        aria-label="Position dans le morceau" className="dj-fader fd-alu w-full"
      />

      {/* transport */}
      <div className="flex items-center gap-2">
        <button onClick={() => { deck.seek(0); onChange(); }} disabled={!loaded}
          className="hw-btn px-3"
          title="Retour au début"><Glyph k="prev" /></button>
        <button onClick={() => { deck.toggle(); onChange(); }} disabled={!loaded}
          className="hw-btn hw-btn-on px-5"
          title="Lecture / Pause">
          {deck.playing ? <Glyph k="pause" /> : <Glyph k="play" />}</button>
        <button onClick={() => nudge(-1)} disabled={!loaded}
          className="hw-btn px-2"
          title="Tempo −1 %">−</button>
        <span className="w-12 text-center font-mono text-[11px] text-neutral-500">
          {deck.pitchPct >= 0 ? "+" : ""}{deck.pitchPct.toFixed(1)}%</span>
        <button onClick={() => nudge(1)} disabled={!loaded}
          className="hw-btn px-2"
          title="Tempo +1 %">＋</button>
      </div>

      {/* small function-select pads with voyant (choose what the big pads do) */}
      <div className="flex w-full items-center justify-center gap-2 pt-1">
        {([["loop", "Loop"], ["cue", "Cue"], ["fx", "FX"]] as const).map(([m, name]) => {
          const on = mode === m;
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => setMode(m)} className="hw-btn w-16" title={`Mode pads : ${name}`}>{name}</button>
          );
        })}
        <button type="button" aria-pressed={deck.repeat} onClick={() => { deck.toggleRepeat(); onChange(); }} className="hw-btn px-2.5" title="Répétition du morceau">Répéter</button>
      </div>
    </div>
  );
}

/* --------------------------------------- bottom bank: 4 realistic perf pads */
function PadBank({
  side,
  deck,
  mode,
  loop,
  cues,
  onShort,
  onLong,
}: {
  side: "A" | "B";
  deck: Deck;
  mode: PadMode;
  loop: number;
  cues: React.RefObject<(number | null)[]>;
  onShort: (side: "A" | "B", i: number) => void;
  onLong: (side: "A" | "B", i: number) => void;
}) {
  const labelFor = (i: number) =>
    mode === "loop" ? `${LOOP_BEATS[i]}` : mode === "cue" ? `CUE ${i + 1}` : FX_PADS[i].label;
  const isLit = (i: number) => {
    if (mode === "loop") return loop === LOOP_BEATS[i];
    if (mode === "cue") return cues.current?.[i] != null;
    return deck.getFxWet(FX_PADS[i].name) > 0;
  };
  const sub = mode === "loop" ? "Beats" : mode === "cue" ? "Hot CUE" : "Effet";

  // press = engage; hold ≈450 ms = release. A single tap can never turn a lit
  // LOOP / FX pad off, so it won't release by accident.
  const hold = useRef<{ i: number; t: number; fired: boolean } | null>(null);
  const [holding, setHolding] = useState(-1); // pad index showing the "releasing" ring
  const onDown = (i: number) => {
    const entry = { i, t: 0, fired: false };
    entry.t = window.setTimeout(() => {
      entry.fired = true;
      setHolding(-1);
      onLong(side, i);
    }, 450);
    hold.current = entry;
    setHolding(i);
  };
  const onUp = (i: number) => {
    const e = hold.current;
    hold.current = null;
    setHolding(-1);
    if (!e || e.i !== i) return;
    clearTimeout(e.t);
    if (!e.fired) onShort(side, i);
  };
  const onCancel = () => {
    const e = hold.current;
    if (e) clearTimeout(e.t);
    hold.current = null;
    setHolding(-1);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-400">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--sk-led)" }} />
          PADS {side}
        </span>
        <span className="hw-cap">
          {mode} · {sub}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {[0, 1, 2, 3].map((i) => {
          const lit = isLit(i);
          const releasing = holding === i && lit;
          return (
            <button
              key={i}
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); onDown(i); }}
              onPointerUp={() => onUp(i)}
              onPointerLeave={onCancel}
              onPointerCancel={onCancel}
              className={`hw-pad aspect-square touch-none select-none text-xs font-bold ${releasing ? "hw-pad-hit" : lit ? "hw-pad-loaded" : ""}`}
              title={
                mode === "cue"
                  ? `${labelFor(i)} — appui = pose/saut, appui long = efface`
                  : `${labelFor(i)} — appui = active, appui long = désactive`
              }
            >
              <span className="absolute inset-x-0 top-2 text-[10px]">
                {sub}
              </span>
              <span className="text-base">{labelFor(i)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
