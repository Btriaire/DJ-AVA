"use client";
// What the front panels of the effects are built from: the knobs, selectors and buttons of the instruments, tied to a setting of the effect by its key, and the needles that follow its sound.
import { createContext, useContext, useRef, type CSSProperties, type ReactNode } from "react";
import { fromN, sayFx, toN, type FxDef, type FxParam, type FxReading, type Insert } from "@/lib/fxPlugs";
import { useFrameLoop } from "../frameLoop";
import { Bt, Kv, Sel, type Look } from "../jam/vstFaceKit";

export interface FxUnit { x: Insert; d: FxDef; set: (p: Record<string, number>) => void; read: () => FxReading | undefined; bpm: number; spectrum: (into: Uint8Array<ArrayBuffer>) => number } // spectrum: gives back the rate of the context, 0 when nothing plays
const Ctx = createContext<FxUnit | null>(null);
export const FxProvider = Ctx.Provider;
export const useFx = () => useContext(Ctx)!;
export function useSetting(k: string): { q: FxParam; v: number } { const u = useFx(), q = u.d.params.find((x) => x.k === k)!; return { q, v: u.x.p[k] ?? q.def }; }

// a knob; t: another word on the panel than its own
export function Fk({ k, ...look }: Look & { k: string }) {
  const u = useFx(), { q, v } = useSetting(k);
  return <Kv n={toN(q, v)} at={(x) => toN(q, x)} set={(n) => u.set({ [k]: fromN(q, n) })} home={() => u.set({ [k]: q.def })} say={sayFx(q, v)} fr={q.fr} name={q.t} d={k} t={q.t} {...look} />;
}
// a selector turned like a knob, its positions printed around it
export function Fs({ k, ...look }: Look & { k: string; spread?: number }) {
  const u = useFx(), { q, v } = useSetting(k);
  return <Sel v={v} o={q.o!.map((l, i) => [i, l, l])} set={(i) => u.set({ [k]: i })} fr={q.fr} d={k} t={q.t} {...look} />;
}
// the same choice as a row of buttons, one pressed; c: "lamp" gives each its light
export function Fb({ k, c = "", b = "", t, col }: { k: string; c?: string; b?: string; t?: ReactNode; col?: boolean }) {
  const u = useFx(), { q, v } = useSetting(k);
  return <div className={`vg ${col ? "col" : ""} ${c}`} role="group" aria-label={`${q.t} : ${q.fr}`}><div>{q.o!.map((l, i) => <Bt key={l} on={v === i} go={() => u.set({ [k]: i })} t={l} fr={`${q.t} : ${l}`} c={b} d={k} />)}</div>{t !== undefined && <span className="vk-t">{t}</span>}</div>;
}
// one button, on or off
export function Fo({ k, t, c = "lamp" }: { k: string; t?: ReactNode; c?: string }) { const u = useFx(), { q, v } = useSetting(k); return <Bt on={v > 0} go={() => u.set({ [k]: v > 0 ? 0 : 1 })} t={t ?? q.t} fr={q.fr} c={c} d={k} />; }
// a long list: the times of a note
export function Fm({ k, t }: { k: string; t?: ReactNode }) { const u = useFx(), { q, v } = useSetting(k); return <label className="fx-m"><span className="vk-t">{t ?? q.t}</span><select value={v} aria-label={`${q.t} : ${q.fr}`} data-p={k} onChange={(e) => u.set({ [k]: +e.target.value })}>{q.o!.map((l, i) => <option key={l} value={i}>{l}</option>)}</select></label>; }
// a value in a small window
export function Fv({ k, c = "" }: { k: string; c?: string }) { const { q, v } = useSetting(k); return <output className={`fx-v ${c}`}>{sayFx(q, v)}</output>; }

// a needle: what the compressor takes off (it falls back to the left), or the level that comes out
export function Needle({ what = "gr", t = what === "gr" ? "RÉDUCTION" : "VU", c = "" }: { what?: "gr" | "out"; t?: string; c?: string }) {
  const u = useFx(), el = useRef<HTMLDivElement>(null), y = useRef(-1), marks = what === "gr" ? [0, 2, 4, 7, 12, 20] : [-20, -10, -5, -3, 0, 3], at = (m: number) => (what === "gr" ? 1 - Math.sqrt(m / 20) : ((m + 20) / 23) ** 1.6);
  useFrameLoop(el, () => {
    const r = u.read(), to = Math.max(0, Math.min(1, what === "gr" ? 1 - Math.sqrt(Math.min(20, r?.gr ?? 0) / 20) : r ? (Math.max(0, 20 * Math.log10(r.out + 1e-5) + 32) / 35) ** 1.6 : 0)), n = y.current < 0 ? to : y.current + (to - y.current) * 0.25;
    if (Math.abs(n - y.current) > 0.002) { y.current = n; el.current?.style.setProperty("--a", `${(-46 + 92 * n).toFixed(1)}deg`); }
  }, 30);
  return (
    <div ref={el} className={`fx-n ${c}`} role="img" aria-label={what === "gr" ? "Aiguille : ce que l'effet retire, en décibels" : "Aiguille : le niveau de sortie"}>
      <svg viewBox="0 0 160 92" aria-hidden="true">
        <path d="M22 62A76 76 0 0 1 138 62" fill="none" stroke="currentColor" strokeWidth="1.2" />{what === "out" && <path d="M116 42A76 76 0 0 1 138 62" fill="none" stroke="oklch(0.5 0.2 28)" strokeWidth="4" />}
        {marks.map((m) => { const a = ((-46 + 92 * at(m)) * Math.PI) / 180, [s, k] = [Math.sin(a), Math.cos(a)]; return <g key={m}><path d={`M${80 + 76 * s} ${112 - 76 * k}L${80 + 83 * s} ${112 - 83 * k}`} stroke="currentColor" strokeWidth="1.4" /><text x={80 + 91 * s} y={115 - 91 * k} fontSize="9" fontWeight="700" fill="currentColor" textAnchor="middle">{Math.abs(m)}</text></g>; })}
        <text x="80" y="66" fontSize="9" fontWeight="700" letterSpacing="1" fill="currentColor" textAnchor="middle">{t}</text>
      </svg><i />
    </div>
  );
}
// a column of lamps
export function Lamps({ what = "out", n = 12, t }: { what?: "in" | "out" | "gr"; n?: number; t?: string }) {
  const u = useFx(), el = useRef<HTMLDivElement>(null), was = useRef(-1);
  useFrameLoop(el, () => { const r = u.read(), v = !r ? 0 : what === "gr" ? r.gr / 18 : (20 * Math.log10(r[what] + 1e-5) + 48) / 48, k = Math.round(Math.max(0, Math.min(1, v)) * n); if (k === was.current) return; was.current = k; [...(el.current?.children ?? [])].forEach((c, i) => c.toggleAttribute("data-on", i < k)); }, 24);
  return <div className="fx-l"><div ref={el} data-w={what} role="img" aria-label={what === "gr" ? "Ce que l'effet retire" : what === "in" ? "Niveau d'entrée" : "Niveau de sortie"}>{Array.from({ length: n }, (_, i) => <i key={i} style={{ "--i": i / n } as CSSProperties} />)}</div>{t && <span className="vk-t">{t}</span>}</div>;
}
// a line drawn from the settings, on a small screen: y between 0 and 1
export function Plot({ y, n = 96, c = "", label, children }: { y: (x: number) => number; n?: number; c?: string; label: string; children?: ReactNode }) {
  const d = Array.from({ length: n + 1 }, (_, i) => `${((200 * i) / n).toFixed(1)} ${(78 - 72 * Math.max(0, Math.min(1, y(i / n)))).toFixed(1)}`).join("L");
  return <svg className={`fx-p ${c}`} viewBox="0 0 200 84" preserveAspectRatio="none" role="img" aria-label={label}><path d={`M0 84L${d}L200 84Z`} className="f" /><path d={`M${d}`} className="l" vectorEffect="non-scaling-stroke" />{children}</svg>;
}
