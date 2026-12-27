"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { dx7Lab, STAB_RHYTHMS, type StabRhythm } from "@/lib/audio/dx7Lab";
import { DX7_PATCHES, dx7Patch } from "@/lib/audio/dx7Patches";
import { DX7_ALGORITHMS, algorithmLayout } from "@/lib/audio/dx7Algorithms";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { HwKnob } from "../hw/HwKnob";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { VuPair } from "../hw/VuMeter";
import { JamPads, JamSeg, JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { JamHelp } from "./JamHelp";

const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;
const MODE_SHORT = { off: "Off", stabs: "Stabs", accords: "Chords", basse: "Bass" } as const;

// the algorithm as the front panel prints it: carriers (heard) filled, modulators outlined, an arrow looping on the operator that feeds back
function AlgorithmDiagram({ id }: { id: number }) {
  const a = DX7_ALGORITHMS[id] ?? DX7_ALGORITHMS[5];
  const lay = algorithmLayout(a);
  const W = 30, H = 20, GX = 14, GY = 18;
  const x = (col: number) => 8 + col * (W + GX);
  const y = (row: number) => 8 + row * (H + GY);
  const width = 16 + lay.cols * (W + GX) - GX;
  const height = 16 + lay.rows * (H + GY) - GY;
  const at = (op: number) => lay.nodes.find((n) => n.op === op)!;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={Math.min(150, width * 1.4)} role="img" aria-label={`Algorithme ${id}`} className="block">
      {lay.edges.map((e, i) => {
        const f = at(e.from), t = at(e.to);
        return <line key={i} x1={x(f.col) + W / 2} y1={y(f.row) + H} x2={x(t.col) + W / 2} y2={y(t.row)} stroke="oklch(0.85 0.01 250)" strokeWidth="1.5" />;
      })}
      {lay.nodes.map((n) => (
        <g key={n.op}>
          <rect x={x(n.col)} y={y(n.row)} width={W} height={H} rx="2" fill={n.carrier ? "var(--sk-led)" : "oklch(0.16 0.006 250)"} stroke="oklch(0.85 0.01 250)" strokeWidth="1.5" />
          <text x={x(n.col) + W / 2} y={y(n.row) + H / 2} fontSize="11" fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={n.carrier ? "var(--sk-on)" : "oklch(0.92 0.01 250)"}>{n.op}</text>
          {n.op === a.fb && <path d={`M ${x(n.col) + W} ${y(n.row) + 4} h 6 v -8 h -${W / 2 + 6} v 4`} fill="none" stroke="oklch(0.85 0.01 250)" strokeWidth="1.3" />}
        </g>
      ))}
    </svg>
  );
}

export function Dx7LabPanel({ engine }: { engine: DJEngine }) {
  const m = dx7Lab(engine);
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const patch = dx7Patch(m.patch);
  const index = DX7_PATCHES.findIndex((p) => p.id === patch.id) + 1;
  const levels = stereoMeter(engine).levels;
  const families = [...new Set(DX7_PATCHES.map((p) => p.family))];
  return (
    <JamShell title="DX7" tag="synthé FM à six opérateurs sur les accords du morceau" color={C} status={m.status()} deckName={m.deck() === engine.deckA ? "A" : "B"} pref={m.pref} onPref={(p) => { m.set("pref", p); bump(); }} lit={() => m.lit()} warning={m.warning()} onReset={() => { m.reset(); bump(); }} stemsOff={m.canEnableStems()} stemsLoading={m.stemsLoading()} onEnableStems={() => { void m.enableStems(); bump(); }}>
      <JamHelp>Choisis ce que joue le DX7 : des stabs en rythme sur les accords du morceau, les accords tenus, ou la basse du morceau doublée. Les pads jouent les accords de la tonalité à la main, en rythme, tant que tu les tiens. Chaque son est une vraie synthèse FM à six opérateurs (le schéma d&apos;algorithme est dessiné sous l&apos;afficheur) ; Brillance pousse les modulateurs, Durée règle la longueur des stabs.</JamHelp>

      {/* the front panel */}
      <div className="flex flex-wrap items-stretch gap-4">
        <div className="flex flex-col gap-2">
          <HwLcd label="Voix en cours" lines={[`${String(index).padStart(2, "0")} ${patch.name}`, `ALG ${String(patch.algorithm).padStart(2, "0")} FB ${patch.feedback} ${MODE_SHORT[m.mode]}`]} />
          <div className="rounded-sm p-1.5" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
            <AlgorithmDiagram id={patch.algorithm} />
          </div>
        </div>

        <div className="grid min-w-[220px] flex-1 auto-rows-min grid-cols-2 content-start gap-x-4 gap-y-2">
          {families.map((fam) => (
            <div key={fam} className="flex flex-col gap-1">
              <span className="hw-cap">{fam}</span>
              <div className="flex flex-wrap gap-1.5">
                {DX7_PATCHES.filter((p) => p.family === fam).map((p) => (
                  <HwButton key={p.id} label={p.name} on={p.id === patch.id} onClick={() => { m.setPatch(p.id); bump(); }} />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="flex gap-3">
            <HwKnob label="Niveau" skin="black" size={62} value={m.level} min={0} max={1.5} defaultValue={1} numbers format={pct} onChange={(v) => { m.setLevel(v); bump(); }} />
            <HwKnob label="Brillance" skin="black" size={62} value={m.bright} min={0} max={2} defaultValue={1} numbers format={pct} onChange={(v) => { m.setBright(v); bump(); }} />
            <HwKnob label="Durée" skin="black" size={62} value={m.gate} min={0.1} max={1} defaultValue={0.5} format={pct} onChange={(v) => { m.set("gate", v); bump(); }} />
            <HwKnob label="Réverb" skin="black" size={62} value={m.reverb} min={0} max={1} defaultValue={0} format={pct} onChange={(v) => { m.setReverb(v); bump(); }} />
            <HwKnob label="Écho" skin="black" size={62} value={m.echo} min={0} max={1} defaultValue={0} format={pct} onChange={(v) => { m.setEcho(v); bump(); }} />
          </div>
          <VuPair getLevels={levels} width={300} />
        </div>
      </div>

      <JamPads m={m} list={m.pads()} color={C} className="grid grid-cols-4 gap-2 sm:grid-cols-7" />
      <div className="flex flex-wrap gap-3">
        <JamSeg label="Joue" value={m.mode} options={[["off","Rien"],["stabs","Stabs"],["accords","Accords tenus"],["basse","Double la basse"]] as const} onChange={(v) => { m.set("mode", v); bump(); }} />
        <JamSeg label="Rythme des stabs" value={m.rhythm} options={(Object.keys(STAB_RHYTHMS) as StabRhythm[]).map((r) => [r, STAB_RHYTHMS[r].label] as const)} onChange={(v) => { m.set("rhythm", v); bump(); }} />
        <JamSeg label="Octave" value={String(m.octave)} options={[["-1","-1"],["0","0"],["1","+1"]] as const} onChange={(v) => { m.set("octave", Number(v)); bump(); }} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <JamSwap m={m} what="la partie" onChange={bump} />
        <span className="text-[10px] text-soft">Remplacer : le DX7 prend la place du stem « autre », ou de la basse en mode Double la basse</span>
      </div>
    </JamShell>
  );
}
