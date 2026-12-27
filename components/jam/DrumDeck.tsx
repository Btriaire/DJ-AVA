"use client";

import { useEffect, useRef } from "react";
import type { MicroStems } from "@/lib/audio/microStems";
import { MOODS } from "@/lib/microRhythm";
import { HIT_KINDS, type HitKind } from "@/lib/microStems";
import { rowKind } from "@/lib/drumDeck";
import { HwKnob } from "../hw/HwKnob";
import { MicroPad } from "./MicroPad";
import { PlayIcon, StopIcon } from "./LaunchIcons";

export const KIND_COLOR: Record<HitKind, string> = {
  kick: "oklch(0.74 0.19 28)",
  snare: "oklch(0.78 0.18 355)",
  hat: "oklch(0.89 0.2 125)",
  open: "oklch(0.88 0.16 100)",
  perc: "oklch(0.75 0.2 320)",
};
const C = "var(--sk-led)";

const LANE: Record<HitKind, string> = {
  kick: "Kick",
  snare: "Snare",
  hat: "Charley",
  open: "Ouvert",
  perc: "Perc",
};

const SOURCES: { id: "calque" | "groove" | "humeur"; label: string; title: string }[] = [
  {
    id: "calque",
    label: "Calque du morceau",
    title: "Rejoue les vrais coups du morceau, a leur vraie place",
  },
  { id: "groove", label: "Grooves", title: "Grooves generes" },
  { id: "humeur", label: "Humeurs", title: "Motifs selon l'humeur" },
];

const BAR_OPTS: (1 | 2 | 4)[] = [1, 2, 4];
const FILL_OPTS: { v: 0 | 4 | 8; label: string }[] = [
  { v: 0, label: "Aucun" },
  { v: 4, label: "4 mes." },
  { v: 8, label: "8 mes." },
];
const ROLL_OPTS: { v: number; label: string }[] = [
  { v: 2, label: "Croches" },
  { v: 1, label: "Doubles" },
  { v: 0.5, label: "Triples" },
  { v: 0, label: "Arrêt" },
];

export function DrumDeck({ m, bump }: { m: MicroStems; bump: () => void }) {
  const p = m.drums;
  const head = useRef<SVGLineElement | null>(null);

  const preview = p.preview();
  const steps = Math.max(1, preview.steps);
  const bar = preview.bar;

  useEffect(() => {
    if (!p.on) {
      if (head.current) head.current.style.display = "none";
      return;
    }
    let raf = 0;
    const tick = () => {
      const el = head.current;
      if (el) {
        const pos = p.playhead();
        if (pos === null || !Number.isFinite(pos)) {
          el.style.display = "none";
        } else {
          el.style.display = "";
          const x = String(pos * 20);
          el.setAttribute("x1", x);
          el.setAttribute("x2", x);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p, p.on]);

  return (
    <div
      className="flex flex-col gap-2 rounded-md p-2"
      style={{
        background: "var(--sk-well)",
        border: "1px solid var(--sk-rim)" }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="hw-cap">Batterie · rythme</span>
        {SOURCES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={p.source === s.id}
            title={s.title}
            onClick={() => {
              p.set({ source: s.id });
              bump();
            }}
            className="hw-btn px-2"
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={p.on}
          title={p.on ? "Arrêter" : "Écouter"}
          disabled={!p.ready()}
          onClick={() => {
            if (p.on) p.stop();
            else p.start();
            bump();
          }}
          className="hw-btn inline-flex w-9 items-center justify-center"
        >
          {p.on ? <StopIcon size={12} /> : <PlayIcon size={12} />}
        </button>
      </div>

      <div className="flex items-stretch gap-1">
        <div className="flex shrink-0 flex-col" style={{ height: 130, width: 64 }}>
          {HIT_KINDS.map((k) => (
            <div
              key={k}
              className="flex flex-1 items-center justify-end gap-1 pr-1 text-[11px]"
            >
              <i aria-hidden="true" className="hw-lamp !w-1.5" data-on style={{ ["--led" as string]: KIND_COLOR[k] }} />
              {LANE[k]}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <svg
            role="img"
            aria-label="Rythme joué"
            viewBox={`0 0 ${steps * 20} 100`}
            preserveAspectRatio="none"
            className="w-full rounded"
            style={{ height: 130, background: "var(--sk-well)", display: "block" }}
          >
            {Array.from({ length: steps + 1 }, (_, i) => (
              <line
                key={`g-${i}`}
                x1={i * 20}
                x2={i * 20}
                y1={0}
                y2={100}
                stroke={
                  i % 16 === 0
                    ? "oklch(0.65 0.02 250)"
                    : i % 4 === 0
                      ? "oklch(0.42 0.01 250)"
                      : "oklch(0.24 0.01 250)"
                }
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {preview.events.map((e, i) => {
              const lane = HIT_KINDS.indexOf(rowKind(e.row));
              if (lane < 0) return null;
              const h = Math.max(3, e.vel * 18);
              return (
                <rect
                  key={`e-${i}`}
                  x={Math.max(0, e.pos * 20)}
                  y={lane * 20 + 19 - h}
                  width={9}
                  height={h}
                  fill={KIND_COLOR[HIT_KINDS[lane]]}
                />
              );
            })}
            <line
              ref={head}
              x1={0}
              x2={0}
              y1={0}
              y2={100}
              stroke="#ffffff"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              style={{ display: "none" }}
            />
          </svg>
        </div>
      </div>

      <div
        className="flex items-center justify-between text-[11px] text-soft"
      >
        <span>{p.source === "calque" ? `Mesure ${bar + 1} sur ${p.barCount()}` : ""}</span>
        <span>{`${preview.events.length} coups`}</span>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        {p.source === "calque" && (
          <>
            <HwKnob
              label="Fidélité"
              value={p.fidelity}
              min={0}
              max={1}
              defaultValue={1}
              onChange={(v) => {
                p.set({ fidelity: v });
                bump();
              }}
              size={52}
              skin="chrome"
              format={(v) => `${Math.round(v * 100)} %`}
            />

            <div className="flex flex-col gap-1">
              <span className="hw-cap">Longueur</span>
              <div className="flex gap-1">
                {BAR_OPTS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={p.bars === b}
                    onClick={() => {
                      p.set({ bars: b });
                      bump();
                    }}
            className="hw-btn px-2"
                  >
                    {`${b} mes.`}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              aria-pressed={p.follow}
              title="La lecture suit la position du morceau"
              onClick={() => {
                p.set({ follow: !p.follow });
                bump();
              }}
            className="hw-btn px-2"
            >
              Suivre le morceau
            </button>

            <button
              type="button"
              aria-pressed={p.real}
              title="Utilise les vrais coups du morceau"
              onClick={() => {
                p.set({ real: !p.real });
                bump();
              }}
            className="hw-btn px-2"
            >
              Vrais coups
            </button>

            <button
              type="button"
              aria-pressed={p.replaceDrums}
              title="Remplace la batterie d'origine"
              onClick={() => {
                p.setReplace(!p.replaceDrums);
                bump();
              }}
            className="hw-btn px-2"
            >
              Remplacer la batterie
            </button>

            {m.sections.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="hw-cap">Sections</span>
                <div className="flex flex-wrap gap-1">
                  {m.sections.map((s, i) => (
                    <MicroPad
                      key={`sec-${i}`}
                      label={`S${i + 1}`}
                      info={`${Math.round(s.share * 100)} %`}
                      title={`Section ${i + 1} du morceau`}
                      color={C}
                      on={m.section === i}
                      onPress={() => {
                        m.section = i;
                        bump();
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {p.source === "groove" && (
          <>
            <HwKnob
              label="Fidélité"
              value={p.fidelity}
              min={0}
              max={1}
              defaultValue={1}
              onChange={(v) => {
                p.set({ fidelity: v });
                bump();
              }}
              size={52}
              skin="chrome"
              format={(v) => `${Math.round(v * 100)} %`}
            />

            <div className="flex flex-col gap-1">
              <span className="hw-cap">Longueur</span>
              <div className="flex gap-1">
                {BAR_OPTS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={p.bars === b}
                    onClick={() => {
                      p.set({ bars: b });
                      bump();
                    }}
            className="hw-btn px-2"
                  >
                    {`${b} mes.`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="hw-cap">Remplissage</span>
              <div className="flex gap-1">
                {FILL_OPTS.map((f) => (
                  <button
                    key={f.v}
                    type="button"
                    aria-pressed={p.fillEvery === f.v}
                    onClick={() => {
                      p.set({ fillEvery: f.v });
                      bump();
                    }}
            className="hw-btn px-2"
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="hw-cap">Roulement</span>
              <div className="flex gap-1">
                {ROLL_OPTS.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => {
                      p.setRoll(r.v);
                      bump();
                    }}
            className="hw-btn px-2"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {p.source === "humeur" && (
          <>
            <div className="flex flex-col gap-1">
              <span className="hw-cap">Humeurs</span>
              <div className="flex flex-wrap gap-1">
                {MOODS.map((mo) => (
                  <button
                    key={mo.id}
                    type="button"
                    aria-pressed={m.mood === mo.id}
                    title={mo.hint}
                    onClick={() => {
                      m.setMood(mo.id);
                      bump();
                    }}
            className="hw-btn px-2"
                  >
                    {mo.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              title="Tire un nouveau motif"
              onClick={() => {
                m.nextSeed();
                bump();
              }}
            className="hw-btn px-2"
            >
              Nouveau motif
            </button>

            <span className="text-[11px] text-soft">
              {`Motif ${m.seed}`}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
