"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useTick } from "./ticker";
import type { RouteKind, RhythmRoute, RhythmSource } from "@/lib/audio/rhythmBus";

// one colour per source (OKLCH, no pink): the scribble strip, the knob ring and the fader cap
export const SOURCE_STYLE: Record<RhythmSource, { glow: string }> = {
  drums: { glow: "oklch(72% 0.17 45)" },
  kick: { glow: "oklch(70% 0.19 35)" },
  snare: { glow: "oklch(76% 0.15 65)" },
  hat: { glow: "oklch(82% 0.12 85)" },
  bass: { glow: "oklch(70% 0.15 285)" },
  synth: { glow: "oklch(76% 0.12 205)" },
  voice: { glow: "oklch(84% 0.16 95)" },
  beat: { glow: "oklch(76% 0.17 150)" },
  bar: { glow: "oklch(76% 0.17 150)" },
  phrase8: { glow: "oklch(80% 0.15 110)" },
  phrase16: { glow: "oklch(80% 0.15 110)" },
};

// rotary knob: drag up/down, mouse wheel or arrow keys; 270 degrees of travel
export function Knob({ label, value, min, max, step, onChange, color }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; color: string }) {
  const frac = (value - min) / (max - min);
  const a = (-135 + frac * 270) * (Math.PI / 180);
  const set = (v: number) => onChange(Math.round(Math.min(max, Math.max(min, v)) / step) * step);
  const arc = (f: number) => {
    const t = (-135 + f * 270 - 90) * (Math.PI / 180);
    return `${22 + 17 * Math.cos(t)} ${22 + 17 * Math.sin(t)}`;
  };
  return (
    <div className="flex flex-col items-center gap-0.5">
      <svg
        width="44" height="44" viewBox="0 0 44 44" role="slider" tabIndex={0} aria-label={label}
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} className="cursor-ns-resize touch-none select-none rounded-full"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const y0 = e.clientY, v0 = value;
          const move = (m: PointerEvent) => set(v0 + ((y0 - m.clientY) / 120) * (max - min));
          const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        }}
        onWheel={(e) => set(value - Math.sign(e.deltaY) * step)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); set(value + step); }
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); set(value - step); }
        }}
      >
        <circle cx="22" cy="22" r="15" fill="#171717" stroke="#404040" />
        <path d={`M ${arc(0)} A 17 17 0 ${frac > 0.67 ? 1 : 0} 1 ${arc(Math.max(frac, 0.001))}`} stroke={color} strokeWidth="3" strokeLinecap="round" fill="none" />
        <line x1="22" y1="22" x2={22 + 11 * Math.sin(a)} y2={22 - 11 * Math.cos(a)} stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="hw-cap">{label} {Math.round(frac * 100)}</span>
    </div>
  );
}

// vertical VU meter: 12 segments, green then amber then red, lit from the bottom on every event
export function Meter({ read, on }: { read: () => number | undefined; on: boolean }) {
  const [lit, setLit] = useState(0); // lit segments, whole numbers: React skips the render when nothing changed
  useTick(() => {
    const t = read();
    setLit(on && t !== undefined ? Math.ceil(Math.max(0, 1 - (performance.now() - t) / 600) * 12) : 0);
  });
  return (
    <div className="flex h-[132px] w-3 flex-col-reverse gap-[2px] rounded-sm bg-black/60 p-[2px]" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => {
        const c = i >= 10 ? "oklch(65% 0.24 25)" : i >= 8 ? "oklch(80% 0.17 80)" : "oklch(75% 0.2 145)";
        const onSeg = lit > i;
        return <span key={i} className="flex-1 rounded-[1px]" style={{ background: onSeg ? c : "oklch(25% 0.01 240)" }} />;
      })}
    </div>
  );
}

// console fader (app/faders.css) with a mark at the unity position.
// Drag the cap (hold Shift for fine moves), click the groove, use the wheel or the arrow keys; double-click resets.
const LEN = 20; // the cap of .dj-fader-v, along the groove
export function Fader({ label, p, onP, display, color, unity, reset, height = 116 }: { label: string; p: number; onP: (p: number) => void; display: string; color: string; unity?: number; reset: number; height?: number }) {
  const set = (v: number) => onP(Math.min(1, Math.max(0, v)));
  const pos = (e: { clientY: number }, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return 1 - (e.clientY - r.top - LEN / 2) / (r.height - LEN);
  };
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="hw-cap">{label}</span>
      <div
        role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} aria-valuetext={display}
        className={`fd-hand dj-fader-v ${unity === undefined ? "" : "fd-rest"}`}
        style={{ height, "--fd-p": p, "--cap-ink": color, "--fd-rest": unity ?? 0 } as CSSProperties}
        onPointerDown={(e) => {
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          let last = e.clientY, cur = p;
          // a click on the groove jumps there; a click on the cap only starts the drag
          if (Math.abs(pos(e, el) - p) > 0.07) { cur = pos(e, el); set(cur); }
          const move = (m: PointerEvent) => {
            cur += ((last - m.clientY) / (height - LEN)) * (m.shiftKey ? 0.15 : 1);
            last = m.clientY;
            set(cur);
          };
          const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
        }}
        onDoubleClick={() => onP(reset)}
        onWheel={(e) => set(p - Math.sign(e.deltaY) * (e.shiftKey ? 0.01 : 0.04))}
        onKeyDown={(e) => {
          const st = e.shiftKey ? 0.01 : 0.04;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); set(p + st); }
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); set(p - st); }
          if (e.key === "Home") onP(reset);
        }}
      >
        <i className="fd-slot" /><i className="fd-cap" />
      </div>
      <span className="font-mono text-[10px] text-neutral-300">{display}</span>
    </div>
  );
}

// Vol: dB taper like a console, -60 dB to +12 dB, unity (0 dB) at 5/6 of the travel
export const VOL_MAX_DB = 12;
export const VOL_MIN_DB = -60;
export const volToP = (g: number) => (g <= 0.001 ? 0 : Math.min(1, Math.max(0, (20 * Math.log10(g) - VOL_MIN_DB) / (VOL_MAX_DB - VOL_MIN_DB))));
export const pToVol = (p: number) => (p <= 0.01 ? 0 : 10 ** ((VOL_MIN_DB + p * (VOL_MAX_DB - VOL_MIN_DB)) / 20));
export const volLabel = (g: number) => (g <= 0.001 ? "-∞ dB" : `${20 * Math.log10(g) >= 0 ? "+" : ""}${(20 * Math.log10(g)).toFixed(1)} dB`);

// the device a link drives: a name and a small drawing (keys, pads, knob, steps, speaker)
export const DEVICE: Record<RouteKind, { name: string; icon: "keys" | "pads" | "knob" | "steps" | "speaker" }> = {
  voices: { name: "Nappes (chœur, cordes…)", icon: "keys" },
  synth: { name: "Synthé DJ", icon: "keys" }, synth2: { name: "Synthé (module Global)", icon: "keys" }, plugin: { name: "DX7", icon: "keys" },
  sampler: { name: "Super-Sampler", icon: "pads" }, pad: { name: "Sampler", icon: "pads" }, drum: { name: "Boîte à rythmes", icon: "pads" },
  keypad: { name: "DJ Keys", icon: "pads" }, keyfx: { name: "DJ Keys", icon: "pads" },
  seqrec: { name: "Séquenceur", icon: "steps" }, rack: { name: "Rack", icon: "knob" }, rackpreset: { name: "Rack · préréglage", icon: "knob" }, djknob: { name: "Synthé DJ", icon: "knob" },
  stemduck: { name: "Stem du morceau", icon: "knob" }, stemfilter: { name: "Stem du morceau", icon: "knob" }, stemsend: { name: "Stem du morceau", icon: "knob" }, stemfx: { name: "Stem du morceau", icon: "knob" },
  filter: { name: "Filtre du deck", icon: "knob" }, duck: { name: "Volume du deck", icon: "knob" }, sfx: { name: "Effets sonores", icon: "speaker" },
};
export function DeviceIcon({ kind }: { kind: RouteKind }) {
  const c = { stroke: "currentColor", strokeWidth: 1.3, fill: "none" } as const;
  const i = DEVICE[kind].icon;
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true" className="shrink-0 text-neutral-300">
      <rect x="1" y="1" width="26" height="18" rx="3" {...c} />
      {i === "keys" && <><path d="M7 1v18M13 1v18M19 1v18" {...c} /><path d="M5 1h4v10H5zM11 1h4v10h-4zM17 1h4v10h-4z" fill="currentColor" /></>}
      {i === "pads" && <><rect x="4" y="4" width="6" height="5" {...c} /><rect x="11" y="4" width="6" height="5" {...c} /><rect x="18" y="4" width="6" height="5" {...c} /><rect x="4" y="11" width="6" height="5" {...c} /><rect x="11" y="11" width="6" height="5" {...c} /><rect x="18" y="11" width="6" height="5" {...c} /></>}
      {i === "knob" && <><circle cx="14" cy="10" r="6" {...c} /><path d="M14 10l3-4" {...c} /></>}
      {i === "steps" && <><path d="M4 14h4v-4h4v4h4v-6h4v6h4" {...c} /></>}
      {i === "speaker" && <><circle cx="14" cy="10" r="5" {...c} /><circle cx="14" cy="10" r="1.5" fill="currentColor" /></>}
    </svg>
  );
}

export function RouteCard(props: {
  r: RhythmRoute;
  sourceLabel: string;
  targetLabel: string;
  readFire: () => number | undefined;
  onToggle: () => void;
  onAmount: (v: number) => void;
  onLevel: (v: number) => void;
  onRemove: () => void;
  onDuplicate?: () => void;
  onCopyOther?: () => void;
  otherLabel?: string;
  children?: ReactNode;
}) {
  const { r, sourceLabel, targetLabel, readFire, onToggle, onAmount, onLevel, onRemove, onDuplicate, onCopyOther, otherLabel, children } = props;
  const color = SOURCE_STYLE[r.source].glow;

  return (
    <article
      className={`relative flex w-[176px] shrink-0 hw-group flex-col gap-2 p-2 ${r.on ? "" : "opacity-80 saturate-50"}`}
      style={{ borderTop: `3px solid ${color}` }}
    >

      {/* the source, then the device it drives */}
      <div className="hw-cap flex items-center justify-center gap-1.5 text-center">
        {sourceLabel}
        {r.kind === "rackpreset" && r.hold && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Hold"><title>Hold : le préréglage reste</title><path d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9h-2zM9 7a3 3 0 0 1 6 0v2H9V7z" /></svg>
        )}
        {r.kind === "rackpreset" && r.alt && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={`Alterne avec ${r.alt}`}><title>{`Alterne avec ${r.alt}`}</title><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" /></svg>
        )}
      </div>
      <div className="hw-screen flex items-center gap-1.5 px-2 py-1.5">
        <DeviceIcon kind={r.kind} />
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[10px] text-neutral-400" title={DEVICE[r.kind].name}>{DEVICE[r.kind].name}</span>
          <span className="truncate text-xs text-neutral-100" title={targetLabel}>{targetLabel}</span>
        </div>
      </div>

      {/* VU meter and the Force fader side by side */}
      <div className="flex items-stretch justify-center gap-2 py-1">
        <Meter read={readFire} on={r.on} />
        <Fader label="Force" p={(r.amount - 0.1) / 0.9} onP={(p) => onAmount(Math.round((0.1 + p * 0.9) * 100) / 100)} display={`${Math.round(r.amount * 100)} %`} color={color} reset={0.67} height={132} />
        <Fader label="Vol" p={volToP(r.level ?? 1)} onP={(p) => onLevel(pToVol(p))} display={volLabel(r.level ?? 1)} color="oklch(82% 0.03 240)" unity={volToP(1)} reset={volToP(1)} height={132} />
      </div>

      {/* on or off, and delete */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button" role="switch" aria-checked={r.on}
          aria-label={r.on ? "Couper la liaison" : "Activer la liaison"}
          onClick={onToggle}
          className="hw-btn hw-switch w-full"
        >
          {r.on ? "Marche" : "Arrêt"}
        </button>
        <div className="flex gap-1.5">
          {onDuplicate && (
            <button type="button" onClick={onDuplicate} aria-label="Dupliquer la liaison" title="Dupliquer la liaison" className="hw-btn flex flex-1 items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
            </button>
          )}
          {onCopyOther && (
            <button type="button" onClick={onCopyOther} aria-label={`Copier vers le deck ${otherLabel}`} title={`Copier vers le deck ${otherLabel}`} className="hw-btn flex flex-1 items-center justify-center">
              →{otherLabel}
            </button>
          )}
          <button data-danger type="button" onClick={onRemove} aria-label="Supprimer la liaison" className="hw-btn flex flex-1 items-center justify-center">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 18L18 6M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        </div>
      </div>

      {children && (
        <details>
          <summary className="hw-cap min-h-8 cursor-pointer">Réglages</summary>
          <div className="mt-1">{children}</div>
        </details>
      )}
    </article>
  );
}

export function PresetPicker(props: {
  groups: { title: string; items: { label: string; hint?: string }[] }[];
  onPick: (group: number, item: number, side: "A" | "B") => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"A" | "B">("A");

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="hw-go flex items-center gap-2 self-start px-5"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Nouvelle liaison
      </button>

      {open && (
        <div className={`hw-group p-3 ${props.compact ? "max-w-xs" : ""}`}>
          <div className="prep-seg mb-3 !flex">
            <button
              type="button"
              onClick={() => setSide("A")}
              aria-pressed={side === "A"}
              className="flex-1"
            >
              Deck A
            </button>
            <button
              type="button"
              onClick={() => setSide("B")}
              aria-pressed={side === "B"}
              className="flex-1"
            >
              Deck B
            </button>
          </div>

          {props.groups.map((group, groupIndex) => (
            <div key={groupIndex} className="mb-4">
              <h3 className="hw-cap mb-2">
                {group.title}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {group.items.map((item, itemIndex) => (
                  <button
                    type="button"
                    key={itemIndex}
                    onClick={() => props.onPick(groupIndex, itemIndex, side)}
                    className="hw-btn p-2 text-left"
                  >
                    <div className="text-sm">{item.label}</div>
                    {item.hint && (
                      <div className="text-[11px] text-neutral-400">{item.hint}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="hw-btn px-3"
          >
            Fermer
          </button>
        </div>
      )}
    </div>
  );
}
