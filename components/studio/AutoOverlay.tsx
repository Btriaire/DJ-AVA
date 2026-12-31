"use client";
// The volume of a track, drawn over its lane.
import { useMemo, type PointerEvent } from "react";
import { evalAutomation, type AutoPoint } from "@/lib/studioStrip";
import type { Track } from "./track";

const EMPTY_AUTO: AutoPoint[] = [];

export function AutoOverlay({
  track,
  total,
  onChange,
}: {
  track: Track;
  total: number;
  onChange: (pts: AutoPoint[]) => void;
}) {
  const pts = track.strip?.auto ?? EMPTY_AUTO;
  const yOf = (v: number) => 100 - (Math.max(0, Math.min(1.25, v)) / 1.25) * 92 - 4;
  const poly = useMemo(() => {
    if (!pts.length) return `0,${yOf(1)} 100,${yOf(1)}`;
    const firstY = yOf(evalAutomation(pts, 0));
    const lastY = yOf(evalAutomation(pts, total));
    const mid = pts.map((p) => `${((p.t / total) * 100).toFixed(2)},${yOf(p.v).toFixed(1)}`);
    return [`0,${firstY.toFixed(1)}`, ...mid, `100,${lastY.toFixed(1)}`].join(" ");
  }, [pts, total]);

  const handleClick = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    const v = Math.max(0, Math.min(1.25, Number(((1 - y) * 1.25).toFixed(2))));
    const nearIdx = pts.findIndex((p) => Math.abs(p.t - t) < Math.max(0.25, total * 0.015));
    const next = nearIdx >= 0
      ? pts.map((p, i) => (i === nearIdx ? { t: Number(t.toFixed(2)), v } : p))
      : [...pts, { t: Number(t.toFixed(2)), v }].sort((a, b) => a.t - b.t);
    onChange(next);
  };

  return (
    <div
      className="lg-auto-lane"
      title="Automation volume : clic pour poser/déplacer un point, clic sur un point pour le supprimer"
      onPointerDown={handleClick}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1={yOf(1)} x2="100" y2={yOf(1)} className="lg-auto-zero" />
        <polyline points={poly} className="lg-auto-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {pts.map((p, i) => (
        <button
          key={`${p.t}-${i}`}
          type="button"
          className="lg-auto-dot"
          style={{ left: `${(p.t / total) * 100}%`, top: `${yOf(p.v)}%` }}
          title={`${Math.round(p.v * 100)} % à ${Math.floor(p.t / 60)}:${String(Math.floor(p.t % 60)).padStart(2, "0")} — cliquer pour supprimer`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onChange(pts.filter((_, k) => k !== i));
          }}
        />
      ))}
    </div>
  );
}
