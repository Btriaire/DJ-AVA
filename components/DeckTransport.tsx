"use client";
import { Glyph } from "./Icons";
import { Deck } from "@/lib/audio/Deck";


export function DeckTransport({ deck, color, side, stepping, onStep, onSync, autoSync, autoReset, pitch, onToggleAutoSync, onTogglePitchReset, onChange }: { deck: Deck; color: string; side: "A" | "B"; stepping: boolean; onStep: (dir: -1 | 1) => void; onSync: () => void; autoSync: boolean; autoReset: boolean; pitch: number; onToggleAutoSync: () => void; onTogglePitchReset: () => void; onChange: () => void }) {
  return (
    <div className="hw-recess flex flex-col gap-2 p-2" style={{ ["--led" as string]: color }}>
      <div>
        <div className="hw-cap">CUE & LECTURE</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="hw-btn px-2.5"
            disabled={stepping}
            onClick={() => { onStep(-1); onChange(); }}
            title={`Single précédent (morceaux classés sur le Deck ${side})`}
          >
            <Glyph k="prev" />
          </button>
          <button
            className="hw-btn px-2.5"
            onClick={() => { onStep(1); onChange(); }}
            title="Single suivant"
          >
            <Glyph k="next" />
          </button>
          <button
            className="hw-btn px-2.5"
            onClick={() => { deck.setCue(); onChange(); }}
            title="Poser un point de départ"
          >
            SET CUE
          </button>
          <button
            className="hw-btn px-2.5"
            onClick={() => { deck.gotoCue(); onChange(); }}
            title="Aller au point de départ"
          >
            CUE
          </button>
          <button
            className={`hw-btn flex-1 min-w-[120px] h-12 px-2.5 ${deck.playing ? "hw-transport-play" : ""}`}
            onClick={() => { deck.toggle(); onChange(); }}
          >
            {deck.playing ? <><Glyph k="pause" /> PAUSE</> : <><Glyph k="play" /> PLAY</>}
          </button>
          <button
            className="hw-btn px-2.5"
            onClick={onSync}
            title="Caler le tempo sur l'autre deck (immédiat)"
          >
            SYNC
          </button>
        </div>
      </div>

      <div>
        <div className="hw-cap">SAUT</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="hw-btn px-2.5"
            disabled={!deck.name}
            onClick={() => { deck.beatJump(-16, -15); onChange(); }}
            title={deck.bpm ? "Recule de 16 temps (4 mesures) : reste calé sur la grille" : "Recule de 15 s"}
          >
            {deck.bpm ? "«16" : "«15"}
          </button>
          <button
            className="hw-btn px-2.5"
            disabled={!deck.name}
            onClick={() => { deck.beatJump(-4, -5); onChange(); }}
            title={deck.bpm ? "Recule de 4 temps (1 mesure)" : "Recule de 5 s"}
          >
            {deck.bpm ? "‹4" : "‹5"}
          </button>
          <button
            className="hw-btn px-2.5"
            disabled={!deck.name}
            onClick={() => { deck.beatJump(4, 5); onChange(); }}
            title={deck.bpm ? "Avance de 4 temps (1 mesure)" : "Avance de 5 s"}
          >
            {deck.bpm ? "4›" : "5›"}
          </button>
          <button
            className="hw-btn px-2.5"
            disabled={!deck.name}
            onClick={() => { deck.beatJump(16, 15); onChange(); }}
            title={deck.bpm ? "Avance de 16 temps (4 mesures) : reste calé sur la grille" : "Avance de 15 s"}
          >
            {deck.bpm ? "16»" : "15»"}
          </button>
          <button
            className={`hw-btn px-2.5 ${deck.quantize ? "hw-btn-on" : ""}`}
            onClick={() => { deck.toggleQuantize(); onChange(); }}
            title="Quantize ON : calage automatique des départs, repères et boucles sur la grille rythmique / Quantize Off : déclenchement libre"
          >
            Q
          </button>
        </div>
      </div>

      <div>
        <div className="hw-cap">Tempo</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className={`hw-btn px-2.5 ${autoSync ? "hw-btn-on" : ""}`}
            aria-pressed={autoSync}
            onClick={onToggleAutoSync}
            title="Glisser progressivement vers le tempo de l'autre deck (6 s)"
          >
            Auto-sync
          </button>
          <button
            className={`hw-btn px-2.5 ${autoReset ? "hw-btn-on" : ""}`}
            disabled={Math.abs(pitch) <= 0.05 && !autoReset}
            aria-pressed={autoReset}
            onClick={onTogglePitchReset}
            title="Glisser progressivement le pitch pour revenir au tempo naturel 0% (5 s)"
          >
            Retour à 0 %
          </button>
        </div>
      </div>
    </div>
  );
}
