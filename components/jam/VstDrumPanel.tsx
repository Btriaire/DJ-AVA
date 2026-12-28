"use client";
// Pro Hardware Drum Machine VST Panel (TR-808 / TR-909 / LinnDrum / DMX / DrumBrute studio edition).
import { useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { QuickStemName, SyncSource } from "@/lib/audio/vstCore";
import {
  DRUM_CHANNELS,
  DRUM_KITS,
  DRUM_PATTERNS,
  drumVstOf,
  type DrumKitId,
  type DrumPatternId,
} from "@/lib/audio/vstDrumCore";
import { VstKnob } from "./VstKnob";
import { HwButton } from "../hw/HwButton";
import "./vstDrum.css";

function DrumScope({
  readScope,
  readSpec,
  mode,
  onToggle,
}: {
  readScope: () => Float32Array;
  readSpec: () => Uint8Array;
  mode: "scope" | "fft";
  onToggle: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = ref.current;
      if (c) {
        const ctx = c.getContext("2d");
        if (ctx) {
          const w = c.width;
          const h = c.height;
          ctx.fillStyle = "#080605";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "rgba(255,150,60,0.14)";
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();
          if (mode === "scope") {
            const buf = readScope();
            ctx.strokeStyle = "#f97316";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let i = 0; i < buf.length; i++) {
              const x = (i / (buf.length - 1)) * w;
              const y = h / 2 - buf[i] * (h * 0.44);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          } else {
            const spec = readSpec();
            const bars = 28;
            const bw = w / bars;
            for (let i = 0; i < bars; i++) {
              const v = spec[Math.floor((i / bars) * 80)] / 255;
              const bh = Math.max(2, v * (h - 4));
              ctx.fillStyle = i < 7 ? "#dc2626" : i < 14 ? "#ea580c" : i < 21 ? "#eab308" : "#f5efe6";
              ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
            }
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [readScope, readSpec, mode]);

  return (
    <div className="drm-scope-box">
      <canvas
        ref={ref}
        width={174}
        height={48}
        className="drm-scope"
        title="Cliquer pour basculer Oscilloscope / Spectre FFT"
        onClick={onToggle}
      />
    </div>
  );
}

export function DrumVstPanel({ engine }: { engine: DJEngine }) {
  const inst = drumVstOf(engine);
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [scopeMode, setScopeMode] = useState<"scope" | "fft">("scope");
  const [viewBar, setViewBar] = useState<0 | 1>(0);
  const [editTool, setEditTool] = useState<"vel" | "flam" | "prob">("vel");
  const [exporting, setExporting] = useState(false);
  const [sendingDeck, setSendingDeck] = useState<"A" | "B" | "studio" | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const id = setInterval(() => bump(), 75);
    return () => clearInterval(id);
  }, []);

  const bpm = inst.bpm();
  const deckStems = inst.getDeckStemStates();
  const selMeta = DRUM_CHANNELS[inst.selectedCh];
  const selParams = inst.channels[inst.selectedCh];
  const offset = viewBar * 16;

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await inst.exportLoopWav();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `drumbrute-${inst.kit}-${Math.round(bpm)}bpm.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setExporting(false);
    }
  };

  const handleSendDeck = async (side: "A" | "B") => {
    if (sendingDeck) return;
    setSendingDeck(side);
    try {
      await inst.sendLoopToDeck(side);
      setToast(`Boucle Drum chargée sur Deck ${side} (${Math.round(bpm)} BPM)`);
      setTimeout(() => setToast(""), 3500);
    } finally {
      setSendingDeck(null);
    }
  };

  const handleSendStudio = async () => {
    if (sendingDeck) return;
    setSendingDeck("studio");
    try {
      const msg = await inst.sendLoopToStudio();
      setToast(msg);
      setTimeout(() => setToast(""), 3500);
    } finally {
      setSendingDeck(null);
    }
  };

  return (
    <section className="drm-chassis" aria-label="TR-8090 DrumBrute Pro (VST)">
      <span className="drm-cheek drm-cheek-l" aria-hidden="true" />
      <span className="drm-cheek drm-cheek-r" aria-hidden="true" />
      <span className="drm-screw drm-screw-tl" aria-hidden="true" />
      <span className="drm-screw drm-screw-tr" aria-hidden="true" />
      <span className="drm-screw drm-screw-bl" aria-hidden="true" />
      <span className="drm-screw drm-screw-br" aria-hidden="true" />
      <div className="drm-stripe" />

      {/* TOP 80s HARDWARE HEADER */}
      <div className="drm-top">
        <div className="flex items-center gap-2.5">
          <span
            className="drm-jewel"
            data-live={inst.playing ? "true" : undefined}
            title="Témoin d'alimentation DrumBrute"
            aria-hidden="true"
          />
          <div className="drm-brand">
            <strong>TR-8090 DRUMBRUTE PRO</strong>
            <small>Rhythm Composer VST · 8 Canaux Synthèse Analogique · 6 Kits</small>
          </div>
        </div>

        <div className="drm-led-screen" aria-label="Affichage LED">
          <span className="drm-led-num-wrap">
            <span className="drm-led-ghost" aria-hidden="true">888</span>
            <span className="drm-led-num">{String(Math.round(bpm)).padStart(3, "0")}</span>
          </span>
          <div className="flex flex-col">
            <span className="drm-led-sub">BPM · {inst.kit.toUpperCase()}</span>
            <span className="text-[9px] text-neutral-400">
              {inst.playing ? `PAS ${inst.currentStep + 1}/${inst.bars * 16}` : "PRÊT"}
            </span>
          </div>
        </div>

        <DrumScope
          readScope={() => inst.readScope()}
          readSpec={() => inst.readSpectrum()}
          mode={scopeMode}
          onToggle={() => setScopeMode((m) => (m === "scope" ? "fft" : "scope"))}
        />

        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={inst.playing ? "hw-go px-3.5 text-xs font-black" : "hw-btn px-3.5 text-xs font-bold"}
            onClick={() => { inst.togglePlay(); bump(); }}
          >
            {inst.playing ? "■ STOP" : "▶ START"}
          </button>
          <div className="hw-seg" role="group" aria-label="Synchro platines">
            {(["auto", "A", "B", "free"] as SyncSource[]).map((s) => (
              <button key={s} type="button" aria-pressed={inst.sync === s} onClick={() => { inst.setSync(s); bump(); }}>
                {s === "auto" ? "Sync Auto" : s === "free" ? "Libre" : `Deck ${s}`}
              </button>
            ))}
          </div>
          {inst.sync === "free" && (
            <input
              type="number"
              className="prep-input h-8 w-16 px-1.5 font-mono text-xs"
              min={60}
              max={190}
              value={inst.freeBpm}
              aria-label="BPM libre Drum VST"
              onChange={(e) => { inst.setFreeBpm(Number(e.target.value)); bump(); }}
            />
          )}
          <HwButton
            label={inst.replaceDeckDrums ? "Batterie Deck coupée" : "Remplacer Batterie Deck"}
            on={inst.replaceDeckDrums}
            title="Coupe automatiquement le stem Batterie du deck actif pendant que DrumBrute joue"
            onClick={() => { inst.setReplaceDeckDrums(!inst.replaceDeckDrums); bump(); }}
          />
          <label className="flex items-center gap-1.5 font-mono text-[10px] text-neutral-300" title="Dosage du stem batterie original du deck (0% = remplacé, 100% = superposé)">
            <span>Orig {Math.round(inst.origDrumsMix * 100)}%</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={inst.origDrumsMix}
              className="w-16 accent-orange-500"
              onChange={(e) => { inst.setOrigDrumsMix(Number(e.target.value)); bump(); }}
            />
          </label>
          <button
            type="button"
            className="hw-go px-2.5 text-xs font-bold"
            title="Transcrit le rythme batterie analysé du deck actif directement dans la matrice TR-8090"
            onClick={() => {
              const msg = inst.captureDeckDrums();
              setToast(msg);
              setTimeout(() => setToast(""), 3500);
              bump();
            }}
          >
            Capturer Batterie Deck
          </button>
          <button
            type="button"
            className="hw-btn px-2.5 text-xs"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? "Export…" : "Boucle WAV"}
          </button>
          <button
            type="button"
            className="hw-btn px-2 text-xs font-bold"
            disabled={sendingDeck !== null}
            title="Charger cette boucle batterie sur le Deck A"
            onClick={() => void handleSendDeck("A")}
          >
            {sendingDeck === "A" ? "…" : "→ Deck A"}
          </button>
          <button
            type="button"
            className="hw-btn px-2 text-xs font-bold"
            disabled={sendingDeck !== null}
            title="Charger cette boucle batterie sur le Deck B"
            onClick={() => void handleSendDeck("B")}
          >
            {sendingDeck === "B" ? "…" : "→ Deck B"}
          </button>
          <button
            type="button"
            className="hw-go px-2 text-xs font-bold"
            disabled={sendingDeck !== null}
            title="Envoyer cette boucle batterie dans AVA Music Studio"
            onClick={() => void handleSendStudio()}
          >
            {sendingDeck === "studio" ? "…" : "→ AVA Studio"}
          </button>
          {deckStems.ready && (
            <div className="flex items-center gap-1" role="group" aria-label="Stems du deck">
              {([
                ["drums", "Drums"],
                ["bass", "Bass"],
                ["other", "Mél."],
                ["vocals", "Voix"],
              ] as [QuickStemName, string][]).map(([nm, lbl]) => (
                <button
                  key={nm}
                  type="button"
                  className={deckStems.muted[nm] ? "hw-btn border-red-500/50 bg-red-950/50 px-1.5 text-[10px] text-red-200 line-through" : "hw-btn px-1.5 text-[10px]"}
                  onClick={() => { inst.toggleDeckStemMute(nm); bump(); }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
          {toast && <span className="font-mono text-[10px] text-emerald-300">{toast}</span>}
        </div>
      </div>

      {/* KITS + PATTERNS + MASTER STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase text-orange-400">Kit</span>
          <div className="hw-seg" role="group" aria-label="Kits de batterie">
            {DRUM_KITS.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={inst.kit === k.id}
                onClick={() => { inst.setKit(k.id as DrumKitId); bump(); }}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase text-amber-300">Grooves</span>
          <div className="hw-seg" role="group" aria-label="Motifs de batterie">
            {DRUM_PATTERNS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={inst.patternId === p.id}
                onClick={() => { inst.loadPattern(p.id as DrumPatternId); bump(); }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button type="button" className="hw-go px-2.5 text-[11px] font-bold" onClick={() => { inst.inventGroove(); bump(); }}>
            Inventer
          </button>
          <button type="button" className="hw-btn px-2 text-[11px]" onClick={() => { inst.clearAll(); bump(); }}>
            Vider
          </button>
        </div>
      </div>

      {/* 8 LIVE TRIGGER PADS WITH SOLO / MUTE */}
      <div className="drm-pads" role="group" aria-label="8 pads batterie">
        {DRUM_CHANNELS.map((ch) => {
          const cp = inst.channels[ch.idx];
          const sel = inst.selectedCh === ch.idx;
          return (
            <div
              key={ch.idx}
              className="drm-pad"
              data-sel={sel ? "true" : undefined}
              style={{ "--ch-c": ch.color } as CSSProperties}
              onClick={() => { inst.setSelectedCh(ch.idx); inst.hit(ch.idx, 0.95); bump(); }}
            >
              <div className="drm-pad-head">
                <span style={{ color: ch.color }}>{ch.short}</span>
                <span className="drm-pad-led" />
              </div>
              <span className="drm-pad-name">{ch.name}</span>
              <div className="drm-pad-ms">
                <button
                  type="button"
                  aria-pressed={cp.mute}
                  onClick={(e) => { e.stopPropagation(); inst.setChannelParam(ch.idx, { mute: !cp.mute }); bump(); }}
                >
                  M
                </button>
                <button
                  type="button"
                  aria-pressed={cp.solo}
                  onClick={(e) => { e.stopPropagation(); inst.setChannelParam(ch.idx, { solo: !cp.solo }); bump(); }}
                >
                  S
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* SELECTED CHANNEL STUDIO SOUND DESIGN STRIP + MASTER */}
      <div className="drm-strip" style={{ borderLeft: `4px solid ${selMeta.color}` }}>
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-[10px] font-black uppercase tracking-wider" style={{ color: selMeta.color }}>
            Canal : {selMeta.name} ({selMeta.short})
          </span>
          <span className="text-[11px] text-neutral-400">Clique un pad ci-dessus pour sculpter son son</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VstKnob styleKind="roland" accent={selMeta.color} bipolar label="Tune" value={selParams.tune} min={-12} max={12} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { tune: Math.round(v) }); bump(); }} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}st`} />
          <VstKnob styleKind="roland" accent={selMeta.color} label="Decay" value={selParams.decay} min={0.04} max={1.5} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { decay: v }); bump(); }} format={(v) => `${Math.round(v * 1000)}ms`} />
          <VstKnob styleKind="roland" accent={selMeta.color} label="Tone" value={selParams.tone} min={35} max={12000} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { tone: Math.round(v) }); bump(); }} format={(v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`} />
          <VstKnob styleKind="roland" accent={selMeta.color} label="Drive" value={selParams.drive} min={0} max={1} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { drive: v }); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
          <VstKnob styleKind="roland" accent={selMeta.color} bipolar label="Pan" value={selParams.pan} min={-1} max={1} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { pan: v }); bump(); }} format={(v) => Math.abs(v) < 0.04 ? "C" : `${Math.round(Math.abs(v) * 100)}${v < 0 ? "G" : "D"}`} />
          <VstKnob styleKind="roland" accent={selMeta.color} label="Reverb" value={selParams.reverb} min={0} max={1} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { reverb: v }); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
          <VstKnob styleKind="roland" accent={selMeta.color} label="Niveau" value={selParams.level} min={0} max={1.4} onChange={(v) => { inst.setChannelParam(inst.selectedCh, { level: v }); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-l border-white/10 pl-3">
          <VstKnob styleKind="roland" accent="#f97316" label="Swing" value={inst.swing} min={0} max={0.65} onChange={(v) => { inst.setSwing(v); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
          <VstKnob styleKind="roland" accent="#ef4444" label="M.Drive" value={inst.masterDrive} min={0} max={1} onChange={(v) => { inst.setMasterDrive(v); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
          <VstKnob styleKind="roland" accent="#f59e0b" label="Master" value={inst.masterVolume} min={0} max={1.3} onChange={(v) => { inst.setMasterVolume(v); bump(); }} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
      </div>

      {/* 16/32-STEP TR-808 COLOR-CODED MATRIX */}
      <div className="drm-matrix">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase text-neutral-400">Matrice Pas à Pas</span>
            <div className="hw-seg" role="group" aria-label="Longueur">
              <button type="button" aria-pressed={inst.bars === 1} onClick={() => { inst.setBars(1); setViewBar(0); bump(); }}>16 Pas</button>
              <button type="button" aria-pressed={inst.bars === 2} onClick={() => { inst.setBars(2); bump(); }}>32 Pas</button>
            </div>
            {inst.bars === 2 && (
              <div className="hw-seg" role="group" aria-label="Mesure affichée">
                <button type="button" aria-pressed={viewBar === 0} onClick={() => setViewBar(0)}>Mesure 1 (1–16)</button>
                <button type="button" aria-pressed={viewBar === 1} onClick={() => setViewBar(1)}>Mesure 2 (17–32)</button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-neutral-400">Clic sur pas :</span>
            <div className="hw-seg" role="group" aria-label="Mode d'édition des pas">
              <button type="button" aria-pressed={editTool === "vel"} onClick={() => setEditTool("vel")}>Vélocité (Off/·/×/!)</button>
              <button type="button" aria-pressed={editTool === "flam"} onClick={() => setEditTool("flam")}>Roll / Flam (1–4x)</button>
              <button type="button" aria-pressed={editTool === "prob"} onClick={() => setEditTool("prob")}>Probabilité (%)</button>
            </div>
          </div>
        </div>

        {DRUM_CHANNELS.map((ch) => (
          <div key={ch.idx} className="drm-row" style={{ "--ch-c": ch.color } as CSSProperties}>
            <button
              type="button"
              className="drm-row-lbl"
              data-sel={inst.selectedCh === ch.idx ? "true" : undefined}
              onClick={() => { inst.setSelectedCh(ch.idx); inst.hit(ch.idx, 0.9); bump(); }}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ch.color }} />
              <span>{ch.short}</span>
              <span className="truncate text-[9px] font-normal text-neutral-400">{ch.name.split(" ")[0]}</span>
            </button>
            {Array.from({ length: 16 }, (_, i) => {
              const sIdx = offset + i;
              const cell = inst.grid[ch.idx][sIdx];
              const isNow = inst.currentStep === sIdx;
              const grp = Math.floor(i / 4);
              const txt =
                editTool === "flam" && cell.level > 0
                  ? `${cell.flam}x`
                  : editTool === "prob" && cell.level > 0
                    ? `${cell.prob}`
                    : cell.level === 3
                      ? "!"
                      : cell.level === 2
                        ? "×"
                        : cell.level === 1
                          ? "·"
                          : "";
              return (
                <button
                  key={i}
                  type="button"
                  className="drm-step"
                  data-grp={grp}
                  data-lvl={cell.level}
                  data-now={isNow ? "true" : undefined}
                  title={`${ch.name} · Pas ${sIdx + 1}`}
                  onClick={() => {
                    inst.setSelectedCh(ch.idx);
                    if (editTool === "vel") {
                      inst.cycleStep(ch.idx, sIdx);
                    } else if (editTool === "flam") {
                      const nextF = (((cell.flam % 4) + 1) as 1 | 2 | 3 | 4);
                      inst.setStep(ch.idx, sIdx, { level: cell.level || 2, flam: nextF });
                    } else {
                      const nextP = cell.prob === 100 ? 75 : cell.prob === 75 ? 50 : cell.prob === 50 ? 25 : 100;
                      inst.setStep(ch.idx, sIdx, { level: cell.level || 2, prob: nextP });
                    }
                    bump();
                  }}
                >
                  <span className="drm-step-dot" />
                  <span>{txt}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
