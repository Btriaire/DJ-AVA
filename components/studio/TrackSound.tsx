"use client";

import { useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { Knob } from "../Knob";
import { FxSlots } from "./FxSlots";
import {
  DEFAULT_STRIP,
  eqResponseDb,
  STRIP_PRESETS,
  stripOf,
  type AutoPreset,
  type ChannelStrip,
} from "@/lib/studioStrip";
import type { Insert } from "@/lib/fxPlugs";
import type { Track } from "./track";

type Props = {
  track: Track | null;
  look: { thumb?: string; instrument?: string };
  busy: boolean;
  plug: string | null;
  onStrip: (p: Partial<ChannelStrip>) => void;
  onReset: () => void;
  onInserts: (l: Insert[]) => void;
  onPlug: (uid: string) => void;
  onInstrument: () => void;
  onSplit: () => void;
  onPitch: (st: number) => void;
  onFlex: (v: number) => void;
  onNormalize: () => void;
  onReverse: () => void;
  onAuto: (k: AutoPreset) => void;
};

type DragKey = "hpf" | "low" | "mid" | "high";

const W = 600;
const H = 230;
const X0 = 34;
const X1 = 586;
const Y0 = 12;
const Y1 = 208;

const F_MIN = 20;
const F_MAX = 20000;
const DB_MIN = -15;
const DB_MAX = 15;

const FREQ_LINES = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const DB_LINES = [-15, -10, -5, 0, 5, 10, 15];

const AUTO_ITEMS: ReadonlyArray<{ k: AutoPreset; label: string; path: string }> = [
  { k: "flat", label: "Plat", path: "M1 8 H27" },
  { k: "fadeIn", label: "Monte", path: "M1 13 L27 3" },
  { k: "fadeOut", label: "Descend", path: "M1 3 L27 13" },
  { k: "buildup", label: "Montée", path: "M1 12 C10 12 16 10 27 2" },
  { k: "duck", label: "Creux", path: "M1 4 C8 4 10 12 14 12 C18 12 20 4 27 4" },
  {
    k: "pump",
    label: "Pompe",
    path: "M1 3 C5 12 8 12 11 4 C14 12 17 12 20 4 C23 12 25 12 27 5",
  },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

const hzToX = (hz: number) =>
  X0 +
  (Math.log(clamp(hz, F_MIN, F_MAX) / F_MIN) / Math.log(F_MAX / F_MIN)) * (X1 - X0);

const xToHz = (x: number) =>
  F_MIN * Math.pow(F_MAX / F_MIN, clamp((x - X0) / (X1 - X0), 0, 1));

const dbToY = (db: number) =>
  Y0 +
  (1 - (clamp(db, DB_MIN, DB_MAX) - DB_MIN) / (DB_MAX - DB_MIN)) * (Y1 - Y0);

const yToDb = (y: number) =>
  DB_MIN +
  (1 - clamp((y - Y0) / (Y1 - Y0), 0, 1)) * (DB_MAX - DB_MIN);

function fmtDb(v: number): string {
  const r = round1(v);
  if (Math.abs(r) < 0.05) return "0 dB";
  const abs = Math.abs(r).toFixed(1).replace(".", ",");
  return `${r > 0 ? "+" : "-"}${abs} dB`;
}

function fmtHz(hz: number): string {
  const v = Math.max(1, Math.round(hz));
  if (v >= 1000) {
    const s = (Math.round((v / 1000) * 10) / 10)
      .toFixed(1)
      .replace(/\.0$/, "")
      .replace(".", ",");
    return `${s} kHz`;
  }
  return `${v} Hz`;
}

const fmtPct = (v: number) => `${Math.round(clamp(v, 0, 1) * 100)} %`;

const fmtPan = (v: number) => {
  const p = Math.round(clamp(v, -1, 1) * 100);
  if (p === 0) return "Centre";
  return `${p < 0 ? "G" : "D"} ${Math.abs(p)}`;
};

function Ico({ d }: { d: string }) {
  return (
    <svg className="ts-ico" viewBox="0 0 16 16" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function TrackSound({
  track,
  look,
  busy,
  plug,
  onStrip,
  onReset,
  onInserts,
  onPlug,
  onInstrument,
  onSplit,
  onPitch,
  onFlex,
  onNormalize,
  onReverse,
  onAuto,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragKey | null>(null);
  const [active, setActive] = useState<DragKey | null>(null);

  if (!track) {
    return <div className="ts ts-empty">Choisis une piste.</div>;
  }

  const strip: ChannelStrip = stripOf(track.strip);
  const firstPresets = STRIP_PRESETS.slice(0, 4);
  const morePresets = STRIP_PRESETS.slice(4);

  const curvePath = (() => {
    const n = 120;
    const parts: string[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const hz = F_MIN * Math.pow(F_MAX / F_MIN, t);
      const db = eqResponseDb(strip, hz);
      const x = X0 + t * (X1 - X0);
      const y = dbToY(db);
      parts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return parts.join(" ");
  })();

  const fillPath = `${curvePath} L${X1} ${Y1} L${X0} ${Y1} Z`;

  const hpfX = hzToX(strip.hpf);
  const hpfY = Y1 - 2;
  const lowX = hzToX(120);
  const lowY = dbToY(strip.low);
  const midX = hzToX(strip.midFreq);
  const midY = dbToY(strip.mid);
  const highX = hzToX(8000);
  const highY = dbToY(strip.high);

  const activePos =
    active === "hpf"
      ? { x: hpfX, y: hpfY }
      : active === "low"
        ? { x: lowX, y: lowY }
        : active === "mid"
          ? { x: midX, y: midY }
          : active === "high"
            ? { x: highX, y: highY }
            : null;

  const tip =
    active === "hpf"
      ? `Coupe-bas ${fmtHz(strip.hpf)}`
      : active === "low"
        ? `${fmtDb(strip.low)} à 120 Hz`
        : active === "mid"
          ? `${fmtDb(strip.mid)} à ${fmtHz(strip.midFreq)}`
          : active === "high"
            ? `${fmtDb(strip.high)} à 8 kHz`
            : "";

  const tipLeft = activePos ? Math.min(84, Math.max(16, (activePos.x / W) * 100)) : 0;
  const tipTop = activePos ? Math.min(90, Math.max(14, (activePos.y / H) * 100)) : 0;

  function applyPreset(p: (typeof STRIP_PRESETS)[number]) {
    if (busy) return;
    onStrip({
      ...DEFAULT_STRIP,
      ...p.patch,
      preset: p.id,
      auto: strip.auto,
      inserts: strip.inserts,
      pan: strip.pan,
    });
  }

  function resetBand(k: DragKey) {
    if (busy) return;
    if (k === "hpf") {
      onStrip({ hpf: DEFAULT_STRIP.hpf, preset: "" });
    } else if (k === "low") {
      onStrip({ low: DEFAULT_STRIP.low, preset: "" });
    } else if (k === "mid") {
      onStrip({
        mid: DEFAULT_STRIP.mid,
        midFreq: DEFAULT_STRIP.midFreq,
        preset: "",
      });
    } else {
      onStrip({ high: DEFAULT_STRIP.high, preset: "" });
    }
  }

  function resetEq() {
    if (busy) return;
    onStrip({
      hpf: DEFAULT_STRIP.hpf,
      low: DEFAULT_STRIP.low,
      mid: DEFAULT_STRIP.mid,
      midFreq: DEFAULT_STRIP.midFreq,
      high: DEFAULT_STRIP.high,
      preset: "",
    });
  }

  function applyAt(k: DragKey, x: number, y: number) {
    if (k === "hpf") {
      onStrip({ hpf: Math.round(clamp(xToHz(x), 20, 400)), preset: "" });
      return;
    }
    if (k === "low") {
      onStrip({ low: round1(clamp(yToDb(y), -12, 12)), preset: "" });
      return;
    }
    if (k === "mid") {
      onStrip({
        midFreq: Math.round(clamp(xToHz(x), 250, 4000)),
        mid: round1(clamp(yToDb(y), -12, 12)),
        preset: "",
      });
      return;
    }
    onStrip({ high: round1(clamp(yToDb(y), -12, 12)), preset: "" });
  }

  function svgPoint(e: ReactPointerEvent<SVGSVGElement>): { x: number; y: number } | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  function startDrag(k: DragKey, e: ReactPointerEvent<SVGCircleElement>) {
    if (busy) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = k;
    setActive(k);
    const svg = svgRef.current;
    if (svg) svg.setPointerCapture(e.pointerId);
  }

  function moveSvg(e: ReactPointerEvent<SVGSVGElement>) {
    const k = dragRef.current;
    if (!k || busy) return;
    const p = svgPoint(e);
    if (!p) return;
    applyAt(k, p.x, p.y);
  }

  function endDrag(e: ReactPointerEvent<SVGSVGElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setActive(null);
    const svg = svgRef.current;
    if (svg && svg.hasPointerCapture(e.pointerId)) {
      svg.releasePointerCapture(e.pointerId);
    }
  }

  function keyPoint(k: DragKey, e: ReactKeyboardEvent<SVGCircleElement>) {
    if (busy) return;
    const key = e.key;

    if (k === "hpf") {
      if (key !== "ArrowLeft" && key !== "ArrowRight") return;
      e.preventDefault();
      const step = e.shiftKey ? 20 : 5;
      const dir = key === "ArrowLeft" ? -1 : 1;
      onStrip({
        hpf: Math.round(clamp(strip.hpf + dir * step, 20, 400)),
        preset: "",
      });
      setActive(k);
      return;
    }

    if (k === "mid" && (key === "ArrowLeft" || key === "ArrowRight")) {
      e.preventDefault();
      const factor = e.shiftKey ? 1.25 : 1.1;
      const dir = key === "ArrowLeft" ? -1 : 1;
      onStrip({
        midFreq: Math.round(
          clamp(strip.midFreq * (dir < 0 ? 1 / factor : factor), 250, 4000),
        ),
        preset: "",
      });
      setActive(k);
      return;
    }

    if (key === "ArrowUp" || key === "ArrowDown") {
      e.preventDefault();
      const step = e.shiftKey ? 2 : 0.5;
      const dir = key === "ArrowUp" ? 1 : -1;
      const cur = k === "low" ? strip.low : k === "mid" ? strip.mid : strip.high;
      const db = round1(clamp(cur + dir * step, -12, 12));
      if (k === "low") onStrip({ low: db, preset: "" });
      else if (k === "mid") onStrip({ mid: db, preset: "" });
      else onStrip({ high: db, preset: "" });
      setActive(k);
    }
  }

  const hpfText = `Coupe-bas ${fmtHz(strip.hpf)}`;
  const lowText = `${fmtDb(strip.low)} à 120 Hz`;
  const midText = `${fmtDb(strip.mid)} à ${fmtHz(strip.midFreq)}`;
  const highText = `${fmtDb(strip.high)} à 8 kHz`;

  return (
    <section className={busy ? "ts is-busy" : "ts"} aria-label="Son de la piste">
      <div className="ts-grid">
        <div className="ts-id">
          <button
            type="button"
            className="ts-photo"
            onClick={onInstrument}
            disabled={busy}
            title="Changer l'instrument"
          >
            {look.thumb ? (
              <img className="ts-photo-img" src={look.thumb} alt="" />
            ) : (
              <span className="ts-photo-fallback" aria-hidden="true">
                <svg className="ts-photo-ico" viewBox="0 0 48 32">
                  <path d="M2 16h6l4-10 6 20 5-14 4 8 4-4h15" />
                </svg>
              </span>
            )}
            <span className="ts-photo-shade" />
            <span className="ts-photo-text">
              <span className="ts-name">{track.name}</span>
              {!!look.instrument && !track.name.startsWith(look.instrument) && <span className="ts-instr">{look.instrument}</span>}
            </span>
          </button>

          <div className="ts-fx">
            <FxSlots
              name={track.name}
              list={strip.inserts ?? []}
              instrument={look.instrument}
              open={plug}
              onOpen={onPlug}
              onInstrument={onInstrument}
              onList={onInserts}
            />
          </div>
        </div>

        <div className="ts-eq">
          <div className="ts-eq-head">
            <h3 className="ts-title">Égaliseur</h3>
            <div className="ts-presets">
              {firstPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={strip.preset === p.id ? "ts-preset is-on" : "ts-preset"}
                  title={p.hint}
                  onClick={() => applyPreset(p)}
                  disabled={busy}
                >
                  {p.label}
                </button>
              ))}
              <select
                className="ts-preset-select"
                aria-label="Autres réglages"
                value=""
                disabled={busy || morePresets.length === 0}
                onChange={(e) => {
                  const p = morePresets.find((x) => x.id === e.target.value);
                  if (p) applyPreset(p);
                }}
              >
                <option value="">Autres…</option>
                {morePresets.map((p) => (
                  <option key={p.id} value={p.id} title={p.hint}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="ts-eq-plot">
            <svg
              ref={svgRef}
              className="ts-eq-svg"
              viewBox={`0 0 ${W} ${H}`}
              aria-label="Courbe d'égalisation"
              onPointerMove={moveSvg}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onLostPointerCapture={() => {
                dragRef.current = null;
                setActive(null);
              }}
              onDoubleClick={() => resetEq()}
            >
              <rect
                className="ts-eq-bg"
                x={0}
                y={0}
                width={W}
                height={H}
                fill="transparent"
              />
              <rect
                className="ts-eq-well"
                x={X0}
                y={Y0}
                width={X1 - X0}
                height={Y1 - Y0}
                rx={6}
              />

              {FREQ_LINES.map((hz) => (
                <line
                  key={hz}
                  className={hz === 1000 ? "ts-grid-line is-key" : "ts-grid-line"}
                  x1={hzToX(hz)}
                  y1={Y0}
                  x2={hzToX(hz)}
                  y2={Y1}
                />
              ))}

              {DB_LINES.map((db) => (
                <line
                  key={db}
                  className={db === 0 ? "ts-grid-line is-zero" : "ts-grid-line"}
                  x1={X0}
                  y1={dbToY(db)}
                  x2={X1}
                  y2={dbToY(db)}
                />
              ))}

              <path className="ts-eq-fill" d={fillPath} />
              <path className="ts-eq-curve" d={curvePath} />

              <circle
                className={active === "hpf" ? "ts-pt is-on" : "ts-pt"}
                cx={hpfX}
                cy={hpfY}
                r={7}
                tabIndex={0}
                role="slider"
                aria-label="Coupe-bas"
                aria-valuemin={20}
                aria-valuemax={400}
                aria-valuenow={strip.hpf}
                aria-valuetext={hpfText}
                onPointerDown={(e) => startDrag("hpf", e)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  resetBand("hpf");
                }}
                onKeyDown={(e) => keyPoint("hpf", e)}
                onFocus={() => setActive("hpf")}
                onBlur={() => setActive(null)}
              />

              <circle
                className={active === "low" ? "ts-pt is-on" : "ts-pt"}
                cx={lowX}
                cy={lowY}
                r={7}
                tabIndex={0}
                role="slider"
                aria-label="Graves"
                aria-valuemin={-12}
                aria-valuemax={12}
                aria-valuenow={strip.low}
                aria-valuetext={lowText}
                onPointerDown={(e) => startDrag("low", e)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  resetBand("low");
                }}
                onKeyDown={(e) => keyPoint("low", e)}
                onFocus={() => setActive("low")}
                onBlur={() => setActive(null)}
              />

              <circle
                className={active === "mid" ? "ts-pt is-on" : "ts-pt"}
                cx={midX}
                cy={midY}
                r={7}
                tabIndex={0}
                role="slider"
                aria-label="Médiums"
                aria-valuemin={-12}
                aria-valuemax={12}
                aria-valuenow={strip.mid}
                aria-valuetext={midText}
                onPointerDown={(e) => startDrag("mid", e)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  resetBand("mid");
                }}
                onKeyDown={(e) => keyPoint("mid", e)}
                onFocus={() => setActive("mid")}
                onBlur={() => setActive(null)}
              />

              <circle
                className={active === "high" ? "ts-pt is-on" : "ts-pt"}
                cx={highX}
                cy={highY}
                r={7}
                tabIndex={0}
                role="slider"
                aria-label="Aigus"
                aria-valuemin={-12}
                aria-valuemax={12}
                aria-valuenow={strip.high}
                aria-valuetext={highText}
                onPointerDown={(e) => startDrag("high", e)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  resetBand("high");
                }}
                onKeyDown={(e) => keyPoint("high", e)}
                onFocus={() => setActive("high")}
                onBlur={() => setActive(null)}
              />
            </svg>

            {activePos && (
              <span
                className="ts-tip"
                style={{ left: `${tipLeft}%`, top: `${tipTop}%` }}
              >
                {tip}
              </span>
            )}
          </div>
        </div>

        <div className="ts-dyn">
          <div className="ts-knobs">
            <Knob
              label="Compresseur"
              value={strip.comp}
              min={0}
              max={1}
              size={58}
              defaultValue={DEFAULT_STRIP.comp}
              format={fmtPct}
              onChange={(v) => onStrip({ comp: v, preset: "" })}
            />
            <Knob
              label="Réverb"
              value={strip.reverb}
              min={0}
              max={1}
              size={58}
              defaultValue={DEFAULT_STRIP.reverb}
              format={fmtPct}
              onChange={(v) => onStrip({ reverb: v, preset: "" })}
            />
            <Knob
              label="Écho"
              value={strip.delay}
              min={0}
              max={1}
              size={58}
              defaultValue={DEFAULT_STRIP.delay}
              format={fmtPct}
              onChange={(v) => onStrip({ delay: v, preset: "" })}
            />
            <Knob
              label="Panoramique"
              value={strip.pan}
              min={-1}
              max={1}
              size={58}
              defaultValue={DEFAULT_STRIP.pan}
              format={fmtPan}
              onChange={(v) => onStrip({ pan: v, preset: "" })}
            />
          </div>

          <div className="ts-dyn-actions">
            <button
              type="button"
              className={strip.phase ? "ts-btn ts-btn-phase is-on" : "ts-btn ts-btn-phase"}
              aria-pressed={strip.phase}
              onClick={() => onStrip({ phase: !strip.phase, preset: "" })}
              disabled={busy}
            >
              Phase Ø
            </button>
            <button type="button" className="ts-btn" onClick={onReset} disabled={busy}>
              Remettre à zéro
            </button>
          </div>
        </div>

        <div className="ts-edit">
          <div className="ts-edit-main">
            <button
              type="button"
              className="ts-tool"
              onClick={onSplit}
              disabled={busy}
              title="Scinder la piste"
            >
              <Ico d="M8 2v12M5 5 2 8l3 3M11 5l3 3-3 3" />
              <span>Scinder</span>
            </button>
            <button
              type="button"
              className="ts-tool"
              onClick={onNormalize}
              disabled={busy}
              title="Mettre au même niveau"
            >
              <Ico d="M2 5h12M2 11h12M8 3v10" />
              <span>Même niveau</span>
            </button>
            <button
              type="button"
              className="ts-tool"
              onClick={onReverse}
              disabled={busy}
              title="Lire à l'envers"
            >
              <Ico d="M3 5h10l-2-2M13 11H3l2 2" />
              <span>À l&apos;envers</span>
            </button>
          </div>

          <div className="ts-row">
            <span className="ts-row-label">Hauteur</span>
            <div className="ts-seg">
              {[-12, -1, 1, 12].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onPitch(st)}
                  disabled={busy}
                  title={`Hauteur ${st > 0 ? "+" : ""}${st} demi-tons`}
                >
                  {st > 0 ? `+${st}` : String(st)}
                </button>
              ))}
            </div>
          </div>

          <div className="ts-row">
            <span className="ts-row-label">Vitesse</span>
            <div className="ts-seg">
              <button
                type="button"
                onClick={() => onFlex(0.5)}
                disabled={busy}
                title="Vitesse ½"
              >
                ½
              </button>
              <button
                type="button"
                onClick={() => onFlex(0.75)}
                disabled={busy}
                title="Vitesse ¾"
              >
                ¾
              </button>
              <button
                type="button"
                onClick={() => onFlex(1.25)}
                disabled={busy}
                title="Vitesse 1¼"
              >
                1¼
              </button>
              <button
                type="button"
                onClick={() => onFlex(2)}
                disabled={busy}
                title="Vitesse 2"
              >
                2
              </button>
            </div>
          </div>

          <div className="ts-auto">
            <span className="ts-row-label">Volume dessiné</span>
            <div className="ts-auto-grid">
              {AUTO_ITEMS.map((item) => (
                <button
                  key={item.k}
                  type="button"
                  className="ts-auto-btn"
                  onClick={() => onAuto(item.k)}
                  disabled={busy}
                  title={item.label}
                >
                  <svg className="ts-mini" viewBox="0 0 28 16" aria-hidden="true">
                    <line x1="1" y1="14" x2="27" y2="14" className="ts-mini-base" />
                    <path d={item.path} className="ts-mini-path" />
                  </svg>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
