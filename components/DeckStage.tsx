"use client";

import { useEffect, useReducer, useRef } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { stageDouble } from "@/lib/audio/stageDouble";
import { stageShow, type SideId } from "@/lib/audio/stageShow";
import "./deckStage.css";
import { MOVE_FR, type Force, type Move } from "@/lib/liveShow";

const FORCES: readonly { readonly value: Force; readonly label: string }[] = [
  { value: 1, label: "Léger" },
  { value: 2, label: "Moyen" },
  { value: 3, label: "Fort" },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function fmtTime(sec: number): string {
  const safe = Number.isFinite(sec) ? sec : 0;
  const total = Math.max(0, Math.floor(safe));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function kindFr(kind: Move["kind"]): string {
  const label = MOVE_FR[kind];
  return typeof label === "string" && label.length > 0 ? label : String(kind);
}

export function DeckStage({
  engine,
  side,
  color,
}: {
  engine: DJEngine;
  side: SideId;
  color: string;
}) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const lastKey = useRef<string>("");

  useEffect(() => {
    stageDouble(engine);
    const readKey = (): string => {
      const show = stageShow(engine);
      const sd = show.sides[side];
      const deck = side === "A" ? engine.deckA : engine.deckB;
      const pos = deck.position();
      const dur = deck.duration;
      const bpm = deck.bpm;
      const secPerBar = bpm > 0 ? (60 / bpm) * 4 : 0;
      const barsLeft =
        secPerBar > 0 && dur > 0
          ? Math.max(0, Math.floor((dur - pos) / secPerBar))
          : 0;
      const posSlot = dur > 0 ? Math.round((pos / dur) * 200) : 0;
      const nextMove = show.next(side);
      const nowMove = show.now(side);

      return [
        show.version,
        sd.on ? "1" : "0",
        sd.state,
        nextMove ? nextMove.id : "-",
        barsLeft,
        nowMove ? nowMove.id : "-",
        posSlot,
      ].join("|");
    };

    lastKey.current = readKey();

    const id = window.setInterval(() => {
      const key = readKey();
      if (key !== lastKey.current) {
        lastKey.current = key;
        bump();
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [engine, side, bump]);

  const show = stageShow(engine);
  const sd = show.sides[side];
  const deck = side === "A" ? engine.deckA : engine.deckB;
  const on = sd.on;
  const state = sd.state;
  const moves = sd.moves;
  const skip = sd.skip;
  const nowMove = show.now(side);
  const nextMove = show.next(side);

  const pos = deck.position();
  const dur = deck.duration;
  const bpm = deck.bpm;
  const secPerBar = bpm > 0 ? (60 / bpm) * 4 : 0;
  const total =
    dur > 0 ? dur : moves.reduce((max, m) => Math.max(max, m.end, m.at), 1);
  const posPct = total > 0 ? clamp((pos / total) * 100, 0, 100) : 0;
  const barsUntil =
    nextMove && secPerBar > 0
      ? Math.max(0, Math.ceil((nextMove.at - pos) / secPerBar))
      : 0;

  const kinds = moves.map((m) => kindFr(m.kind)).join(", ");
  const timelineLabel =
    moves.length === 0
      ? "Frise de la scène : aucun événement"
      : `Frise de la scène : ${moves.length} ${
          moves.length > 1 ? "événements" : "événement"
        }${kinds ? ` (${kinds})` : ""}`;

  return (
    <div
      className="dst-stage"
      style={{ borderLeftColor: color }}
      data-side={side}
    >
      <div className="dst-row">
        <span className="hw-cap">Scène</span>

        <button
          type="button"
          className="hw-btn hw-go"
          aria-pressed={on}
          title="Le morceau se met en scène tout seul, d&apos;après sa préparation : batterie coupée avant le drop, montée, voix seule, écho sur le dernier mot"
          onClick={() => {
            show.setOn(side, !on);
            bump();
          }}
        >
          {on ? "Arrêter l'animation" : "Animer ce morceau"}
        </button>

        {on ? (
          <div
            className="prep-seg dst-seg"
            role="group"
            aria-label="Force de la mise en scène"
          >
            {FORCES.map((f) => (
              <button
                key={f.value}
                type="button"
                className="hw-btn"
                aria-pressed={sd.force === f.value}
                onClick={() => {
                  show.setForce(side, f.value);
                  bump();
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        ) : null}

        <span className="dst-spacer" />

        <button
          type="button"
          className="hw-btn"
          aria-pressed={show.clean}
          title="Quand deux morceaux se superposent, une seule basse et une seule voix restent : celles du morceau le plus fort"
          onClick={() => {
            show.setClean(!show.clean);
            bump();
          }}
        >
          Une basse, une voix
        </button>
      </div>

      {on ? (
        <div className="dst-body">
          {state === "ready" ? (
            <>
              <div className="dst-tl" role="group" aria-label={timelineLabel}>
                {moves.map((m) => {
                  const leftPct =
                    total > 0 ? clamp((m.at / total) * 100, 0, 100) : 0;
                  const widthPct =
                    total > 0
                      ? clamp(
                          ((m.end - m.at) / total) * 100,
                          0,
                          100 - leftPct,
                        )
                      : 0;
                  const skipped = skip.has(m.id);

                  return (
                    <button
                      key={m.id}
                      type="button"
                      className="dst-mark"
                      data-kind={m.kind}
                      data-skip={skipped ? "true" : "false"}
                      aria-pressed={!skipped}
                      aria-label={`${kindFr(m.kind)} : ${m.label}, ${
                        m.why
                      }, ${fmtTime(
                        m.at,
                      )}. Clique pour l'enlever ou la remettre`}
                      title={`${m.label}, ${m.why}, ${fmtTime(
                        m.at,
                      )}. Clique pour l'enlever ou la remettre`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                      }}
                      onClick={() => {
                        show.toggleSkip(side, m.id);
                        bump();
                      }}
                    />
                  );
                })}

                <span
                  className="dst-head"
                  style={{ left: `${posPct}%` }}
                  aria-hidden="true"
                />
              </div>

              <div className="dst-status" role="status">
                {nowMove ? (
                  <span className="dst-status-text">
                    En cours : {nowMove.label}
                  </span>
                ) : nextMove ? (
                  <>
                    <span className="dst-status-text">
                      Dans {barsUntil} mesure{barsUntil > 1 ? "s" : ""} : {nextMove.label},{" "}
                      {nextMove.why}
                    </span>
                    <button
                      type="button"
                      className="hw-btn"
                      onClick={() => {
                        show.toggleSkip(side, nextMove.id);
                        bump();
                      }}
                    >
                      Passer
                    </button>
                  </>
                ) : (
                  <span className="dst-status-text">
                    Plus rien de prévu
                  </span>
                )}
              </div>
            </>
          ) : state === "reading" ? (
            <p className="dst-msg">Je lis les stems…</p>
          ) : state === "nostems" ? (
            <p className="dst-msg">
              Il faut les stems de ce morceau : prépare-le dans Préparation.
            </p>
          ) : state === "wait" ? (
            <p className="dst-msg">Charge un morceau.</p>
          ) : state === "empty" ? (
            <p className="dst-msg">
              Rien à mettre en scène dans ce morceau.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
