"use client";

import { useEffect, useReducer, useRef } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { stemSamplePad } from "@/lib/audio/stemSamplePad";
import { peaksOf } from "@/lib/wavePeaks";
import { HwKnob } from "../hw/HwKnob";
import { Fader } from "../Fader";

const COLUMNS = 800;
const KNOBS = ["reverb", "echo", "drive", "gate", "crush"] as const;
const KNOB_FR: Record<(typeof KNOBS)[number], string> = { reverb: "Réverb", echo: "Écho", drive: "Satur.", gate: "Gate", crush: "Crush" };

type Zone = { start: number; end: number; col: number; a: number; b: number; on: boolean; p: number | null; name: string };

const peaksCache = new WeakMap<AudioBuffer, Float32Array>();
let scopeData: Float32Array<ArrayBuffer> | null = null;

function trackPeaks(buffer: AudioBuffer): Float32Array {
  const cached = peaksCache.get(buffer);
  if (cached) return cached;
  const data = buffer.getChannelData(0);
  const p = peaksOf(data, 0, data.length, COLUMNS);
  peaksCache.set(buffer, p);
  return p;
}

function drawStem(
  canvas: HTMLCanvasElement,
  buffer: AudioBuffer | null,
  color: string,
  zones: Zone[],
  position: number,
  duration: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#101216";
  ctx.fillRect(0, 0, w, h);

  if (!buffer) {
    ctx.fillStyle = "#cfd3da";
    ctx.font = "12px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("stem non chargé", 8, h / 2);
    return;
  }

  const peaks = trackPeaks(buffer);
  let maxAbs = 0;
  for (let i = 0; i < peaks.length; i++) {
    const a = Math.abs(peaks[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = 1 / Math.max(maxAbs, 0.05);
  const n = peaks.length / 2;
  const colW = w / n;
  const mid = h / 2;
  const amp = h / 2;

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(0, Math.floor(h / 2), w, 1);
  const px = duration > 0 ? (position / duration) * w : 0;
  for (let i = 0; i < n; i++) {
    let y1 = mid - peaks[2 * i + 1] * scale * amp * 0.9;
    let y2 = mid - peaks[2 * i] * scale * amp * 0.9;
    if (y2 - y1 < 1) { const c = (y1 + y2) / 2; y1 = c - 0.5; y2 = c + 0.5; }
    const x = i * colW;
    ctx.globalAlpha = x < px ? 1 : 0.45;
    ctx.fillStyle = color;
    ctx.fillRect(x, y1, Math.max(1, colW), y2 - y1);
  }
  ctx.globalAlpha = 1;
  if (duration > 0) {
    for (const z of zones) {
      const x1 = (z.start / duration) * w;
      const x2 = (z.end / duration) * w;
      const zw = Math.max(1, x2 - x1);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x1, 0, zw, h);

      const xa = (z.a / duration) * w;
      const xb = (z.b / duration) * w;
      const zw2 = Math.max(1, xb - xa);
      ctx.globalAlpha = z.on ? 0.45 : 0.22;
      ctx.fillStyle = color;
      ctx.fillRect(xa, 0, zw2, h);
      ctx.globalAlpha = 1;
      const barH = z.on ? 3 : 2;
      ctx.fillRect(xa, 0, zw2, barH);
      ctx.fillRect(xa, h - barH, zw2, barH);

      if (z.on && z.p !== null) {
        const xLine = xa + z.p * (xb - xa);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 6;
        ctx.fillRect(xLine, 0, 2, h);
        ctx.shadowBlur = 0;
      }

      const chipX = xa + 2;
      const chipY = 2;
      const chipH = 13;
      const chipR = 3;
      const pad = 4;
      ctx.font = "700 10px ui-monospace, Menlo, monospace";
      const numText = String(z.col + 1);
      const numW = ctx.measureText(numText).width;
      let chipW = numW + pad * 2;
      let text = numText;
      const playedW = xb - xa;
      if (playedW > 70) {
        const nameText = z.name;
        const fullText = `${numText} ${nameText}`;
        const fullW = ctx.measureText(fullText).width;
        const maxTextW = playedW - 4 - pad * 2;
        if (fullW <= maxTextW) {
          text = fullText;
          chipW = fullW + pad * 2;
        } else {
          let ellipsis = "";
          let truncated = nameText;
          while (truncated.length > 0) {
            const candidate = `${numText} ${truncated}${ellipsis}`;
            const cw = ctx.measureText(candidate).width;
            if (cw <= maxTextW) {
              text = candidate;
              chipW = cw + pad * 2;
              break;
            }
            truncated = truncated.slice(0, -1);
            ellipsis = "…";
          }
          if (truncated.length === 0) {
            text = numText;
            chipW = numW + pad * 2;
          }
        }
      }
      ctx.beginPath();
      ctx.roundRect(chipX, chipY, chipW, chipH, chipR);
      ctx.fillStyle = color;
      ctx.fill();
      if (z.on) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = "#0a0a0a";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, chipX + pad, chipY + chipH / 2);
    }
  }
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 6;
  ctx.fillRect(Math.max(0, Math.min(w - 2, px)), 0, 2, h);
  ctx.shadowBlur = 0;
}

function drawScope(canvas: HTMLCanvasElement, analyser: AnalyserNode | null, color: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#101216";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 1; k <= 3; k++) {
    const y = Math.round((h * k) / 4) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  for (let k = 1; k <= 7; k++) {
    const x = Math.round((w * k) / 8) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 4;
  if (analyser) {
    if (!scopeData || scopeData.length !== analyser.fftSize) {
      scopeData = new Float32Array(analyser.fftSize);
    }
    analyser.getFloatTimeDomainData(scopeData);
    const n = scopeData.length;
    for (let i = 0; i < n; i++) {
      const x = n > 1 ? (i / (n - 1)) * w : 0;
      const y = h / 2 - scopeData[i] * (h / 2 - 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#cfd3da";
  ctx.font = "10px ui-monospace, Menlo, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("Sortie", 4, 2);
}

export function StemRowStrip({
  engine,
  stem,
  label,
  color,
}: {
  engine: DJEngine;
  stem: string;
  label: string;
  color: string;
}) {
  const m = stemSamplePad(engine);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const stemCanvas = useRef<HTMLCanvasElement | null>(null);
  const scopeCanvas = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const draw = () => {
      if (document.hidden) return;

      const deck = m.deck();
      const duration = deck.duration;
      const position = deck.position();

      const row = m.rows().find((r) => r.stem === stem);
      const zones: Zone[] = [];
      if (row) {
        for (let i = 0; i < row.pads.length; i++) {
          const pad = row.pads[i];
          if (pad && !pad.sound) {
            const trim = m.trimOf(stem, i);
            const a = pad.start + trim[0] * (pad.end - pad.start);
            const b = pad.start + trim[1] * (pad.end - pad.start);
            zones.push({
              start: pad.start,
              end: pad.end,
              col: i,
              a,
              b,
              on: m.isOn(stem, i),
              p: m.progressOf(stem, i),
              name: m.padLabel(stem, pad),
            });
          }
        }
      }

      const stemEl = stemCanvas.current;
      if (stemEl) drawStem(stemEl, m.stemBufferOf(stem), color, zones, position, duration);

      const scopeEl = scopeCanvas.current;
      if (scopeEl) drawScope(scopeEl, m.scopeOf(stem), color);
    };

    draw();
    const id = setInterval(draw, 66);
    return () => clearInterval(id);
  }, [m, stem, color]);

  return (
    <div
      className="hw-group flex flex-wrap items-center gap-3 p-2"
    >
      <span className="flex w-20 items-center gap-1.5 text-[11px] font-bold">
        <i aria-hidden="true" className="hw-lamp" data-on style={{ ["--led" as string]: color }} />
        {label}
      </span>

      <div className="min-w-[240px] flex-1">
        <canvas
          ref={stemCanvas}
          width={800}
          height={56}
          role="img"
          aria-label={`Signal du stem ${label}`}
          style={{ width: "100%", height: 56, display: "block", borderRadius: 4 }}
        />
      </div>

      <canvas
        ref={scopeCanvas}
        width={160}
        height={56}
        role="img"
        aria-label={`Signal en sortie des pads ${label}`}
        style={{ width: 160, height: 56, display: "block", borderRadius: 4 }}
      />

      <div className="hw-screen flex items-end gap-3 px-2 py-1.5">
        <div className="flex w-[160px] flex-col gap-1.5">
          <div className="text-[11px]">
            Niveau {Math.round(m.rowLevelOf(stem) * 100)} %
          </div>
          <Fader
            value={m.rowLevelOf(stem)}
            min={0}
            max={1.5}
            step={0.01}
            label={`Niveau ${label}`}
            led={color}
            neutral={1}
            onChange={(v) => { m.setRowLevel(stem, v); bump(); }}
          />
          {(() => {
            const dj = m.djOf(stem);
            return (
              <>
                <div className="text-[11px]">
                  Filtre {dj < -0.02 ? "passe-bas" : dj > 0.02 ? "passe-haut" : "ouvert"}
                </div>
                <Fader
                  value={dj}
                  min={-1}
                  max={1}
                  step={0.01}
                  label={`Filtre ${label}`}
                  led={color}
                  neutral={0}
                  onChange={(v) => { m.setDj(stem, v); bump(); }}
                />
              </>
            );
          })()}
        </div>
        {KNOBS.map((id) => (
          <HwKnob
            key={id}
            label={KNOB_FR[id]}
            value={m.knobValue(stem, id)}
            min={0}
            max={1}
            defaultValue={0}
            onChange={(v: number) => { m.setKnob(stem, id, v); bump(); }}
            size={40}
            skin="black"
            color={color}
            format={(v: number) => `${Math.round(v * 100)} %`}
          />
        ))}
      </div>
    </div>
  );
}
