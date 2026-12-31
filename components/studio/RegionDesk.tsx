"use client";

import type { CSSProperties } from "react";
import { Knob } from "@/components/Knob";
import { FLAT, type Retouch } from "@/lib/studioRegion";

export interface RegionDeskProps {
  kind: "notes" | "drums" | "audio" | null;
  title: string;
  hue: number;
  count: number;
  notes: { at: number; len: number; midi: number }[];
  size: number;
  peaks: number[];
  spans: { at: number; len: number }[];
  r: Retouch;
  onR: (r: Retouch) => void;
  gain: number;
  onGain: (g: number) => void;
  fadeIn: number;
  fadeOut: number;
  onFade: (i: number, o: number) => void;
  floor: number;
  hush: number;
  onStrip: (floor: number, hush: number) => void;
  onCutSilence: () => void;
  onCutHits: () => void;
  onKeep: () => void;
  onReset: () => void;
  changed: boolean;
}

const W = 320;
const H = 120;
const GRIDS = [
  { v: 1, label: "1/4" },
  { v: 0.5, label: "1/8" },
  { v: 0.25, label: "1/16" },
  { v: 1 / 6, label: "1/16T" },
] as const;
const ARPS: { v: Retouch["arp"]; label: string }[] = [
  { v: 0, label: "Non" },
  { v: "up", label: "Monte" },
  { v: "down", label: "Descend" },
  { v: "updown", label: "Va-et-vient" },
  { v: "rand", label: "Hasard" },
];

type Note = RegionDeskProps["notes"][number];

function noteBounds(notes: Note[]): { lo: number; span: number } {
  let lo = 127;
  let hi = 0;
  for (const n of notes) {
    if (n.midi < lo) lo = n.midi;
    if (n.midi > hi) hi = n.midi;
  }
  if (lo > hi) {
    lo = 48;
    hi = 72;
  }
  return { lo, span: Math.max(1, hi - lo) };
}

function isInSpans(at: number, spans: RegionDeskProps["spans"]): boolean {
  for (const s of spans) {
    if (at >= s.at && at <= s.at + s.len) return true;
  }
  return false;
}

const fmt2 = (v: number): string => v.toFixed(2);
const fmt1 = (v: number): string => v.toFixed(1);
const fmtPitch = (v: number): string => `${v > 0 ? "+" : ""}${v}`;
const dB = (v: number): string => `${(20 * Math.log10(v)).toFixed(1)} dB`;

export function RegionDesk(props: RegionDeskProps) {
  const {
    kind, hue, notes, size, peaks, spans, r, onR,
    gain, onGain, fadeIn, fadeOut, onFade,
    floor, hush, onStrip, onCutSilence, onCutHits,
    onKeep, onReset, changed,
  } = props;
  const style = { "--h": hue } as CSSProperties & Record<"--h", number>;

  if (kind === null) {
    return (
      <div className="rg-desk rg-desk-empty" style={style}>
        <p className="rg-empty">Clique un bloc dans l’arrangement pour le retoucher ici.</p>
      </div>
    );
  }

  const total = Math.max(size, 0.001);
  const { lo, span } = noteBounds(notes);
  const noteBars = notes.map((n, i) => {
    const x = 6 + (n.at / total) * (W - 12);
    const w = Math.max(2, (n.len / total) * (W - 12));
    const y = 10 + (1 - (n.midi - lo) / span) * (H - 24);
    return (
      <rect
        key={`${i}-${n.at}-${n.midi}`}
        className="rg-note"
        x={x}
        y={y}
        width={w}
        height={5}
        rx={2.5}
      />
    );
  });

  const peakCount = peaks.length;
  const peakRects = peaks.map((p, i) => {
    const at = peakCount <= 1 ? 0 : (i / (peakCount - 1)) * total;
    const kept = isInSpans(at, spans);
    const v = Math.max(0, Math.min(1, p));
    const amp = Math.max(1, v * ((H - 32) / 2));
    const x = 6 + (peakCount <= 1 ? 0.5 : i / (peakCount - 1)) * (W - 12);
    return (
      <rect
        key={i}
        className={kept ? "rg-peak rg-peak-on" : "rg-peak"}
        x={x - 1.2}
        y={H / 2 - amp}
        width={2.4}
        height={amp * 2}
        rx={1.2}
      />
    );
  });

  const spanRects = spans.map((s, i) => {
    const x = 6 + (s.at / total) * (W - 12);
    const w = Math.max(1, (s.len / total) * (W - 12));
    return (
      <rect
        key={i}
        className="rg-span"
        x={x}
        y={8}
        width={w}
        height={H - 16}
        rx={4}
      />
    );
  });

  const fadeInPx = Math.min(1, Math.max(0, fadeIn / total)) * (W - 12);
  const fadeOutPx = Math.min(1, Math.max(0, fadeOut / total)) * (W - 12);

  return (
    <div className="rg-desk" style={style}>
      <div className="rg-view">
        <svg className="rg-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false">
          {kind === "audio" ? (
            <>
              {spanRects}
              {peakRects}
              {fadeIn > 0 ? (
                <line className="rg-fade" x1={6} y1={H - 10} x2={6 + fadeInPx} y2={10} />
              ) : null}
              {fadeOut > 0 ? (
                <line className="rg-fade" x1={W - 6 - fadeOutPx} y1={10} x2={W - 6} y2={H - 10} />
              ) : null}
            </>
          ) : (
            <>{noteBars}</>
          )}
        </svg>
      </div>

      <div className="rg-groups">
        {kind !== "audio" ? (
          <section className="rg-group" aria-label="Calage">
            <h3 className="rg-title">Calage</h3>
            <div className="rg-row">
              <div className="rg-chips">
                {GRIDS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    className="rg-chip"
                    aria-pressed={r.grid === g.v}
                    aria-label={`Calage ${g.label}`}
                    onClick={() => onR({ ...r, grid: g.v })}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <Knob value={r.tight} min={0} max={1} onChange={(v) => onR({ ...r, tight: v })} label="Serrage" size={44} defaultValue={FLAT.tight} format={fmt2} />
              <Knob value={r.swing} min={0} max={1} onChange={(v) => onR({ ...r, swing: v })} label="Swing" size={44} defaultValue={FLAT.swing} format={fmt2} />
              <Knob value={r.human} min={0} max={1} onChange={(v) => onR({ ...r, human: v })} label="Humain" size={44} defaultValue={FLAT.human} format={fmt2} />
            </div>
          </section>
        ) : null}

        {kind === "notes" ? (
          <section className="rg-group" aria-label="Notes">
            <h3 className="rg-title">Notes</h3>
            <div className="rg-row">
              <Knob value={r.pitch} min={-24} max={24} onChange={(v) => onR({ ...r, pitch: v })} label="Hauteur" size={44} defaultValue={FLAT.pitch} format={fmtPitch} />
              <Knob value={r.force} min={-0.5} max={0.5} onChange={(v) => onR({ ...r, force: v })} label="Force" size={44} defaultValue={FLAT.force} format={fmt2} />
              <Knob value={r.gate} min={0.1} max={2} onChange={(v) => onR({ ...r, gate: v })} label="Durée" size={44} defaultValue={FLAT.gate} format={fmt2} />
              <button type="button" className="rg-chip" aria-pressed={r.legato} aria-label="Lié" onClick={() => onR({ ...r, legato: !r.legato })}>Lié</button>
              <button type="button" className="rg-chip" aria-pressed={r.back} aria-label="À l’envers" onClick={() => onR({ ...r, back: !r.back })}>À l’envers</button>
            </div>
          </section>
        ) : null}

        {kind === "notes" ? (
          <section className="rg-group" aria-label="Accords">
            <h3 className="rg-title">Accords</h3>
            <div className="rg-row">
              <Knob value={r.strum} min={0} max={0.25} onChange={(v) => onR({ ...r, strum: v })} label="Gratté" size={44} defaultValue={FLAT.strum} format={fmt2} />
              <div className="rg-chips">
                {ARPS.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    className="rg-chip"
                    aria-pressed={r.arp === a.v}
                    aria-label={`Arpège ${a.label}`}
                    onClick={() => onR({ ...r, arp: a.v })}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="rg-group" aria-label="Son">
          <h3 className="rg-title">Son</h3>
          <div className="rg-row">
            <Knob value={gain} min={0.1} max={4} onChange={onGain} label="Volume" size={44} defaultValue={1} format={dB} />
            <Knob value={fadeIn} min={0} max={8} onChange={(v) => onFade(v, fadeOut)} label="Entrée" size={44} defaultValue={0} format={fmt2} />
            <Knob value={fadeOut} min={0} max={8} onChange={(v) => onFade(fadeIn, v)} label="Sortie" size={44} defaultValue={0} format={fmt2} />
          </div>
        </section>

        {kind === "audio" ? (
          <section className="rg-group" aria-label="Silences">
            <h3 className="rg-title">Silences</h3>
            <div className="rg-row">
              <Knob value={floor} min={0} max={1} onChange={(v) => onStrip(v, hush)} label="Seuil" size={44} format={fmt2} />
              <Knob value={hush} min={0.1} max={4} onChange={(v) => onStrip(floor, v)} label="Pause mini" size={44} format={fmt1} />
              <div className="rg-chips">
                <button type="button" className="rg-chip" aria-label="Couper les silences" onClick={onCutSilence}>Couper les silences</button>
                <button type="button" className="rg-chip" aria-label="Couper à chaque coup" onClick={onCutHits}>Couper à chaque coup</button>
              </div>
            </div>
          </section>
        ) : null}
      </div>

      <div className="rg-actions">
        <button type="button" className="rg-btn rg-btn-main" aria-label="Garder" disabled={!changed} onClick={onKeep}>Garder</button>
        <button type="button" className="rg-btn" aria-label="Remettre" onClick={onReset}>Remettre</button>
      </div>
    </div>
  );
}
