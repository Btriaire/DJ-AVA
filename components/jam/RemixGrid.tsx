"use client";
import { useEffect, useRef, useState } from "react";
import type { Role, Scene } from "@/lib/remixPlan";
import { ROLE_LABELS } from "@/lib/remixPlan";
import { CELL_SHAPES, CYCLE_BARS, DEFAULT_CYCLE, SHAPE_LABEL, nextCycle, nextShape, shapeFactor, type CellShape } from "@/lib/remixShapes";
import { BEATS_LABEL, TRANS_BEATS, TRANS_STYLES, ownBeats, type TransSpec, type TransStyle } from "@/lib/remixFx";
import { TAIL_BEATS } from "@/lib/remixCells";
import { PlayIcon, QueueIcon } from "./LaunchIcons";

// one colour per role, lit from within: the brightness of a pad is the level of the stem in that scene
const HUE: Record<Role, number> = { intro: 250, verse: 150, build: 85, drop: 28, break: 305, outro: 200 };
const SHORT: Record<Role, string> = { intro: "INT", verse: "Cou", build: "Mon", drop: "Dro", break: "Bre", outro: "Out" };
const STEMS: { name: string; label: string }[] = [
  { name: "drums", label: "Batt." },
  { name: "bass", label: "Basse" },
  { name: "other", label: "Reste" },
  { name: "vocals", label: "Voix" },
];
const LEVELS = [0, 0.35, 0.7, 1]; // the four steps a pad cycles through
const CELL_W = 80, CELL_H = 54, HEAD_H = 50, LINK_W = 26;
const STYLE_SHORT: Record<TransStyle, string> = { auto: "Au", fade: "Fo", filter: "Fi", echo: "Ec", brake: "Fr", roll: "Ro", reverb: "Re", rise: "Mo", cut: "Co" };
const STYLE_HUE: Record<TransStyle, number> = { auto: 250, fade: 150, filter: 230, echo: 60, brake: 25, roll: 45, reverb: 300, rise: 85, cut: 10 };
const TAIL_LABEL: Record<number, string> = { 0: "Aucun", 1: "1 temps", 4: "1 mesure", 8: "2 mesures" };

// the pad's colour: black glass when the stem is silent, then four steps of light
function padStyle(role: Role, level: number, on: boolean, active: boolean) {
  const h = HUE[role];
  const lit = on ? level : level * 0.35;
  const L = 0.2 + 0.6 * lit;
  const C = 0.02 + 0.16 * lit * (on ? 1 : 0.4);
  return {
    background: `oklch(${L} ${C} ${h})`,
    boxShadow: lit > 0.05 ? `0 0 ${4 + 10 * lit}px oklch(${0.5 + 0.3 * lit} ${0.2 * lit} ${h} / ${0.15 + 0.6 * lit}), inset 0 1px 0 oklch(1 0 0 / ${0.1 + 0.25 * lit})` : "inset 0 1px 3px oklch(0 0 0 / 0.7)",
    outline: active ? "1.5px solid oklch(0.97 0.02 95)" : "none",
  } as const;
}

export function nextLevel(level: number): number {
  const i = LEVELS.findIndex((v) => Math.abs(v - level) < 0.18);
  return LEVELS[(Math.max(0, i) + (i < 0 ? 0 : 1)) % LEVELS.length];
}

// the cell's shape drawn as a small curve over one scene (a rising line, a falling one, a wave)
function ShapeGlyph({ shape, bars, cycle, p, big = false }: { shape: CellShape; bars: number; cycle: number; p: number | null; big?: boolean }) {
  if (shape === "flat") return null;
  const y = (x: number) => 9 - 8 * shapeFactor(shape, x, bars, cycle);
  const pts = Array.from({ length: 49 }, (_, i) => `${(i / 48) * 24},${y(i / 48)}`).join(" ");
  return (
    <svg aria-hidden="true" viewBox="0 0 24 10" preserveAspectRatio="none" className={big ? "h-[22px] w-[60px]" : "pointer-events-none absolute inset-x-1.5 bottom-1 h-[20px] w-[calc(100%-12px)]"}>
      <polyline points={pts} fill="none" stroke={big ? "oklch(0.9 0.02 250)" : "oklch(0.14 0.02 250)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
      {p !== null && <circle cx={p * 24} cy={y(p)} r="1.9" fill="oklch(0.98 0.01 95)" stroke="oklch(0.14 0.02 250)" strokeWidth="0.8" />}
    </svg>
  );
}

// a ring that fills as the scene goes by: the cell shows where it is between its start and its end
function Ring({ p }: { p: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute right-[5px] top-[5px] block h-[20px] w-[20px] rounded-full"
      style={{ background: `conic-gradient(oklch(0.98 0.01 95) ${p * 360}deg, oklch(0 0 0 / 0.35) 0)`, WebkitMask: "radial-gradient(circle, transparent 6px, #000 6.5px)", mask: "radial-gradient(circle, transparent 6px, #000 6.5px)" }}
    />
  );
}

type Sel = { kind: "cell"; i: number; stem: string } | { kind: "bound"; i: number } | null;
interface Clip { level: number; shape: CellShape; cycle: number; tail: number }

// The Remix plan as a pad controller: a column per scene, a row per stem, a header pad per scene (its role and length), and between two columns the link that says how one scene goes into the next.
// Click a cell to select it (and step its level), a link to choose its transition; the panel under the grid edits what is selected.
export function RemixGrid({ scenes, cur, pos, duration, beatSec, progress, live, running, modes, looping, queued, transOf, onLaunch, onQueue, onMode, onLoop, onSkip, onToggle, onCell, onShape, onCycle, onTail, onTrans, onAudition, onCellMode }: {
  scenes: Scene[];
  cur: number;
  pos: number;
  duration: number;
  beatSec: number;
  progress: (i: number) => number;
  live: (stem: string) => number; // the level a stem really has now
  running: boolean; // the remix is playing: the hands are live
  modes: Record<string, "auto" | "hold" | "mute" | "solo">;
  looping: boolean;
  queued: number | null; // the scene the remix will go to when the one that plays ends
  onLaunch: (i: number) => void;
  onQueue: (i: number) => void;
  transOf: (i: number) => { spec: TransSpec; auto: boolean; why: string };
  onMode: (stem: string, mode: "auto" | "hold" | "mute" | "solo") => void;
  onLoop: () => void;
  onSkip: () => void;
  onToggle: (i: number) => void;
  onCell: (i: number, stem: string, level: number) => void;
  onShape: (i: number, stem: string, shape: CellShape) => void;
  onCycle: (i: number, stem: string, bars: number) => void;
  onTail: (i: number, stem: string, beats: number) => void;
  onTrans: (i: number, spec: TransSpec) => void;
  onAudition: (i: number) => void;
  onCellMode: (stem: string, mode: "auto" | "hold" | "mute", scenes: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-col="${cur}"]`);
    if (el && box.current) {
      const b = box.current;
      b.scrollTo({ left: el.offsetLeft - b.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
    }
  }, [cur]);
  const pct = duration > 0 ? Math.max(0, Math.min(100, (pos / duration) * 100)) : 0;
  const pulse = `${Math.max(0.25, beatSec)}s`;
  const solo = Object.values(modes).includes("solo");

  // ---- the panel of the selection ----
  const inspector = () => {
    if (!sel) return <div className="text-[12px] text-soft">Clique une cellule pour la régler en détail, ou le lien entre deux colonnes pour choisir la transition.</div>;
    if (sel.kind === "bound") {
      const next = scenes[sel.i + 1], prev = scenes[sel.i];
      if (!next || !prev) return null;
      const r = transOf(sel.i + 1);
      const stored = next.trans;
      const lengthOf = (style: TransStyle, beats: number) => (beats > 0 ? beats : ownBeats(style));
      return (
        <div className="flex flex-col gap-2" role="group" aria-label="Transition entre deux scènes">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hw-cap">Transition · {ROLE_LABELS[prev.role]} {sel.i + 1} → {ROLE_LABELS[next.role]} {sel.i + 2}</span>
            <button type="button" onClick={() => onAudition(sel.i)} className="hw-go px-3" title="Lance le remix deux mesures avant cette frontière et joue la transition">Écouter la transition</button>
          </div>
          <div className="text-[12px] text-soft">{r.auto ? `Automatique : ${TRANS_STYLES.find((x) => x.id === r.spec.style)?.label} ${BEATS_LABEL[r.spec.beats] ?? `${r.spec.beats} temps`} (${r.why}).` : `${TRANS_STYLES.find((x) => x.id === r.spec.style)?.label}, ${BEATS_LABEL[r.spec.beats] ?? `${r.spec.beats} temps`}.`}</div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Style de la transition">
            {TRANS_STYLES.map((st) => (
              <button key={st.id} type="button" aria-pressed={stored.style === st.id} onClick={() => onTrans(sel.i + 1, { style: st.id, beats: st.id === "auto" ? 0 : stored.beats })} className={`hw-btn px-2.5 ${stored.style === st.id ? "hw-btn-on" : ""}`} title={st.hint}>{st.label}</button>
            ))}
          </div>
          {stored.style !== "auto" && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Durée de la transition">
              <span className="hw-cap">Durée</span>
              {TRANS_BEATS.map((b) => (
                <button key={b} type="button" aria-pressed={lengthOf(stored.style, stored.beats) === b} onClick={() => onTrans(sel.i + 1, { style: stored.style, beats: b })} className={`hw-btn px-2 ${lengthOf(stored.style, stored.beats) === b ? "hw-btn-on" : ""}`}>{BEATS_LABEL[b]}</button>
              ))}
            </div>
          )}
          <div className="text-[11px] text-soft">{TRANS_STYLES.find((x) => x.id === stored.style)?.hint}</div>
        </div>
      );
    }
    const s = scenes[sel.i];
    const st = STEMS.find((x) => x.name === sel.stem);
    if (!s || !st) return null;
    const lv = s.levels[sel.stem] ?? 0, shape = s.shapes[sel.stem] ?? "flat", cycle = s.cycles[sel.stem] ?? DEFAULT_CYCLE, tail = s.tails[sel.stem] ?? 0;
    const cyclic = shape === "pulse" || shape === "swell" || shape === "gate";
    const hereNow = running && sel.i === cur;
    const copy = () => setClip({ level: lv, shape, cycle, tail });
    const paste = (to: number) => { if (!clip) return; onCell(to, sel.stem, clip.level); onShape(to, sel.stem, clip.shape); onCycle(to, sel.stem, clip.cycle); onTail(to, sel.stem, clip.tail); };
    const mode = modes[sel.stem] ?? "auto";
    return (
      <div className="flex flex-col gap-2" role="group" aria-label={`Cellule ${st.label}, scène ${sel.i + 1}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hw-cap">{st.label} · {ROLE_LABELS[s.role]} {sel.i + 1} · {s.bars} mesures</span>
          <button type="button" onClick={copy} className="hw-btn px-2" title="Garde le niveau, la forme, le cycle et le chevauchement de cette cellule">Copier</button>
          <button type="button" disabled={!clip} onClick={() => paste(sel.i)} className="hw-btn px-2" title="Colle ce qui a été copié dans cette cellule">Coller</button>
          <button type="button" onClick={() => scenes.forEach((x, i) => { if (x.role === s.role && i !== sel.i) { onCell(i, sel.stem, lv); onShape(i, sel.stem, shape); onCycle(i, sel.stem, cycle); onTail(i, sel.stem, tail); } })} className="hw-btn px-2" title={`Applique cette cellule à toutes les scènes « ${ROLE_LABELS[s.role]} »`}>Toutes les « {ROLE_LABELS[s.role]} »</button>
        </div>
        <label className="hw-cap flex items-center gap-2">Niveau
          <input type="range" min={0} max={100} step={5} value={Math.round(lv * 100)} onChange={(e) => onCell(sel.i, sel.stem, Number(e.target.value) / 100)} aria-label={`Niveau de ${st.label} dans la scène ${sel.i + 1}`} className="w-48" />
          <span className="w-10 font-mono text-[12px]">{Math.round(lv * 100)} %</span>
        </label>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Forme">
          <span className="hw-cap w-[92px]">Forme</span>
          {CELL_SHAPES.map((sh) => (
            <button key={sh} type="button" aria-pressed={shape === sh} onClick={() => onShape(sel.i, sel.stem, sh)} className={`hw-btn px-2 ${shape === sh ? "hw-btn-on" : ""}`}>{SHAPE_LABEL[sh]}</button>
          ))}
          <ShapeGlyph shape={shape} bars={s.bars} cycle={cycle} p={null} big />
        </div>
        {cyclic && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cycle">
            <span className="hw-cap w-[92px]">Cycle</span>
            {CYCLE_BARS.map((c) => <button key={c} type="button" aria-pressed={cycle === c} onClick={() => onCycle(sel.i, sel.stem, c)} className={`hw-btn px-2 ${cycle === c ? "hw-btn-on" : ""}`}>{c} mes.</button>)}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chevauchement">
          <span className="hw-cap w-[92px]" title="Le son de cette piste continue dans la scène suivante au lieu de s'arrêter net">Chevauche</span>
          {TAIL_BEATS.map((b) => <button key={b} type="button" aria-pressed={tail === b} onClick={() => onTail(sel.i, sel.stem, b)} className={`hw-btn px-2 ${tail === b ? "hw-btn-on" : ""}`}>{TAIL_LABEL[b]}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Main sur la cellule">
          <span className="hw-cap w-[92px]">En direct</span>
          <button type="button" disabled={!hereNow} aria-pressed={mode === "mute"} onClick={() => onCellMode(sel.stem, mode === "mute" ? "auto" : "mute", 1)} className={`hw-btn px-2 ${mode === "mute" ? "hw-btn-on" : ""}`} title="Coupe cette piste jusqu'à la fin de la scène qui joue, puis le plan reprend">Couper cette scène</button>
          <button type="button" disabled={!hereNow} aria-pressed={mode === "hold"} onClick={() => onCellMode(sel.stem, mode === "hold" ? "auto" : "hold", 2)} className={`hw-btn px-2 ${mode === "hold" ? "hw-btn-on" : ""}`} title="Garde cette piste telle qu'elle est pendant cette scène et la suivante">Garder pour la suivante</button>
          {!hereNow && <span className="text-[10px] text-soft">{running ? "Sélectionne une cellule de la colonne qui joue." : "Lance le remix."}</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="hw-group flex flex-col gap-2 p-3">
      <div role="progressbar" aria-label="Avancement du remix" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--sk-well)" }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--sk-led)" }} />
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Commandes de la scène">
        <button type="button" disabled={!running} aria-pressed={looping} onClick={onLoop} className={`hw-btn px-3 ${looping ? "hw-btn-on" : ""}`} title="La scène qui joue recommence sans fin, jusqu'à ce que tu relâches">Boucler la scène</button>
        <button type="button" disabled={!running} onClick={onSkip} className="hw-btn px-3" title="Passe à la scène suivante à la prochaine mesure">Scène suivante</button>
        <span className="text-[11px] text-soft">{running ? "M maintient une piste, X la coupe, S la joue seule : à côté de son nom." : "Lance le remix pour agir sur les pistes."}</span>
      </div>
      <div className="flex gap-2">
        <div className="flex shrink-0 flex-col gap-1.5" style={{ paddingTop: HEAD_H + 6 }}>
          {STEMS.map((s) => {
            const mode = modes[s.name] ?? "auto";
            const tog = (m: "hold" | "mute" | "solo") => onMode(s.name, mode === m ? "auto" : m);
            const btn = (m: "hold" | "mute" | "solo", letter: string, title: string, hue: number) => (
              <button type="button" disabled={!running} aria-pressed={mode === m} aria-label={`${title} : ${s.label}`} title={`${title} : ${s.label}`} onClick={() => tog(m)} className={`hw-btn w-[26px] ${mode === m ? "hw-btn-on" : ""}`} style={{ ["--led" as string]: `oklch(0.8 0.16 ${hue})` }}>{letter}</button>
            );
            return (
              <div key={s.name} className="flex items-center gap-1" style={{ height: CELL_H }}>
                <span className="hw-cap w-[72px]">{s.label}</span>
                {btn("hold", "M", "Maintenir : la piste reste comme elle est, le plan n'y touche plus", 195)}
                {btn("mute", "X", "Couper", 25)}
                {btn("solo", "S", "Solo : seule cette piste joue", 90)}
              </div>
            );
          })}
        </div>
        <div ref={box} className="flex min-w-0 flex-1 overflow-x-auto pb-2" role="group" aria-label="Plan du remix">
          {scenes.map((s, i) => {
            const active = i === cur;
            const tr = i + 1 < scenes.length ? transOf(i + 1) : null;
            const linkSel = sel?.kind === "bound" && sel.i === i;
            return (
              <div key={i} className="flex shrink-0">
                <div data-col={i} className="flex shrink-0 flex-col gap-1.5" style={{ width: CELL_W, animation: active ? `remixPulse ${pulse} ease-in-out infinite` : "none" }}>
                  <button
                    type="button"
                    aria-pressed={s.on}
                    aria-label={`${s.label}, ${s.bars} mesures${s.on ? "" : ", désactivée"}`}
                    onClick={() => onToggle(i)}
                    className="flex flex-col items-center justify-center rounded "
                    style={{ height: HEAD_H, ...padStyle(s.role, 0.95, s.on, active), color: "var(--sk-on)" }}
                    title={`${ROLE_LABELS[s.role]} · ${s.bars} mesures : clique pour ${s.on ? "désactiver" : "réactiver"} la scène`}
                  >
                    <span className="text-[14px] font-black leading-none">{SHORT[s.role]}</span>
                    <span className="font-mono text-[13px] font-bold leading-none">{s.bars}</span>
                  </button>
                  {STEMS.map((st) => {
                    const lv = s.levels[st.name] ?? 0;
                    const shape = s.shapes[st.name] ?? "flat";
                    const cycle = s.cycles[st.name] ?? DEFAULT_CYCLE;
                    const tail = s.tails[st.name] ?? 0;
                    const cyclic = shape === "pulse" || shape === "swell" || shape === "gate";
                    const p = active && s.on && lv > 0 ? progress(i) : null;
                    const shown = p !== null ? live(st.name) : lv; // the playing column is lit by what is really heard
                    const isSel = sel?.kind === "cell" && sel.i === i && sel.stem === st.name;
                    const mode = modes[st.name] ?? "auto";
                    return (
                      <button
                        key={st.name}
                        type="button"
                        aria-pressed={isSel}
                        aria-label={`${st.label}, scène ${i + 1}, niveau ${Math.round(lv * 100)} %, ${SHAPE_LABEL[shape]}${cyclic ? `, cycle de ${cycle} mesure${cycle > 1 ? "s" : ""}` : ""}${tail > 0 ? `, chevauche ${TAIL_LABEL[tail]}` : ""}`}
                        onClick={(e) => { setSel({ kind: "cell", i, stem: st.name }); if (e.shiftKey) onShape(i, st.name, nextShape(shape)); else if (e.altKey) onCycle(i, st.name, nextCycle(cycle)); else onCell(i, st.name, nextLevel(lv)); }}
                        className="relative w-full rounded "
                        style={{ height: CELL_H, ...padStyle(s.role, shown, s.on, active), opacity: mode === "mute" || (solo && mode !== "solo") ? 0.3 : 1, boxShadow: isSel ? "0 0 0 3px oklch(0.97 0.02 95)" : mode === "hold" ? "0 0 0 2px oklch(0.8 0.15 195)" : mode === "solo" ? "0 0 0 2px oklch(0.85 0.15 90)" : padStyle(s.role, shown, s.on, active).boxShadow }}
                        title={`${st.label} : ${Math.round(lv * 100)} %, ${SHAPE_LABEL[shape].toLowerCase()}. Clic : sélectionne et change le niveau, le panneau en dessous règle tout. Maj + clic : forme. Alt + clic : cycle.`}
                      >
                        <ShapeGlyph shape={shape} bars={s.bars} cycle={cycle} p={p} />
                        {p !== null && <Ring p={p} />}
                        {cyclic && <span aria-hidden="true" className="pointer-events-none absolute left-[6px] top-[4px] font-mono text-[13px] font-black leading-none" style={{ color: "var(--sk-on)" }}>{cycle}</span>}
                        {tail > 0 && <span aria-hidden="true" className="pointer-events-none absolute bottom-[3px] right-[4px] rounded px-[3px] font-mono text-[10px] font-black leading-[11px]" style={{ background: "var(--sk-well)", color: "oklch(0.92 0.12 60)" }}>→{tail}</span>}
                      </button>
                    );
                  })}
                  <div className="flex gap-1">
                    <button type="button" disabled={!running} aria-label={`Lancer la scène ${i + 1} à la prochaine mesure`} title="Lancer cette scène à la prochaine mesure, avec sa transition" onClick={() => onLaunch(i)} className="hw-btn flex-1"><PlayIcon /></button>
                    <button type="button" disabled={!running} aria-pressed={queued === i} aria-label={`Mettre la scène ${i + 1} en file d'attente`} title="Mettre cette scène en file d'attente : le remix y va quand la scène qui joue est finie" onClick={() => onQueue(i)} className={`hw-btn flex-1 ${queued === i ? "hw-btn-on" : ""}`}><QueueIcon /></button>
                  </div>
                  <div aria-hidden="true" className="flex gap-1 text-[11px] font-bold leading-none text-soft">
                    {s.sweep && <span>Fil</span>}{s.kit && <span>Kit</span>}{s.choir && <span>Cho</span>}{s.add.beat || s.add.bass || s.add.synth || s.add.harmony ? <span>+</span> : null}
                  </div>
                </div>
                {tr && (
                  <div className="flex shrink-0 flex-col items-center gap-1.5" style={{ width: LINK_W }}>
                    <button
                      type="button"
                      aria-pressed={linkSel}
                      aria-label={`Transition de la scène ${i + 1} à la scène ${i + 2} : ${TRANS_STYLES.find((x) => x.id === tr.spec.style)?.label}${tr.auto ? " (automatique)" : ""}`}
                      onClick={() => setSel({ kind: "bound", i })}
                      className="rounded text-[11px] font-black "
                      style={{ height: HEAD_H, width: LINK_W - 4, backgroundColor: `oklch(${tr.auto ? 0.3 : 0.78} ${tr.auto ? 0.05 : 0.14} ${STYLE_HUE[tr.spec.style]})`, color: tr.auto ? "var(--sk-soft)" : "var(--sk-on)", border: tr.auto ? "1px dashed oklch(0.6 0.05 250)" : "1px solid transparent", boxShadow: linkSel ? "0 0 0 3px oklch(0.97 0.02 95)" : "none" }}
                      title={`${TRANS_STYLES.find((x) => x.id === tr.spec.style)?.label} · ${BEATS_LABEL[tr.spec.beats] ?? `${tr.spec.beats} temps`}${tr.auto ? ` (automatique : ${tr.why})` : ""} : clique pour régler la transition`}
                    >
                      {STYLE_SHORT[tr.spec.style]}
                    </button>
                    <div aria-hidden="true" className="w-px flex-1" style={{ background: "var(--sk-lane-beat)" }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="rounded-md p-3" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>{inspector()}</div>
      <div className="text-[11px] leading-snug text-soft">Clic sur une cellule : la sélectionne et change son niveau · Maj + clic : forme · Alt + clic : cycle. Le lien entre deux colonnes (FO fondu, FI filtre, EC écho, FR frein, RO roll, RE réverb, MO montée, CO coupe ; pointillé = automatique) règle la transition. →n sur une cellule : la piste chevauche la scène suivante de n temps.</div>
      <style>{`@keyframes remixPulse { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.35); } }`}</style>
    </div>
  );
}
