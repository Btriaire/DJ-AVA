"use client";

import { useRef, type ReactNode } from "react";
import { FX_BY, newInsert, sayFx, withPreset, toN, fromN, type Insert } from "@/lib/fxPlugs";
import type { Hifi } from "@/lib/audio/hifi";
import { HfBox, HfKey, HfKnob, useFrames } from "./parts";

type Show = "lampes" | "bobines" | "disque" | "leds" | "ondes";

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export const RACKS: readonly {
  id: string;
  name: string;
  model: string;
  show: Show;
  knobs: readonly string[];
}[] = [
  { id: "tube", name: "Préampli à lampes", model: "CL-35", show: "lampes", knobs: ["drive", "bias", "low", "tone"] },
  { id: "tape", name: "Magnétophone à bandes", model: "RS-1500", show: "bobines", knobs: ["drive", "wow", "flutter", "bump", "age"] },
  { id: "sub", name: "Synthétiseur de sous-graves", model: "SB-120", show: "leds", knobs: ["one", "two", "track", "tone", "drive"] },
  { id: "multi", name: "Expandeur trois bandes", model: "DX-3", show: "leds", knobs: ["t1", "t2", "t3", "ratio", "up"] },
  { id: "excite", name: "Enrichisseur d'aigus", model: "AX-22", show: "leds", knobs: ["freq", "amount", "odd", "low", "air"] },
  { id: "room", name: "Processeur d'ambiance", model: "DSP-1000", show: "ondes", knobs: ["decay", "size", "pre", "damp", "width"] },
  { id: "techo", name: "Chambre d'écho", model: "RE-201", show: "bobines", knobs: ["time", "fb", "wow", "sat", "spring"] },
  { id: "chorus", name: "Chorus stéréo", model: "CE-80", show: "ondes", knobs: ["mode", "rate", "depth", "width", "warm"] },
  { id: "vinyl", name: "Platine vinyle", model: "SL-1210", show: "disque", knobs: ["crackle", "hiss", "wow", "age", "dust"] },
];

function Window({ hifi, uid, show, live }: { hifi: Hifi; uid: string; show: Show; live: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const smooth = useRef(0);

  useFrames(() => {
    if (!live) return;
    const el = box.current;
    if (!el) return;

    const lv = hifi.levels();
    const raw = clamp((Math.max(lv.l, lv.r) + 40) / 32, 0, 1);
    smooth.current += (raw - smooth.current) * 0.25;
    const v = smooth.current;

    el.style.setProperty("--v", v.toFixed(3));

    if (show === "leds") {
      const rd = hifi.readings().find((it) => it.uid === uid);
      const gr = rd ? rd.gr : 0;
      const out = rd ? rd.out : 0;
      const lvls: number[] = [v, clamp(gr / 12, 0, 1), clamp(out, 0, 1)];
      const cols = el.querySelectorAll<HTMLElement>(".hf-led");
      cols.forEach((col, ci) => {
        const bs = col.querySelectorAll<HTMLElement>("b");
        const n = Math.round((lvls[ci] ?? 0) * bs.length);
        bs.forEach((b, bi) => {
          const on = String(bi < n);
          if (b.dataset.on !== on) b.dataset.on = on;
        });
      });
    }

    if (show === "ondes") {
      const path = el.querySelector("path");
      if (path) {
        const now = performance.now();
        const pts: string[] = [];
        for (let i = 0; i < 51; i++) {
          const px = i * 4;
          const py = 30 + 24 * v * Math.sin(i * 0.5 + now / 180) * Math.sin(i * 0.0628);
          pts.push(`${i === 0 ? "M" : "L"}${px} ${py.toFixed(1)}`);
        }
        path.setAttribute("d", pts.join(" "));
      }
    }
  }, 20);

  return (
    <div className="hf-vit" data-show={show} data-on={live} ref={box} aria-hidden="true">
      {show === "lampes"
        ? [0, 1, 2, 3].map((i) => (
            <i className="hf-tube" key={i}>
              <b />
            </i>
          ))
        : null}
      {show === "bobines"
        ? [0, 1].map((i) => <i className="hf-bob" key={i} />)
        : null}
      {show === "leds"
        ? [0, 1, 2].map((c) => (
            <i className="hf-led" key={c}>
              {Array.from({ length: 10 }, (_, j) => (
                <b key={j} data-on="false" />
              ))}
            </i>
          ))
        : null}
      {show === "ondes" ? (
        <svg viewBox="0 0 200 60">
          <path d="M0 30H200" />
        </svg>
      ) : null}
    </div>
  );
}

// a rack just added: with the settings meant for a whole song when the effect has them, never tied to a tempo
export function newRack(id: string): Insert {
  const def = FX_BY.get(id)!, start: Record<string, string> = { tube: "Chaleur", tape: "Bande de mixage", room: "Petite pièce", techo: "Une seule répétition", chorus: "Doublage discret" };
  return withPreset(newInsert(id), def.presets.some(([n]) => n === "Morceau") ? "Morceau" : start[id]);
}

export function selfTest(): void {
  for (const r of RACKS) {
    const def = FX_BY.get(r.id);
    if (!def || !r.knobs.every((k) => def.params.some((q) => q.k === k)) || !newRack(r.id).preset) throw new Error(`rack ${r.id}`);
  }
}

export function RackBox({ hifi, x, live, table, onChange, onRemove }: { hifi: Hifi; x: Insert; live: boolean; table?: ReactNode; onChange: (x: Insert) => void; onRemove: () => void }) {
  const rack = RACKS.find((r) => r.id === x.id);
  const def = FX_BY.get(x.id);
  if (!rack || !def) return null;

  const go = (dir: 1 | -1) => {
    const list = def.presets;
    const count = list.length;
    if (count === 0) return;
    const cur = x.preset ? list.findIndex((p) => p[0] === x.preset) : -1;
    const next = cur < 0 ? (dir > 0 ? 0 : count - 1) : (cur + dir + count) % count;
    onChange(withPreset(x, list[next][0]));
  };

  return (
    <HfBox model={rack.model} name={rack.name} className={`hf-fx ${table && rack.show === "disque" ? "hf-lp12" : ""}`}>
      {rack.show === "disque" ? table ?? <span /> : <Window hifi={hifi} uid={x.uid} show={rack.show} live={live && x.on} />}
      <div className="hf-prog">
        <span className="hf-lcd">{x.preset ?? "Réglage manuel"}</span>
        <HfKey label="Précédent" onClick={() => go(-1)}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M7.5 2L3.5 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </HfKey>
        <HfKey label="Suivant" onClick={() => go(1)}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M4.5 2L8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </HfKey>
      </div>
      <div className="hf-pots">
        {rack.knobs.map((kn) => {
          const q = def.params.find((p) => p.k === kn);
          if (!q) return null;
          const val = x.p[q.k] ?? q.def;
          return (
            <HfKnob
              key={q.k}
              label={q.fr}
              value={toN(q, val)}
              min={0}
              max={1}
              def={toN(q, q.def)}
              size={46}
              text={sayFx(q, val)}
              caption={q.t}
              onChange={(n: number) => onChange({ ...x, preset: undefined, p: { ...x.p, [q.k]: fromN(q, n) } })}
            />
          );
        })}
        <HfKnob label="Dose de l'effet" value={x.mix} min={0} max={1} def={def.mix ?? 1} size={46} text={`${Math.round(x.mix * 100)} %`} caption="Effet" onChange={(mix) => onChange({ ...x, mix })} />
      </div>
      <div className="hf-keys">
        <HfKey label="En service" on={x.on} onClick={() => onChange({ ...x, on: !x.on })} />
        <HfKey label="Retirer" onClick={onRemove}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></HfKey>
      </div>
    </HfBox>
  );
}
