"use client";

import {
  useCallback,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

export interface StyleMapProps {
  spots: readonly { id: string; x: number; y: number }[];
  names: Record<string, string>;
  hues: Record<string, number>;
  icon: (id: string) => ReactNode;
  x: number;
  y: number;
  lit: readonly { id: string; part: number }[];
  onMove: (x: number, y: number) => void;
  off?: boolean;
}

type Vars = CSSProperties & { [K in `--${string}`]: string | number };

const MIN = 0.03;
const MAX = 0.97;
const STEP = 0.03;
const VIEW_W = 100;
const VIEW_H = 105;

const clamp = (v: number): number => Math.min(MAX, Math.max(MIN, v));
const hueOf = (hues: Record<string, number>, id: string): number => hues[id] ?? 200;

export function StyleMap({ spots, names, hues, icon, x, y, lit, onMove, off = false }: StyleMapProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const puckRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);

  const moveTo = useCallback((nx: number, ny: number) => {
    onMove(clamp(nx), clamp(ny));
  }, [onMove]);

  const moveFromPointer = useCallback((clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const r = pad.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const nx = (clientX - r.left) / r.width;
    const ny = 1 - (clientY - r.top) / r.height;
    moveTo(nx, ny);
  }, [moveTo]);

  const endPointer = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return;
    pointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const onPadDown = (e: PointerEvent<HTMLDivElement>) => {
    if (off) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const pad = e.currentTarget;
    pad.setPointerCapture(e.pointerId);
    pointerId.current = e.pointerId;
    moveFromPointer(e.clientX, e.clientY);
    puckRef.current?.focus({ preventScroll: true });
  };

  const onPadMove = (e: PointerEvent<HTMLDivElement>) => {
    if (off || pointerId.current !== e.pointerId) return;
    moveFromPointer(e.clientX, e.clientY);
  };

  const onPuckKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (off) return;
    let dx = 0;
    let dy = 0;
    if (e.key === "ArrowLeft") dx = -STEP;
    else if (e.key === "ArrowRight") dx = STEP;
    else if (e.key === "ArrowUp") dy = STEP;
    else if (e.key === "ArrowDown") dy = -STEP;
    else return;
    e.preventDefault();
    moveTo(x + dx, y + dy);
  };

  const litMap = new Map(lit.map((item) => [item.id, item.part] as const));
  const spotById = new Map(spots.map((s) => [s.id, s] as const));
  const litNames = lit.length > 0
    ? lit.map((item) => names[item.id] ?? item.id).join(", ")
    : "Aucun style";
  const puckX = clamp(x) * VIEW_W;
  const puckY = (1 - clamp(y)) * VIEW_H;

  return (
    <div
      ref={padRef}
      className={`sm-pad${off ? " sm-off" : ""}`}
      role="group"
      aria-label="Carte des styles"
      onPointerDown={onPadDown}
      onPointerMove={onPadMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onLostPointerCapture={endPointer}
    >
      <span className="sm-axis sm-axis-top" aria-hidden="true">Énergique</span>
      <span className="sm-axis sm-axis-bottom" aria-hidden="true">Calme</span>
      <span className="sm-axis sm-axis-left" aria-hidden="true">Acoustique</span>
      <span className="sm-axis sm-axis-right" aria-hidden="true">Électronique</span>

      <svg className="sm-lines" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden="true">
        {lit.map((item) => {
          const s = spotById.get(item.id);
          const part = Math.max(0, Math.min(1, item.part));
          if (!s || part <= 0) return null;
          const h = hueOf(hues, item.id);
          return (
            <line
              key={item.id}
              className="sm-line"
              x1={puckX}
              y1={puckY}
              x2={s.x * VIEW_W}
              y2={(1 - s.y) * VIEW_H}
              strokeWidth={0.5 + part * 1.5}
              style={{ "--h": h } as Vars}
            />
          );
        })}
      </svg>

      {spots.map((s) => {
        const partRaw = litMap.get(s.id);
        const isLit = partRaw !== undefined;
        const part = Math.max(0, Math.min(1, partRaw ?? 0));
        const h = hueOf(hues, s.id);
        const name = names[s.id] ?? s.id;
        const style = {
          left: `${s.x * 100}%`,
          top: `${(1 - s.y) * 100}%`,
          "--h": h,
          "--p": part,
        } as Vars;
        return (
          <button
            key={s.id}
            type="button"
            className="sm-spot"
            aria-pressed={isLit}
            aria-label={name}
            disabled={off}
            data-lit={isLit ? "true" : "false"}
            style={style}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => moveTo(s.x, s.y)}
          >
            <span className="sm-halo" aria-hidden="true" />
            <span className="sm-glyph" aria-hidden="true">{icon(s.id)}</span>
            <span className="sm-name">{name}</span>
          </button>
        );
      })}

      <div
        ref={puckRef}
        className="sm-puck"
        role="slider"
        tabIndex={off ? -1 : 0}
        aria-label="Style de l'orchestre"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamp(y) * 100)}
        aria-valuetext={litNames}
        aria-disabled={off || undefined}
        style={{ left: `${clamp(x) * 100}%`, top: `${(1 - clamp(y)) * 100}%` }}
        onKeyDown={onPuckKey}
      />
    </div>
  );
}
