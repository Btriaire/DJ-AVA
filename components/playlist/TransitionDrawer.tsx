"use client";
// Draws one of the four "Perso" transitions: a curve per control, for the song that leaves and the one that arrives
import { useEffect, useRef, useState } from "react";
import { LANES, MODELS, POINTS, drawingOf, DRAWN, paint, saveDrawing, valueAt, type Drawing, type DrawnType, type LaneId } from "@/lib/drawnTransition";

const COLOR = { out: "oklch(0.8 0.15 60)", inn: "oklch(0.82 0.13 215)" };
const line = (p: number[]) => `M${p.map((v, i) => `${((i / (POINTS - 1)) * 100).toFixed(2)} ${(38 - v * 36).toFixed(2)}`).join("L")}`;

export function TransitionDrawer({ type, seconds, onTry }: { type: DrawnType; seconds: number; onTry?: (d: Drawing, seconds: number, progress: (k: number | null) => void) => (() => void) | string }) {
  const [d, setD] = useState<Drawing>(() => drawingOf(type));
  const [who, setWho] = useState<"out" | "inn">("out");
  const [k, setK] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const from = useRef<{ lane: LaneId; at: [number, number] } | null>(null), stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const put = (next: Drawing) => { setD(next); if (!saveDrawing(DRAWN.indexOf(type), next)) setNote("Le stockage est plein : ce dessin ne sera pas gardé."); };
  const set = (lane: LaneId, pts: number[]) => put({ ...d, [who]: { ...d[who], [lane]: pts } });
  const at = (e: React.PointerEvent<HTMLElement>): [number, number] => { const r = e.currentTarget.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))]; };
  const draw = (lane: LaneId, e: React.PointerEvent<HTMLElement>) => { const p = at(e); set(lane, paint(d[who][lane], from.current?.at ?? p, p)); from.current = { lane, at: p }; };
  const listen = () => {
    if (stop.current) { stop.current(); return; }
    setNote("");
    const r = onTry?.(d, seconds, (x) => { setK(x); if (x === null) stop.current = null; });
    if (typeof r === "string") setNote(r); else stop.current = r ?? null;
  };
  const tone = COLOR[who];
  return (
    <section aria-label="Dessiner la transition" className="hw-panel flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="prep-input min-h-10 w-52 px-2 text-xs font-bold" aria-label="Nom de la transition" maxLength={40} value={d.name} onChange={(e) => put({ ...d, name: e.target.value })} />
        <div role="group" aria-label="Je dessine" className="pl-chips">
          <button className="hw-btn px-3" type="button" aria-pressed={who === "out"} onClick={() => setWho("out")}><i aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR.out }} />Titre qui sort</button>
          <button className="hw-btn px-3" type="button" aria-pressed={who === "inn"} onClick={() => setWho("inn")}><i aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR.inn }} />Titre qui entre</button>
        </div>
        <span className="flex-1" />
        {onTry && <button type="button" className="hw-go px-4" onClick={listen}>{k === null ? `Essayer (${seconds} s)` : "Arrêter"}</button>}
      </div>
      <p role="status" className="text-[12px] text-neutral-300">{note || "Glisse dans une case pour dessiner la courbe : à gauche le début de la transition, à droite la fin. L'autre titre reste visible en transparence."}</p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {LANES.map((l) => {
          const pts = d[who][l.id], other = d[who === "out" ? "inn" : "out"][l.id], flat = pts.every((v) => v === l.rest);
          return (
            <div key={l.id} className="flex flex-col gap-1">
              <div className="flex min-h-6 items-center justify-between text-[12px]">
                <strong className="text-neutral-100">{l.name}</strong>
                {!flat && <button type="button" className="hw-btn px-2" aria-label={`Remettre ${l.name} à plat`} onClick={() => set(l.id, pts.map(() => l.rest))}>À plat</button>}
              </div>
              <div
                className="relative h-24 cursor-crosshair touch-none select-none overflow-hidden rounded-lg" style={{ background: "var(--sk-front)", boxShadow: "inset 0 1px 4px oklch(0 0 0 / 0.6)" }}
                role="slider" tabIndex={0} aria-label={`${l.name}, ${who === "out" ? "titre qui sort" : "titre qui entre"} : niveau entier`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valueAt(pts, 0.5) * 100)} aria-valuetext={`${Math.round(pts[0] * 100)} % au début, ${Math.round(pts[POINTS - 1] * 100)} % à la fin`}
                onKeyDown={(e) => { const s = e.key === "ArrowUp" ? 0.05 : e.key === "ArrowDown" ? -0.05 : 0, tilt = e.key === "ArrowRight" ? 0.05 : e.key === "ArrowLeft" ? -0.05 : 0; if (!s && !tilt) return; e.preventDefault(); set(l.id, pts.map((v, i) => Math.max(0, Math.min(1, v + s + tilt * ((2 * i) / (POINTS - 1) - 1))))); }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = null; draw(l.id, e); }}
                onPointerMove={(e) => { if (from.current?.lane === l.id) draw(l.id, e); }}
                onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
              >
                <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
                  {[25, 50, 75].map((x) => <path key={x} d={`M${x} 0V40`} stroke="oklch(0.33 0.015 250)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
                  <path d={line(other)} fill="none" stroke={COLOR[who === "out" ? "inn" : "out"]} strokeOpacity={0.45} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  <path d={`${line(pts)}L100 40L0 40Z`} fill={tone} fillOpacity={0.18} />
                  <path d={line(pts)} fill="none" stroke={tone} strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {k !== null && <path d={`M${k * 100} 0V40`} stroke="oklch(0.98 0 0)" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
                </svg>
                <span aria-hidden className="pointer-events-none absolute left-1.5 top-1 text-[10px] text-neutral-300">{l.high}</span>
                <span aria-hidden className="pointer-events-none absolute bottom-1 left-1.5 text-[10px] text-neutral-300">{l.low}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        <span className="hw-cap">Partir d&apos;un modèle (remplace ce dessin)</span>
        <div className="pl-chips">{MODELS.map((m) => <button className="hw-btn px-3" key={m.name} type="button" onClick={() => put(m)}>{m.name}</button>)}</div>
      </div>
    </section>
  );
}
