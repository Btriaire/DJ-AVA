"use client";
// The equalizer: its points are taken in the hand, over the sound that passes.
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { eqDb, sayFx } from "@/lib/fxPlugs";
import { useFrameLoop } from "../frameLoop";
import { Fk, Fo, useFx } from "./fxKit";

const W = 800, H = 250, DB = 20, xOf = (hz: number) => (W * Math.log10(hz / 20)) / 3, hzOf = (x: number) => 20 * 10 ** ((3 * x) / W), yOf = (db: number) => H / 2 - (db * H) / 2 / DB;
const BANDS: { id: string; t: string; h: number; f: string; g?: string; q?: string; on?: string }[] = [{ id: "lc", t: "Coupe-bas", h: 25, f: "lcF", on: "lcOn" }, { id: "ls", t: "Grave", h: 55, f: "lsF", g: "lsG" }, ...[1, 2, 3, 4].map((i) => ({ id: `b${i}`, t: `Bande ${i}`, h: [90, 145, 190, 235][i - 1], f: `b${i}F`, g: `b${i}G`, q: `b${i}Q` })), { id: "hs", t: "Aigu", h: 285, f: "hsF", g: "hsG" }, { id: "hc", t: "Coupe-haut", h: 335, f: "hcF", on: "hcOn" }];

export function FxEq() {
  const u = useFx(), p = u.x.p, svg = useRef<SVGSVGElement>(null), cv = useRef<HTMLCanvasElement>(null), held = useRef<string | null>(null), bins = useRef<Uint8Array<ArrayBuffer> | null>(null), live = useRef({ p, set: u.set });
  const q = (k: string) => u.d.params.find((x) => x.k === k)!, fit = (k: string, v: number) => Math.min(q(k).max, Math.max(q(k).min, v));
  useEffect(() => { live.current = { p, set: u.set }; });
  useEffect(() => { // the wheel over a point: wider, narrower
    const el = svg.current; if (!el) return;
    const wheel = (e: WheelEvent) => { const b = BANDS.find((x) => x.id === (e.target as Element).closest<SVGElement>("[data-b]")?.dataset.b); if (!b?.q) return; e.preventDefault(); live.current.set({ [b.q]: Math.min(12, Math.max(0.2, live.current.p[b.q] * 2 ** (Math.max(-60, Math.min(60, e.deltaY)) / 240))) }); };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, []);
  useFrameLoop(cv, () => {
    const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return; const b = (bins.current ??= new Uint8Array(1024)), rate = u.spectrum(b); g.clearRect(0, 0, c.width, c.height); if (!rate) return;
    g.fillStyle = "oklch(0.62 0.09 230 / 0.55)"; g.beginPath(); g.moveTo(0, c.height);
    for (let x = 0; x <= c.width; x += 4) { const i = (hzOf((x * W) / c.width) * 2048) / rate, k = Math.min(1022, Math.floor(i)), v = b[k] + (b[k + 1] - b[k]) * (i - k); g.lineTo(x, c.height * (1 - (v / 255) * 0.92)); }
    g.lineTo(c.width, c.height); g.fill();
  }, 24);
  const move = (e: PointerEvent<SVGSVGElement>) => { const b = BANDS.find((x) => x.id === held.current); if (!b) return; const r = e.currentTarget.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = (e.clientY - r.top) / r.height; u.set({ [b.f]: fit(b.f, hzOf(x * W)), ...(b.g ? { [b.g]: fit(b.g, Math.round((0.5 - y) * 2 * DB * 10) / 10) } : { [b.on!]: 1 }) }); };
  const key = (e: KeyboardEvent, b: (typeof BANDS)[number]) => { const s = { ArrowRight: [1.03, 0], ArrowLeft: [1 / 1.03, 0], ArrowUp: [1, 0.5], ArrowDown: [1, -0.5] }[e.key]; if (!s) return; e.preventDefault(); u.set({ [b.f]: fit(b.f, p[b.f] * s[0]), ...(b.g && { [b.g]: fit(b.g, p[b.g] + s[1]) }) }); };
  const line = Array.from({ length: 201 }, (_, i) => `${(i * W) / 200} ${Math.max(-20, Math.min(H + 20, yOf(eqDb(p, hzOf((i * W) / 200))))).toFixed(1)}`).join("L");
  return (
    <div className="vf-b eq8">
      <div className="eq-g">
        <canvas ref={cv} width={W} height={H} aria-hidden="true" />
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}>
          {[20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].map((f) => <g key={f}><path d={`M${xOf(f)} 0V${H}`} className="gd" /><text x={xOf(f) + 4} y={H - 6}>{f >= 1000 ? `${f / 1000}k` : f}</text></g>)}
          {[-12, -6, 0, 6, 12].map((d) => <g key={d}><path d={`M0 ${yOf(d)}H${W}`} className={d ? "gd" : "gd z"} /><text x={W - 5} y={yOf(d) - 4} textAnchor="end">{d > 0 ? `+${d}` : d}</text></g>)}
          <path d={`M0 ${yOf(0)}L${line}L${W} ${yOf(0)}Z`} className="fl" /><path d={`M${line}`} className="ln" />
          {BANDS.map((b) => { const off = b.on ? !p[b.on] : false, g = b.g ? p[b.g] : 0; return (
            <g key={b.id} data-b={b.id} data-off={off || undefined} transform={`translate(${xOf(p[b.f])} ${yOf(g)})`} style={{ "--h": b.h } as CSSProperties} role="slider" tabIndex={0} aria-label={`${b.t} : ${sayFx(q(b.f), p[b.f])}${b.g ? `, ${sayFx(q(b.g), g)}` : off ? ", arrêté" : ""}`} aria-valuemin={20} aria-valuemax={20000} aria-valuenow={Math.round(p[b.f])}
              onPointerDown={(e) => { held.current = b.id; svg.current?.setPointerCapture(e.pointerId); }} onDoubleClick={() => u.set(b.g ? { [b.g]: 0 } : { [b.on!]: p[b.on!] ? 0 : 1 })} onKeyDown={(e) => key(e, b)}><circle r="20" fill="transparent" /><circle r="10" className="pt" /><text y="4" textAnchor="middle" className="nb">{b.id.startsWith("b") ? b.id[1] : { lc: "/", ls: "G", hs: "A", hc: "\\" }[b.id]}</text></g>
          ); })}
        </svg>
      </div>
      <div className="eq-row">{BANDS.map((b) => <div key={b.id} className="eq-band" style={{ "--h": b.h } as CSSProperties} data-off={(b.on && !p[b.on]) || undefined}><b>{b.t}</b><Fk k={b.f} s="s" t="FRÉQ." />{b.g && <Fk k={b.g} s="s" t="GAIN" />}{b.q && <Fk k={b.q} s="s" t="LARGEUR" />}{b.on && <Fo k={b.on} t="MARCHE" c="key lamp" />}</div>)}</div>
    </div>
  );
}
