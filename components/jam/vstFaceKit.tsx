"use client";
// What the 33 front panels are built from: knobs, sliders, rockers, selectors, displays, keys. Each part holds one real setting of the
// engine (its name is in data-p, scripts/check-faces.tsx turns them all and listens); how it looks belongs to the instrument (vstFace.css).
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { VstInstance } from "@/lib/audio/vstCore";
import { controlOf, fromNorm, shown, toggleWave, toNorm, typedValue, wavesOn, WAVE_NAME, type NumKey } from "@/lib/vstControls";
import { patchFor, waveTable, WAVE_N, type Patch } from "@/lib/vstModels";
import type { VstParams, VstPreset, WaveTableId } from "@/lib/vstPresets";
import { noteName } from "@/lib/sampleFont";
import { useFrameLoop } from "../frameLoop";

export interface Unit {
  v: VstInstance;
  p: Patch; // every value, as it is heard
  list: readonly VstPreset[]; // its sounds, the ones kept by the user included
  set: (patch: Partial<VstParams>) => void;
  load: (id: string) => void;
  on: (m: number, vel?: number) => void;
  off: (m: number) => void;
  redo: () => void; // the instance changed: draw again
  wide: boolean; // room for four octaves
  slim: boolean; // long narrow keys, two octaves more
  write: number; // the step the keys are written into, -1: they only play
  setWrite: (i: number) => void;
  sample?: () => void; // opens the place where a sound is taken from the user's own songs
}
const Ctx = createContext<Unit | null>(null);
export const UnitProvider = Ctx.Provider;
export const useUnit = () => useContext(Ctx)!;
const clamp1 = (x: number) => Math.max(0, Math.min(1, x));
const css = (o: Record<string, string | number>) => o as CSSProperties;
export const nameOf = (u: Unit) => (u.v.sound ? u.v.sound.name : u.list.find((s) => s.id === u.v.presetId)?.name ?? "Réglage libre");
export const placeOf = (u: Unit) => u.list.findIndex((s) => s.id === u.v.presetId);
const loaded = (u: Unit, k: NumKey) => { const s = u.list.find((x) => x.id === u.v.presetId); return shown(patchFor(u.v.vst, s?.params ?? u.v.params), k); }; // where the sound had it

// ---------- what turns ----------
// Drag up or down (shift: finer), arrows, wheel once it has been touched, double click: back to where the sound had it
function useTurn(n: number, set: (n: number) => void, home: () => void, steps: number) {
  const root = useRef<HTMLDivElement>(null), drag = useRef<{ y: number; n: number } | null>(null), live = useRef({ n, set });
  useEffect(() => { live.current = { n, set }; });
  useEffect(() => {
    const el = root.current; let acc = 0; if (!el) return;
    const h = (e: WheelEvent) => {
      if (document.activeElement !== el) return; // the page keeps scrolling over a knob nobody touched
      e.preventDefault(); const { n: at, set: go } = live.current; if (!steps) { go(clamp1(at - Math.max(-60, Math.min(60, e.deltaY)) * (e.shiftKey ? 0.0002 : 0.0009))); return; }
      acc -= e.deltaY; if (Math.abs(acc) > 36) { go(clamp1(at + Math.sign(acc) / steps)); acc = 0; }
    };
    el.addEventListener("wheel", h, { passive: false }); return () => el.removeEventListener("wheel", h);
  }, [steps]);
  const end = () => { drag.current = null; };
  return {
    ref: root, tabIndex: 0, role: "slider", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(n * 100),
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, n }; },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (d) set(clamp1(d.n + (d.y - e.clientY) / (e.shiftKey ? 700 : steps ? Math.max(60, steps * 16) : 170))); },
    onPointerUp: end, onPointerCancel: end, onDoubleClick: home,
    onKeyDown: (e: KeyboardEvent) => {
      const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; const to = e.key === "Home" ? 0 : e.key === "End" ? 1 : s ? clamp1(n + s * (steps ? 1 / steps : e.shiftKey ? 0.004 : 0.02)) : null;
      if (to !== null) { e.preventDefault(); set(to); }
    },
  };
}
export interface Look { t?: ReactNode; s?: "s" | "m" | "l" | "xl"; c?: string }
// a knob on any value between 0 and 1
export function Kv({ n, set, home, say, fr, steps = 0, name, t, s = "m", c = "", d, at, children }: Look & { n: number; set: (n: number) => void; home?: () => void; say: string; fr: string; steps?: number; name?: string; d?: string; at?: (value: number) => number; children?: ReactNode }) {
  const turn = useTurn(n, set, home ?? (() => {}), steps), [typing, setTyping] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  const typed = (keep: boolean) => { const x = keep && at && typing ? typedValue(typing, say) : null; setTyping(null); const to = x === null ? NaN : at!(x); if (Number.isFinite(to)) set(clamp1(to)); };
  return (
    <div ref={box} className={`vk ${c}`} data-s={s}>
      <div {...turn} onKeyDown={(e) => { if (at && /^[\d\-.,]$/.test(e.key) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); setTyping(e.key); } else turn.onKeyDown(e); }} className="vk-k" data-p={d} data-v={say} aria-label={`${name ?? (typeof t === "string" ? t : "")} : ${fr}`} aria-valuetext={say} title={`${fr} · ${say}${at ? " · tape un nombre pour la valeur exacte" : ""}`} style={css({ "--a": `${(-135 + 270 * n).toFixed(1)}deg`, "--n": n.toFixed(3) })} />
      {typing !== null && <input className="vk-type" autoFocus inputMode="decimal" aria-label={`${fr}, valeur exacte`} value={typing} onChange={(e) => setTyping(e.target.value)} onBlur={() => typed(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key !== "Enter" && e.key !== "Escape") return; typed(e.key === "Enter"); box.current?.querySelector<HTMLElement>(".vk-k")?.focus(); }} />}
      {children}{t !== undefined && <span className="vk-t">{t}</span>}
    </div>
  );
}
export function useParam(k: NumKey) {
  const u = useUnit(), v = shown(u.p, k), c = controlOf(k);
  return { n: toNorm(k, v), say: c.say(v), fr: c.fr, steps: c.step ? Math.round((c.max - c.min) / c.step) : 0, d: k, at: (x: number) => toNorm(k, x), set: (x: number) => u.set({ [k]: fromNorm(k, x) } as Partial<VstParams>), home: () => u.set({ [k]: loaded(u, k) } as Partial<VstParams>) };
}
// a knob, a slider on one setting
export function K({ p, ...look }: Look & { p: NumKey }) { return <Kv {...useParam(p)} {...look} />; }
export function F({ p, h, t, c = "" }: Look & { p: NumKey; h?: boolean }) { return <Fv {...useParam(p)} h={h} t={t} c={c} />; }
export function Fv({ n, set, home, say, fr, steps = 0, d, h, t, c = "", name }: Look & { n: number; set: (n: number) => void; home?: () => void; say: string; fr: string; steps?: number; d?: string; h?: boolean; name?: string; at?: unknown }) {
  return (
    <div className={`vf-f ${h ? "vf-h" : ""} ${c}`} style={css({ "--n": n })}>
      <span className="vf-r" data-v={say}><input type="range" className={h ? undefined : "fd-v"} min={0} max={1000} step={steps ? Math.round(1000 / steps) : 1} value={Math.round(n * 1000)} data-p={d} title={`${fr} · ${say}`} aria-label={`${name ?? (typeof t === "string" ? t : "")} : ${fr}`} aria-valuetext={say} onChange={(e) => set(+e.target.value / 1000)} onDoubleClick={home} /></span>
      {t !== undefined && <span className="vk-t">{t}</span>}
    </div>
  );
}
// the two oscillators each with its own volume: together they are mix (how loud) and morph (which one)
export function useVolumes() {
  const u = useUnit(), g = u.p.mix, a = g * Math.cos(u.p.morph * 1.5708), b = g * Math.sin(u.p.morph * 1.5708);
  const put = (x: number, y: number) => { const m = Math.hypot(x, y); u.set({ mix: Math.min(1, m), morph: m < 0.001 ? u.p.morph : Math.atan2(y, x) / 1.5708 }); };
  const say = (x: number) => `${Math.round(x * 100)} %`;
  return { a: { n: clamp1(a), say: say(a), fr: "Volume de l'oscillateur 1", d: "mix", set: (x: number) => put(x, b) }, b: { n: clamp1(b), say: say(b), fr: "Volume de l'oscillateur 2", d: "morph", set: (x: number) => put(a, x) } };
}

// ---------- what one presses ----------
export function Bt({ on, go, t, fr, c = "", d }: { on?: boolean; go: () => void; t?: ReactNode; fr: string; c?: string; d?: string }) {
  return <button type="button" className={`vb ${c}`} aria-pressed={on} title={fr} aria-label={typeof t === "string" && t ? `${t} : ${fr}` : fr} data-p={d} onClick={go}><i aria-hidden="true" /><span>{t}</span></button>;
}
// on or off: it finds its level again
export function On({ p, to, t, fr, c }: { p: NumKey; to: number; t?: ReactNode; fr?: string; c?: string }) {
  const u = useUnit(), v = shown(u.p, p), rest = p === "track" || p === "drift" ? 0 : controlOf(p).min, on = v > rest + 0.01, last = useRef(to);
  useEffect(() => { if (on) last.current = v; });
  return <Bt on={on} go={() => u.set({ [p]: on ? rest : last.current } as Partial<VstParams>)} t={t} fr={fr ?? controlOf(p).fr} c={c} d={p} />;
}
// one value out of a few
export type Choice<V> = [V, ReactNode, string?];
export function B<P extends keyof VstParams & keyof Patch>({ p, o, c = "", b = "", t, fr }: { p: P; o: Choice<Patch[P]>[]; c?: string; b?: string; t?: ReactNode; fr: string }) {
  const u = useUnit(), v = u.p[p];
  return <div className={`vg ${c}`} role="group" aria-label={fr}>{t !== undefined && <span className="vk-t">{t}</span>}<div>{o.map(([val, lab, say]) => <Bt key={String(val)} on={typeof v === "number" && typeof val === "number" ? Math.abs(v - val) < 0.02 : v === val} go={() => u.set({ [p]: val } as Partial<VstParams>)} t={lab} fr={say ?? `${fr} : ${typeof lab === "string" ? lab : String(val)}`} c={b} d={p as string} />)}</div></div>;
}
const SHAPE: Record<WaveTableId, string> = {
  saw: "M2 13L12 3V13L22 3V13", supersaw: "M2 13L8 3V13L14 3V13L20 3V13M5 13L11 3V13L17 3V13L22 5", square: "M2 13V3H9V13H16V3H22V13", triangle: "M2 13L7 3L13 13L18 3L22 11", bell: "M2 8C4 -1 6 -1 8 8S11 13 12 8S14 5 15 8S17 9.500 18 8S20 7.500 22 8",
  formant: "M2 8C3 1 5 1 6 8S8 12 9 6S11 3 12 8S14 15 16 8S18 4 19 8S21 10 22 8", organ: "M2 8Q4.500 -1 7 8T12 8T17 8T22 8", metallic: "M2 8L4 3L5 12L7 5L9 14L10 2L12 10L14 4L15 13L17 6L19 11L20 3L22 8",
};
export const Wave = ({ w }: { w: WaveTableId }) => <svg className="vw-i" viewBox="0 0 24 16" aria-hidden="true"><path d={SHAPE[w]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
export const SHAPES = (...w: WaveTableId[]): Choice<WaveTableId>[] => w.map((x) => [x, <Wave key={x} w={x} />, WAVE_NAME[x]]);
// a switch per wave: two can sound together
export function Waves({ o, b = "", c = "", t }: { o: [WaveTableId, ReactNode?][]; b?: string; c?: string; t?: ReactNode }) {
  const u = useUnit(), on = wavesOn(u.p);
  return <div className={`vg ${c}`} role="group" aria-label="Formes d'onde">{t !== undefined && <span className="vk-t">{t}</span>}<div>{o.map(([w, lab]) => <Bt key={w} on={on.includes(w)} go={() => u.set(toggleWave(u.p, w))} t={lab ?? <Wave w={w} />} fr={`${WAVE_NAME[w]} : allume ou éteint cette onde (deux à la fois)`} c={b} d="wave" />)}</div></div>;
}
// the pictures of a pointer knob, one every ten degrees so that the light stays put; the page turns what is left
const frameOf = (a: number) => { const f = Math.round(a / 10), k = ((f % 36) + 36) % 36; return { "--fx": `${(k % 6) * 20}%`, "--fy": `${Math.floor(k / 6) * 20}%`, "--fr": `${(a - f * 10).toFixed(1)}deg` }; };
// a pointer knob with its positions printed around it
export function Sel<V extends string | number>({ v, o, set, fr, d, t, s = "m", c = "", spread }: Look & { v: V; o: Choice<V>[]; set: (v: V) => void; fr: string; d?: string; spread?: number }) {
  const n = o.length, i = Math.max(0, o.findIndex(([x]) => x === v)), arc = spread ?? Math.min(270, (n - 1) * 45), at = (k: number) => -arc / 2 + (n > 1 ? (arc * k) / (n - 1) : 0), lab = o[i]?.[2] ?? String(o[i]?.[1] ?? "");
  const turn = useTurn(n > 1 ? i / (n - 1) : 0, (x) => set(o[Math.round(x * (n - 1))][0]), () => {}, Math.max(1, n - 1));
  return (
    <div className={`vk ve ${c}`} data-s={s}>
      <div className="ve-d">
        <div {...turn} className="vk-k" data-p={d} data-v={lab} aria-label={`${typeof t === "string" ? t : ""} : ${fr}`} aria-valuetext={lab} title={`${fr} · ${lab}`} style={css({ "--a": `${at(i)}deg`, ...frameOf(at(i)) })} />
        {o.map(([x, l, say], k) => <button type="button" tabIndex={-1} key={String(x)} className="ve-l" data-on={k === i || undefined} title={say} aria-label={say ?? String(x)} onClick={() => set(x)} style={css({ "--x": Math.sin((at(k) * Math.PI) / 180).toFixed(3), "--y": (-Math.cos((at(k) * Math.PI) / 180)).toFixed(3) })}>{l}</button>)}
      </div>
      {t !== undefined && <span className="vk-t">{t}</span>}
    </div>
  );
}
export function Pick<P extends keyof VstParams & keyof Patch>({ p, ...x }: Look & { p: P; o: Choice<Patch[P] & (string | number)>[]; fr: string; spread?: number }) { const u = useUnit(); return <Sel v={u.p[p] as Patch[P] & (string | number)} set={(v) => u.set({ [p]: v } as Partial<VstParams>)} d={p as string} {...x} />; }

// ---------- a stick, a pad: two settings under one finger ----------
export function Pad2({ x, y, c = "", children, fr }: { x: NumKey; y: NumKey; c?: string; children?: ReactNode; fr: string }) {
  const u = useUnit(), a = toNorm(x, u.p[x]), b = toNorm(y, u.p[y]), put = (i: number, j: number) => u.set({ [x]: fromNorm(x, i), [y]: fromNorm(y, j) } as Partial<VstParams>), down = useRef(false);
  const aim = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); put(clamp1((e.clientX - r.left) / r.width), clamp1(1 - (e.clientY - r.top) / r.height)); };
  return (
    <div className={`vp ${c}`} role="slider" tabIndex={0} data-p={x} data-p2={y} aria-label={fr} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a * 100)} aria-valuetext={`${Math.round(a * 100)} %, ${Math.round(b * 100)} %`} title={fr} style={css({ "--x": a.toFixed(3), "--y": (1 - b).toFixed(3) })}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = true; aim(e); }} onPointerMove={(e) => { if (down.current) aim(e); }} onPointerUp={() => { down.current = false; }} onPointerCancel={() => { down.current = false; }} onDoubleClick={() => put(toNorm(x, loaded(u, x)), toNorm(y, loaded(u, y)))}
      onKeyDown={(e) => { const s = e.shiftKey ? 0.01 : 0.04, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) { e.preventDefault(); put(clamp1(a + m[0]), clamp1(b + m[1])); } }}>
      {children}<i aria-hidden="true" />
    </div>
  );
}

// ---------- red numbers ----------
// the segments that are off can still be seen behind the glass
const SEG_PATHS: readonly [string, string, string, string, string, string, string] = [
  "1.5,0.5 10.5,0.5 10.5,2.7 1.5,2.7",
  "10.5,3.2 12.7,3.2 12.7,8.8 10.5,8.8",
  "10.5,11.2 12.7,11.2 12.7,16.8 10.5,16.8",
  "1.5,17.3 10.5,17.3 10.5,19.5 1.5,19.5",
  "0,11.2 2.2,11.2 2.2,16.8 0,16.8",
  "0,3.2 2.2,3.2 2.2,8.8 0,8.8",
  "1.5,8.9 10.5,8.9 10.5,11.1 1.5,11.1",
];

const SEG_ON: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  "-": "g",
  " ": "",
};

export function Seg({ t }: { t: string }) {
  const chars = Array.from(t);
  for (const c of chars) {
    if (c !== "." && !(c in SEG_ON)) {
      return <>{t}</>;
    }
  }

  const digits: { c: string; dot: boolean }[] = [];
  for (const c of chars) {
    if (c === "." && digits.length > 0) {
      digits[digits.length - 1].dot = true;
    } else {
      digits.push({ c, dot: false });
    }
  }

  const n = digits.length;
  const segNames = ["a", "b", "c", "d", "e", "f", "g"] as const;

  return (
    <>
      <svg className="seg" viewBox={`0 0 ${16 * n + 1} 22`} aria-hidden="true">
        {digits.map((d, i) => {
          const lit = SEG_ON[d.c] ?? "";
          return (
            <g key={i} transform={`translate(${16 * i + 1.5} 1) skewX(-6)`}>
              {segNames.map((name, j) => (
                <polygon
                  key={name}
                  points={SEG_PATHS[j]}
                  data-on={lit.includes(name) || undefined}
                />
              ))}
              <circle
                key="dot"
                cx={13.6}
                cy={19}
                r={1.1}
                data-on={d.dot || undefined}
              />
            </g>
          );
        })}
      </svg>
      <span className="sr-only">{t}</span>
    </>
  );
}

// ---------- cords ----------
// A patch field drawn in w x h. from: the sources; to: [setting, level when plugged, x, y, name, which source]. A click plugs the cord or takes it out
export function Patch({ w, h, from, to, c = "", children }: { w: number; h: number; from: [number, number][]; to: [NumKey, number, number, number, string, number?][]; c?: string; children?: ReactNode }) {
  const u = useUnit(), last = useRef<Partial<Record<NumKey, number>>>({}), pos = (x: number, y: number) => ({ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }), on = to.filter(([p]) => u.p[p] > 0.01);
  useEffect(() => { for (const [p] of on) last.current[p] = u.p[p]; });
  return (
    <div className={`vc ${c}`} role="group" aria-label="Câbles : qui fait bouger quoi" style={{ aspectRatio: `${w} / ${h}` }}>
      {children}{from.map(([x, y]) => <i className="vc-j" key={`${x} ${y}`} style={pos(x, y)} />)}
      {to.map(([p, level, x, y, t]) => <button type="button" key={p} className="vc-j" data-p={p} aria-pressed={on.some(([q]) => q === p)} title={`${controlOf(p).fr}. Un clic branche ou débranche le câble.`} aria-label={`${t} : ${controlOf(p).fr}`} style={pos(x, y)} onClick={() => u.set({ [p]: u.p[p] > 0.01 ? 0 : last.current[p] || level } as Partial<VstParams>)} />)}
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">{on.map(([p, , x, y, , k = 0]) => { const [a, b] = from[k], i = to.findIndex(([q]) => q === p), sag = Math.max(18, Math.min(h - Math.max(y, b) + 26, 22 + Math.abs(x - a) * 0.2 + i * 4)), d = `M${a} ${b}C${a + (x - a) * 0.12} ${b + sag} ${x - (x - a) * 0.12} ${y + sag} ${x} ${y}`; return <g key={p} className="vc-c" data-i={i}><path d={d} /><path d={d} /><path d={d} /><path d={d} />{[[x, y], [a, b]].map(([m, n]) => <g key={`${m} ${n}`} className="vc-p" transform={`translate(${m} ${n})`}><circle r="10.5" /><circle r="6.6" /><circle cx="-1.6" cy="-2.2" r="2" /></g>)}</g>; })}</svg>
    </div>
  );
}
// a felt strip: the finger bends the note from where it lands, and lets it come back
export function Ribbon({ t }: { t?: string }) {
  const { v, redo } = useUnit(), at = useRef<number | null>(null), bend = (x: number) => { v.setPitchBend(x); redo(); }, end = () => { at.current = null; bend(0); };
  return <div className="vn" role="slider" tabIndex={0} aria-label="Ruban : la hauteur suit le doigt" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(v.pitchBend * 100)} title={`Ruban : glisse le doigt pour plier la note, ± ${v.pitchBendRange} demi-tons`} style={css({ "--x": (v.pitchBend + 1) / 2 })}
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at.current = e.clientX; }} onPointerMove={(e) => { if (at.current !== null) bend(Math.max(-1, Math.min(1, ((e.clientX - at.current) / e.currentTarget.clientWidth) * 3))); }} onPointerUp={end} onPointerCancel={end} onBlur={end} onKeyDown={(e) => { const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key]; if (d) { e.preventDefault(); bend(Math.max(-1, Math.min(1, v.pitchBend + d))); } }}>{t && <span>{t}</span>}<i aria-hidden="true" /></div>;
}

// ---------- the layout ----------
export function S({ t, c = "", f, children }: { t?: ReactNode; c?: string; f?: number; children: ReactNode }) { return <section className={`vs ${c}`} style={f ? { flexGrow: f } : undefined}>{t !== undefined && <div className="vs-t">{t}</div>}<div className="vs-c">{children}</div></section>; }
export const R = ({ c = "", children }: { c?: string; children: ReactNode }) => <div className={`vr ${c}`}>{children}</div>;
export const G = ({ c = "", children }: { c?: string; children: ReactNode }) => <div className={`vu ${c}`}>{children}</div>; // a column

// ---------- the sounds of the instrument, on its own buttons ----------
export function useSounds() {
  const u = useUnit(), i = placeOf(u), n = u.list.length;
  return { i, n, name: nameOf(u), go: (k: number) => { const s = u.list[((k % n) + n) % n]; if (s) u.load(s.id); }, at: (k: number) => u.list[k] };
}
// n buttons for the sounds from `from` on. label: what is printed on each
export function Prog({ n = 8, from = 0, c = "", b = "", label }: { n?: number; from?: number; c?: string; b?: string; label?: (k: number, s: VstPreset | undefined) => ReactNode }) {
  const s = useSounds();
  return <div className={`vg ${c}`} role="group" aria-label="Sons"><div>{Array.from({ length: n }, (_, k) => { const x = s.at(from + k); return <button type="button" key={k} className={`vb ${b}`} disabled={!x} aria-pressed={s.i === from + k} title={x ? `Son ${from + k + 1} : ${x.name}` : "Pas de son ici"} aria-label={x ? `Son ${from + k + 1} : ${x.name}` : `${from + k + 1}, vide`} onClick={() => s.go(from + k)}><i aria-hidden="true" /><span>{label ? label(k, x) : k + 1}</span></button>; })}</div></div>;
}
export const Next = ({ d, t, c }: { d: 1 | -1; t: ReactNode; c?: string }) => { const s = useSounds(); return <Bt go={() => s.go(s.i + d)} t={t} fr={d > 0 ? "Son suivant" : "Son précédent"} c={c} />; };
export const two = (n: number) => String(Math.max(0, n)).padStart(2, "0");

// a menu of the system: for the instruments that are software
export function Menu<P extends keyof VstParams & keyof Patch>({ p, o, fr, c = "" }: { p: P; o: Choice<Patch[P] & string>[]; fr: string; c?: string }) {
  const u = useUnit(); return <select className={`vz ${c}`} data-p={p as string} value={String(u.p[p])} aria-label={fr} title={fr} onChange={(e) => u.set({ [p]: e.target.value } as Partial<VstParams>)}>{o.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
}
export const NAMES = (Object.keys(SHAPE) as WaveTableId[]).map((w): Choice<WaveTableId> => [w, WAVE_NAME[w]]);
// the number of a sound typed on a keypad: 1 then 2 gives 12 when there are that many
export function Keypad({ c = "", b = "" }: { c?: string; b?: string }) {
  const s = useSounds(), was = useRef(0);
  const hit = (d: number) => { const n = was.current * 10 + d, k = n >= 1 && n <= s.n ? n : d; was.current = k * 10 > s.n ? 0 : k; if (k >= 1 && k <= s.n) s.go(k - 1); };
  return <div className={`vq ${c}`} role="group" aria-label="Numéro du son">{[7, 8, 9, 4, 5, 6, 1, 2, 3, 0].map((d) => <Bt key={d} go={() => hit(d)} t={String(d)} fr={`Son numéro ${d}, ou deuxième chiffre`} c={b} />)}</div>;
}
// one knob for several settings at once. The first one tells where it stands
export function useMacro(fr: string, ...on: [NumKey, number, number][]) {
  const u = useUnit(), [k, a, b] = on[0], n = clamp1((toNorm(k, shown(u.p, k)) - a) / (b - a));
  return { n, fr, d: k, say: `${Math.round(n * 100)} %`, set: (x: number) => u.set(Object.fromEntries(on.map(([q, lo, hi]) => [q, fromNorm(q, lo + (hi - lo) * x)])) as Partial<VstParams>) };
}

// ---------- pictures of the sound ----------
function fit(cv: HTMLCanvasElement): CanvasRenderingContext2D | null { const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (!w || !h) return null; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext("2d"); g?.setTransform(r, 0, 0, r, 0, 0); return g; }
// the waves themselves, in perspective: from A at the front to B at the back, the one that is heard lit
export function Mountains({ c = "", n = 14, a, b, fr = "La table d'ondes de ce son" }: { c?: string; n?: number; a?: WaveTableId; b?: WaveTableId; fr?: string }) {
  const u = useUnit(), cv = useRef<HTMLCanvasElement>(null), { src, wave, waveB, morph } = u.p, A = a ?? wave, Z = b ?? waveB;
  useEffect(() => {
    const el = cv.current, g = el && fit(el); if (!el || !g) return; const W = el.clientWidth, H = el.clientHeight, st = getComputedStyle(el), base = (w: WaveTableId) => (w === "supersaw" ? "saw" : w); g.clearRect(0, 0, W, H);
    const P = src === "ppg", x = P ? waveTable(`ppg:${A}`) : waveTable(base(A)), y = P ? x : waveTable(base(Z)), N = 96, at = P ? morph * 0.999 : a ? 0 : morph, lit = Math.round(at * (n - 1)), dx = W * 0.2, dy = H * 0.46, sx = W - dx - 6, sy = H * 0.2;
    for (let k = n - 1; k >= 0; k--) { // the far ones first
      const m = k / (n - 1), ox = 3 + dx * m, oy = H - sy - 3 - dy * m; g.beginPath();
      for (let i = 0; i <= N; i++) { const q = i / N, v = P ? x[Math.min(31, Math.floor(m * 31.99)) * 128 + (Math.floor(q * 127.9) & 127)] : (() => { const j = Math.floor(q * (WAVE_N - 1)) + 4 * WAVE_N + 4; return x[j] * (1 - m) + y[j] * m; })(); const X = ox + q * sx, Y = oy - v * sy; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
      g.strokeStyle = k === lit ? st.getPropertyValue("--lit") || "white" : st.color; g.globalAlpha = k === lit ? 1 : 0.28 + 0.4 * (1 - m); g.lineWidth = k === lit ? 2 : 1; g.stroke();
    }
    g.globalAlpha = 1;
  }, [src, A, Z, morph, n, a]);
  return <canvas ref={cv} className={`vm ${c}`} role="img" aria-label={fr} />;
}
// what is heard now: the wave of the output, or its spectrum
export function Scope({ c = "", bars, fr = "Le son qui sort" }: { c?: string; bars?: boolean; fr?: string }) {
  const u = useUnit(), cv = useRef<HTMLCanvasElement>(null), idle = useRef(false);
  useFrameLoop(cv, () => {
    const el = cv.current; if (!el) return; const W = el.clientWidth, H = el.clientHeight, x = bars ? null : u.v.readScope(), y = bars ? u.v.readSpectrum() : null, loud = x ? x.some((v) => Math.abs(v) > 0.002) : y!.some((v) => v > 4);
    if (!loud && idle.current) return; idle.current = !loud; const g = fit(el); if (!g) return; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = getComputedStyle(el).color; g.lineWidth = 1.5;
    if (y) { const n = 24, w = W / n; for (let i = 0; i < n; i++) { const v = y[Math.floor(2 + (i / n) ** 1.8 * 170)] / 255; g.fillRect(i * w + 1, H - 1 - v * (H - 2), w - 2, Math.max(1, v * (H - 2))); } return; }
    let s = 0; while (s < 120 && !(x![s] <= 0 && x![s + 1] > 0)) s++; g.beginPath(); for (let i = 0; i < 128; i++) { const X = (i / 127) * W, Y = H / 2 - Math.max(-1, Math.min(1, x![s + i] * 1.5)) * (H / 2 - 2); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.stroke();
  }, 24);
  return <canvas ref={cv} className={`vo ${c}`} role="img" aria-label={fr} />;
}
// attack, decay, sustain, release as a drawing
export function Env({ f, c = "" }: { f?: boolean; c?: string }) {
  const { p } = useUnit(), at = (k: NumKey) => toNorm(k, shown(p, k)), a = at(f ? "fAttack" : "attack") * 24, d = a + 4 + at(f ? "fDecay" : "aDecay") * 30, s = 37 - at(f ? "fSustain" : "aSustain") * 33, r = 78 + at("release") * 20;
  return <svg className={`vv ${c}`} viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Enveloppe"><path d={`M1 38L${1 + a} 4Q${a + 2} ${s} ${d} ${s}H78Q${78 + (r - 78) * 0.3} 37 ${r} 38`} vectorEffect="non-scaling-stroke" /></svg>;
}
// the filter: what goes through
export function Curve({ c = "" }: { c?: string }) {
  const { p } = useUnit(), x0 = toNorm("cutoff", p.cutoff) * 100, q = toNorm("resonance", p.resonance), up = 22 - q * 19, m = p.filterMode;
  const low = `M0 22H${Math.max(0, x0 - 16)}Q${x0 - 5} 22 ${x0} ${up}Q${x0 + 3} ${up + 4} ${x0 + 15} 40`, high = `M${x0 - 15} 40Q${x0 - 3} ${up + 4} ${x0} ${up}Q${x0 + 5} 22 ${Math.min(100, x0 + 16)} 22H100`, band = `M${x0 - 22} 40Q${x0 - 5} ${up + 10} ${x0} ${up}Q${x0 + 5} ${up + 10} ${x0 + 22} 40`;
  return <svg className={`vv ${c}`} viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Courbe du filtre"><path d={m === "lowpass" ? low : m === "highpass" ? high : band} vectorEffect="non-scaling-stroke" /></svg>;
}
// a needle or a row of lamps that follows the level
export function Meter({ c = "", n = 0 }: { c?: string; n?: number }) {
  const u = useUnit(), el = useRef<HTMLDivElement>(null), y = useRef(0);
  useFrameLoop(el, () => { const v = u.v.readVuLevel().rms, to = Math.max(v, y.current * 0.86); if (Math.abs(to - y.current) < 0.002 && to < 0.004) return; y.current = to; el.current?.style.setProperty("--l", to.toFixed(3)); if (n && el.current) [...el.current.children].forEach((k, i) => k.toggleAttribute("data-on", to * n > i + 0.4)); }, 24);
  return <div ref={el} className={`vl-m ${c}`} role="img" aria-label="Niveau de sortie">{n ? Array.from({ length: n }, (_, i) => <i key={i} />) : <i />}</div>;
}

// ---------- the keys ----------
// long and narrow, as an option kept for every instrument
const kept = (key: string, first: boolean, drawn: boolean) => { // a switch the same for every instrument, found again the next day. drawn: what a page made without a browser shows
  let now: boolean | null = null; const subs = new Set<() => void>(), read = () => (now ??= (localStorage.getItem(key) ?? (first ? "1" : "0")) === "1");
  return () => [useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => drawn), (on: boolean) => { now = on; try { localStorage.setItem(key, on ? "1" : "0"); } catch { /* full */ } subs.forEach((f) => f()); }] as const;
};
export const useSlimKeys = kept("djsynth.keys.slim", false, false);
export const useWholeFront = kept("djsynth.vst.whole", false, true); // the whole front, or the short one: the keys first
export const useMoreButtons = kept("djsynth.vst.more", false, false);
const BLACK = [1, 3, 6, 8, 10];
// from and to: white keys
export function Keys({ from: a, to: z, c = "", label, only }: { from?: number; to?: number; c?: string; label?: (m: number) => ReactNode; only?: "touch" }) {
  const u = useUnit(), from = a ?? (u.slim ? (u.wide ? 24 : 36) : u.wide ? 36 : 48), to = z ?? (u.slim ? (u.wide ? 96 : 84) : u.wide ? 84 : 72), at = useRef(new Map<number, number>()), all = Array.from({ length: to - from + 1 }, (_, i) => from + i), white = all.filter((m) => !BLACK.includes(m % 12)), w = 100 / white.length;
  const find = (e: PointerEvent) => { const m = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-m]")?.dataset.m; return m ? +m : null; };
  const lift = (id: number) => { const m = at.current.get(id); if (m !== undefined) { at.current.delete(id); u.off(m); } };
  const bands = u.v.sound?.bands, band = (m: number) => bands?.find((b) => m >= b.lo && m <= b.hi);
  const key = (m: number, style?: CSSProperties, cl = "vy-w") => <button type="button" tabIndex={-1} key={m} data-m={m} className={cl} data-on={u.v.keys.has(m) || undefined} data-band={band(m) && ""} title={band(m)?.name} style={band(m) ? css({ ...style, "--h": band(m)!.hue }) : style} aria-label={`Note ${noteName(m)}`}>{label?.(m)}</button>;
  return (
    <div className={`vy ${c}`} role="group" aria-label="Clavier de l'instrument, aussi sur les touches de l'ordinateur"
      onPointerDown={(e) => { const m = find(e); if (m === null) return; (e.target as Element).releasePointerCapture?.(e.pointerId); at.current.set(e.pointerId, m); const r = (e.target as Element).getBoundingClientRect(); u.on(m, 0.62 + 0.36 * clamp1((e.clientY - r.top) / r.height)); }}
      onPointerMove={(e) => { const was = at.current.get(e.pointerId); if (was === undefined) return; const m = find(e); if (m !== null && m !== was) { lift(e.pointerId); at.current.set(e.pointerId, m); u.on(m); } }}
      onPointerUp={(e) => lift(e.pointerId)} onPointerCancel={(e) => lift(e.pointerId)} onPointerLeave={(e) => lift(e.pointerId)}>
      {only ? all.map((m) => key(m, undefined, BLACK.includes(m % 12) ? "vy-t vy-tb" : "vy-t")) : <>{white.map((m) => key(m))}{all.filter((m) => BLACK.includes(m % 12)).map((m) => key(m, { left: `${(white.indexOf(m - 1) + 1) * w}%`, width: `${w * 0.6}%` }, "vy-b"))}</>}
    </div>
  );
}
export function Wheels({ c = "", a = "PITCH", b = "MOD" }: { c?: string; a?: string; b?: string }) {
  const { v, redo } = useUnit(), free = () => { v.setPitchBend(0); redo(); };
  return (
    <div className={`vh ${c}`}>
      <label><input type="range" className="fd-v" min={-100} max={100} value={Math.round(v.pitchBend * 100)} title={`Hauteur : ± ${v.pitchBendRange} demi-tons, revient au centre`} aria-label="Molette de hauteur" style={css({ "--fd-p": (v.pitchBend + 1) / 2 })} onChange={(e) => { v.setPitchBend(+e.target.value / 100); redo(); }} onPointerUp={free} onPointerCancel={free} onBlur={free} /><span>{a}</span></label>
      <label><input type="range" className="fd-v" min={0} max={100} value={Math.round(v.modWheel * 100)} title={`Modulation : vibrato et ouverture du filtre · ${Math.round(v.modWheel * 100)} %`} aria-label="Molette de modulation" onChange={(e) => { v.setModWheel(+e.target.value / 100); redo(); }} /><span>{b}</span></label>
    </div>
  );
}
// the scale printed around a knob: marks, and the numbers 0 to 10
export function dial(ink: string, numbers = false, r = 47): string {
  const at = (i: number, rad: number) => { const a = ((-135 + 27 * i) * Math.PI) / 180; return [60 + rad * Math.sin(a), 60 - rad * Math.cos(a)].map((x) => x.toFixed(1)).join(" "); };
  const marks = Array.from({ length: 11 }, (_, i) => `M${at(i, r - 5)}L${at(i, r)}`).join(""), text = numbers ? Array.from({ length: 11 }, (_, i) => { const [x, y] = at(i, r + 7).split(" "); return `<text x="${x}" y="${(+y + 3.2).toFixed(1)}">${i}</text>`; }).join("") : "";
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="${marks}" stroke="${ink}" stroke-width="1.8"/><g fill="${ink}" font-family="Helvetica,Arial,sans-serif" font-size="9" font-weight="600" text-anchor="middle">${text}</g></svg>`)}")`;
}
