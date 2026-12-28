"use client";
// Photorealistic era-accurate hardware synthesizer rotary knob (7 studio hardware styles).
import { useCallback, useEffect, useId, useRef } from "react";
import { angleOfNorm, arcPath, knobArc, knobTicks, normOf, nudge, valueOfNorm } from "@/lib/hwMath";
import "./vstKnob.css";

export type VstKnobStyle =
  | "moog"
  | "roland"
  | "acid"
  | "oberheim"
  | "chrome"
  | "vintage"
  | "titanium";

export interface VstKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  size?: number;
  styleKind?: VstKnobStyle;
  accent?: string;
  bipolar?: boolean;
  disabled?: boolean;
}

const polar = (deg: number, r: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [50 + r * Math.cos(rad), 50 + r * Math.sin(rad)];
};

const tickPath = (angles: number[], r1: number, r2: number): string =>
  angles
    .map((d) => {
      const [x1, y1] = polar(d, r1);
      const [x2, y2] = polar(d, r2);
      return `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
    })
    .join("");

const FLUTE_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);
const KNURL_PATH = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 24; i++) {
    const a = i * 15;
    const [x1, y1] = polar(a, 33.5);
    const [x2, y2] = polar(a, 37.5);
    pts.push(`M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`);
  }
  return pts.join("");
})();

export function VstKnob({
  label,
  value,
  min,
  max,
  defaultValue,
  onChange,
  format,
  size = 54,
  styleKind = "moog",
  accent = "var(--vst-c, #f97316)",
  bipolar = false,
  disabled = false,
}: VstKnobProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (name: string) => `vk-${uid}-${name}`;
  const def = defaultValue ?? (bipolar ? (min + max) / 2 : min + (max - min) * 0.5);

  const norm = normOf(value, min, max);
  const angle = angleOfNorm(norm);
  const rot = `rotate(${angle.toFixed(2)} 50 50)`;
  const text = format ? format(value) : String(Math.round(value * 100) / 100);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ y: number; v: number } | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (disabled) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { y: e.clientY, v: value };
    },
    [disabled, value],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const d = dragRef.current;
      if (!d) return;
      const span = e.shiftKey ? 560 : 150;
      const next = valueOfNorm(normOf(d.v, min, max) + (d.y - e.clientY) / span, min, max);
      onChange(next);
    },
    [min, max, onChange],
  );

  const endDrag = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGSVGElement>) => {
      if (disabled) return;
      let steps = 0;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") steps = 1;
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") steps = -1;
      else if (e.key === "PageUp") steps = 10;
      else if (e.key === "PageDown") steps = -10;
      else if (e.key === "Home") {
        e.preventDefault();
        onChange(min);
        return;
      } else if (e.key === "End") {
        e.preventDefault();
        onChange(max);
        return;
      } else return;
      e.preventDefault();
      onChange(nudge(value, min, max, steps, e.shiftKey));
    },
    [disabled, value, min, max, onChange],
  );

  useEffect(() => {
    const el = svgRef.current;
    if (!el || disabled) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      onChange(nudge(value, min, max, e.deltaY < 0 ? 1 : -1, e.shiftKey));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [disabled, value, min, max, onChange]);

  const marks = knobTicks(11, min, max);
  const [a0, a1] = knobArc(norm, bipolar);
  const unlitAngles = marks.map((m) => m.angle).filter((a) => !(a >= a0 - 0.5 && a <= a1 + 0.5));
  const litAngles = marks.map((m) => m.angle).filter((a) => a >= a0 - 0.5 && a <= a1 + 0.5);
  const trackBg = arcPath(50, 50, 44.5, -135, 135);
  const trackLit = arcPath(50, 50, 44.5, a0, a1);

  return (
    <div className="vst-knob-wrap" data-style={styleKind} style={{ opacity: disabled ? 0.55 : 1 }}>
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        width={size}
        height={size}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        aria-disabled={disabled}
        className="vst-knob-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={() => !disabled && onChange(def)}
      >
        <defs>
          {/* Soft offset drop shadow under physical knob skirt */}
          <radialGradient id={id("sh")} cx="50%" cy="50%" r="50%">
            <stop offset="62%" stopColor="#000" stopOpacity="0.72" />
            <stop offset="86%" stopColor="#000" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </radialGradient>

          {/* Top-left directional specular gloss (never rotates) */}
          <linearGradient id={id("spec")} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="42%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.42" />
          </linearGradient>

          {/* Style-specific surface shaders */}
          {styleKind === "moog" && (
            <>
              <radialGradient id={id("body")} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#3c3d42" />
                <stop offset="55%" stopColor="#191a1d" />
                <stop offset="100%" stopColor="#090a0c" />
              </radialGradient>
              <radialGradient id={id("cap")} cx="34%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#f8fafc" />
                <stop offset="40%" stopColor="#cbd5e1" />
                <stop offset="78%" stopColor="#7c8594" />
                <stop offset="100%" stopColor="#475569" />
              </radialGradient>
            </>
          )}

          {styleKind === "roland" && (
            <>
              <linearGradient id={id("body")} x1="15%" y1="10%" x2="85%" y2="92%">
                <stop offset="0%" stopColor="#4b4f58" />
                <stop offset="45%" stopColor="#26282e" />
                <stop offset="100%" stopColor="#121316" />
              </linearGradient>
              <radialGradient id={id("cap")} cx="35%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#3c3f46" />
                <stop offset="70%" stopColor="#1d1f24" />
                <stop offset="100%" stopColor="#111216" />
              </radialGradient>
            </>
          )}

          {styleKind === "acid" && (
            <>
              <linearGradient id={id("body")} x1="18%" y1="10%" x2="85%" y2="92%">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="48%" stopColor="#9ca3af" />
                <stop offset="100%" stopColor="#525866" />
              </linearGradient>
              <radialGradient id={id("cap")} cx="40%" cy="36%" r="65%">
                <stop offset="0%" stopColor="#64748b" />
                <stop offset="68%" stopColor="#374151" />
                <stop offset="100%" stopColor="#1f2937" />
              </radialGradient>
            </>
          )}

          {styleKind === "oberheim" && (
            <>
              <radialGradient id={id("body")} cx="34%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#2f323a" />
                <stop offset="65%" stopColor="#111216" />
                <stop offset="100%" stopColor="#050608" />
              </radialGradient>
              <linearGradient id={id("cap")} x1="20%" y1="12%" x2="80%" y2="88%">
                <stop offset="0%" stopColor="#f1f5f9" />
                <stop offset="48%" stopColor="#b8c0cc" />
                <stop offset="100%" stopColor="#64748b" />
              </linearGradient>
            </>
          )}

          {styleKind === "chrome" && (
            <>
              <linearGradient id={id("bezel")} x1="12%" y1="8%" x2="88%" y2="92%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="28%" stopColor="#d4d4d8" />
                <stop offset="56%" stopColor="#71717a" />
                <stop offset="80%" stopColor="#e4e4e7" />
                <stop offset="100%" stopColor="#52525b" />
              </linearGradient>
              <radialGradient id={id("cap")} cx="32%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#3f3f46" />
                <stop offset="55%" stopColor="#18181b" />
                <stop offset="100%" stopColor="#09090b" />
              </radialGradient>
            </>
          )}

          {styleKind === "vintage" && (
            <>
              <radialGradient id={id("body")} cx="32%" cy="26%" r="72%">
                <stop offset="0%" stopColor="#fffdf5" />
                <stop offset="52%" stopColor="#e8dcc2" />
                <stop offset="85%" stopColor="#b9a582" />
                <stop offset="100%" stopColor="#7a6849" />
              </radialGradient>
              <radialGradient id={id("cap")} cx="36%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#fffbeb" />
                <stop offset="65%" stopColor="#e5d5b3" />
                <stop offset="100%" stopColor="#b39c73" />
              </radialGradient>
            </>
          )}

          {styleKind === "titanium" && (
            <>
              <linearGradient id={id("body")} x1="15%" y1="10%" x2="88%" y2="92%">
                <stop offset="0%" stopColor="#828b99" />
                <stop offset="45%" stopColor="#3c424d" />
                <stop offset="100%" stopColor="#181b21" />
              </linearGradient>
              <radialGradient id={id("cap")} cx="34%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#4c5360" />
                <stop offset="60%" stopColor="#22262e" />
                <stop offset="100%" stopColor="#121419" />
              </radialGradient>
            </>
          )}
        </defs>

        {/* Scale track / OLED halo for titanium & oberheim */}
        {(styleKind === "titanium" || styleKind === "oberheim") && (
          <>
            <path d={trackBg} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={2.4} strokeLinecap="round" />
            {trackLit && (
              <path d={trackLit} fill="none" stroke={accent} strokeWidth={2.8} strokeLinecap="round" />
            )}
          </>
        )}

        {/* Radial silkscreened graduation ticks */}
        <path
          d={tickPath(unlitAngles, 40.5, 46.5)}
          stroke={styleKind === "acid" ? "rgba(15,23,42,0.42)" : "rgba(255,255,255,0.28)"}
          strokeWidth={1.9}
          strokeLinecap="round"
        />
        <path
          d={tickPath(litAngles, 40.5, 46.8)}
          stroke={accent}
          strokeWidth={2.3}
          strokeLinecap="round"
        />

        {/* Cast physical drop shadow */}
        <circle cx="52.5" cy="55.5" r="39" fill={`url(#${id("sh")})`} />

        {/* Recessed mounting nut / chassis collar */}
        <circle cx="50" cy="50" r="37.5" fill="#090a0d" stroke="rgba(255,255,255,0.12)" strokeWidth="0.9" />

        {/* 1. MOOG: 12-flute scalloped bakelite + spun silver center cap + white pointer */}
        {styleKind === "moog" && (
          <>
            <circle cx="50" cy="50" r="35.5" fill={`url(#${id("body")})`} stroke="#050608" strokeWidth="1.2" />
            <g transform={rot}>
              {FLUTE_ANGLES.map((a) => (
                <circle
                  key={a}
                  cx={polar(a, 34)[0]}
                  cy={polar(a, 34)[1]}
                  r="4.2"
                  fill="#0b0c0e"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="0.6"
                />
              ))}
            </g>
            <circle cx="50" cy="50" r="27" fill="#18191d" stroke="rgba(255,255,255,0.14)" strokeWidth="0.9" />
            <circle cx="50" cy="50" r="22.5" fill={`url(#${id("cap")})`} stroke="#1e293b" strokeWidth="0.8" />
            <circle cx="50" cy="50" r="22.5" fill={`url(#${id("spec")})`} opacity="0.45" />
            <g transform={rot}>
              <rect x="48.1" y="16" width="3.8" height="20" rx="1.6" fill="#ffffff" stroke="#0f172a" strokeWidth="0.5" />
            </g>
          </>
        )}

        {/* 2. ROLAND (Juno / TR-808): Anodized dark slate beveled dial + orange-red recessed pointer */}
        {styleKind === "roland" && (
          <>
            <circle cx="50" cy="50" r="35.5" fill={`url(#${id("body")})`} stroke="#090a0d" strokeWidth="1.2" />
            <circle cx="50" cy="50" r="31.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.1" />
            <circle cx="50" cy="50" r="27.5" fill={`url(#${id("cap")})`} stroke="#0b0c10" strokeWidth="1.2" />
            <circle cx="50" cy="50" r="27.5" fill={`url(#${id("spec")})`} opacity="0.55" />
            <g transform={rot}>
              <rect x="47.8" y="15.5" width="4.4" height="19.5" rx="1.8" fill="#ff541f" stroke="#1a0904" strokeWidth="0.6" />
              <rect x="49.1" y="17" width="1.8" height="15" rx="0.8" fill="#ffb899" opacity="0.7" />
            </g>
          </>
        )}

        {/* 3. ACID (TB-303): Brushed silver-box tapered cylinder + dark dish + bright orange groove */}
        {styleKind === "acid" && (
          <>
            <circle cx="50" cy="50" r="35.5" fill={`url(#${id("body")})`} stroke="#334155" strokeWidth="1.2" />
            <g transform={rot}>
              <path d={KNURL_PATH} stroke="rgba(15,23,42,0.38)" strokeWidth="1.6" />
            </g>
            <circle cx="50" cy="50" r="27" fill={`url(#${id("cap")})`} stroke="#e2e8f0" strokeWidth="1.2" />
            <circle cx="50" cy="50" r="27" fill={`url(#${id("spec")})`} opacity="0.45" />
            <g transform={rot}>
              <rect x="48" y="16" width="4" height="19" rx="1.6" fill="#f97316" stroke="#1c1917" strokeWidth="0.5" />
            </g>
          </>
        )}

        {/* 4. OBERHEIM (OB-Xa / Buchla): Glossy black skirt + brushed aluminum top + crisp white line */}
        {styleKind === "oberheim" && (
          <>
            <circle cx="50" cy="50" r="35" fill={`url(#${id("body")})`} stroke="#000" strokeWidth="1.3" />
            <circle cx="50" cy="50" r="25" fill={`url(#${id("cap")})`} stroke="#0f172a" strokeWidth="1" />
            <circle cx="50" cy="50" r="25" fill={`url(#${id("spec")})`} opacity="0.35" />
            <g transform={rot}>
              <rect x="48.2" y="15.5" width="3.6" height="22" rx="1.4" fill="#ffffff" stroke="#090a0d" strokeWidth="0.5" />
            </g>
          </>
        )}

        {/* 5. CHROME (Fender Stage-73): Mirror chrome skirt collar + glossy black amp dial + white needle */}
        {styleKind === "chrome" && (
          <>
            <circle cx="50" cy="50" r="36" fill={`url(#${id("bezel")})`} stroke="#18181b" strokeWidth="1.1" />
            <circle cx="50" cy="50" r="29" fill={`url(#${id("cap")})`} stroke="#e4e4e7" strokeWidth="1" />
            <circle cx="50" cy="50" r="29" fill={`url(#${id("spec")})`} opacity="0.65" />
            <g transform={rot}>
              <rect x="48.5" y="15" width="3" height="22" rx="1.2" fill="#f8fafc" />
              <circle cx="50" cy="50" r="6" fill="#27272a" stroke="#71717a" strokeWidth="0.9" />
            </g>
          </>
        )}

        {/* 6. VINTAGE (Hammond B3 / Solina / CS-80 / Fairlight): Ivory cream bakelite + walnut pointer */}
        {styleKind === "vintage" && (
          <>
            <circle cx="50" cy="50" r="35.5" fill={`url(#${id("body")})`} stroke="#451a03" strokeWidth="1.2" />
            <circle cx="50" cy="50" r="27" fill={`url(#${id("cap")})`} stroke="rgba(120,53,15,0.35)" strokeWidth="1" />
            <circle cx="50" cy="50" r="27" fill={`url(#${id("spec")})`} opacity="0.4" />
            <g transform={rot}>
              <rect x="48" y="15.5" width="4" height="21" rx="1.6" fill="#3b1d0c" />
              <circle cx="50" cy="50" r="5" fill="#92400e" opacity="0.45" />
            </g>
          </>
        )}

        {/* 7. TITANIUM (Serum X / Alchemy / DX7): Knurled billet aluminum + glowing OLED dot */}
        {styleKind === "titanium" && (
          <>
            <circle cx="50" cy="50" r="35.5" fill={`url(#${id("body")})`} stroke="#090b0f" strokeWidth="1.2" />
            <g transform={rot}>
              <path d={KNURL_PATH} stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
            </g>
            <circle cx="50" cy="50" r="28" fill={`url(#${id("cap")})`} stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
            <circle cx="50" cy="50" r="28" fill={`url(#${id("spec")})`} opacity="0.55" />
            <g transform={rot}>
              <rect x="48.4" y="17" width="3.2" height="16" rx="1.5" fill={accent} />
              <circle cx="50" cy="21" r="2.1" fill="#ffffff" opacity="0.85" />
            </g>
          </>
        )}
      </svg>
      <span className="vst-knob-lbl">{label}</span>
      {format && <span className="vst-knob-val">{text}</span>}
    </div>
  );
}
