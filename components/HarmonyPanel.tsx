"use client";
import { useEffect, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import type { Deck } from "@/lib/audio/Deck";
import { keyCompat, bestShift, camelotHue, type KeyResult } from "@/lib/audio/key";
import { HARMONY_MOVES, applyMove, mashupOn, startMashup, stopMashup, walkHome, walking } from "@/lib/audio/harmonyMoves";

const DeckCard = ({ deck, side, color, onChange }: { deck: Deck; side: "A" | "B"; color: string; onChange: () => void }) => {
  const effKey = deck.effectiveKey;
  const bpm = deck.effectiveBPM;

  return (
    <div className="hw-panel relative flex flex-col gap-3 p-3">
      <div className="flex items-center gap-2">
        <span className="hw-cap">Platine {side}</span>
        <span className="hw-cap">♩ {bpm ? bpm.toFixed(1) : "—"}</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <div className="text-[12px] font-bold truncate max-w-full">{deck.name || "— vide —"}</div>
        {effKey ? (
          <>
            <div
              className="h-[54px] w-[54px] rounded-full flex items-center justify-center text-[14px] font-bold"
              style={{ backgroundColor: `hsl(${camelotHue(effKey.camelot)} 75% 52%)` }}
            >
              {effKey.camelot}
            </div>
            <div className="text-[12px] font-bold">{effKey.name}</div>
            {deck.keyShift !== 0 && deck.key && (
              <div className="text-[10px] text-neutral-400">
                (d&apos;origine : {deck.key.name} {deck.key.camelot})
              </div>
            )}
          </>
        ) : (
          <>
            <div className="h-[54px] w-[54px] rounded-full flex items-center justify-center text-[14px] font-bold bg-neutral-700">—</div>
            <div className="text-[10px] text-neutral-400">Tonalité non détectée</div>
          </>
        )}
      </div>
      <div className="hw-recess flex flex-wrap gap-1">
        <button
          className={`hw-btn px-2 ${deck.keyShift === -2 ? "hw-btn-on" : ""}`}
          onClick={() => { deck.setKeyShift(-2); onChange(); }}
          style={{ ["--led" as string]: color }}
        >
          −2
        </button>
        <button
          className={`hw-btn px-2 ${deck.keyShift === -1 ? "hw-btn-on" : ""}`}
          onClick={() => { deck.setKeyShift(-1); onChange(); }}
          style={{ ["--led" as string]: color }}
        >
          −1
        </button>
        <button
          className={`hw-btn px-2 ${deck.keyShift === 0 ? "hw-btn-on" : ""}`}
          onClick={() => { deck.setKeyShift(0); onChange(); }}
          style={{ ["--led" as string]: color }}
        >
          0
        </button>
        <button
          className={`hw-btn px-2 ${deck.keyShift === 1 ? "hw-btn-on" : ""}`}
          onClick={() => { deck.setKeyShift(1); onChange(); }}
          style={{ ["--led" as string]: color }}
        >
          +1
        </button>
        <button
          className={`hw-btn px-2 ${deck.keyShift === 2 ? "hw-btn-on" : ""}`}
          onClick={() => { deck.setKeyShift(2); onChange(); }}
          style={{ ["--led" as string]: color }}
        >
          +2
        </button>
      </div>
      <div className="hw-recess flex flex-wrap items-center gap-1">
        <button
          className={`hw-btn px-2`}
          onClick={() => { deck.setKeyShift(deck.keyShift - 1); onChange(); }}
          disabled={deck.keyShift <= -6}
          style={{ ["--led" as string]: color }}
        >
          −
        </button>
        <span className="text-[11px] font-bold px-2 py-1">
          {deck.keyShift > 0 ? `+${deck.keyShift}` : deck.keyShift} demi-ton(s)
        </span>
        <button
          className={`hw-btn px-2`}
          onClick={() => { deck.setKeyShift(deck.keyShift + 1); onChange(); }}
          disabled={deck.keyShift >= 6}
          style={{ ["--led" as string]: color }}
        >
          +
        </button>
        <button
          className={`hw-btn ml-3 px-2 ${deck.keyLock ? "hw-btn-on" : ""}`}
          onClick={() => { deck.toggleKeyLock(); onChange(); }}
          style={{ ["--led" as string]: color }}
          title="Garde la hauteur du morceau quand tu changes le tempo"
        >
          Key lock
        </button>
      </div>
    </div>
  );
};

export function HarmonyPanel({ engine }: { engine: DJEngine }) {
  const [, setV] = useState(0);
  const [mover, setMover] = useState<"A" | "B">("B");
  const [note, setNote] = useState<string | null>(null);
  const force = () => setV((n) => n + 1);

  useEffect(() => {
    const iv = setInterval(force, 400);
    return () => clearInterval(iv);
  }, [engine]);

  const sector = (r0: number, r1: number, a0: number, a1: number): string => {
    const x0 = Math.cos(a0) * r0;
    const y0 = Math.sin(a0) * r0;
    const x1 = Math.cos(a1) * r0;
    const y1 = Math.sin(a1) * r0;
    const x2 = Math.cos(a1) * r1;
    const y2 = Math.sin(a1) * r1;
    const x3 = Math.cos(a0) * r1;
    const y3 = Math.sin(a0) * r1;
    return `M ${x0} ${y0} A ${r0} ${r0} 0 0 1 ${x1} ${y1} L ${x2} ${y2} A ${r1} ${r1} 0 0 0 ${x3} ${y3} Z`;
  };

  const camelotCell = (k: KeyResult): { n: number; letter: "A" | "B" } => ({
    n: parseInt(k.camelot, 10),
    letter: k.camelot.endsWith("A") ? "A" : "B"
  });

  const isCompat = (n: number, letter: "A" | "B", eff: KeyResult | null): boolean => {
    if (!eff) return false;
    const cell = camelotCell(eff);
    const dn = Math.min(Math.abs(n - cell.n), 12 - Math.abs(n - cell.n));
    return dn === 0 || (dn === 1 && letter === cell.letter);
  };

  const effA = engine.deckA.effectiveKey;
  const effB = engine.deckB.effectiveKey;
  const compat = effA && effB ? keyCompat(effA, effB) : null;

  return (
    <div className="hw-panel relative flex flex-col gap-3 p-3">
      <div>
        <span className="text-[11px] text-soft">Tonalité des morceaux · compatibilité Camelot · décalage en demi-tons</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <DeckCard deck={engine.deckA} side="A" color="#38bdf8" onChange={force} />
        <DeckCard deck={engine.deckB} side="B" color="#f59e0b" onChange={force} />
      </div>
      {compat ? (
        <div className="hw-recess flex flex-col gap-2 p-2">
          <div className="flex items-center gap-2">
            <div
              className="hw-lamp" data-on
              style={{ ["--led" as string]: compat.level === 3 ? "#4ade80" : compat.level === 2 ? "#a3e635" : compat.level === 1 ? "var(--sk-led)" : "#f87171" }}
            />
            <span className="text-[12px] font-bold">{compat.label}</span>
            <span className="text-[10px] text-neutral-400">A {effA!.camelot} ↔ B {effB!.camelot}</span>
          </div>
          <div className="flex gap-2">
            <button
              className="hw-btn px-2"
              onClick={() => {
                const extra = bestShift(effB!, effA!);
                engine.deckB.setKeyShift(engine.deckB.keyShift + extra);
                force();
              }}
            >
              Accorder B sur A
            </button>
            <button
              className="hw-btn px-2"
              onClick={() => {
                const extra = bestShift(effA!, effB!);
                engine.deckA.setKeyShift(engine.deckA.keyShift + extra);
                force();
              }}
            >
              Accorder A sur B
            </button>
          </div>
        </div>
      ) : (
        <div className="text-[10px] text-neutral-400">Charge un morceau sur chaque platine pour comparer les tonalités</div>
      )}
      <div className="hw-recess flex flex-col gap-2 p-2">
        <span className="hw-cap">Mouvements d&apos;énergie</span>
        <span className="text-[10px] text-neutral-400">Transpose un deck pour qu&apos;il tombe juste à côté de l&apos;autre sur la roue : même case, un cran plus haut (ça monte), plus bas (ça se calme), ou deux crans (boost).</span>
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-neutral-400">Bouger le deck</span>
          {(["A", "B"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={mover === s} onClick={() => setMover(s)} className={`hw-btn px-2 ${mover === s ? "hw-btn-on" : ""}`} style={{ ["--led" as string]: s === "A" ? "#38bdf8" : "#f59e0b" }}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {HARMONY_MOVES.map(([id, name, title]) => (
            <button
              key={id}
              type="button"
              title={title}
              disabled={!effA || !effB}
              onClick={() => {
                const d = mover === "A" ? engine.deckA : engine.deckB, o = mover === "A" ? engine.deckB : engine.deckA;
                const sh = applyMove(d, o, id);
                setNote(sh === null ? "Tonalité inconnue sur un des decks." : `Deck ${mover} transposé de ${sh > 0 ? "+" : ""}${sh} demi-ton(s) : ${d.effectiveKey?.camelot ?? ""}`);
                force();
              }}
              className="hw-btn px-2"
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            title="Revient à la tonalité d'origine un demi-ton toutes les 2 mesures : on ne l'entend pas glisser"
            onClick={() => { walkHome(mover === "A" ? engine.deckA : engine.deckB); force(); }}
            className={`hw-btn px-2 ${walking(mover === "A" ? engine.deckA : engine.deckB) ? "hw-btn-on" : ""}`}
          >
            Retour en douceur
          </button>
        </div>
        <span className="hw-cap">A cappella</span>
        <span className="text-[10px] text-neutral-400">La voix d&apos;un deck sur l&apos;instrumental de l&apos;autre, transposée dans sa tonalité et calée sur son tempo (stems nécessaires des deux côtés).</span>
        <div className="flex flex-wrap gap-1">
          {mashupOn(engine) ? (
            <button type="button" onClick={() => { stopMashup(engine); setNote("Mashup fini : tout est revenu comme avant."); force(); }} className="hw-btn hw-btn-on px-2">
              Fin du mashup
            </button>
          ) : (
            (["A", "B"] as const).map((s) => (
              <button key={s} type="button" onClick={() => { setNote(startMashup(engine, s) ?? `Voix de ${s} sur l'instrumental de ${s === "A" ? "B" : "A"}.`); force(); }} className="hw-btn px-2" style={{ ["--led" as string]: s === "A" ? "#38bdf8" : "#f59e0b" }}>
                Voix de {s} sur {s === "A" ? "B" : "A"}
              </button>
            ))
          )}
        </div>
        {note && <span aria-live="polite" className="text-[10px] text-neutral-200">{note}</span>}
      </div>
      <svg viewBox="-100 -100 200 200" role="img" aria-label="Roue Camelot : en bleu les tonalités du deck A, en orange celles du deck B" className="mx-auto aspect-square w-full max-w-[340px]">
        {Array.from({ length: 24 }, (_, i) => {
          const n = (i % 12) + 1, letter = i < 12 ? "B" : "A", angle = ((n % 12) * 30 - 90) * (Math.PI / 180), [r0, r1] = i < 12 ? [34, 62] : [64, 94];
          const here = (k: KeyResult | null) => !!k && n === camelotCell(k).n && letter === camelotCell(k).letter;
          const goes = [here(effA) || isCompat(n, letter, effA) ? "#38bdf8" : "", here(effB) || isCompat(n, letter, effB) ? "#f59e0b" : ""].filter(Boolean);
          const on = here(effA) || here(effB);
          return (
            <g key={i}>
              <path d={sector(r0, r1, angle - 0.24, angle + 0.24)} stroke={goes.length > 1 ? "var(--sk-ink)" : goes[0] ?? "var(--sk-rim)"} strokeWidth={goes.length ? 2 : 1}
                fill={here(effA) ? "#38bdf8" : here(effB) ? "#f59e0b" : `color-mix(in oklab, hsl(${camelotHue(`${n}A`)} 75% 55%) ${goes.length ? 38 : 22}%, var(--sk-well))`} />
              <text x={(Math.cos(angle) * (r0 + r1)) / 2} y={(Math.sin(angle) * (r0 + r1)) / 2} textAnchor="middle" dominantBaseline="central" fill={on ? "var(--sk-on)" : "var(--sk-ink)"} fontSize="10" fontWeight="700">{n}{letter}</text>
            </g>
          );
        })}
      </svg>
      <div className="text-[10px] text-neutral-400">
        Le décalage change la hauteur du morceau sans changer son tempo (qualité maximale jusqu&apos;à ±3 demi-tons).
      </div>
    </div>
  );
}
