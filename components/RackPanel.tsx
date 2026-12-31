"use client";
import { Glyph } from "./Icons";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { askText, askYes } from "@/lib/ask";
import { Deck } from "@/lib/audio/Deck";
import { subscribeAutomation, getAutomationVersion } from "@/lib/audio/deckAutomation";
import { Rack, RACK_DEF, RACK_MODULES, RackModuleId, RackPreset, START_MIX, XY_TARGETS, XY_FILTER_TYPES } from "@/lib/audio/Rack";
import { RackGuideBlock, stemLabel } from "./RackGuideBlock";
import { applyModule, deleteModulePreset, getModulePreset, listModulePresets, saveModulePreset, snapshotModule } from "@/lib/modulePresets";
import { levelColor } from "./EqVisuals";
import { HwKnob as Knob } from "./hw/HwKnob";
import { XyPad } from "./XyPad";
import { rackViz } from "@/lib/rackViz";
import { RackSwitch } from "./RackSwitch";

const LS_KEY = "djsynth.rackpresets.v1";

// `mods`: the effects the preset plays; a preset replaces what was on, and waits for its modules to be open
const FACTORY: { name: string; mods: RackModuleId[]; apply: (r: Rack) => void }[] = [
  {
    name: "Shimmer Pad",
    mods: ["shimmer", "reverb"],
    apply: (r) => {
      r.setEnabled("shimmer", true);
      r.setParam("shimmer", "decay", 5);
      r.setParam("shimmer", "shimmer", 0.6);
      r.setMix("shimmer", 0.4);
      r.setEnabled("reverb", true);
      r.setParam("reverb", "decay", 3.5);
      r.setMix("reverb", 0.25);
    },
  },
  {
    name: "Robot",
    mods: ["crush"],
    apply: (r) => {
      r.setEnabled("crush", true);
      r.setParam("crush", "bits", 4);
      r.setParam("crush", "robot", 1);
      r.setParam("crush", "shift", 0);
      r.setParam("crush", "tone", 1200);
      r.setMix("crush", 1);
    },
  },
  {
    name: "Glitch",
    mods: ["glitch", "delay"],
    apply: (r) => {
      r.setEnabled("glitch", true);
      r.setParam("glitch", "time", 0.12);
      r.setParam("glitch", "fb", 0.5);
      r.setMix("glitch", 0.6);
      r.setEnabled("delay", true);
      r.setMix("delay", 0.3);
    },
  },
  {
    name: "Voix Iso",
    mods: ["isolator"],
    apply: (r) => {
      r.setEnabled("isolator", true);
      r.setParam("isolator", "focus", 0.85);
      r.setMix("isolator", 1);
    },
  },
  {
    name: "Acid Wah",
    mods: ["autowah", "drive"],
    apply: (r) => {
      r.setEnabled("autowah", true);
      r.setParam("autowah", "base", 120);
      r.setParam("autowah", "sens", -18);
      r.setParam("autowah", "q", 5);
      r.setEnabled("drive", true);
      r.setParam("drive", "drive", 0.4);
      r.setMix("autowah", 0.8);
    },
  },
  {
    name: "Voyelles",
    mods: ["voyelle", "gate"],
    apply: (r) => {
      r.setEnabled("voyelle", true);
      r.setParam("voyelle", "morph", 0.3);
      r.setParam("voyelle", "reso", 10);
      r.setEnabled("gate", true);
      r.setParam("gate", "rate", 8);
      r.setMix("voyelle", 0.7);
    },
  },
];

function loadStore(): Record<string, RackPreset> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "{}");
  } catch {
    return {};
  }
}
function saveStore(s: Record<string, RackPreset>) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* quota / private mode — ignore */
  }
}

function Lcd({ text, color }: { text: string; color: string }) {
  return <span className="hw-lcd inline-block min-w-[130px] overflow-hidden whitespace-nowrap px-2 py-1 font-mono text-[11px] font-bold uppercase" style={{ color }}>{text}</span>;
}

function RackSpectrum({ rack, color }: { rack: Rack; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const data = new Uint8Array(rack.spectrumBins);
    const BARS = 56;
    let raf = 0;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cssW = entry.contentRect.width;
        const cssH = entry.contentRect.height;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      }
    });
    observer.observe(canvas);
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      rack.getSpectrum(data);
      ctx.clearRect(0, 0, w, h);
      const gap = 1;
      const bw = w / BARS;
      ctx.strokeStyle = `${color}66`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h - 0.5);
      ctx.lineTo(w, h - 0.5);
      ctx.stroke();
      for (let i = 0; i < BARS; i++) {
        if (i % 8 === 0) {
          ctx.strokeStyle = "#ffffff0d";
          ctx.beginPath();
          ctx.moveTo(i * bw, 0);
          ctx.lineTo(i * bw, h);
          ctx.stroke();
        }
        const frac = Math.pow(i / BARS, 1.6);
        const bin = Math.min(data.length - 1, Math.floor(frac * data.length * 0.75));
        const mag = data[bin] / 255;
        const bh = Math.max(1, mag * h);
        const barColor = levelColor(mag);
        const grad = ctx.createLinearGradient(0, h, 0, h - bh);
        grad.addColorStop(0, barColor + "22");
        grad.addColorStop(1, barColor);
        ctx.fillStyle = grad;
        ctx.fillRect(i * bw, h - bh, bw - gap, bh);
      }
    };
    const dpr0 = window.devicePixelRatio || 1;
    const rect0 = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect0.width * dpr0);
    canvas.height = Math.round(rect0.height * dpr0);
    ctx.setTransform(dpr0, 0, 0, dpr0, 0, 0);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [rack, color]);
  return <canvas ref={canvasRef} className="block w-full h-10 rounded bg-neutral-950 ring-1 ring-neutral-800" />;
}

// the effect drawn from its settings (lib/rackViz.ts), redrawn when a setting moves
function EffectView({ id, params, flags, color }: { id: RackModuleId; params: Record<string, number>; flags: Record<string, boolean>; color: string }) {
  const viz = rackViz(id, params, flags);
  if (!viz) return null;
  const W = 480, H = 84, y = (v: number) => H - 3 - v * (H - 6), rest = viz.mid ? H / 2 : H;
  const pts = viz.line ? Array.from({ length: 241 }, (_, i) => `${i * 2},${y(viz.line!(i / 240)).toFixed(1)}`).join(" ") : "";
  return (
    <figure className="m-0 flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={viz.title} className="block h-[84px] w-full rounded bg-neutral-950/70 ring-1 ring-neutral-800">
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={0} x2={W} y1={H * g} y2={H * g} stroke="#ffffff14" vectorEffect="non-scaling-stroke" />)}
        {viz.line && <polygon points={`0,${rest} ${pts} ${W},${rest}`} fill={color} opacity={0.18} />}
        {viz.line && <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {viz.bars?.map((b, i) => <rect key={i} x={b.x * W} width={Math.max(1, b.w * W)} y={y(b.y)} height={H - y(b.y)} fill={color} opacity={b.alt ? 0.4 : 0.9} />)}
      </svg>
      <figcaption className="flex justify-between text-[10px] text-neutral-400"><span>{viz.from}</span><span className="text-neutral-200">{viz.title}</span><span>{viz.to}</span></figcaption>
    </figure>
  );
}

const METERED: Partial<Record<RackModuleId, string[]>> = { comp: ["Réduction"], loudness: ["Réduction"], transient: ["Relief"], multiband: ["Grave", "Médium", "Aigu"] };
// what the dynamics module is doing to the sound right now, in dB (painted straight in the DOM: no React render per frame)
function DynMeter({ rack, id, color }: { rack: Rack; id: RackModuleId; color: string }) {
  const box = useRef<HTMLDivElement>(null);
  const names = METERED[id];
  useEffect(() => {
    if (!names) return;
    const timer = setInterval(() => {
      const el = box.current;
      if (!el || document.hidden) return;
      const m = rack.getMeter(id);
      el.querySelectorAll<HTMLElement>("[data-band]").forEach((row, i) => {
        const g = m?.gr[i] ?? 0, w = Math.min(100, (Math.abs(g) / 18) * 100);
        (row.querySelector("[data-fill]") as HTMLElement).style.width = `${w}%`;
        (row.querySelector("[data-db]") as HTMLElement).textContent = `${g > 0.5 ? "+" : ""}${Math.round(g) || 0} dB`;
      });
      const l = el.querySelector("[data-lufs]");
      if (l) l.textContent = m?.lufs !== undefined && m.lufs > -60 ? `Volume perçu ${m.lufs.toFixed(1)} LUFS · monté de ${(m.up ?? 0).toFixed(1)} dB` : "En attente de son";
    }, 60);
    return () => clearInterval(timer);
  }, [rack, id, names]);
  if (!names) return null;
  return (
    <div ref={box} className="flex flex-col gap-1">
      {names.map((n) => (
        <div key={n} data-band className="flex items-center gap-2 text-[10px]">
          <span className="hw-cap w-20 shrink-0">{n}</span>
          <span className="h-2 flex-1 overflow-hidden rounded bg-neutral-950 ring-1 ring-neutral-800"><span data-fill className="block h-full" style={{ width: 0, background: color }} /></span>
          <span data-db className="w-12 shrink-0 text-right font-mono text-neutral-200">0 dB</span>
        </div>
      ))}
      {id === "loudness" && <span data-lufs className="font-mono text-[11px] text-neutral-200">En attente de son</span>}
    </div>
  );
}

function SlotVU({ rack, on, color }: { rack: Rack; on: boolean; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    const SEGS = 10;
    const paint = (level: number) => {
      const lit = Math.round(Math.min(1, level * 2.5) * SEGS);
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < SEGS; i++) {
        const isLit = i < lit;
        const segColor = i >= 9 ? "#ff3b30" : i >= 7 ? "#ffd23d" : color;
        ctx2d.fillStyle = isLit ? segColor : "#1c1c1c";
        ctx2d.shadowBlur = isLit ? 3 : 0;
        ctx2d.shadowColor = isLit ? segColor : "transparent";
        ctx2d.fillRect(i * 5, 0, 4, 8);
      }
    };
    if (!on) {
      paint(0);
      return;
    }
    let raf = 0;
    let last = 0;
    const step = (ts: number) => {
      if (ts - last >= 50) {
        last = ts;
        paint(rack.getLevel());
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [rack, on, color]);
  return <canvas ref={canvasRef} width={50} height={8} className="shrink-0 rounded-sm" />;
}

function RackModuleDetail({
  rack,
  deck,
  id,
  color,
  armed,
  flashLcd,
  onChanged,
  pos,
  count,
  onMove,
}: {
  rack: Rack;
  deck: Deck;
  id: RackModuleId;
  color: string;
  armed: number | null;
  flashLcd: (txt: string) => void;
  onChanged: () => void;
  pos: number;
  count: number;
  onMove: (id: RackModuleId, dir: -1 | 1) => void;
}) {
  const def = RACK_MODULES.find((m) => m.id === id)!;
  const on = rack.isOn(id);
  const isXyMatrix = id === "xymatrix";
  const xTarget = isXyMatrix ? Math.round(rack.getParam(id, "xTarget")) : 0;
  const yTarget = isXyMatrix ? Math.round(rack.getParam(id, "yTarget")) : 0;
  const FILTER_ABBR = ["LP", "HP", "BP", "Cb"];

  return (
    <div className="hw-recess flex flex-col gap-2 p-3" style={{ borderLeft: `3px solid ${color}` }}>
      <div className="flex flex-wrap items-center gap-2" title={def.title}>
        <RackSwitch on={on} color={color} onClick={() => { rack.setEnabled(id, !on); onChanged(); }} />
        <span className="text-[13px] font-bold">{def.label}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <select
            aria-label="Préréglages du module"
            className="hw-btn mr-1 max-w-[110px] px-1.5"
            value=""
            title="Préréglages de ce module (utilisables par les liaisons rythmiques)"
            onChange={(e) => {
              const p = getModulePreset(id, e.target.value);
              if (!p) return;
              applyModule(rack, id, p, 80);
              flashLcd(`${def.label} · ${e.target.value}`);
              onChanged();
            }}
          >
            <option value="">Préréglages…</option>
            {listModulePresets(id).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button
            className="hw-btn px-2"
            title="Enregistre tout le réglage de ce module sous un nom"
            onClick={async () => {
              const name = await askText(`Nom du préréglage de ${def.label}`);
              if (!name) return;
              saveModulePreset(id, name, snapshotModule(rack, id));
              flashLcd(`${def.label} · ${name} ENREGISTRÉ`);
              onChanged();
            }}
          >
            Garder
          </button>
          <select
            aria-label="Supprimer un préréglage"
            className="hw-btn mr-2 max-w-[70px] px-1.5"
            value=""
            title="Supprime un préréglage de ce module"
            onChange={async (e) => {
              const name = e.target.value;
              if (!name || !(await askYes(`Supprimer « ${name} » ?`))) return;
              deleteModulePreset(id, name);
              onChanged();
            }}
          >
            <option value="">Suppr…</option>
            {listModulePresets(id).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button
            className="hw-btn mr-2 px-2"
            title="Remet les paramètres de ce module à leurs valeurs par défaut"
            onClick={() => {
              def.params.forEach((p) => rack.setParam(id, p.key, p.def));
              def.flags?.forEach((f) => rack.setFlag(id, f.key, false));
              rack.setMix(id, START_MIX[id] ?? 0.5);
              flashLcd(`${def.label} RÉINITIALISÉ`);
              onChanged();
            }}
          >
            Remettre à zéro
          </button>
          <button
            className="hw-flat"
            onClick={() => onMove(id, -1)}
            disabled={pos <= 1}
            title="Déplacer à gauche"
          >
            <Glyph k="left" />
          </button>
          <span className="text-[10px] text-neutral-600">{pos + 1}</span>
          <button
            className="hw-flat"
            onClick={() => onMove(id, 1)}
            disabled={pos === count - 1}
            title="Déplacer à droite"
          >
            <Glyph k="right" />
          </button>
        </div>
      </div>

      {isXyMatrix && <p className="text-[11px] text-neutral-200">{def.title}</p>}
      <RackGuideBlock rack={rack} deck={deck} id={id} color={color} flashLcd={flashLcd} onChanged={onChanged} />

      {!isXyMatrix && (
        <EffectView
          id={id}
          params={Object.fromEntries(def.params.map((p) => [p.key, rack.getParam(id, p.key)]))}
          flags={Object.fromEntries((def.flags ?? []).map((f) => [f.key, rack.getFlag(id, f.key)]))}
          color={color}
        />
      )}
      {on && <DynMeter rack={rack} id={id} color={color} />}

      {!isXyMatrix && def.params.filter((p) => p.choices).map((p) => (
        <div key={p.key} role="group" aria-label={p.label} className="flex flex-wrap items-center gap-1">
          <span className="hw-cap w-20 shrink-0">{p.label}</span>
          {p.choices!.map((c, i) => {
            const sel = Math.round(rack.getParam(id, p.key)) === i;
            return (
              <button
                key={c}
                aria-pressed={sel}
                className={`hw-btn px-2 ${sel ? "hw-btn-on" : ""}`}
                style={{ ["--led" as string]: color }}
                onClick={() => { rack.setParam(id, p.key, i); flashLcd(`${def.label} ${c.toUpperCase()}`); onChanged(); }}
              >
                {c}
              </button>
            );
          })}
        </div>
      ))}

      <div className="flex flex-wrap items-end gap-3 min-w-0">
        <Knob
          label="Dosage"
          value={rack.getMix(id)}
          min={0}
          max={1}
          defaultValue={START_MIX[id] ?? 0.5}
          size={52}
          color={color}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => {
            rack.setMix(id, v);
            flashLcd(`${def.label} DOSAGE ${Math.round(v * 100)}%`);
            onChanged();
          }}
        />

        {def.params.filter((p) => p.key !== "div" && !p.choices && (!isXyMatrix || !["x", "y", "xTarget", "yTarget", "xFilterType", "yFilterType"].includes(p.key))).map((p) => {
          const isTarget = armed !== null && rack.isMacroTarget(armed, { id, key: p.key });
          return (
            <div
              key={p.key}
              onClickCapture={(e) => {
                if (armed === null) return;
                e.stopPropagation();
                rack.toggleMacroTarget(armed, { id, key: p.key });
                onChanged();
              }}
              style={{
                borderRadius: 6,
                padding: 1,
                cursor: armed !== null ? "pointer" : undefined,
                outline: isTarget ? `2px solid ${color}` : armed !== null ? "1px dashed #555" : "none" }}
            >
              <Knob
                label={p.label}
                value={rack.getParam(id, p.key)}
                min={p.min}
                max={p.max}
                defaultValue={p.def}
                size={48}
                color={color}
                format={p.fmt}
                onChange={(v) => {
                  if (RACK_DEF.get(id)?.sync?.key === p.key) rack.setParam(id, "div", 0); // turned by hand: free time
                  rack.setParam(id, p.key, v);
                  flashLcd(`${def.label} ${p.label.toUpperCase()} ${p.fmt ? p.fmt(v) : v.toFixed(2)}`);
                  onChanged();
                }}
              />
            </div>
          );
        })}
      </div>

      {(def.flags ?? []).length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(def.flags ?? []).map((f) => (
            <button
              key={f.key}
              aria-pressed={rack.getFlag(id, f.key)}
              onClick={() => {
                rack.setFlag(id, f.key, !rack.getFlag(id, f.key));
                onChanged();
              }}
              className="hw-btn px-2"
              style={{
                ["--led" as string]: color,
                color: rack.getFlag(id, f.key) ? "var(--sk-on)" : color,
                background: rack.getFlag(id, f.key) ? color : "transparent" }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {isXyMatrix && (() => {
        const xFilterType = Math.round(rack.getParam(id, "xFilterType"));
        const yFilterType = Math.round(rack.getParam(id, "yFilterType"));
        return (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex flex-col gap-1">
                <span className="hw-cap ">Effet Y</span>
                {XY_TARGETS.map((t, i) => (
                  <button
                    key={t}
                    onClick={() => {
                      rack.setParam(id, "yTarget", i);
                      flashLcd(`XY MATRIX — Y = ${t}`);
                      onChanged();
                    }}
                    className={`hw-btn px-2 ${yTarget === i ? "hw-btn-on" : ""}`}
                    style={{ ["--led" as string]: color }}
                  >
                    {t}
                  </button>
                ))}
                <span className="hw-cap mt-1">
                  Type Y
                </span>
                <div className="flex gap-0.5">
                  {XY_FILTER_TYPES.map((t, i) => (
                    <button
                      key={t}
                      title={t}
                      disabled={yTarget !== 0}
                      onClick={() => {
                        rack.setParam(id, "yFilterType", i);
                        flashLcd(`XY MATRIX — Filtre Y = ${t}`);
                        onChanged();
                      }}
                      className={`hw-btn px-1.5 ${yFilterType === i ? "hw-btn-on" : ""}`}
                      style={{ ["--led" as string]: color }}
                    >
                      {FILTER_ABBR[i]}
                    </button>
                  ))}
                </div>
              </div>
              <XyPad
                size={240}
                color={color}
                x={rack.getParam(id, "x")}
                y={rack.getParam(id, "y")}
                xLabel={XY_TARGETS[xTarget]}
                yLabel={XY_TARGETS[yTarget]}
                onChange={(nx, ny) => {
                  rack.setParam(id, "x", nx);
                  rack.setParam(id, "y", ny);
                  flashLcd(`XY MATRIX ${Math.round(nx * 100)}/${Math.round(ny * 100)}`);
                  onChanged();
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pr-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="hw-cap mr-1 ">Effet X</span>
                {XY_TARGETS.map((t, i) => (
                  <button
                    key={t}
                    onClick={() => {
                      rack.setParam(id, "xTarget", i);
                      flashLcd(`XY MATRIX — X = ${t}`);
                      onChanged();
                    }}
                    className={`hw-btn px-2 ${xTarget === i ? "hw-btn-on" : ""}`}
                    style={{ ["--led" as string]: color }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="hw-cap">
                  Type X
                </span>
                {XY_FILTER_TYPES.map((t, i) => (
                  <button
                    key={t}
                    title={t}
                    disabled={xTarget !== 0}
                    onClick={() => {
                      rack.setParam(id, "xFilterType", i);
                      flashLcd(`XY MATRIX — Filtre X = ${t}`);
                      onChanged();
                    }}
                    className={`hw-btn px-1.5 ${xFilterType === i ? "hw-btn-on" : ""}`}
                    style={{ ["--led" as string]: color }}
                  >
                    {FILTER_ABBR[i]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export function RackPanel({
  deck,
  color,
  activeModules,
}: {
  deck: Deck;
  color: string;
  activeModules?: Record<string, boolean>;
}) {
  const rack = deck.rack;
  const [, setV] = useState(0);
  useSyncExternalStore(subscribeAutomation, getAutomationVersion, getAutomationVersion); // redraw when a REC replay changes the deck
  const force = () => setV((n) => n + 1);
  const [store, setStore] = useState<Record<string, RackPreset>>({});
  const [armed, setArmed] = useState<number | null>(null);
  const [selected, setSelected] = useState<RackModuleId | null>(null);
  const [presetName, setPresetName] = useState("Init");
  const [lcd, setLcd] = useState<string | null>(null);
  const lcdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const t0 = setTimeout(() => setStore(loadStore()), 0);
    return () => clearTimeout(t0);
  }, []);

  useEffect(() => () => {
    if (lcdTimer.current) clearTimeout(lcdTimer.current);
  }, []);

  const flashLcd = (txt: string) => {
    setLcd(txt);
    if (lcdTimer.current) clearTimeout(lcdTimer.current);
    lcdTimer.current = setTimeout(() => setLcd(null), 1400);
  };

  const activeCount = rack.order.filter((id) => rack.isOn(id)).length;
  const lcdText = armed !== null ? `ASSIGN M${armed + 1}…` : lcd ?? `${presetName.toUpperCase()} · ${activeCount} ON`;

  const savePreset = async () => {
    const name = await askText("Nom du préréglage de rack");
    if (!name) return;
    const next = { ...store, [name]: rack.export() };
    setStore(next);
    saveStore(next);
    setPresetName(name);
  };

  const deletePreset = (name: string) => {
    const next = { ...store };
    delete next[name];
    setStore(next);
    saveStore(next);
  };

  const allOff = () => {
    for (const id of rack.order) {
      if (id !== "eq") rack.setEnabled(id, false);
    }
    flashLcd("TOUS LES EFFETS OFF");
    force();
  };

  const visible = rack.order.filter((id) => {
    if (id === "eq") return false;
    if (activeModules && id in activeModules) return activeModules[id];
    return true;
  });

  const current = selected ?? visible[0];

  return (
    <div className="flex flex-col gap-2 min-w-0 [contain:inline-size]">
      <div className="hw-recess flex flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hw-cap">Rack DSP</span>
          <Lcd text={lcdText} color={color} />
          <button
            onClick={allOff}
            className="hw-btn px-2"
            style={{ ["--led" as string]: "var(--sk-bad)" }}
            title="Coupe tous les effets d'un coup (l'EQ reste actif — toujours inline comme du vrai matériel)"
          >
            Tout off
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {FACTORY.map((f) => {
              const closed = f.mods.filter((id) => !visible.includes(id));
              return (
              <button
                key={f.name}
                disabled={closed.length > 0}
                onClick={() => {
                  for (const id of rack.order) if (id !== "eq" && !f.mods.includes(id)) rack.setEnabled(id, false);
                  f.apply(rack);
                  setPresetName(f.name);
                  force();
                }}
                className="hw-btn px-2"
                style={{ ["--led" as string]: color }}
                title={closed.length ? `Ouvre d'abord dans Modules : ${closed.map((id) => RACK_MODULES.find((m) => m.id === id)?.label).join(", ")}` : `Préréglage d'usine : ${f.name}`}
              >
                {f.name}
              </button>
              );
            })}
            {Object.keys(store).map((n) => (
              <span key={n} className="flex items-center">
                <button
                  onClick={() => {
                    rack.import(store[n]);
                    setPresetName(n);
                    force();
                  }}
                  className="hw-btn px-2"
                  title={`Charger le preset « ${n} »`}
                >
                  {n}
                </button>
                <button data-danger
                  onClick={() => deletePreset(n)}
                  className="hw-flat"
                  title="Supprimer ce preset"
                >
                  ×
                </button>
              </span>
            ))}
            <button
              onClick={savePreset}
              className="hw-btn px-2"
              style={{ ["--led" as string]: color }}
              title="Sauvegarder l'état du rack comme preset"
            >
              Sauver
            </button>
            <button
              onClick={() => {
                rack.import({ order: [...rack.order], modules: {}, macros: [] });
                rack.clearTargets();
                setPresetName("Init");
                force();
              }}
              className="hw-btn px-2"
              style={{ ["--led" as string]: color }}
              title="Réinitialiser tous les modules à leurs valeurs par défaut"
            >
              RAZ
            </button>
          </div>
        </div>

        <RackSpectrum rack={rack} color={color} />

        <div className="hw-recess flex flex-wrap items-end gap-3 p-2 min-w-0" title="Une macro pilote plusieurs paramètres d'un coup : clique Lier, puis clique les paramètres à lier">
          <span className="hw-cap">Macros</span>
          <span className="text-[10px] text-neutral-500">un bouton, plusieurs paramètres</span>
          {rack.macros.map((m, i) => (
            <div key={i} className="flex flex-col items-center">
              <Knob
                label={`M${i + 1}`}
                value={m.value}
                min={0}
                max={1}
                defaultValue={0}
                size={44}
                color={color}
                onChange={(v) => {
                  rack.setMacro(i, v);
                  flashLcd(`MACRO M${i + 1} ${Math.round(v * 100)}%`);
                  force();
                }}
              />
              <button
                onClick={() => setArmed(armed === i ? null : i)}
                aria-pressed={armed === i} className="hw-btn px-2" style={{ ["--led" as string]: color }}
                title="Mode assignation : clique ensuite un paramètre pour le lier/délier à cette macro"
              >
                {m.targets.length ? `${m.targets.length} lié${m.targets.length > 1 ? "s" : ""}` : "Lier"}
              </button>
            </div>
          ))}
          {armed !== null && (
            <span className="text-[10px] text-warn">
              Assignation M{armed + 1} : clique un paramètre ci-dessous
            </span>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
          {visible.map((id, pos) => {
            const def = RACK_MODULES.find((m) => m.id === id)!;
            const on = rack.isOn(id);
            const isSelected = id === current;
            return (
              <div
                key={id}
                className={`hw-pad ${on ? "hw-pad-loaded" : ""}`}
                style={{
                  ["--rgb" as string]: color,
                  height: 72,
                  display: "flex",
                  flexDirection: "column",
                  padding: 4,
                  gap: 2,
                  border: isSelected ? `2px solid ${color}` : "none" }}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`Régler ${def.label}`}
                  title={def.title}
                  onClick={() => setSelected(id)}
                  className="flex min-h-0 w-full flex-1 flex-col items-center justify-between text-ink"
                >
                  <span className="max-w-full truncate text-[11px] font-bold">{pos + 1} {def.label.split(" · ")[0]}</span>
                  {rack.getTarget(id) >= 0 && deck.stemNames[rack.getTarget(id)] && (
                    <span className="text-[10px] leading-none">{stemLabel(deck.stemNames[rack.getTarget(id)])}</span>
                  )}
                  <SlotVU rack={rack} on={on} color={color} />
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`Allumer ${def.label}`}
                  onClick={() => {
                    rack.setEnabled(id, !on);
                    setSelected(id);
                    force();
                  }}
                  title={on ? "Activé : clic pour désactiver" : "Désactivé : clic pour activer"}
                  className={`hw-btn w-full shrink-0 ${on ? "hw-btn-on" : ""}`}
                 
                >
                  {on ? "On" : "Off"}
                </button>
              </div>
            );
          })}
        </div>

        {current && (
          <RackModuleDetail
            rack={rack}
            deck={deck}
            id={current}
            color={color}
            armed={armed}
            flashLcd={flashLcd}
            onChanged={force}
            pos={rack.order.indexOf(current)}
            count={visible.length}
            onMove={(id, dir) => {
              rack.move(id, dir);
              force();
            }}
          />
        )}

        <span className="text-[10px] leading-tight text-neutral-600">
          Clique un module pour le régler. On/Off = activer ou couper. <Glyph k="left" /> <Glyph k="right" /> = changer l&apos;ordre de la chaîne. Dosage = part de l&apos;effet dans le son. Réglages sauvés par morceau.
        </span>
      </div>
    </div>
  );
}

