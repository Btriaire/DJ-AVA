"use client";
import { useState } from "react";
import type { RhythmRoute, RouteKind } from "@/lib/audio/rhythmBus";
import { GRIDS, PATTERNS, SOURCES, patternIndex } from "@/lib/patchBay";
import { FAMILIES, MATRIX_COLUMNS, cellLabel, cellRoute, moveCell } from "@/lib/patchMatrix";
import { HwKnob } from "./hw/HwKnob";
import { HwButton } from "./hw/HwButton";
import { HwLcd } from "./hw/HwLcd";

const lamp = (h: number) => `oklch(0.82 0.15 ${h})`;
const ROWS = SOURCES.length, COLS = MATRIX_COLUMNS.length;

// The Rhythm Links as a patch matrix: a source per row, a target per column, a lamp on every crossing. One click lays a link, a second selects it.
// Keyboard: one Tab stop, arrows move, Enter lays or selects, Space mutes, Delete removes.
export function RhythmMatrix({ routes, side, onSide, onAdd, onPatch, onRemove, defaultArg }: {
  routes: RhythmRoute[];
  side: "A" | "B";
  onSide: (s: "A" | "B") => void;
  onAdd: (r: Omit<RhythmRoute, "id" | "on">) => void;
  onPatch: (id: string, p: Partial<RhythmRoute>) => void;
  onRemove: (id: string) => void;
  defaultArg: (k: RouteKind) => string | undefined;
}) {
  const [focus, setFocus] = useState<[number, number]>([0, 0]); // the one crossing that has the Tab stop
  const [sel, setSel] = useState<[number, number] | null>(null);
  const live = routes.filter((r) => r.on !== false).length;
  const selRoute = sel ? cellRoute(routes, SOURCES[sel[0]].id, sel[1]) : undefined;
  const selCol = sel ? MATRIX_COLUMNS[sel[1]] : null;

  const lay = (row: number, col: number) => {
    const c = MATRIX_COLUMNS[col];
    onAdd({ source: SOURCES[row].id, kind: c.kind, arg: defaultArg(c.kind), amount: 0.5, grid: 2 });
  };
  const press = (row: number, col: number) => {
    setFocus([row, col]);
    if (!cellRoute(routes, SOURCES[row].id, col)) lay(row, col);
    setSel([row, col]);
  };
  const key = (e: React.KeyboardEvent, row: number, col: number) => {
    const r = cellRoute(routes, SOURCES[row].id, col);
    if (e.key === "Enter") { e.preventDefault(); press(row, col); return; }
    if (e.key === " " && r) { e.preventDefault(); onPatch(r.id, { on: r.on === false }); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && r) { e.preventDefault(); onRemove(r.id); if (sel && sel[0] === row && sel[1] === col) setSel(null); return; }
    const [nr, nc] = moveCell(row, col, e.key, ROWS, COLS);
    if (nr !== row || nc !== col) {
      e.preventDefault();
      setFocus([nr, nc]);
      (e.currentTarget.closest("[role=grid]")?.querySelector(`[data-cell="${nr}-${nc}"]`) as HTMLElement | null)?.focus();
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Matrice des liaisons">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-soft">{ROWS} sources · {COLS} cibles · {String(live).padStart(2, "0")} liens</span>
        <div className="ml-auto flex gap-1.5" role="group" aria-label="Platine">
          <HwButton label="Platine A" on={side === "A"} onClick={() => onSide("A")} />
          <HwButton label="Platine B" on={side === "B"} onClick={() => onSide("B")} />
        </div>
      </div>
      <p className="text-[11px] text-soft">Un clic sur une case relie la source (à gauche) à la cible (en haut) ; un second clic règle le lien. Flèches pour se déplacer, Entrée pour relier, Espace pour couper, Suppr pour retirer.</p>

      <div className="overflow-x-auto">
        <div role="grid" aria-label="Sources et cibles" aria-rowcount={ROWS + 2} aria-colcount={COLS + 1} className="grid min-w-[620px] gap-x-[3px] gap-y-[3px]" style={{ gridTemplateColumns: `88px repeat(${COLS}, minmax(30px, 1fr))` }}>
          <div role="row" className="contents">
            <div role="presentation" />
            {FAMILIES.map((f, i) => (
              <div key={f} role="columnheader" className="hw-cap px-1 py-0.5 text-center" style={{ gridColumn: `${2 + i * 4} / span 4`, borderBottom: `2px solid ${lamp(MATRIX_COLUMNS[i * 4].hue)}` }}>{f}</div>
            ))}
          </div>
          <div role="row" className="contents">
            <div role="presentation" />
            {MATRIX_COLUMNS.map((c) => (
              <div key={c.id} role="columnheader" title={c.hint} className="hw-cap flex h-[88px] items-center justify-self-center" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>{c.label}</div>
            ))}
          </div>
          {SOURCES.map((s, row) => (
            <div key={s.id} role="row" className="contents">
              <div role="rowheader" title={s.hint} className="hw-cap flex h-[30px] items-center">{s.label}</div>
              {MATRIX_COLUMNS.map((c, col) => {
                const r = cellRoute(routes, s.id, col);
                const on = !!r && r.on !== false;
                const picked = sel?.[0] === row && sel[1] === col;
                return (
                  <div key={c.id} role="gridcell" className="flex h-[30px] items-center justify-center">
                    <button
                      type="button"
                      data-cell={`${row}-${col}`}
                      tabIndex={focus[0] === row && focus[1] === col ? 0 : -1}
                      aria-label={cellLabel(s.label.toLowerCase(), c.label.toLowerCase(), r)}
                      aria-pressed={on}
                      onClick={() => press(row, col)}
                      onFocus={() => setFocus([row, col])}
                      onKeyDown={(e) => key(e, row, col)}
                      className="flex h-[28px] w-[28px] items-center justify-center rounded "
                      style={{
                        background: "var(--sk-key)",
                        border: "1px solid var(--sk-rim)",
                        boxShadow: `0 2px 0 oklch(0.08 0.004 250), inset 0 1px 0 oklch(1 0 0 / 0.14)${picked ? ", 0 0 0 2px oklch(0.97 0.02 95)" : ""}` }}
                    >
                      <span aria-hidden="true" className="block h-[9px] w-[9px] rounded-full" style={{ background: on ? lamp(c.hue) : r ? "oklch(0.5 0.01 250)" : "var(--sk-well)", boxShadow: on ? `0 0 ${4 + 8 * (r?.amount ?? 0.5)}px ${lamp(c.hue)}` : "inset 0 1px 2px oklch(0 0 0 / 0.8)" }} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {sel && selRoute && selCol ? (
        <div className="flex flex-wrap items-center gap-4 rounded-md p-3" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
          <HwLcd cols={20} label="Liaison" lines={[`${SOURCES[sel[0]].label} > ${selCol.label}`, `${selRoute.on === false ? "COUPÉ" : "ACTIF"} ${Math.round(selRoute.amount * 100)} %`]} />
          <HwKnob label="Intensité" skin="chrome" size={84} numbers min={0} max={1} value={selRoute.amount} defaultValue={0.5} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => onPatch(selRoute.id, { amount: v })} />
          <HwKnob label="Grille" skin="black" size={58} detents={3} min={0} max={2} value={Math.max(0, GRIDS.findIndex((g) => g.value === selRoute.grid))} defaultValue={1} format={(v) => GRIDS[Math.round(v)].label} onChange={(v) => onPatch(selRoute.id, { grid: GRIDS[Math.round(v)].value })} />
          <HwKnob label="Probabilité" skin="black" size={58} min={0} max={1} value={selRoute.prob ?? 1} defaultValue={1} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => onPatch(selRoute.id, { prob: v })} />
          <HwKnob label="Décalage" skin="black" size={58} min={-50} max={50} value={selRoute.nudge ?? 0} defaultValue={0} format={(v) => `${Math.round(v)} ms`} onChange={(v) => onPatch(selRoute.id, { nudge: Math.round(v) })} />
          {selCol.melodic && <HwKnob label="Transposition" skin="black" size={58} min={-24} max={24} value={selRoute.transpose ?? 0} defaultValue={0} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)} dt`} onChange={(v) => onPatch(selRoute.id, { transpose: Math.round(v) })} />}
          {selCol.rhythmic && <HwKnob label="Motif" skin="black" size={58} detents={4} min={0} max={3} value={patternIndex(selRoute.pattern)} defaultValue={0} format={(v) => (Math.round(v) === 0 ? "tous" : PATTERNS[Math.round(v)])} onChange={(v) => onPatch(selRoute.id, { pattern: PATTERNS[Math.round(v)] || undefined, grid: selRoute.grid ?? 4 })} />}
          <div className="ml-auto flex gap-1.5">
            <HwButton label={selRoute.on === false ? "Réactiver" : "Sourdine"} on={selRoute.on === false} onClick={() => onPatch(selRoute.id, { on: selRoute.on === false })} />
            <HwButton label="Supprimer" onClick={() => { onRemove(selRoute.id); setSel(null); }} />
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-soft">{routes.length === 0 ? "Aucune liaison sur cette platine : clique une case." : "Clique une case allumée pour régler son lien (intensité, grille, probabilité, décalage)."}</p>
      )}
    </section>
  );
}
