"use client";

import { useRef } from "react";
import type { KeyboardEvent as RKeyboardEvent, PointerEvent as RPointerEvent } from "react";

/* ---------------- Voix ---------------- */

type VoiceDraw = "none" | "female" | "male" | "duet";

const VOICES: readonly { id: string; label: string; draw: VoiceDraw }[] = [
  { id: "", label: "Sans voix", draw: "none" },
  { id: "female vocals", label: "Voix femme", draw: "female" },
  { id: "male vocals", label: "Voix homme", draw: "male" },
  { id: "male and female duet", label: "Duo", draw: "duet" },
];

function VoiceArt({ kind }: { kind: VoiceDraw }) {
  return (
    <svg className="cl2-art" width="48" height="40" viewBox="0 0 48 40" aria-hidden="true" focusable="false">
      {kind === "none" && (
        <g>
          <path d="M5 15h4l5-5v20l-5-5H5z" fill="var(--sk-ink)" />
          <path
            d="M18 17v6M22 12v16M26 15v10M30 9v22M34 14v12M38 17v6"
            fill="none"
            stroke="var(--sk-soft)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      )}
      {kind === "female" && (
        <g>
          <rect x="14.5" y="8" width="15" height="20" rx="7.5" fill="var(--sk-ink)" />
          <circle cx="22" cy="15" r="6" fill="var(--sk-ink)" />
          <path d="M10 38c0-9 5-13 12-13s12 4 12 13z" fill="var(--sk-soft)" />
          <circle cx="38" cy="20" r="3.2" fill="var(--sk-led)" />
          <path d="M38 23.2V36M33 37h10" fill="none" stroke="var(--sk-soft)" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
      {kind === "male" && (
        <g>
          <circle cx="22" cy="15" r="6" fill="var(--sk-ink)" />
          <path d="M16.2 12.6a6 6 0 0 1 11.6 0z" fill="var(--sk-ink)" />
          <path d="M10 38c0-9 5-13 12-13s12 4 12 13z" fill="var(--sk-soft)" />
          <circle cx="38" cy="20" r="3.2" fill="var(--sk-led)" />
          <path d="M38 23.2V36M33 37h10" fill="none" stroke="var(--sk-soft)" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
      {kind === "duet" && (
        <g>
          <rect x="9" y="10" width="12" height="17" rx="6" fill="var(--sk-ink)" />
          <circle cx="15" cy="16" r="4.8" fill="var(--sk-ink)" />
          <circle cx="33" cy="16" r="4.8" fill="var(--sk-ink)" />
          <path d="M4 38c0-6 4-10 9-10s9 4 9 10z" fill="var(--sk-soft)" />
          <path d="M26 38c0-6 4-10 9-10s9 4 9 10z" fill="var(--sk-soft)" />
          <circle cx="24" cy="22" r="2.8" fill="var(--sk-led)" />
          <path d="M24 24.8V36" fill="none" stroke="var(--sk-soft)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function VoiceTiles(p: { value: string; onChange: (v: string) => void }) {
  const tiles = useRef<Array<HTMLButtonElement | null>>([]);
  const found = VOICES.findIndex((v) => v.id === p.value);
  const active = found >= 0 ? found : 0;

  const move = (to: number) => {
    const n = VOICES.length;
    const next = ((to % n) + n) % n;
    p.onChange(VOICES[next].id);
    tiles.current[next]?.focus();
  };

  const onKey = (e: RKeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      move(i + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      move(i - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(0);
    } else if (e.key === "End") {
      e.preventDefault();
      move(VOICES.length - 1);
    }
  };

  return (
    <div className="cl2-tiles" role="radiogroup" aria-label="Voix">
      {VOICES.map((v, i) => (
        <button
          key={v.id || "none"}
          type="button"
          role="radio"
          aria-checked={p.value === v.id}
          tabIndex={i === active ? 0 : -1}
          className="cl2-tile"
          ref={(el) => {
            tiles.current[i] = el;
          }}
          onClick={() => p.onChange(v.id)}
          onKeyDown={(e) => onKey(e, i)}
        >
          <VoiceArt kind={v.draw} />
          <span className="cl2-tile-label">{v.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- Ambiances ---------------- */

const SYMBOLS = ["moon", "cloud", "lightning", "spiral", "sun", "star"] as const;
type SymbolKind = (typeof SYMBOLS)[number];

const FIXED: Readonly<Record<string, SymbolKind>> = {
  dark: "moon",
  "dreamy, atmospheric": "cloud",
  energetic: "lightning",
  hypnotic: "spiral",
  "warm, soulful": "sun",
  "raw, distorted": "star",
};

function hashWord(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function symbolFor(en: string): SymbolKind {
  const key = en.trim().toLowerCase();
  const fixed = FIXED[key];
  if (fixed) return fixed;
  return SYMBOLS[hashWord(key) % SYMBOLS.length];
}

function MoodArt({ kind }: { kind: SymbolKind }) {
  return (
    <svg className="cl2-sym" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
      {kind === "moon" && <path d="M35 27A15 15 0 1 1 18 9a12 12 0 0 0 17 18z" fill="currentColor" />}
      {kind === "cloud" && (
        <g fill="currentColor">
          <circle cx="16" cy="26" r="6" />
          <circle cx="24" cy="21" r="8" />
          <circle cx="31" cy="27" r="5" />
          <rect x="12" y="26" width="22" height="6" rx="3" />
        </g>
      )}
      {kind === "lightning" && <path d="M25 5 13 24h7l-3 15 13-20h-8z" fill="currentColor" />}
      {kind === "spiral" && (
        <path
          d="M22 22a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1 6 6 8 8 0 1 1-8-8 10 10 0 1 1 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {kind === "sun" && (
        <g>
          <circle cx="22" cy="22" r="6.5" fill="currentColor" />
          <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M32 22h5M29.1 29.1l3.5 3.5M22 32v5M14.9 29.1l-3.5 3.5M12 22H7M14.9 14.9l-3.5-3.5M22 12V7M29.1 14.9l3.5-3.5" />
          </g>
        </g>
      )}
      {kind === "star" && (
        <polygon
          points="22,6 25.1,14.6 33.3,10.7 29.4,18.9 38,22 29.4,25.1 33.3,33.3 25.1,29.4 22,38 18.9,29.4 10.7,33.3 14.6,25.1 6,22 14.6,18.9 10.7,10.7 18.9,14.6"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

export function MoodPads(p: {
  moods: readonly (readonly [string, string])[];
  on: readonly string[];
  onToggle: (en: string) => void;
}) {
  return (
    <div className="cl2-moods" role="group" aria-label="Ambiance">
      {p.moods.map(([fr, en]) => {
        const pressed = p.on.includes(en);
        return (
          <button
            key={en}
            type="button"
            className="cl2-pad"
            aria-pressed={pressed}
            aria-label={fr}
            onClick={() => p.onToggle(en)}
          >
            <span className="cl2-pad-face" aria-hidden="true">
              <MoodArt kind={symbolFor(en)} />
            </span>
            <span className="cl2-pad-label" aria-hidden="true">
              {fr}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Durée ---------------- */

function durLabel(s: number): string {
  if (s <= 0) return "Tout";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function LengthDial(p: {
  value: number;
  options: readonly number[];
  onChange: (s: number) => void;
  label?: string;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef(false);

  const min = p.options.length ? Math.min(...p.options) : 0;
  const max = p.options.length ? Math.max(...p.options) : 1;
  const frac = max > 0 ? Math.min(1, Math.max(0, p.value / max)) : 0;
  const C = 2 * Math.PI * 52;

  const ticks = p.options.map((o) => {
    const a = (max > 0 ? o / max : 0) * Math.PI * 2 - Math.PI / 2;
    return {
      o,
      x1: 66 + Math.cos(a) * 46,
      y1: 66 + Math.sin(a) * 46,
      x2: 66 + Math.cos(a) * 58,
      y2: 66 + Math.sin(a) * 58,
    };
  });

  const nearestIndex = (target: number): number => {
    let best = 0;
    let dist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < p.options.length; i++) {
      const d = Math.abs(p.options[i] - target);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    return best;
  };

  const step = (dir: number) => {
    if (!p.options.length) return;
    const i = nearestIndex(p.value);
    const j = Math.min(p.options.length - 1, Math.max(0, i + dir));
    if (j !== i) p.onChange(p.options[j]);
  };

  const pick = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el || !p.options.length) return;
    const r = el.getBoundingClientRect();
    const dx = clientX - (r.left + r.width / 2);
    const dy = clientY - (r.top + r.height / 2);
    if (dx === 0 && dy === 0) return;
    let ang = Math.atan2(dx, -dy);
    if (ang < 0) ang += Math.PI * 2;
    const target = (ang / (Math.PI * 2)) * max;
    const opt = p.options[nearestIndex(target)];
    if (opt !== p.value) p.onChange(opt);
  };

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    drag.current = true;
    pick(e.clientX, e.clientY);
  };

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    pick(e.clientX, e.clientY);
  };

  const onUp = (e: RPointerEvent<SVGSVGElement>) => {
    drag.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onKey = (e: RKeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      if (p.options.length) p.onChange(p.options[0]);
    } else if (e.key === "End") {
      e.preventDefault();
      if (p.options.length) p.onChange(p.options[p.options.length - 1]);
    }
  };

  return (
    <div className="cl2-dial">
      <button type="button" className="cl2-dial-btn" aria-label="Durée précédente" onClick={() => step(-1)}>
        −
      </button>
      <svg
        ref={svgRef}
        className="cl2-vinyl"
        width="132"
        height="132"
        viewBox="0 0 132 132"
        role="slider"
        tabIndex={0}
        aria-label={p.label ?? "Durée"}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={p.value}
        aria-valuetext={durLabel(p.value)}
        onKeyDown={onKey}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <circle cx="66" cy="66" r="42" fill="var(--sk-front)" stroke="var(--sk-line)" strokeWidth="1.5" />
        <circle cx="66" cy="66" r="38" fill="none" stroke="var(--sk-line)" strokeWidth="1" strokeOpacity="0.8" />
        <circle cx="66" cy="66" r="33" fill="none" stroke="var(--sk-line)" strokeWidth="1" strokeOpacity="0.8" />
        <circle cx="66" cy="66" r="52" fill="none" stroke="var(--sk-line)" strokeWidth="7" />
        <circle
          className="cl2-arc"
          cx="66"
          cy="66"
          r="52"
          fill="none"
          stroke="var(--sk-led)"
          strokeWidth="7"
          strokeDasharray={`${frac * C} ${C}`}
          transform="rotate(-90 66 66)"
        />
        {ticks.map((tk, i) => (
          <line
            key={`${tk.o}-${i}`}
            x1={tk.x1}
            y1={tk.y1}
            x2={tk.x2}
            y2={tk.y2}
            stroke="var(--sk-ink)"
            strokeOpacity="0.6"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        ))}
        <circle cx="66" cy="66" r="26" fill="var(--sk-front)" stroke="var(--sk-line)" strokeWidth="1.5" />
        <text className="cl2-time" x="66" y="66" textAnchor="middle" dominantBaseline="central">
          {durLabel(p.value)}
        </text>
      </svg>
      <button type="button" className="cl2-dial-btn" aria-label="Durée suivante" onClick={() => step(1)}>
        +
      </button>
    </div>
  );
}
