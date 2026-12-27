"use client";
// Logic Pro-style Smart Controls & Channel EQ panel for the selected track in AVA Music Studio.
import { useMemo, type CSSProperties } from "react";
import type { Track } from "./StudioTimeline";
import {
  DEFAULT_STRIP,
  eqResponseDb,
  STRIP_PRESETS,
  stripOf,
  type AutoPreset,
  type ChannelStrip,
} from "@/lib/studioStrip";

export interface SmartControlsProps {
  track: Track | null;
  bpm: number;
  head: number;
  cycle: { a: number; b: number } | null;
  busy: boolean;
  onStrip: (patch: Partial<ChannelStrip>) => void;
  onResetStrip: () => void;
  onSplit: () => void;
  onPitch: (semitones: number) => void;
  onFlex: (speed: number) => void;
  onNormalize: () => void;
  onReverse: () => void;
  onAutoPreset: (kind: AutoPreset) => void;
}

const LOG_MIN = Math.log10(20);
const LOG_MAX = Math.log10(20000);
const xOfFreq = (hz: number) => ((Math.log10(hz) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 240;
const yOfDb = (db: number) => 42 - (Math.max(-15, Math.min(15, db)) / 15) * 34;

export function EqCurveSvg({ strip, mini = false, onClick }: { strip: ChannelStrip; mini?: boolean; onClick?: () => void }) {
  const { linePath, fillPath } = useMemo(() => {
    const steps = mini ? 24 : 48;
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const freq = Math.pow(10, LOG_MIN + (i / steps) * (LOG_MAX - LOG_MIN));
      const x = (i / steps) * 240;
      const y = yOfDb(eqResponseDb(strip, freq));
      pts.push([x, y]);
    }
    const lp = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const fp = `${lp} L240,42 L0,42 Z`;
    return { linePath: lp, fillPath: fp };
  }, [strip, mini]);

  return (
    <svg
      viewBox="0 0 240 84"
      preserveAspectRatio="none"
      className={mini ? "lg-mini-eq" : "lg-eq-svg"}
      role={onClick ? "button" : "img"}
      aria-label="Courbe Channel EQ"
      onClick={onClick}
    >
      {!mini &&
        [100, 1000, 10000].map((hz) => {
          const x = xOfFreq(hz);
          return (
            <g key={hz}>
              <line x1={x} y1={4} x2={x} y2={80} stroke="oklch(1 0 0 / 0.08)" strokeWidth="1" />
              <text x={x + 3} y={78} fill="oklch(0.7 0 0 / 0.55)" fontSize="8" fontFamily="monospace">
                {hz >= 1000 ? `${hz / 1000}k` : hz}
              </text>
            </g>
          );
        })}
      <line x1="0" y1="42" x2="240" y2="42" stroke="oklch(1 0 0 / 0.2)" strokeDasharray="3 3" strokeWidth="1" />
      <path d={fillPath} fill="oklch(0.83 0.14 68 / 0.2)" />
      <path d={linePath} fill="none" stroke="oklch(0.86 0.15 68)" strokeWidth={mini ? 3 : 2.2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const fmtPan = (pan: number) => {
  const pct = Math.round(pan * 100);
  if (Math.abs(pct) < 3) return "C";
  return pct < 0 ? `L ${Math.abs(pct)}` : `R ${pct}`;
};

const AUTO_BTNS: readonly [AutoPreset, string][] = [
  ["flat", "Plat"],
  ["fadeIn", "Fade-In"],
  ["fadeOut", "Fade-Out"],
  ["buildup", "Montée"],
  ["duck", "Creux"],
  ["pump", "Sidechain"],
];

export function SmartControls({
  track,
  busy,
  onStrip,
  onResetStrip,
  onSplit,
  onPitch,
  onFlex,
  onNormalize,
  onReverse,
  onAutoPreset,
}: SmartControlsProps) {
  if (!track) {
    return (
      <div className="lg-smart">
        <p className="lg-note text-center py-6">
          Clique sur une piste dans la timeline pour ouvrir ses Smart Controls (Channel EQ, Compresseur, Space Designer Reverb, Tempo Delay, Flex Pitch/Time &amp; Automation).
        </p>
      </div>
    );
  }

  const strip = stripOf(track.strip);
  const compRatio = strip.comp > 0.01 ? `${(1.5 + strip.comp * 8.5).toFixed(1)}:1` : "Off";

  return (
    <div className="lg-smart" style={{ "--h": track.hue } as CSSProperties}>
      <div className="lg-smart-head">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-block h-3 w-3 shrink-0 rounded-full"
            style={{ background: `oklch(0.75 0.16 ${track.hue})` }}
            aria-hidden="true"
          />
          <strong className="truncate text-sm text-white">{track.name}</strong>
          <span className="text-[11px] text-neutral-400">Tranche temps réel (incluse dans le bounce/export)</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            className="prep-input lg-field lg-narrow"
            aria-label="Preset de tranche Logic Pro"
            value={strip.preset ?? ""}
            onChange={(e) => {
              const p = STRIP_PRESETS.find((x) => x.id === e.target.value);
              if (!p) return;
              onStrip({ ...DEFAULT_STRIP, ...p.patch, preset: p.id, auto: strip.auto });
            }}
          >
            <option value="">Preset de tranche…</option>
            {STRIP_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.hint}
              </option>
            ))}
          </select>
          <button type="button" className="hw-btn lg-key" onClick={onResetStrip}>
            Reset tranche
          </button>
        </div>
      </div>

      <div className="lg-smart-grid">
        {/* Card 1: Channel EQ */}
        <section className="lg-smart-card" aria-label="Channel EQ 4 bandes">
          <h4>Channel EQ · 4 Bandes</h4>
          <EqCurveSvg strip={strip} />
          <label className="lg-slider">
            <span>Coupe-bas (HPF) <strong>{strip.hpf <= 22 ? "Off" : `${Math.round(strip.hpf)} Hz`}</strong></span>
            <input
              type="range"
              min={20}
              max={400}
              step={5}
              value={strip.hpf}
              onDoubleClick={() => onStrip({ hpf: 20, preset: "" })}
              onChange={(e) => onStrip({ hpf: +e.target.value, preset: "" })}
            />
          </label>
          <div className="lg-pair">
            <label className="lg-slider">
              <span>Graves <strong>{strip.low > 0 ? `+${strip.low.toFixed(1)}` : strip.low.toFixed(1)} dB</strong></span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={strip.low}
                onDoubleClick={() => onStrip({ low: 0, preset: "" })}
                onChange={(e) => onStrip({ low: +e.target.value, preset: "" })}
              />
            </label>
            <label className="lg-slider">
              <span>Aigus <strong>{strip.high > 0 ? `+${strip.high.toFixed(1)}` : strip.high.toFixed(1)} dB</strong></span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={strip.high}
                onDoubleClick={() => onStrip({ high: 0, preset: "" })}
                onChange={(e) => onStrip({ high: +e.target.value, preset: "" })}
              />
            </label>
          </div>
          <div className="lg-pair">
            <label className="lg-slider">
              <span>Médiums <strong>{strip.mid > 0 ? `+${strip.mid.toFixed(1)}` : strip.mid.toFixed(1)} dB</strong></span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={strip.mid}
                onDoubleClick={() => onStrip({ mid: 0, preset: "" })}
                onChange={(e) => onStrip({ mid: +e.target.value, preset: "" })}
              />
            </label>
            <label className="lg-slider">
              <span>Fréq. Mid <strong>{strip.midFreq >= 1000 ? `${(strip.midFreq / 1000).toFixed(1)} kHz` : `${Math.round(strip.midFreq)} Hz`}</strong></span>
              <input
                type="range"
                min={250}
                max={4000}
                step={50}
                value={strip.midFreq}
                onDoubleClick={() => onStrip({ midFreq: 1000, preset: "" })}
                onChange={(e) => onStrip({ midFreq: +e.target.value, preset: "" })}
              />
            </label>
          </div>
        </section>

        {/* Card 2: Dynamics & Aux Bus Sends */}
        <section className="lg-smart-card" aria-label="Dynamique et Bus Aux">
          <h4>Dynamique &amp; Bus Aux</h4>
          <div className="flex items-end gap-2">
            <label className="lg-slider flex-1">
              <span>Panoramique <strong>{fmtPan(strip.pan)}</strong></span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.02}
                value={strip.pan}
                onDoubleClick={() => onStrip({ pan: 0 })}
                onChange={(e) => onStrip({ pan: +e.target.value })}
              />
            </label>
            <button
              type="button"
              className={`hw-btn px-2.5 text-xs font-bold ${strip.phase ? "hw-btn-on" : ""}`}
              aria-pressed={strip.phase}
              title="Inverser la polarité / phase de la piste"
              onClick={() => onStrip({ phase: !strip.phase })}
            >
              Phase Ø
            </button>
          </div>
          <label className="lg-slider">
            <span>Compresseur <strong>{Math.round(strip.comp * 100)} % ({compRatio})</strong></span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={strip.comp}
              onDoubleClick={() => onStrip({ comp: 0, preset: "" })}
              onChange={(e) => onStrip({ comp: +e.target.value, preset: "" })}
            />
          </label>
          <label className="lg-slider">
            <span>Bus 1 · Space Designer (Reverb) <strong>{Math.round(strip.reverb * 100)} %</strong></span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={strip.reverb}
              onDoubleClick={() => onStrip({ reverb: 0, preset: "" })}
              onChange={(e) => onStrip({ reverb: +e.target.value, preset: "" })}
            />
          </label>
          <label className="lg-slider">
            <span>Bus 2 · Stereo Delay (Tempo) <strong>{Math.round(strip.delay * 100)} %</strong></span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={strip.delay}
              onDoubleClick={() => onStrip({ delay: 0, preset: "" })}
              onChange={(e) => onStrip({ delay: +e.target.value, preset: "" })}
            />
          </label>
          <p className="lg-note">Double-clic sur un curseur pour revenir à zéro. Tous les effets s&apos;entendent en direct.</p>
        </section>

        {/* Card 3: Region Editing, Flex Pitch/Time & Automation */}
        <section className="lg-smart-card" aria-label="Région, Flex et Automation">
          <h4>Région, Flex &amp; Automation</h4>
          <div className="lg-row">
            <button type="button" className="hw-btn lg-key" disabled={busy} title="Coupe la piste à la tête de lecture (touche T)" onClick={onSplit}>
              Scinder (T)
            </button>
            <button type="button" className="hw-btn lg-key" disabled={busy} title="Normalise le pic de cette piste à -1 dBFS" onClick={onNormalize}>
              Normaliser -1 dB
            </button>
            <button type="button" className="hw-btn lg-key" disabled={busy} title="Inverse la lecture audio de cette piste" onClick={onReverse}>
              Inverser
            </button>
          </div>

          <div className="lg-pick">
            <b>Flex Pitch (transposer sans changer le tempo)</b>
            <div>
              {([-12, -5, -2, -1, 1, 2, 5, 12] as const).map((st) => (
                <button key={st} type="button" className="hw-btn" disabled={busy} onClick={() => onPitch(st)}>
                  {st > 0 ? `+${st}` : st} st
                </button>
              ))}
            </div>
          </div>

          <div className="lg-pick">
            <b>Flex Time (vitesse sans changer la note)</b>
            <div>
              {([[0.5, "½× Lent"], [0.75, "0.75×"], [1.25, "1.25×"], [2, "2× Rapide"]] as const).map(([sp, label]) => (
                <button key={sp} type="button" className="hw-btn" disabled={busy} onClick={() => onFlex(sp)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg-pick">
            <b>Automation volume ({track.strip?.auto?.length ? `${track.strip.auto.length} pts` : "plate"})</b>
            <div>
              {AUTO_BTNS.map(([k, label]) => (
                <button key={k} type="button" className="hw-btn" onClick={() => onAutoPreset(k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
