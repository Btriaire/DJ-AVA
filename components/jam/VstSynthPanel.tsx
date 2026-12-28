"use client";
// Shared studio-grade VST virtual synthesizer panel for all 8 VSTs:
// Serum X, Juno-106 Pro, Sub-37 Moog, Alchemy Pad, TB-303 Acid Pro, Sytrus FM-8, Hammond B3 Pro, Pluck & Harp Pro.
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { vstOf, type QuickStemName, type StemFollowMode, type StemHarmonyMode, type SyncSource } from "@/lib/audio/vstCore";
import { isEditableTarget } from "@/lib/uiHelpers";
import {
  chordPadsForCamelot,
  deleteUserPreset,
  loadUserPresets,
  PATTERN_PRESETS,
  presetsFor,
  saveUserPreset,
  VST_META,
  type ArpMode,
  type ArpRate,
  type ChordVoicing,
  type Drawbars9,
  type FilterMode,
  type LeslieMode,
  type LfoTarget,
  type PatternPresetId,
  type VstKind,
  type VstParams,
  type VstPreset,
  type WaveTableId,
} from "@/lib/vstPresets";
import { VstKnob, type VstKnobStyle } from "./VstKnob";
import { HwButton } from "../hw/HwButton";
import "./vst.css";

const KNOB_STYLE_FOR_VST: Record<VstKind, VstKnobStyle> = {
  serum: "titanium",
  juno: "roland",
  moog: "moog",
  alchemy: "titanium",
  tb303: "acid",
  fm8: "titanium",
  organ: "vintage",
  pluck: "vintage",
  prophet: "moog",
  obxa: "oberheim",
  cs80: "vintage",
  solina: "vintage",
  arp2600: "moog",
  stage73: "chrome",
  ms20: "moog",
  buchla: "oberheim",
  jupiter8: "roland",
  synclavier: "chrome",
  emulator: "roland",
  mellotron: "vintage",
  pigments: "titanium",
  wavestation: "titanium",
  ppgwave: "oberheim",
  basildon: "moog",
  hansa: "acid",
  violator: "chrome",
};

const PPG_BANKS = [
  { lbl: "WT01 COUNTS", idx: 0 },
  { lbl: "WT02 STRIPPED", idx: 1 },
  { lbl: "WT03 DISEASE", idx: 2 },
  { lbl: "WT04 BLACK", idx: 3 },
  { lbl: "WT05 METAL", idx: 4 },
  { lbl: "WT06 WINDSCRN", idx: 5 },
  { lbl: "WT07 MASTER", idx: 6 },
  { lbl: "WT08 TIME SEQ", idx: 7 },
];

const DM_ERAS = [
  { lbl: "81 SPEAK & SPELL", idx: 0 },
  { lbl: "87 MASSES LEAD", idx: 5 },
  { lbl: "90 ENJOY SILENCE", idx: 1 },
  { lbl: "90 WORLD EYES", idx: 2 },
  { lbl: "90 POLICY ARP", idx: 3 },
  { lbl: "90 PERSONAL RIFF", idx: 4 },
];

const HANSA_PADS = [
  { lbl: "PEOPLE CLANG", midi: 60, idx: 0 },
  { lbl: "PIPELINE RAIL", midi: 64, idx: 1 },
  { lbl: "ANVIL HIT", midi: 57, idx: 2 },
  { lbl: "BERLIN GONG", midi: 48, idx: 3 },
  { lbl: "BROKEN GLASS", midi: 72, idx: 4 },
  { lbl: "PIPE BASS", midi: 45, idx: 5 },
];

const WOOD_FOR_VST: Partial<Record<VstKind, "walnut" | "mahogany" | "teak" | "aluminum" | "ivory">> = {
  moog: "walnut",
  prophet: "walnut",
  juno: "walnut",
  organ: "mahogany",
  solina: "teak",
  jupiter8: "aluminum",
  synclavier: "mahogany",
  mellotron: "ivory",
};

const JUP8_PATCH_BTNS = [
  { lbl: "BRASS", hi: "#fb923c", lo: "#c2410c", idx: 0 },
  { lbl: "RIO ARP", hi: "#fb923c", lo: "#c2410c", idx: 1 },
  { lbl: "THRILL", hi: "#facc15", lo: "#ca8a04", idx: 2 },
  { lbl: "X-MOD", hi: "#facc15", lo: "#ca8a04", idx: 3 },
  { lbl: "STRINGS", hi: "#38bdf8", lo: "#0369a1", idx: 4 },
  { lbl: "POLY", hi: "#38bdf8", lo: "#0369a1", idx: 5 },
  { lbl: "BASS", hi: "#f5f0e0", lo: "#cbd5e1", idx: 6 },
  { lbl: "BELLS", hi: "#f5f0e0", lo: "#cbd5e1", idx: 7 },
];

const EMU_DISKS = [
  { lbl: "D1 DEPECHE", idx: 0 },
  { lbl: "D2 SHAKUHACHI", idx: 1 },
  { lbl: "D3 MARCATO", idx: 2 },
  { lbl: "D4 80s CHOIR", idx: 3 },
  { lbl: "D5 ORCH HIT", idx: 4 },
  { lbl: "D6 BRASS", idx: 5 },
];

const MELLO_TAPES = [
  { lbl: "A · FLUTE", idx: 0 },
  { lbl: "B · 3-VIOLINS", idx: 1 },
  { lbl: "C · CHOIR", idx: 2 },
  { lbl: "D · CELLO", idx: 3 },
  { lbl: "E · BRASS", idx: 4 },
  { lbl: "F · LO-FI", idx: 6 },
];

const SYNC_PARTIAL_LABELS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

const DRAWBAR_COLORS: ("brown" | "white" | "black")[] = [
  "brown", "brown", "white", "white", "black", "white", "black", "black", "white",
];

const CS80_LEVERS = [
  { label: "BRASS I", hi: "#fb923c", lo: "#c2410c", idx: 0 },
  { label: "BLADE", hi: "#facc15", lo: "#ca8a04", idx: 1 },
  { label: "STRINGS", hi: "#4ade80", lo: "#15803d", idx: 2 },
  { label: "LEAD", hi: "#f8fafc", lo: "#cbd5e1", idx: 3 },
  { label: "BASS", hi: "#fb923c", lo: "#9a3412", idx: 4 },
  { label: "COSMIC", hi: "#fde047", lo: "#a16207", idx: 5 },
];

const MODULAR_VSTS = new Set<VstKind>(["arp2600", "ms20", "buchla"]);

function VstSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-neutral-400">
      <span>{label}</span>
      <select
        className="prep-input h-7 px-1.5 font-mono text-[11px] text-neutral-100"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

const WAVES: { id: WaveTableId; label: string }[] = [
  { id: "saw", label: "Saw" },
  { id: "supersaw", label: "Super" },
  { id: "square", label: "Square" },
  { id: "triangle", label: "Tri" },
  { id: "bell", label: "Bell" },
  { id: "formant", label: "Vocal" },
  { id: "organ", label: "Organ" },
  { id: "metallic", label: "Metal" },
];

const FILTERS: { id: FilterMode; label: string }[] = [
  { id: "lowpass", label: "LP 24dB" },
  { id: "bandpass", label: "BP" },
  { id: "highpass", label: "HP" },
];

const ARP_MODES: { id: ArpMode; label: string }[] = [
  { id: "off", label: "Seq" },
  { id: "up", label: "Arp Up" },
  { id: "down", label: "Arp Dn" },
  { id: "updown", label: "Up/Dn" },
  { id: "chord", label: "Chords" },
  { id: "random", label: "Rand" },
];

const ARP_RATES: ArpRate[] = ["1/4", "1/8", "1/16", "3/16"];
const VOICINGS: { id: ChordVoicing; label: string }[] = [
  { id: "triad", label: "Triad" },
  { id: "seventh", label: "7th" },
  { id: "ninth", label: "9th" },
  { id: "power", label: "Power 5" },
  { id: "octave", label: "8va" },
];
const LFO_TARGETS: { id: LfoTarget; label: string }[] = [
  { id: "cutoff", label: "Filter" },
  { id: "pitch", label: "Pitch" },
  { id: "amp", label: "Amp" },
  { id: "pan", label: "Pan" },
];
const FM_RATIOS = [0.5, 1, 1.5, 2, 3, 3.5, 4, 5, 7];
const DRAWBAR_LABELS = ["16'", "5⅓'", "8'", "4'", "2⅔'", "2'", "1⅗'", "1⅓'", "1'"];
const CAMELOT_CHOICES = [
  "1A", "2A", "3A", "4A", "5A", "6A", "7A", "8A", "9A", "10A", "11A", "12A",
  "1B", "2B", "3B", "4B", "5B", "6B", "7B", "8B", "9B", "10B", "11B", "12B",
];
const PATTERN_IDS: PatternPresetId[] = ["offbeat", "rolling", "house", "trance", "acid"];
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];
// Computer keyboard map (works well on AZERTY and QWERTY home row)
const PC_KEY_SEMITONES: Record<string, number> = {
  a: 0, q: 0, w: 1, z: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, m: 16,
};

function ScopeCanvas({
  readScope,
  readSpectrum,
  accent,
  mode,
  onToggleMode,
}: {
  readScope: () => Float32Array;
  readSpectrum: () => Uint8Array;
  accent: string;
  mode: "scope" | "fft";
  onToggleMode: () => void;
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
          ctx.fillStyle = "#07080b";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "rgba(255,255,255,0.08)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          if (mode === "scope") {
            const buf = readScope();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            for (let i = 0; i < buf.length; i++) {
              const x = (i / (buf.length - 1)) * w;
              const y = h / 2 - buf[i] * (h * 0.44);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          } else {
            const spec = readSpectrum();
            const bars = 36;
            const bw = w / bars;
            ctx.fillStyle = accent;
            for (let i = 0; i < bars; i++) {
              const v = spec[Math.floor((i / bars) * 96)] / 255;
              const bh = Math.max(2, v * (h - 6));
              ctx.globalAlpha = 0.4 + v * 0.6;
              ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
            }
            ctx.globalAlpha = 1;
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [readScope, readSpectrum, accent, mode]);

  return (
    <div className="vst-scope-box">
      <canvas
        ref={ref}
        width={220}
        height={60}
        className="vst-scope"
        title="Cliquer pour basculer Oscilloscope / Spectre FFT"
        onClick={onToggleMode}
      />
      <span className="vst-scope-tag">{mode === "scope" ? "SCOPE" : "FFT"}</span>
    </div>
  );
}

function AdsrGraph({ a, d, s, r, accent }: { a: number; d: number; s: number; r: number; accent: string }) {
  const w = 148;
  const h = 60;
  const pad = 6;
  const ax = pad + Math.min(0.28, a / 2) * (w - pad * 2);
  const dx = ax + Math.min(0.32, d / 2) * (w - pad * 2);
  const sx = dx + (w - pad * 2) * 0.18;
  const rx = Math.min(w - pad, sx + Math.min(0.3, r / 3) * (w - pad * 2));
  const sy = h - pad - s * (h - pad * 2);
  const path = `M ${pad} ${h - pad} L ${ax} ${pad} L ${dx} ${sy} L ${sx} ${sy} L ${rx} ${h - pad}`;
  return (
    <div className="vst-adsr-box">
      <svg viewBox={`0 0 ${w} ${h}`} className="vst-adsr" aria-label="Courbe ADSR">
        <path d={`${path} Z`} fill={accent} fillOpacity={0.18} />
        <path d={path} fill="none" stroke={accent} strokeWidth={1.8} strokeLinejoin="round" />
        <circle cx={ax} cy={pad} r={2.5} fill={accent} />
        <circle cx={dx} cy={sy} r={2.5} fill={accent} />
        <circle cx={sx} cy={sy} r={2.5} fill={accent} />
      </svg>
    </div>
  );
}

const WHEEL_VSTS = new Set<VstKind>([
  "serum", "juno", "moog", "alchemy", "fm8", "prophet", "obxa", "cs80", "arp2600", "stage73", "ms20", "buchla",
  "jupiter8", "synclavier", "emulator", "pigments", "wavestation", "ppgwave", "basildon", "hansa", "violator",
]);

function WheelControl({
  label,
  value,
  bipolar = false,
  onChange,
  onRelease,
}: {
  label: string;
  value: number; // -1..1 if bipolar, else 0..1
  bipolar?: boolean;
  onChange: (v: number) => void;
  onRelease?: () => void;
}) {
  const dragging = useRef(false);
  const updateFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    onChange(bipolar ? Number((norm * 2 - 1).toFixed(2)) : Number(norm.toFixed(2)));
  };
  const pctPos = bipolar ? (1 - (value + 1) / 2) * 100 : (1 - value) * 100;
  return (
    <div className="vst-wheel-col">
      <div
        className="vst-wheel"
        role="slider"
        aria-label={label}
        aria-valuemin={bipolar ? -100 : 0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        title={bipolar ? `${label} (retour ressort au centre)` : `${label} (${Math.round(value * 100)}%)`}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) updateFromPointer(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
          onRelease?.();
        }}
        onPointerCancel={() => {
          dragging.current = false;
          onRelease?.();
        }}
        onDoubleClick={() => onChange(0)}
      >
        <span className="vst-wheel-notch" style={{ top: `${Math.max(8, Math.min(92, pctPos))}%` }} />
      </div>
      <span className="vst-wheel-lbl">{label}</span>
    </div>
  );
}

function VstVuMeter({ readVu }: { readVu: () => { rms: number; peak: number } }) {
  const [lvl, setLvl] = useState({ rms: 0, peak: 0 });
  useEffect(() => {
    const id = setInterval(() => setLvl(readVu()), 55);
    return () => clearInterval(id);
  }, [readVu]);
  const segs = 12;
  const activeRms = Math.round(lvl.rms * segs);
  const activePeak = Math.round(lvl.peak * segs);
  const segColor = (i: number, active: number) => {
    if (i >= active) return undefined;
    if (i >= 10) return "r";
    if (i >= 7) return "y";
    return "g";
  };
  return (
    <div className="vst-vu" aria-label="VU-mètre niveau VST" title="Niveau de sortie temps réel (RMS / Peak)">
      <div className="vst-vu-row">
        <span className="vst-vu-lbl">L</span>
        {Array.from({ length: segs }, (_, i) => (
          <span key={i} className="vst-vu-seg" data-on={segColor(i, activeRms)} />
        ))}
      </div>
      <div className="vst-vu-row">
        <span className="vst-vu-lbl">R</span>
        {Array.from({ length: segs }, (_, i) => (
          <span key={i} className="vst-vu-seg" data-on={segColor(i, activePeak)} />
        ))}
      </div>
    </div>
  );
}

export function VstSynthPanel({ engine, vst }: { engine: DJEngine; vst: VstKind }) {
  const inst = vstOf(engine, vst);
  const meta = VST_META[vst];
  const presets = useMemo(() => presetsFor(vst), [vst]);
  const [userPresets, setUserPresets] = useState<VstPreset[]>(() => loadUserPresets(vst));
  const [savingPreset, setSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [sendingDeck, setSendingDeck] = useState<"A" | "B" | "studio" | null>(null);
  const [toast, setToast] = useState("");
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [activeKeys, setActiveKeys] = useState<Set<number>>(() => new Set());
  const [activePad, setActivePad] = useState<number | null>(null);
  const [scopeMode, setScopeMode] = useState<"scope" | "fft">("scope");
  const [kbdMode, setKbdMode] = useState<"classic" | "large" | "groups">("classic");
  const [pcKbdOn, setPcKbdOn] = useState(false);
  const [exporting, setExporting] = useState(false);
  const xyDrag = useRef(false);

  // Periodic UI sync for live BPM, Camelot key, and sequencer step indicator
  useEffect(() => {
    const id = setInterval(() => bump(), 90);
    return () => clearInterval(id);
  }, []);

  // Optional live PC keyboard playing (guarded against inputs and other panels)
  useEffect(() => {
    if (!pcKbdOn) return;
    const held = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return;
      const semi = PC_KEY_SEMITONES[e.key.toLowerCase()];
      if (semi === undefined) return;
      const midi = 48 + semi;
      held.add(e.key.toLowerCase());
      inst.noteOn(midi, 0.88);
      setActiveKeys((prev) => new Set(prev).add(midi));
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!held.has(k)) return;
      held.delete(k);
      const semi = PC_KEY_SEMITONES[k];
      if (semi === undefined) return;
      const midi = 48 + semi;
      inst.noteOff(midi);
      setActiveKeys((prev) => {
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    };
    const onBlur = () => {
      held.clear();
      inst.allNotesOff();
      setActiveKeys(new Set());
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [pcKbdOn, inst]);

  const p = inst.params;
  const bpm = inst.bpm();
  const camelot = inst.camelot();
  const scale = inst.scaleInfo();
  const chords = chordPadsForCamelot(camelot, p.chordVoicing);
  const inScalePitchClasses = new Set(scale.intervals.map((iv) => (scale.rootMidi + iv) % 12));
  const presetIdx = Math.max(0, presets.findIndex((x) => x.id === inst.presetId));
  const presetName = presets[presetIdx]?.name ?? "Custom";

  const setP = (patch: Partial<VstParams>) => {
    inst.setParams(patch);
    bump();
  };

  const stepPreset = (dir: -1 | 1) => {
    const next = presets[(presetIdx + dir + presets.length) % presets.length];
    if (next) {
      inst.loadPreset(next.id);
      bump();
    }
  };

  const handleExportWav = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await inst.exportLoopWav();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${vst}-${Math.round(bpm)}bpm-${camelot}.wav`;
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
      setToast(`Boucle envoyée sur Deck ${side} (${Math.round(bpm)} BPM · ${camelot})`);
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

  const handleSaveUserPreset = () => {
    const saved = saveUserPreset(vst, newPresetName || `${meta.title} Perso`, inst.params);
    setUserPresets(loadUserPresets(vst));
    setSavingPreset(false);
    setNewPresetName("");
    setToast(`Preset « ${saved.name} » sauvegardé`);
    setTimeout(() => setToast(""), 3000);
  };

  const handleXy = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    setP({ morph: Number(x.toFixed(2)), morphY: Number(y.toFixed(2)) });
  };

  const pressKey = (midi: number) => {
    inst.noteOn(midi, 0.88);
    setActiveKeys((prev) => new Set(prev).add(midi));
  };

  const releaseKey = (midi: number) => {
    inst.noteOff(midi);
    setActiveKeys((prev) => {
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  };

  // 2-octave keyboard from C3 (48) to B4 (71)
  const whiteKeys = useMemo(() => {
    const list: { midi: number; name: string }[] = [];
    for (let m = 48; m <= 71; m++) {
      if (!IS_BLACK[m % 12]) list.push({ midi: m, name: `${NOTE_NAMES[m % 12]}${Math.floor(m / 12) - 1}` });
    }
    return list;
  }, []);

  const blackKeys = useMemo(() => {
    const list: { midi: number; leftPct: number }[] = [];
    let whiteIdx = 0;
    for (let m = 48; m <= 71; m++) {
      if (!IS_BLACK[m % 12]) {
        whiteIdx++;
      } else {
        list.push({ midi: m, leftPct: (whiteIdx / 14) * 100 });
      }
    }
    return list;
  }, []);

  const setDrawbar = (index: number, val: number) => {
    const next = [...p.drawbars] as Drawbars9;
    next[index] = Math.max(0, Math.min(8, Math.round(val)));
    setP({ drawbars: next });
  };

  const setSync = (s: SyncSource) => {
    inst.setSync(s);
    bump();
  };

  const stemStatus = inst.stemFollowStatus();
  const deckStems = inst.getDeckStemStates();
  const kStyle = KNOB_STYLE_FOR_VST[vst];
  const wood = WOOD_FOR_VST[vst];
  const isModular = MODULAR_VSTS.has(vst);

  return (
    <section
      className="vst-chassis"
      data-vst={vst}
      data-wood={wood}
      aria-label={meta.title}
      style={{ "--vst-c": meta.accent } as CSSProperties}
    >
      {wood && (
        <>
          <span className="vst-cheek vst-cheek-l" aria-hidden="true" />
          <span className="vst-cheek vst-cheek-r" aria-hidden="true" />
        </>
      )}
      <span className="vst-screw vst-screw-tl" aria-hidden="true" />
      <span className="vst-screw vst-screw-tr" aria-hidden="true" />
      <span className="vst-screw vst-screw-bl" aria-hidden="true" />
      <span className="vst-screw vst-screw-br" aria-hidden="true" />
      <div className="vst-stripe" />
      <header className="vst-header">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="vst-jewel"
            data-live={inst.seqOn || activeKeys.size > 0 || activePad !== null ? "true" : undefined}
            title="Témoin d'alimentation VST"
            aria-hidden="true"
          />
          <span className="vst-badge">{meta.badge}</span>
          <h3 className="text-sm font-black tracking-wide">{meta.title}</h3>
          <span className="vst-era-tag">{meta.era}</span>
          <span className="text-[11px] opacity-75">{meta.subtitle}</span>
        </div>
        <span className="vst-lcd-bezel">
          <span>{meta.lcd}</span>
          <span>·</span>
          <span className="vst-lcd-bpm-wrap">
            <span className="vst-lcd-ghost" aria-hidden="true">888</span>
            <span>{String(Math.round(bpm)).padStart(3, "0")}</span>
          </span>
          <span>BPM</span>
          <span>·</span>
          <span>{scale.label}</span>
        </span>
      </header>
      <div className="vst-wrap" style={{ "--vst-c": meta.accent } as CSSProperties}>
        {/* TOP HARDWARE BAR: Oscilloscope/FFT + ADSR + Deck Sync + A/B + WAV Export */}
        <div className="vst-top">
          <ScopeCanvas
            readScope={() => inst.readScope()}
            readSpectrum={() => inst.readSpectrum()}
            accent={meta.accent}
            mode={scopeMode}
            onToggleMode={() => setScopeMode((m) => (m === "scope" ? "fft" : "scope"))}
          />
          <AdsrGraph a={p.attack} d={p.decay} s={p.sustain} r={p.release} accent={meta.accent} />
          <VstVuMeter readVu={() => inst.readVuLevel()} />

          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="hw-seg" role="group" aria-label="Source de synchronisation">
              {(["auto", "A", "B", "free"] as SyncSource[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={inst.sync === s}
                  onClick={() => setSync(s)}
                >
                  {s === "auto" ? "Sync Auto" : s === "free" ? "Libre" : `Deck ${s}`}
                </button>
              ))}
            </div>
            {inst.sync === "free" && (
              <>
                <input
                  type="number"
                  className="prep-input h-8 w-16 px-1.5 font-mono text-xs"
                  min={60}
                  max={190}
                  value={inst.freeBpm}
                  aria-label="BPM libre"
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v >= 60 && v <= 190) {
                      inst.setFreeBpm(v);
                      bump();
                    }
                  }}
                />
                <select
                  className="prep-input h-8 px-1.5 font-mono text-xs"
                  value={inst.freeCamelot}
                  aria-label="Tonalité Camelot libre"
                  onChange={(e) => {
                    inst.setFreeCamelot(e.target.value);
                    bump();
                  }}
                >
                  {CAMELOT_CHOICES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </>
            )}
            <HwButton
              label={inst.seqOn ? "Stop Seq" : "Lancer Seq"}
              on={inst.seqOn}
              onClick={() => {
                inst.toggleSeq();
                bump();
              }}
            />
            <HwButton
              label="Hold"
              on={inst.hold}
              title="Maintient les notes et accords joués jusqu'au prochain clic"
              onClick={() => {
                const next = !inst.hold;
                inst.setHold(next);
                if (!next) {
                  setActivePad(null);
                  setActiveKeys(new Set());
                }
                bump();
              }}
            />
            <HwButton
              label="Clavier PC"
              on={pcKbdOn}
              title="Jouer ce VST au clavier de l'ordinateur (touches Q-M / A-L)"
              onClick={() => setPcKbdOn((v) => !v)}
            />
            <HwButton
              label={`A/B : ${inst.abSlot}`}
              on={inst.abSlot === "B"}
              title="Comparer deux réglages A et B instantanément"
              onClick={() => {
                inst.toggleAB();
                bump();
              }}
            />
            <button
              type="button"
              className="hw-btn px-2 text-[10px]"
              title="Copier le réglage courant vers l'autre slot A/B"
              onClick={() => {
                inst.copyAB();
                bump();
              }}
            >
              Copier {inst.abSlot === "A" ? "A->B" : "B->A"}
            </button>
            <button
              type="button"
              className="hw-btn px-2 text-[10px]"
              disabled={exporting}
              title="Exporter la boucle 16 pas en fichier WAV stéréo calé sur le BPM du deck"
              onClick={() => void handleExportWav()}
            >
              {exporting ? "Export…" : "Boucle WAV"}
            </button>
            <button
              type="button"
              className="hw-btn px-2 text-[10px] font-bold"
              disabled={sendingDeck !== null}
              title="Rendre la boucle VST et la charger directement sur le Deck A"
              onClick={() => void handleSendDeck("A")}
            >
              {sendingDeck === "A" ? "…" : "→ Deck A"}
            </button>
            <button
              type="button"
              className="hw-btn px-2 text-[10px] font-bold"
              disabled={sendingDeck !== null}
              title="Rendre la boucle VST et la charger directement sur le Deck B"
              onClick={() => void handleSendDeck("B")}
            >
              {sendingDeck === "B" ? "…" : "→ Deck B"}
            </button>
            <button
              type="button"
              className="hw-go px-2 text-[10px] font-bold"
              disabled={sendingDeck !== null}
              title="Exporter cette boucle VST directement dans la bibliothèque d'AVA Music Studio"
              onClick={() => void handleSendStudio()}
            >
              {sendingDeck === "studio" ? "…" : "→ AVA Studio"}
            </button>
            {toast && <span className="font-mono text-[10px] text-emerald-300">{toast}</span>}
            <HwButton
              label="Panic"
              title="Coupe immédiatement toutes les voix de ce VST"
              onClick={() => {
                inst.allNotesOff();
                setActivePad(null);
                setActiveKeys(new Set());
                bump();
              }}
            />
          </div>
        </div>

        {/* LIVE STEM FOLLOWER BAR (follow Deck Drums, Bass, Melody, or Vocals + Blend + Harmonic Lock + Kick Sidechain + Capture to Sequencer) */}
        <div className="vst-stembar">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-black uppercase tracking-wider" style={{ color: meta.accent }}>
              Gestion Stems &amp; Rythme
            </span>
            <div className="hw-seg" role="group" aria-label="Suivre un stem du deck">
              {([
                ["off", "Off"],
                ["drums", "Rythme Batterie"],
                ["bass", "Stem Basse"],
                ["melody", "Stem Mélodie"],
                ["vocals", "Stem Voix"],
              ] as [StemFollowMode, string][]).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={inst.stemFollow === mode}
                  onClick={() => {
                    inst.setStemFollow(mode);
                    bump();
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <HwButton
              label="Sidechain Kick"
              on={inst.stemSidechain}
              title="Pompe automatiquement le volume du VST sur les vrais coups de kick du deck"
              onClick={() => {
                inst.setStemSidechain(!inst.stemSidechain);
                bump();
              }}
            />
            {inst.stemFollow !== "off" && (
              <>
                <HwButton
                  label={inst.replaceStem ? "Stem coupé (0%)" : "Remplacer stem"}
                  on={inst.replaceStem}
                  title="Coupe le stem d'origine du deck pendant que ce VST le joue"
                  onClick={() => {
                    inst.setReplaceStem(!inst.replaceStem);
                    bump();
                  }}
                />
                <label className="flex items-center gap-1.5 font-mono text-[10px] text-neutral-300" title="Dosage du stem original du deck (0% = remplacé, 100% = doublé)">
                  <span>Mix Orig {Math.round(inst.stemOrigMix * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={inst.stemOrigMix}
                    className="w-20 accent-[var(--vst-c)]"
                    onChange={(e) => {
                      inst.setStemOrigMix(Number(e.target.value));
                      bump();
                    }}
                  />
                </label>
                <div className="hw-seg" role="group" aria-label="Transposition octave du suivi stem">
                  {([-1, 0, 1] as const).map((oct) => (
                    <button
                      key={oct}
                      type="button"
                      aria-pressed={inst.stemOctave === oct}
                      title={`Décaler les notes suivies de ${oct > 0 ? `+${oct}` : oct} octave`}
                      onClick={() => {
                        inst.setStemOctave(oct);
                        bump();
                      }}
                    >
                      {oct === 0 ? "0 Oct" : oct > 0 ? "+1 Oct" : "-1 Oct"}
                    </button>
                  ))}
                </div>
                <div className="hw-seg" role="group" aria-label="Harmonisation du suivi stem">
                  {([
                    ["note", "Note"],
                    ["chord", "Accords"],
                    ["arp", "Arpège"],
                  ] as [StemHarmonyMode, string][]).map(([hm, lbl]) => (
                    <button
                      key={hm}
                      type="button"
                      aria-pressed={inst.stemHarmony === hm}
                      title={`Harmoniser les notes suivies en mode ${lbl}`}
                      onClick={() => {
                        inst.setStemHarmony(hm);
                        bump();
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <HwButton
                  label="Verrou Gamme"
                  on={inst.stemQuantize}
                  title="Cale chaque note extraite du stem sur la tonalité Camelot active"
                  onClick={() => {
                    inst.setStemQuantize(!inst.stemQuantize);
                    bump();
                  }}
                />
                <button
                  type="button"
                  className="hw-go px-2.5 text-[10px] font-bold"
                  title="Transcrit 1 mesure du stem actif dans le séquenceur 16 pas de ce VST"
                  onClick={() => {
                    const msg = inst.captureStemToSequencer();
                    setToast(msg);
                    setTimeout(() => setToast(""), 3500);
                    bump();
                  }}
                >
                  Capturer Stem → Seq
                </button>
              </>
            )}
          </div>
          {deckStems.ready && (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Couper / réactiver les stems du deck en direct">
              <span className="font-mono text-[9px] font-bold uppercase text-neutral-400">Deck Stems :</span>
              {([
                ["drums", "Drums"],
                ["bass", "Bass"],
                ["other", "Mélodie"],
                ["vocals", "Voix"],
              ] as [QuickStemName, string][]).map(([nm, lbl]) => (
                <button
                  key={nm}
                  type="button"
                  className={deckStems.muted[nm] ? "hw-btn border-red-500/50 bg-red-950/50 px-1.5 text-[10px] text-red-200 line-through" : "hw-btn px-1.5 text-[10px]"}
                  title={deckStems.muted[nm] ? `Réactiver le stem ${lbl} du deck` : `Couper le stem ${lbl} du deck`}
                  onClick={() => {
                    inst.toggleDeckStemMute(nm);
                    bump();
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
          {stemStatus && <span className="font-mono text-[10px] text-neutral-300">{stemStatus}</span>}
        </div>

        {/* PRESET BANK (8 handcrafted presets + Prev/Next + Randomize + Octave) */}
        <div className="vst-section">
          <div className="vst-section-title">
            <span>Banque de Presets ({presetName})</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="hw-seg" role="group" aria-label="Octave du VST">
                {[-2, -1, 0, 1, 2].map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={p.octave === o}
                    onClick={() => setP({ octave: o })}
                  >
                    {o > 0 ? `+${o}` : o} Oct
                  </button>
                ))}
              </div>
              <button type="button" className="hw-btn px-2 text-xs" onClick={() => stepPreset(-1)}>◀</button>
              <button type="button" className="hw-btn px-2 text-xs" onClick={() => stepPreset(1)}>▶</button>
              <button
                type="button"
                className="hw-btn px-2.5 text-xs"
                onClick={() => {
                  inst.randomizeSound();
                  bump();
                }}
              >
                Aléatoire
              </button>
              <button
                type="button"
                className="hw-go px-2.5 text-xs font-bold"
                onClick={() => setSavingPreset((v) => !v)}
              >
                + Sauver preset
              </button>
            </div>
          </div>
          {savingPreset && (
            <form
              className="flex flex-wrap items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveUserPreset();
              }}
            >
              <input
                type="text"
                className="prep-input h-7 flex-1 px-2 text-xs"
                placeholder="Nom de ton preset perso…"
                maxLength={32}
                value={newPresetName}
                autoFocus
                onChange={(e) => setNewPresetName(e.target.value)}
              />
              <button type="submit" className="hw-go px-3 text-xs font-bold">Enregistrer</button>
              <button type="button" className="hw-btn px-2 text-xs" onClick={() => setSavingPreset(false)}>Annuler</button>
            </form>
          )}
          <div className="vst-presets">
            {presets.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className={inst.presetId === pr.id ? "hw-go" : "hw-btn"}
                onClick={() => {
                  inst.loadPreset(pr.id);
                  bump();
                }}
              >
                {pr.name}
              </button>
            ))}
            {userPresets.map((up) => (
              <span key={up.id} className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  className={inst.presetId === up.id ? "hw-go" : "hw-btn"}
                  onClick={() => {
                    inst.setParams(up.params);
                    bump();
                  }}
                >
                  Perso · {up.name}
                </button>
                <button
                  type="button"
                  className="hw-flat px-1 text-[10px]"
                  title={`Supprimer ${up.name}`}
                  onClick={() => {
                    deleteUserPreset(up.id);
                    setUserPresets(loadUserPresets(vst));
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* SYNTH ENGINE CONTROLS (Tailored to each of the 8 VSTs) */}
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
          {/* Block 1: Engine-specific Sound Generator */}
          <div className="vst-section">
            <div className="vst-section-title">
              <span>
                {vst === "alchemy"
                  ? "Morphing Spectral 2D (X/Y)"
                  : vst === "wavestation"
                    ? "Joystick Vectoriel 4 Coins (A/B/C/D)"
                    : vst === "ppgwave"
                      ? "Banque Wavetables 8-Bit PPG 2.2"
                      : vst === "basildon"
                        ? "Ères Depeche Mode 1981–1997 & Oscillateurs"
                        : vst === "hansa"
                          ? "Fonderie Industrielle Hansa Berlin (FM Métal)"
                          : vst === "violator"
                            ? "Couches Gothiques Violator (Chœur & Cordes)"
                            : vst === "synclavier"
                      ? "Partiels Additifs NED & Synthèse FM"
                      : vst === "pigments"
                        ? "Moteur Polychrome & 4 Macros Live"
                        : vst === "jupiter8"
                          ? "VCO Dual Jupiter-8 & Banc Patch 1981"
                          : vst === "emulator"
                            ? "Lecteur Disquettes 5.25\" & Crunch 12-Bit"
                            : vst === "mellotron"
                              ? "Châssis Bandes Magnétiques M400"
                              : vst === "juno"
                                ? "DCO Analogique & Chorus BBD"
                                : vst === "moog"
                                  ? "Oscillateurs Mono Ladder"
                                  : vst === "tb303"
                                    ? "Oscillateur Acid 303 & Diode"
                                    : vst === "fm8"
                                      ? "Opérateurs FM (Carrier / Mod)"
                                      : vst === "organ"
                                        ? "9 Tirettes Hammond B3 & Leslie"
                                        : vst === "pluck"
                                          ? "Modélisation Physique Cordes"
                                          : "Oscillateurs Wavetable A / B"}
              </span>
            </div>

            {vst === "alchemy" || vst === "wavestation" ? (
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className={vst === "wavestation" ? "vst-vector-pad" : "vst-xy"}
                  onPointerDown={(e) => {
                    xyDrag.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleXy(e);
                  }}
                  onPointerMove={(e) => {
                    if (xyDrag.current) handleXy(e);
                  }}
                  onPointerUp={() => {
                    xyDrag.current = false;
                  }}
                >
                  <span className="vst-xy-label" style={{ left: 6, top: 5 }}>{vst === "wavestation" ? "A · Saw" : "Aérien"}</span>
                  <span className="vst-xy-label" style={{ right: 6, top: 5 }}>{vst === "wavestation" ? "B · Bell" : "Shimmer"}</span>
                  <span className="vst-xy-label" style={{ left: 6, bottom: 5 }}>{vst === "wavestation" ? "C · Vocal" : "Sombre"}</span>
                  <span className="vst-xy-label" style={{ right: 6, bottom: 5 }}>{vst === "wavestation" ? "D · Metal" : "Brillant"}</span>
                  <div
                    className="vst-xy-dot"
                    style={{ left: `${p.morph * 100}%`, top: `${(1 - p.morphY) * 100}%` }}
                  />
                </div>
                <div className="vst-knobs">
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Unison" value={p.unison} min={1} max={5} onChange={(v) => setP({ unison: Math.round(v) })} format={(v) => `${Math.round(v)}v`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Detune" value={p.detune} min={0} max={45} onChange={(v) => setP({ detune: v })} format={(v) => `${Math.round(v)}c`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Sub" value={p.subLevel} min={0} max={1} onChange={(v) => setP({ subLevel: v })} format={(v) => `${Math.round(v * 100)}%`} />
                </div>
              </div>
            ) : vst === "synclavier" ? (
              <>
                <div className="vst-drawbars" role="group" aria-label="Partiels harmoniques additifs Synclavier II">
                  {SYNC_PARTIAL_LABELS.map((lbl, idx) => (
                    <div key={lbl} className="vst-drawbar" data-color={idx % 2 === 0 ? "white" : "black"}>
                      <span className="vst-drawbar-cap" aria-hidden="true" />
                      <b>{p.drawbars[idx]}</b>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={1}
                        value={p.drawbars[idx]}
                        aria-label={`Partiel ${lbl}`}
                        onChange={(e) => setDrawbar(idx, Number(e.target.value))}
                      />
                      <small>{lbl}</small>
                    </div>
                  ))}
                </div>
                <div className="vst-knobs">
                  <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="FM Ratio" value={p.fmRatio} min={0.5} max={7} onChange={(v) => setP({ fmRatio: Number(v.toFixed(1)) })} format={(v) => `${v.toFixed(1)}x`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="FM Index" value={p.fmIndex} min={0} max={1000} onChange={(v) => setP({ fmIndex: v })} format={(v) => `${Math.round(v)}`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="FM Decay" value={p.fmDecay} min={0.04} max={1.6} onChange={(v) => setP({ fmDecay: v })} format={(v) => `${Math.round(v * 1000)}ms`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="Sub" value={p.subLevel} min={0} max={1} onChange={(v) => setP({ subLevel: v })} format={(v) => `${Math.round(v * 100)}%`} />
                </div>
              </>
            ) : vst === "organ" ? (
              <>
                <div className="vst-drawbars" role="group" aria-label="9 tirettes harmoniques Hammond">
                  {DRAWBAR_LABELS.map((lbl, idx) => (
                    <div key={lbl} className="vst-drawbar" data-color={DRAWBAR_COLORS[idx]}>
                      <span className="vst-drawbar-cap" aria-hidden="true" />
                      <b>{p.drawbars[idx]}</b>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={1}
                        value={p.drawbars[idx]}
                        aria-label={`Tirette ${lbl}`}
                        onChange={(e) => setDrawbar(idx, Number(e.target.value))}
                      />
                      <small>{lbl}</small>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="hw-seg" role="group" aria-label="Rotary Leslie">
                    {(["off", "slow", "fast"] as LeslieMode[]).map((lm) => (
                      <button
                        key={lm}
                        type="button"
                        aria-pressed={p.leslie === lm}
                        onClick={() => setP({ leslie: lm })}
                      >
                        Leslie {lm === "off" ? "Off" : lm === "slow" ? "Lent" : "Rapide"}
                      </button>
                    ))}
                  </div>
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Perc 3e" value={p.percussion} min={0} max={1} onChange={(v) => setP({ percussion: v })} format={(v) => `${Math.round(v * 100)}%`} />
                </div>
              </>
            ) : vst === "fm8" ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase text-neutral-400">Ratio</span>
                  <div className="hw-seg">
                    {FM_RATIOS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={Math.abs(p.fmRatio - r) < 0.05}
                        onClick={() => setP({ fmRatio: r })}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="vst-knobs">
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="FM Index" value={p.fmIndex} min={0} max={1000} onChange={(v) => setP({ fmIndex: v })} format={(v) => `${Math.round(v)}`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="FM Decay" value={p.fmDecay} min={0.04} max={1.6} onChange={(v) => setP({ fmDecay: v })} format={(v) => `${Math.round(v * 1000)}ms`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Sub" value={p.subLevel} min={0} max={1} onChange={(v) => setP({ subLevel: v })} format={(v) => `${Math.round(v * 100)}%`} />
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Glide" value={p.glide} min={0} max={0.35} onChange={(v) => setP({ glide: v })} format={(v) => `${Math.round(v * 1000)}ms`} />
                </div>
              </>
            ) : vst === "pluck" ? (
              <div className="vst-knobs">
                <VstKnob styleKind={kStyle} accent={meta.accent} label="Amorti" value={p.damping} min={0.06} max={0.9} onChange={(v) => setP({ damping: v })} format={(v) => `${Math.round(v * 100)}%`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} label="Brillance" value={p.brightness} min={0.1} max={1} onChange={(v) => setP({ brightness: v })} format={(v) => `${Math.round(v * 100)}%`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} label="Corps" value={p.cutoff} min={400} max={12000} onChange={(v) => setP({ cutoff: v })} format={(v) => `${Math.round(v)}Hz`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} label="Drive" value={p.drive} min={0} max={0.8} onChange={(v) => setP({ drive: v })} format={(v) => `${Math.round(v * 100)}%`} />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <VstSelect
                    label="Osc A"
                    value={p.wave}
                    options={WAVES.map((w) => ({ value: w.id, label: w.label }))}
                    onChange={(v) => setP({ wave: v as WaveTableId })}
                  />
                  {vst !== "tb303" && (
                    <VstSelect
                      label="Osc B"
                      value={p.waveB}
                      options={WAVES.map((w) => ({ value: w.id, label: w.label }))}
                      onChange={(v) => setP({ waveB: v as WaveTableId })}
                    />
                  )}
                </div>
                <div className="vst-knobs">
                  {vst !== "tb303" && (
                    <VstKnob styleKind={kStyle} accent={meta.accent} label="Morph" value={p.morph} min={0} max={1} onChange={(v) => setP({ morph: v })} format={(v) => `${Math.round(v * 100)}%`} />
                  )}
                  {vst === "juno" ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold uppercase text-neutral-400">Chorus BBD</span>
                      <div className="hw-seg">
                        {([0, 0.55, 0.9] as const).map((lvl, i) => (
                          <button
                            key={i}
                            type="button"
                            aria-pressed={Math.abs(p.chorus - lvl) < 0.18}
                            onClick={() => setP({ chorus: lvl })}
                          >
                            {i === 0 ? "OFF" : i === 1 ? "I" : "II"}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : vst === "moog" || vst === "tb303" ? (
                    <VstKnob styleKind={kStyle} accent={meta.accent} label="Glide" value={p.glide} min={0} max={0.35} onChange={(v) => setP({ glide: v })} format={(v) => `${Math.round(v * 1000)}ms`} />
                  ) : (
                    <VstKnob styleKind={kStyle} accent={meta.accent} label="Unison" value={p.unison} min={1} max={5} onChange={(v) => setP({ unison: Math.round(v) })} format={(v) => `${Math.round(v)}v`} />
                  )}
                  {vst !== "tb303" && (
                    <VstKnob styleKind={kStyle} accent={meta.accent} label="Detune" value={p.detune} min={0} max={45} onChange={(v) => setP({ detune: v })} format={(v) => `${Math.round(v)}c`} />
                  )}
                  <VstKnob styleKind={kStyle} accent={meta.accent} label="Sub" value={p.subLevel} min={0} max={1} onChange={(v) => setP({ subLevel: v })} format={(v) => `${Math.round(v * 100)}%`} />
                </div>
                {vst === "cs80" && (
                  <div className="vst-cs80-levers" role="group" aria-label="Leviers Presets CS-80">
                    {CS80_LEVERS.map((lv) => {
                      const pr = presets[lv.idx];
                      if (!pr) return null;
                      return (
                        <button
                          key={lv.label}
                          type="button"
                          className="vst-cs80-lever"
                          style={{ "--lv-hi": lv.hi, "--lv-lo": lv.lo } as CSSProperties}
                          aria-pressed={inst.presetId === pr.id}
                          title={`Activer le levier ${lv.label} (${pr.name})`}
                          onClick={() => { inst.loadPreset(pr.id); bump(); }}
                        >
                          <span>{lv.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {vst === "jupiter8" && (
                  <div className="vst-jup8-btns" role="group" aria-label="Boutons Patch Roland Jupiter-8">
                    {JUP8_PATCH_BTNS.map((jb) => {
                      const pr = presets[jb.idx];
                      if (!pr) return null;
                      return (
                        <button
                          key={jb.lbl}
                          type="button"
                          className="vst-jup8-btn"
                          style={{ "--jb-hi": jb.hi, "--jb-lo": jb.lo } as CSSProperties}
                          aria-pressed={inst.presetId === pr.id}
                          title={`Rappeler patch Jupiter-8 : ${pr.name}`}
                          onClick={() => { inst.loadPreset(pr.id); bump(); }}
                        >
                          <span>{jb.lbl}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {vst === "emulator" && (
                  <div className="vst-emu-floppy" role="group" aria-label="Lecteur de disquettes Emulator II">
                    <span className="vst-floppy-slot" title="Lecteur disquette 5.25 pouces E-mu 1984" aria-hidden="true" />
                    <div className="flex flex-1 flex-wrap gap-1">
                      {EMU_DISKS.map((dk) => {
                        const pr = presets[dk.idx];
                        if (!pr) return null;
                        return (
                          <button
                            key={dk.lbl}
                            type="button"
                            className={inst.presetId === pr.id ? "hw-go px-2 text-[10px] font-black" : "hw-btn px-2 text-[10px]"}
                            onClick={() => { inst.loadPreset(pr.id); bump(); }}
                          >
                            {dk.lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {vst === "mellotron" && (
                  <div className="vst-mello-tape" role="group" aria-label="Châssis bandes magnétiques Mellotron M400">
                    <div className="vst-tape-window" title="Bobines bande magnétique M400" aria-hidden="true">
                      <span className="vst-tape-reel" data-spin={inst.seqOn || activeKeys.size > 0 || activePad !== null ? "true" : undefined} />
                      <span className="font-mono text-[9px] font-black text-amber-300">TAPE</span>
                      <span className="vst-tape-reel" data-spin={inst.seqOn || activeKeys.size > 0 || activePad !== null ? "true" : undefined} />
                    </div>
                    <div className="flex flex-1 flex-wrap gap-1">
                      {MELLO_TAPES.map((tp) => {
                        const pr = presets[tp.idx];
                        if (!pr) return null;
                        return (
                          <button
                            key={tp.lbl}
                            type="button"
                            className={inst.presetId === pr.id ? "hw-go px-2 text-[10px] font-black" : "hw-btn px-2 text-[10px]"}
                            onClick={() => { inst.loadPreset(pr.id); bump(); }}
                          >
                            {tp.lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {vst === "pigments" && (
                  <div className="vst-pig-macros" role="group" aria-label="4 Macros Polychrome Pigments">
                    <div className="vst-pig-macro" style={{ "--mc": "#38bdf8" } as CSSProperties}>
                      <VstKnob styleKind="titanium" accent="#38bdf8" size={44} label="M1 Bright" value={p.cutoff} min={200} max={14000} onChange={(v) => setP({ cutoff: v, eqHigh: Number(((v / 14000) * 6 - 1).toFixed(1)) })} format={(v) => `${Math.round((v / 14000) * 100)}%`} />
                    </div>
                    <div className="vst-pig-macro" style={{ "--mc": "#e879f9" } as CSSProperties}>
                      <VstKnob styleKind="titanium" accent="#e879f9" size={44} label="M2 Motion" value={p.lfoDepth} min={0} max={1} onChange={(v) => setP({ lfoDepth: v, chorus: Math.min(1, 0.2 + v * 0.7) })} format={(v) => `${Math.round(v * 100)}%`} />
                    </div>
                    <div className="vst-pig-macro" style={{ "--mc": "#f59e0b" } as CSSProperties}>
                      <VstKnob styleKind="titanium" accent="#f59e0b" size={44} label="M3 Space" value={p.reverb} min={0} max={1} onChange={(v) => setP({ reverb: v, delay: Number((v * 0.65).toFixed(2)) })} format={(v) => `${Math.round(v * 100)}%`} />
                    </div>
                    <div className="vst-pig-macro" style={{ "--mc": "#34d399" } as CSSProperties}>
                      <VstKnob styleKind="titanium" accent="#34d399" size={44} label="M4 Grit" value={p.drive} min={0} max={1} onChange={(v) => setP({ drive: v, resonance: Number((1.5 + v * 9).toFixed(1)) })} format={(v) => `${Math.round(v * 100)}%`} />
                    </div>
                  </div>
                )}
                {vst === "ppgwave" && (
                  <div className="vst-ppg-banks" role="group" aria-label="8 banques PPG Wave 2.2 Depeche Mode">
                    {PPG_BANKS.map((bk) => {
                      const pr = presets[bk.idx];
                      if (!pr) return null;
                      return (
                        <button
                          key={bk.lbl}
                          type="button"
                          className="vst-ppg-bank"
                          aria-pressed={inst.presetId === pr.id}
                          title={`Charger wavetable PPG : ${pr.name}`}
                          onClick={() => { inst.loadPreset(pr.id); bump(); }}
                        >
                          <span>{bk.lbl}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {vst === "basildon" && (
                  <div className="vst-dm-eras" role="group" aria-label="Sélecteur d'ères Depeche Mode">
                    {DM_ERAS.map((er) => {
                      const pr = presets[er.idx];
                      if (!pr) return null;
                      return (
                        <button
                          key={er.lbl}
                          type="button"
                          className="vst-dm-era"
                          aria-pressed={inst.presetId === pr.id}
                          title={`Son emblématique : ${pr.name}`}
                          onClick={() => { inst.loadPreset(pr.id); bump(); }}
                        >
                          {er.lbl}
                        </button>
                      );
                    })}
                  </div>
                )}
                {vst === "hansa" && (
                  <div className="vst-hansa-pads" role="group" aria-label="6 pads métalliques Hansa Berlin">
                    {HANSA_PADS.map((hp) => {
                      const pr = presets[hp.idx];
                      if (!pr) return null;
                      return (
                        <button
                          key={hp.lbl}
                          type="button"
                          className="vst-hansa-pad"
                          aria-pressed={inst.presetId === pr.id}
                          title={`Charger et frapper ${pr.name}`}
                          onClick={() => {
                            inst.loadPreset(pr.id);
                            inst.noteOn(hp.midi, 0.96, 0.65);
                            bump();
                          }}
                        >
                          <span>{hp.lbl}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {vst === "violator" && (
                  <div className="vst-vio-layers" role="group" aria-label="Couches gothiques Violator">
                    <button
                      type="button"
                      className="vst-vio-layer"
                      aria-pressed={p.wave === "formant" || p.waveB === "formant"}
                      onClick={() => setP({ wave: "formant", morph: 0.5 })}
                    >
                      DARK CHOIR
                    </button>
                    <button
                      type="button"
                      className="vst-vio-layer"
                      aria-pressed={p.unison >= 4 && p.chorus >= 0.55}
                      onClick={() => setP({ waveB: "supersaw", unison: 5, detune: 22, chorus: 0.72 })}
                    >
                      STRINGS
                    </button>
                    <button
                      type="button"
                      className="vst-vio-layer"
                      aria-pressed={p.reverb >= 0.65}
                      onClick={() => setP({ reverb: p.reverb >= 0.65 ? 0.35 : 0.82, delay: 0.4 })}
                    >
                      AIR BREATH
                    </button>
                    <button
                      type="button"
                      className="vst-vio-layer"
                      aria-pressed={p.subLevel >= 0.45}
                      onClick={() => setP({ subLevel: p.subLevel >= 0.45 ? 0.1 : 0.65 })}
                    >
                      SUB DRONE
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Block 2: Filter + ADSR + LFO */}
          <div className="vst-section">
            <div className="vst-section-title">
              <span>Filtre · Enveloppe · LFO</span>
              <div className="hw-seg">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={p.filterMode === f.id}
                    onClick={() => setP({ filterMode: f.id })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="vst-knobs">
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Cutoff" value={p.cutoff} min={80} max={14000} onChange={(v) => setP({ cutoff: v })} format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Réso" value={p.resonance} min={0.5} max={18} onChange={(v) => setP({ resonance: v })} format={(v) => v.toFixed(1)} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Env Mod" value={p.envDepth} min={0} max={8000} onChange={(v) => setP({ envDepth: v })} format={(v) => `${Math.round(v)}`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Drive" value={p.drive} min={0} max={1} onChange={(v) => setP({ drive: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Attack" value={p.attack} min={0.002} max={1.8} onChange={(v) => setP({ attack: v })} format={(v) => (v < 0.1 ? `${Math.round(v * 1000)}m` : `${v.toFixed(2)}s`)} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Decay" value={p.decay} min={0.04} max={2.0} onChange={(v) => setP({ decay: v })} format={(v) => `${v.toFixed(2)}s`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Sustain" value={p.sustain} min={0} max={1} onChange={(v) => setP({ sustain: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Release" value={p.release} min={0.04} max={3.0} onChange={(v) => setP({ release: v })} format={(v) => `${v.toFixed(2)}s`} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-1.5">
              <div className="hw-seg" role="group" aria-label="Cible LFO">
                {LFO_TARGETS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={p.lfoTarget === t.id}
                    onClick={() => setP({ lfoTarget: t.id })}
                  >
                    LFO {t.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="LFO Hz" value={p.lfoRate} min={0.1} max={14} onChange={(v) => setP({ lfoRate: v })} format={(v) => `${v.toFixed(1)}Hz`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} size={48} label="LFO Amt" value={p.lfoDepth} min={0} max={1} onChange={(v) => setP({ lfoDepth: v })} format={(v) => `${Math.round(v * 100)}%`} />
              </div>
            </div>
          </div>

          {/* Block 3: FX Rack + 3-Band Sculpt EQ + Sidechain Pump */}
          <div className="vst-section">
            <div className="vst-section-title">
              <span>Rack FX · EQ 3 Bandes · Sidechain</span>
            </div>
            <div className="vst-knobs">
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Chorus" value={p.chorus} min={0} max={1} onChange={(v) => setP({ chorus: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Delay" value={p.delay} min={0} max={1} onChange={(v) => setP({ delay: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label={vst === "alchemy" ? "Shimmer" : "Reverb"} value={p.reverb} min={0} max={1} onChange={(v) => setP({ reverb: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Sidechain" value={p.sidechain} min={0} max={0.95} onChange={(v) => setP({ sidechain: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <VstKnob styleKind={kStyle} accent={meta.accent} label="Volume" value={p.volume} min={0} max={1.2} onChange={(v) => setP({ volume: v })} format={(v) => `${Math.round(v * 100)}%`} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-1.5">
              <span className="text-[10px] font-bold uppercase text-neutral-400">EQ Mix</span>
              <div className="flex items-center gap-3">
                <VstKnob styleKind={kStyle} accent={meta.accent} size={48} bipolar label="Low" value={p.eqLow} min={-12} max={12} onChange={(v) => setP({ eqLow: v })} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}dB`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} size={48} bipolar label="Mid" value={p.eqMid} min={-12} max={12} onChange={(v) => setP({ eqMid: v })} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}dB`} />
                <VstKnob styleKind={kStyle} accent={meta.accent} size={48} bipolar label="High" value={p.eqHigh} min={-12} max={12} onChange={(v) => setP({ eqHigh: v })} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}dB`} />
              </div>
            </div>
          </div>
        </div>

        {/* INTERACTIVE MODULAR PATCH-BAY STRIP FOR ARP 2600 / MS-20 / BUCHLA */}
        {isModular && (
          <div className="vst-patchbay" role="group" aria-label="Baie de Patch Modulaire">
            <span className="font-mono text-[10px] font-black uppercase tracking-wider" style={{ color: meta.accent }}>
              {vst === "buchla" ? "Banana Patch Matrix (CV / Audio)" : "Patch-Bay 3.5mm (Cliquer pour câbler)"}
            </span>
            <div className="vst-patch-jacks">
              {([
                { lbl: "ENV->VCF", col: "#eab308", on: p.envDepth >= 3200, toggle: () => setP({ envDepth: p.envDepth >= 3200 ? 800 : 4800 }) },
                { lbl: "LFO->FLT", col: "#ef4444", on: p.lfoDepth >= 0.35 && p.lfoTarget === "cutoff", toggle: () => setP({ lfoTarget: "cutoff", lfoDepth: p.lfoDepth >= 0.35 ? 0 : 0.6 }) },
                { lbl: "LFO->VCO", col: "#38bdf8", on: p.lfoDepth >= 0.25 && p.lfoTarget === "pitch", toggle: () => setP({ lfoTarget: "pitch", lfoDepth: p.lfoDepth >= 0.25 ? 0 : 0.45 }) },
                { lbl: "SUB->MIX", col: "#f8fafc", on: p.subLevel >= 0.45, toggle: () => setP({ subLevel: p.subLevel >= 0.45 ? 0 : 0.72 }) },
                { lbl: "SCREAM", col: "#f97316", on: p.resonance >= 10, toggle: () => setP({ resonance: p.resonance >= 10 ? 3.5 : 13.5 }) },
                { lbl: "OVERDRV", col: "#ef4444", on: p.drive >= 0.45, toggle: () => setP({ drive: p.drive >= 0.45 ? 0.08 : 0.72 }) },
              ]).map((jk) => (
                <button
                  key={jk.lbl}
                  type="button"
                  className="vst-jack-btn"
                  data-banana={vst === "buchla" ? "true" : undefined}
                  aria-pressed={jk.on}
                  style={{ "--jk-c": jk.col } as CSSProperties}
                  title={`Câbler / décâbler ${jk.lbl}`}
                  onClick={jk.toggle}
                >
                  <span className="vst-jack-socket" />
                  <span>{jk.lbl}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 7 CAMELOT-LOCKED CHORD PADS + VOICING SELECTOR */}
        <div className="vst-section">
          <div className="vst-section-title">
            <span>Accords en Tonalité ({scale.label})</span>
            <div className="hw-seg" role="group" aria-label="Voicing des accords">
              {VOICINGS.map((vc) => (
                <button
                  key={vc.id}
                  type="button"
                  aria-pressed={p.chordVoicing === vc.id}
                  onClick={() => setP({ chordVoicing: vc.id })}
                >
                  {vc.label}
                </button>
              ))}
            </div>
          </div>
          <div className="vst-chords">
            {chords.map((c, idx) => (
              <button
                key={c.degree}
                type="button"
                className="vst-chord"
                data-on={activePad === idx ? "true" : undefined}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setActivePad(idx);
                  inst.playChord(c.notes, inst.hold);
                }}
                onPointerUp={() => {
                  if (!inst.hold) {
                    setActivePad(null);
                    inst.releaseChord(c.notes);
                  }
                }}
                onPointerCancel={() => {
                  if (!inst.hold) {
                    setActivePad(null);
                    inst.releaseChord(c.notes);
                  }
                }}
              >
                <small>{c.degree}</small>
                <b>{c.name}</b>
              </button>
            ))}
          </div>
        </div>

        {/* 16-STEP BPM-SYNCED SEQUENCER & ARPEGGIATOR + SWING + PATTERN PRESETS */}
        <div className="vst-section">
          <div className="vst-section-title">
            <span>Séquenceur 16 Pas & Arpégiateur (calé sur {Math.round(bpm)} BPM)</span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="hw-seg">
                {ARP_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={p.arpMode === m.id}
                    onClick={() => setP({ arpMode: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="hw-seg">
                {ARP_RATES.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    aria-pressed={p.arpRate === rt}
                    onClick={() => setP({ arpRate: rt })}
                  >
                    {rt}
                  </button>
                ))}
              </div>
              <VstSelect
                label="Swing"
                value={String(Math.round(p.swing * 100))}
                options={[
                  { value: "0", label: "0%" },
                  { value: "20", label: "20%" },
                  { value: "35", label: "35%" },
                  { value: "50", label: "50%" },
                  { value: "65", label: "65%" },
                ]}
                onChange={(v) => setP({ swing: Number(v) / 100 })}
              />
              <div className="hw-seg" role="group" aria-label="Motifs pré-programmés">
                {PATTERN_IDS.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      inst.loadPatternPreset(pid);
                      bump();
                    }}
                  >
                    {PATTERN_PRESETS[pid].label.split(" ")[0]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="hw-go px-2.5 text-[10px] font-bold"
                onClick={() => {
                  inst.inventPattern();
                  bump();
                }}
              >
                Inventer
              </button>
              <button
                type="button"
                className="hw-btn px-2 text-[10px]"
                onClick={() => {
                  inst.clearSteps();
                  bump();
                }}
              >
                Vider
              </button>
            </div>
          </div>
          <div className="vst-seq" role="group" aria-label="Séquenceur 16 pas">
            {inst.steps.map((s, i) => (
              <div
                key={i}
                className="vst-step"
                data-beat={i % 4 === 0 ? "true" : undefined}
                data-now={inst.currentStep === i ? "true" : undefined}
              >
                <button
                  type="button"
                  className="vst-step-gate"
                  aria-pressed={s.active}
                  title={`Pas ${i + 1} : activer / couper`}
                  onClick={() => {
                    inst.setStep(i, { active: !s.active });
                    bump();
                  }}
                >
                  {s.active ? s.degree + 1 : "·"}
                </button>
                <button
                  type="button"
                  className="vst-step-mini"
                  title="Changer la note dans la gamme (degré 1 à 7)"
                  onClick={() => {
                    inst.setStep(i, { active: true, degree: (s.degree + 1) % 7 });
                    bump();
                  }}
                >
                  D{s.degree + 1}
                </button>
                <div className="vst-step-row">
                  <button
                    type="button"
                    className="vst-step-mini"
                    aria-pressed={s.accent}
                    title="Accent (vélocité + filtre)"
                    onClick={() => {
                      inst.setStep(i, { accent: !s.accent });
                      bump();
                    }}
                  >
                    !
                  </button>
                  <button
                    type="button"
                    className="vst-step-mini"
                    aria-pressed={s.slide}
                    title="Slide / Glide vers la note suivante"
                    onClick={() => {
                      inst.setStep(i, { slide: !s.slide });
                      bump();
                    }}
                  >
                    ~
                  </button>
                </div>
                <button
                  type="button"
                  className="vst-step-mini"
                  aria-pressed={s.oct > 0}
                  title="Octave +1"
                  onClick={() => {
                    inst.setStep(i, { oct: s.oct > 0 ? 0 : 1 });
                    bump();
                  }}
                >
                  +8
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 2-OCTAVE LIVE KEYBOARD: Classic, Large, or Grouped by Musical Zones */}
        <div className="vst-section">
          <div className="vst-section-title">
            <span>Clavier · Points = notes dans la gamme ({scale.label}){pcKbdOn ? " · Clavier PC ACTIF" : ""}</span>
            <div className="flex flex-wrap items-center gap-2">
              {WHEEL_VSTS.has(vst) && (
                <div className="hw-seg" role="group" aria-label="Amplitude Pitch Bend">
                  {([2, 7, 12] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={inst.pitchBendRange === st}
                      title={`Amplitude du Pitch Bend : ±${st} demi-tons`}
                      onClick={() => { inst.setPitchBendRange(st); bump(); }}
                    >
                      ±{st}st
                    </button>
                  ))}
                </div>
              )}
              <div className="hw-seg" role="group" aria-label="Taille et disposition du clavier VST">
                <button type="button" aria-pressed={kbdMode === "classic"} onClick={() => setKbdMode("classic")}>Classique</button>
                <button type="button" aria-pressed={kbdMode === "large"} onClick={() => setKbdMode("large")}>Large</button>
                <button type="button" aria-pressed={kbdMode === "groups"} onClick={() => setKbdMode("groups")}>Par groupes</button>
              </div>
            </div>
          </div>

          <div className="vst-kbd-stage">
            {WHEEL_VSTS.has(vst) && (
              <div className="vst-wheels" aria-label="Molettes Pitch Bend et Modulation">
                <WheelControl
                  label="PITCH"
                  value={inst.pitchBend}
                  bipolar
                  onChange={(v) => { inst.setPitchBend(v); bump(); }}
                  onRelease={() => { inst.setPitchBend(0); bump(); }}
                />
                <WheelControl
                  label="MOD"
                  value={inst.modWheel}
                  onChange={(v) => { inst.setModWheel(v); bump(); }}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">

          {kbdMode === "groups" ? (
            <div className="vst-kbd-groups">
              {([
                { label: "Groupe 1 · Grave (Oct 3)", from: 48, to: 59 },
                { label: "Groupe 2 · Médium (Oct 4)", from: 60, to: 71 },
              ] as const).map((grp) => {
                const gWhite: { midi: number; name: string }[] = [];
                const gBlack: { midi: number; leftPct: number }[] = [];
                let wIdx = 0;
                for (let m = grp.from; m <= grp.to; m++) {
                  if (!IS_BLACK[m % 12]) {
                    gWhite.push({ midi: m, name: `${NOTE_NAMES[m % 12]}${Math.floor(m / 12) - 1}` });
                    wIdx++;
                  } else {
                    gBlack.push({ midi: m, leftPct: (wIdx / 7) * 100 });
                  }
                }
                return (
                  <div key={grp.label} className="vst-kbd-group">
                    <div className="vst-kbd-group-head">
                      <span>{grp.label}</span>
                      <span>12 touches</span>
                    </div>
                    <div className="vst-kbd-mini">
                      {gWhite.map((k) => (
                        <div
                          key={k.midi}
                          role="button"
                          tabIndex={0}
                          className="vst-key-w"
                          data-on={activeKeys.has(k.midi) ? "true" : undefined}
                          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pressKey(k.midi); }}
                          onPointerUp={() => releaseKey(k.midi)}
                          onPointerCancel={() => releaseKey(k.midi)}
                        >
                          {inScalePitchClasses.has(k.midi % 12) && <span className="vst-key-dot" />}
                          <span>{k.name}</span>
                        </div>
                      ))}
                      {gBlack.map((k) => (
                        <div
                          key={k.midi}
                          role="button"
                          tabIndex={0}
                          className="vst-key-b"
                          style={{ left: `${k.leftPct}%` }}
                          data-on={activeKeys.has(k.midi) ? "true" : undefined}
                          onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pressKey(k.midi); }}
                          onPointerUp={(e) => { e.stopPropagation(); releaseKey(k.midi); }}
                          onPointerCancel={(e) => { e.stopPropagation(); releaseKey(k.midi); }}
                        >
                          {inScalePitchClasses.has(k.midi % 12) && <span className="vst-key-dot" />}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div className="vst-kbd-group">
                <div className="vst-kbd-group-head">
                  <span>Groupe 3 · Gamme ({scale.label})</span>
                  <span>0 fausse note</span>
                </div>
                <div className="vst-kbd-scale">
                  {scale.intervals.map((iv, idx) => {
                    const midi = scale.rootMidi + iv;
                    return (
                      <button
                        key={midi}
                        type="button"
                        className="vst-kbd-scale-key"
                        data-on={activeKeys.has(midi) ? "true" : undefined}
                        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pressKey(midi); }}
                        onPointerUp={() => releaseKey(midi)}
                        onPointerCancel={() => releaseKey(midi)}
                      >
                        <small>D{idx + 1}</small>
                        <span>{NOTE_NAMES[midi % 12]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="vst-kbd w-full" data-size={kbdMode}>
              {whiteKeys.map((k) => (
                <div
                  key={k.midi}
                  role="button"
                  tabIndex={0}
                  className="vst-key-w"
                  data-on={activeKeys.has(k.midi) ? "true" : undefined}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    pressKey(k.midi);
                  }}
                  onPointerUp={() => releaseKey(k.midi)}
                  onPointerCancel={() => releaseKey(k.midi)}
                >
                  {inScalePitchClasses.has(k.midi % 12) && <span className="vst-key-dot" />}
                  <span>{k.name}</span>
                </div>
              ))}
              {blackKeys.map((k) => (
                <div
                  key={k.midi}
                  role="button"
                  tabIndex={0}
                  className="vst-key-b"
                  style={{ left: `${k.leftPct}%` }}
                  data-on={activeKeys.has(k.midi) ? "true" : undefined}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    pressKey(k.midi);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    releaseKey(k.midi);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    releaseKey(k.midi);
                  }}
                >
                  {inScalePitchClasses.has(k.midi % 12) && <span className="vst-key-dot" />}
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SerumVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="serum" />;
}
export function JunoVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="juno" />;
}
export function MoogVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="moog" />;
}
export function AlchemyVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="alchemy" />;
}
export function Tb303VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="tb303" />;
}
export function Fm8VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="fm8" />;
}
export function OrganVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="organ" />;
}
export function PluckVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="pluck" />;
}
export function ProphetVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="prophet" />;
}
export function ObxaVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="obxa" />;
}
export function Cs80VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="cs80" />;
}
export function SolinaVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="solina" />;
}
export function Arp2600VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="arp2600" />;
}
export function Stage73VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="stage73" />;
}
export function Ms20VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="ms20" />;
}
export function BuchlaVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="buchla" />;
}
export function Jupiter8VstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="jupiter8" />;
}
export function SynclavierVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="synclavier" />;
}
export function EmulatorVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="emulator" />;
}
export function MellotronVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="mellotron" />;
}
export function PigmentsVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="pigments" />;
}
export function WavestationVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="wavestation" />;
}
export function PpgWaveVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="ppgwave" />;
}
export function BasildonVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="basildon" />;
}
export function HansaVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="hansa" />;
}
export function ViolatorVstPanel({ engine }: { engine: DJEngine }) {
  return <VstSynthPanel engine={engine} vst="violator" />;
}
