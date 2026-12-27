"use client";
import { useRef, useState } from "react";
import type { RhythmRoute, RhythmSource, RouteKind } from "@/lib/audio/rhythmBus";
import { GRIDS, PATTERNS, SOURCES, TARGETS, anchorY, cablePath, cableStyle, canLink, patternIndex, sourceIndex, targetIndex, type PatchTarget } from "@/lib/patchBay";
import { HwKnob } from "./hw/HwKnob";
import { HwButton } from "./hw/HwButton";

const ACCENT = "var(--sk-led)";
const ROW = 44; // px per source jack
const H = SOURCES.length * ROW;
const W = 600;
const hue = (h: number, l = 0.82) => `oklch(${l} 0.13 ${h})`;

// The Rhythm Links as a patch bay: drag a cable from a source to a target (or click one, then the other). A cable is a link: its thickness is its intensity,
// its dashes the grid, its fade the probability. Click a cable to set it, double-click to mute it.
export function RhythmPatchBay({ routes, side, onSide, onAdd, onPatch, onRemove, defaultArg }: {
  routes: RhythmRoute[];
  side: "A" | "B";
  onSide: (s: "A" | "B") => void;
  onAdd: (r: Omit<RhythmRoute, "id" | "on">) => void;
  onPatch: (id: string, p: Partial<RhythmRoute>) => void;
  onRemove: (id: string) => void;
  defaultArg: (k: RouteKind) => string | undefined;
}) {
  const [armed, setArmed] = useState<RhythmSource | null>(null); // a source picked, waiting for a target
  const [hover, setHover] = useState<RhythmSource | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ source: RhythmSource; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const link = (source: RhythmSource, t: PatchTarget) => {
    if (!canLink(routes, source, t)) return;
    onAdd({ source, kind: t.kind, arg: defaultArg(t.kind), amount: 0.6, grid: 2 });
    setArmed(null);
  };
  const toCanvas = (cx: number, cy: number) => {
    const r = box.current?.getBoundingClientRect();
    return r ? { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H } : { x: 0, y: 0 };
  };
  const targetAt = (cx: number, cy: number): PatchTarget | null => {
    const id = document.elementFromPoint(cx, cy)?.closest("[data-target]")?.getAttribute("data-target");
    return TARGETS.find((t) => t.id === id) ?? null;
  };

  const sel = routes.find((r) => r.id === selected) ?? null;
  const selTarget = sel ? TARGETS[targetIndex(sel)] : null;

  return (
    <section className="flex flex-col gap-3" aria-label="Baie de brassage des liaisons">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="hw-cap">Baie de brassage</h4>
        <div className="ml-auto flex gap-1.5" role="group" aria-label="Platine">
          <HwButton label="Platine A" on={side === "A"} onClick={() => onSide("A")} />
          <HwButton label="Platine B" on={side === "B"} onClick={() => onSide("B")} />
        </div>
      </div>
      <p className="text-[11px] text-soft">{armed ? "Choisis maintenant la cible à droite." : "Tire un câble d'une source (à gauche) vers une cible (à droite) : le rythme de la source pilote la cible. Ou clique la source, puis la cible."}</p>

      <div className="flex gap-0 overflow-x-auto">
        <div className="flex w-[130px] shrink-0 flex-col" role="group" aria-label="Sources">
          {SOURCES.map((s) => {
            const n = routes.filter((r) => r.source === s.id && r.on !== false).length;
            return (
              <div key={s.id} style={{ height: ROW }} className="flex items-center">
                <button
                  type="button"
                  aria-pressed={armed === s.id}
                  title={`${s.hint}. Tire un câble vers une cible.`}
                  onPointerEnter={() => setHover(s.id)}
                  onPointerLeave={() => setHover(null)}
                  onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); moved.current = false; setGhost({ source: s.id, ...toCanvas(e.clientX, e.clientY) }); }}
                  onPointerMove={(e) => { if (ghost?.source === s.id) { moved.current = true; setGhost({ source: s.id, ...toCanvas(e.clientX, e.clientY) }); } }}
                  onPointerUp={(e) => {
                    const t = moved.current ? targetAt(e.clientX, e.clientY) : null;
                    if (t) link(s.id, t); else if (!moved.current) setArmed((a) => (a === s.id ? null : s.id));
                    setGhost(null);
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter") setArmed((a) => (a === s.id ? null : s.id)); }}
                  className="hw-btn flex h-10 w-full touch-none items-center justify-between px-2"
                >
                  <span>{s.label}</span>
                  <i aria-hidden="true" className="hw-lamp" data-on={n > 0 || undefined} />
                </button>
              </div>
            );
          })}
        </div>

        <div ref={box} className="relative min-w-[200px] flex-1" style={{ height: H }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="group" aria-label="Câbles">
            {routes.map((r) => {
              const si = sourceIndex(r), ti = targetIndex(r);
              if (si < 0 || ti < 0) return null;
              const st = cableStyle(r);
              const dim = hover !== null && hover !== r.source;
              const color = st.muted ? "oklch(0.6 0.01 250)" : hue(TARGETS[ti].hue);
              const d = cablePath(0, anchorY(si, SOURCES.length, H), W, anchorY(ti, TARGETS.length, H));
              return (
                <g key={r.id}>
                  <path d={d} fill="none" stroke={color} strokeWidth={st.width} strokeDasharray={st.dash || undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity={dim ? 0.2 : st.opacity} />
                  <path
                    d={d} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" className="cursor-pointer"
                    tabIndex={0} role="button" aria-label={`Liaison ${SOURCES[si].label} vers ${TARGETS[ti].label}, intensité ${Math.round(r.amount * 100)} %`}
                    onClick={() => setSelected(r.id)}
                    onDoubleClick={() => onPatch(r.id, { on: r.on === false })}
                    onKeyDown={(e) => { if (e.key === "Enter") setSelected(r.id); else if (e.key === "Delete") onRemove(r.id); }}
                  />
                  {selected === r.id && <path d={d} fill="none" stroke="oklch(0.97 0.02 95)" strokeWidth={st.width + 3} vectorEffect="non-scaling-stroke" opacity={0.25} pointerEvents="none" />}
                </g>
              );
            })}
            {ghost && <path d={cablePath(0, anchorY(SOURCES.findIndex((s) => s.id === ghost.source), SOURCES.length, H), ghost.x, ghost.y)} fill="none" stroke={ACCENT} strokeWidth={2} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity={0.8} pointerEvents="none" />}
          </svg>
        </div>

        <div className="flex w-[150px] shrink-0 flex-col" role="group" aria-label="Cibles">
          {TARGETS.map((t) => {
            const n = routes.filter((r) => targetIndex(r) === TARGETS.indexOf(t) && r.on !== false).length;
            return (
              <div key={t.id} style={{ height: H / TARGETS.length }} className="flex items-center">
                <button
                  type="button"
                  data-target={t.id}
                  title={t.hint}
                  onClick={() => { if (armed) link(armed, t); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && armed) link(armed, t); }}
                  className={`hw-btn flex h-10 w-full items-center justify-between px-2 ${armed ? "outline-1 outline-led" : ""}`}
                  style={{ ["--led" as string]: hue(t.hue) }}
                >
                  <i aria-hidden="true" className="hw-lamp" data-on={n > 0 || undefined} />
                  <span>{t.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {sel && selTarget ? (
        <div className="flex flex-wrap items-center gap-4 rounded-md p-3" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
          <div className="min-w-[120px]">
            <div className="hw-cap">Liaison</div>
            <div className="text-[12px] font-bold">{SOURCES[sourceIndex(sel)].label} → {selTarget.label}</div>
          </div>
          <HwKnob label="Intensité" skin="chrome" size={84} numbers min={0} max={1} value={sel.amount} defaultValue={0.6} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => onPatch(sel.id, { amount: v })} />
          <HwKnob label="Grille" skin="black" size={58} detents={3} min={0} max={2} value={Math.max(0, GRIDS.findIndex((g) => g.value === sel.grid))} defaultValue={1} format={(v) => GRIDS[Math.round(v)].label} onChange={(v) => onPatch(sel.id, { grid: GRIDS[Math.round(v)].value })} />
          <HwKnob label="Probabilité" skin="black" size={58} min={0} max={1} value={sel.prob ?? 1} defaultValue={1} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => onPatch(sel.id, { prob: v })} />
          <HwKnob label="Décalage" skin="black" size={58} min={-50} max={50} value={sel.nudge ?? 0} defaultValue={0} format={(v) => `${Math.round(v)} ms`} onChange={(v) => onPatch(sel.id, { nudge: Math.round(v) })} />
          {selTarget.melodic && <HwKnob label="Transposition" skin="black" size={58} min={-24} max={24} value={sel.transpose ?? 0} defaultValue={0} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)} dt`} onChange={(v) => onPatch(sel.id, { transpose: Math.round(v) })} />}
          {selTarget.rhythmic && <HwKnob label="Motif" skin="black" size={58} detents={4} min={0} max={3} value={patternIndex(sel.pattern)} defaultValue={0} format={(v) => (Math.round(v) === 0 ? "tous" : PATTERNS[Math.round(v)])} onChange={(v) => onPatch(sel.id, { pattern: PATTERNS[Math.round(v)] || undefined, grid: sel.grid ?? 4 })} />}
          <div className="ml-auto flex gap-1.5">
            <HwButton label={sel.on === false ? "Réactiver" : "Sourdine"} on={sel.on === false} onClick={() => onPatch(sel.id, { on: sel.on === false })} />
            <HwButton label="Supprimer" onClick={() => { onRemove(sel.id); setSelected(null); }} />
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-soft">{routes.length === 0 ? "Aucune liaison sur cette platine : tire un câble." : "Clique un câble pour le régler (intensité, grille, probabilité, décalage), double-clique pour le couper."}</p>
      )}
    </section>
  );
}
