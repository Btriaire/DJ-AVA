"use client";
// AVA STRINGS : face avant (pupitres, jeux, scène, réglages, clavier).

import type { ReactNode } from "react";
import { K, Keys, Meter, nameOf, Next, Prog, R, useUnit, Wheels } from "./vstFaceKit";
import { Glyph } from "../Icons";
import "./vstStrings.css";

type SecId = "violins" | "violas" | "celli" | "bass" | "orch";
type StId = "sus" | "trem" | "pizz" | "spic";
type DeskSec = Exclude<SecId, "orch">;

const SECS: ReadonlyArray<{ id: SecId; name: string; range: string }> = [
  { id: "violins", name: "Violons", range: "Sol3 à Do7" },
  { id: "violas", name: "Altos", range: "Do3 à La5" },
  { id: "celli", name: "Violoncelles", range: "Do2 à Ré5" },
  { id: "bass", name: "Contrebasses", range: "Mi1 à Sol3" },
  { id: "orch", name: "Grand orchestre", range: "Les quatre pupitres ensemble" },
];

const STYLES: ReadonlyArray<{ id: StId; name: string; desc: string }> = [
  { id: "sus", name: "Tenu", desc: "L'archet tire de longues notes" },
  { id: "trem", name: "Trémolo", desc: "L'archet tremble : la tension monte" },
  { id: "pizz", name: "Pizzicato", desc: "Les cordes sont pincées au doigt" },
  { id: "spic", name: "Spiccato", desc: "L'archet rebondit : notes courtes" },
];

const CX = 620;
const CY = 292;
const RX = 560;
const RY = 232;
const D2R = Math.PI / 180;
const V_RATIO = 56 / 20;
const LABEL_K = 0.6;

function isSec(v: string): v is SecId {
  return v === "violins" || v === "violas" || v === "celli" || v === "bass" || v === "orch";
}

function isSty(v: string): v is StId {
  return v === "sus" || v === "trem" || v === "pizz" || v === "spic";
}

function isLong(t: StId): boolean {
  return t === "sus" || t === "trem";
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

type Desk = { sec: DeskSec; name: string; n: number; from: number; to: number; w: number };
type Seat = { x: number; y: number; a: number; w: number; h: number };
type DeskView = Desk & { seats: ReadonlyArray<Seat>; labelAt: { x: number; y: number } };

const DESKS: ReadonlyArray<Desk> = [
  { sec: "violins", name: "Violons", n: 10, from: -62, to: -28, w: 23 },
  { sec: "violas", name: "Altos", n: 6, from: -24, to: -5, w: 25 },
  { sec: "celli", name: "Violoncelles", n: 6, from: 5, to: 27, w: 29 },
  { sec: "bass", name: "Contrebasses", n: 4, from: 36, to: 66, w: 36 },
];

function seatsOf(d: Desk): Seat[] {
  const out: Seat[] = [];
  const span = d.to - d.from;
  for (let i = 0; i < d.n; i++) {
    const t = d.n > 1 ? i / (d.n - 1) : 0.5;
    const rad = (d.from + span * t) * D2R;
    const sx = RX * Math.sin(rad);
    const sy = RY * Math.cos(rad);
    out.push({
      x: r1(CX + sx),
      y: r1(CY - sy),
      a: r1(Math.atan2(sx, sy) / D2R),
      w: d.w,
      h: r1(d.w * V_RATIO),
    });
  }
  return out;
}

function labelAtOf(d: Desk): { x: number; y: number } {
  const rad = ((d.from + d.to) / 2) * D2R;
  return {
    x: r1(CX + RX * LABEL_K * Math.sin(rad)),
    y: r1(CY - RY * LABEL_K * Math.cos(rad)),
  };
}

const DESK_VIEWS: ReadonlyArray<DeskView> = DESKS.map((d) => ({
  ...d,
  seats: seatsOf(d),
  labelAt: labelAtOf(d),
}));

export function Strings(): ReactNode {
  const u = useUnit();
  const raw = typeof u.p.real === "string" ? u.p.real : "";
  const cut = raw.lastIndexOf("-");
  const secRaw = cut >= 0 ? raw.slice(0, cut) : raw;
  const styRaw = cut >= 0 ? raw.slice(cut + 1) : "";
  const sec: SecId = isSec(secRaw) ? secRaw : "orch";
  let sty: StId = "sus";
  if (isSty(styRaw) && !(sec === "bass" && styRaw === "trem")) {
    sty = styRaw;
  }
  const tremOff = sec === "bass";

  const setSound = (s: SecId, t: StId): void => {
    const long = isLong(t);
    u.set({
      real: `${s}-${t}`,
      attack: long ? 0.06 : 0.002,
      release: long ? 0.7 : 0.35,
    });
  };

  const pickSec = (s: SecId): void => {
    const t: StId = s === "bass" && sty === "trem" ? "sus" : sty;
    setSound(s, t);
  };

  const pickSty = (t: StId): void => {
    if (t === "trem" && tremOff) return;
    setSound(sec, t);
  };

  return (
    <div className="vf-b so">
      <div className="so-stage">
        <svg viewBox="0 0 1240 220" role="img" aria-label="Disposition de l'orchestre">
          <symbol id="so-v" viewBox="0 0 20 56">
            <circle className="so-vn" cx="10" cy="5" r="2.4" />
            <path className="so-vn" d="M8.9 6.5 L11.1 6.5 L11.7 22 L8.3 22 Z" />
            <path
              className="so-vb"
              d="M10 21 C14.2 21 17.2 24 17.2 28.4 C17.2 31.4 14.6 33.4 14.6 35.6 C14.6 37.6 18.1 39.6 18.1 45 C18.1 51 14.2 55 10 55 C5.8 55 1.9 51 1.9 45 C1.9 39.6 5.4 37.6 5.4 35.6 C5.4 33.4 2.8 31.4 2.8 28.4 C2.8 24 5.8 21 10 21 Z"
            />
            <path className="so-vf" d="M7 39.4 C6.5 42 6.7 44 7.4 45.8" />
            <path className="so-vf" d="M13 39.4 C13.5 42 13.3 44 12.6 45.8" />
          </symbol>
          {DESK_VIEWS.map((d) => (
            <g
              key={d.sec}
              className="so-g"
              data-on={sec === d.sec || sec === "orch" || undefined}
              onClick={() => pickSec(d.sec)}
            >
              {d.seats.map((p, i) => (
                <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.a})`}>
                  <use href="#so-v" x={-p.w / 2} y={-p.h / 2} width={p.w} height={p.h} />
                </g>
              ))}
              <text className="so-t" x={d.labelAt.x} y={d.labelAt.y} textAnchor="middle">
                {d.name}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="so-row" role="group" aria-label="Pupitre">
        {SECS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="so-b"
            aria-pressed={sec === s.id}
            onClick={() => pickSec(s.id)}
          >
            <b>{s.name}</b>
            <span>{s.range}</span>
          </button>
        ))}
      </div>

      <div className="so-row so-art" role="group" aria-label="Jeu">
        {STYLES.map((t) => {
          const off = t.id === "trem" && tremOff;
          return (
            <button
              key={t.id}
              type="button"
              className="so-b"
              aria-pressed={sty === t.id}
              disabled={off}
              title={off ? "Pas enregistré" : undefined}
              onClick={() => pickSty(t.id)}
            >
              <b>{t.name}</b>
              <span>{t.desc}</span>
            </button>
          );
        })}
      </div>

      <div className="so-panel">
        <div className="so-lcd">
          <Next d={-1} t={<Glyph k="left" />} c="pg" />
          <div className="so-lcd-mid">
            <b>AVA STRINGS</b>
            <span>{nameOf(u)}</span>
          </div>
          <Next d={1} t={<Glyph k="right" />} c="pg" />
        </div>
        <div className="so-knobs">
          <K p="cutoff" t="TIMBRE" />
          <K p="attack" t="ATTAQUE" />
          <K p="release" t="TENUE" />
          <K p="toPitch" t="VIBRATO" />
          <K p="reverb" t="SALLE" />
          <K p="chorus" t="ENSEMBLE" />
          <K p="width" t="LARGEUR" />
          <K p="volume" t="VOLUME" />
        </div>
        <Meter />
      </div>

      <Prog n={8} b="pg" label={(_, s) => s?.name} />

      <R c="low">
        <Wheels />
        <Keys />
      </R>
    </div>
  );
}
