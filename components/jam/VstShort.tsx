"use client";
// The short front of any instrument: its name, the eight knobs one really turns, and all the room for the keys. The whole front is one press away.
import type { CSSProperties } from "react";
import { VST_META } from "@/lib/vstPresets";
import { knobsOf } from "@/lib/vstControls";
import { SHORT } from "@/lib/vstSounds";
import { SKINS, css as lch } from "@/lib/vstSkins";
import { dial, K, Keys, Meter, R, Scope, useUnit, Wheels } from "./vstFaceKit";
import "./vstShort.css";

const DIAL_LIGHT = dial("#f4f2ec");
const DIAL_DARK = dial("#17181a");

function trimGradient(trim: ReadonlyArray<Parameters<typeof lch>[0]>): string {
  const n = trim.length;
  const stops = trim.map((c, i) => {
    const from = (i / n) * 100;
    const to = ((i + 1) / n) * 100;
    return `${lch(c)} ${from.toFixed(2)}% ${to.toFixed(2)}%`;
  });
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

export function VstShort() {
  const u = useUnit();
  const vst = u.v.vst;
  const skin = SKINS[vst];
  const meta = VST_META[vst];
  const knobs = knobsOf(u.p, !!u.v.sound);
  const dialCss = skin.ink[0] > 0.5 ? DIAL_LIGHT : DIAL_DARK;
  const style = {
    "--face": lch(skin.face),
    "--ink": lch(skin.ink),
    "--side": lch(skin.side),
    "--led": lch(skin.trim[0]),
    "--dial": dialCss,
    "--kb": `url("/faders/bouton-${skin.knob}.webp")`,
    "--trim": trimGradient(skin.trim),
  } as CSSProperties;
  return (
    <div
      className="vf-b short"
      data-mat={skin.mat}
      data-cheek={skin.cheek}
      data-type={skin.type}
      data-knob={skin.knob}
      style={style}
    >
      <div className="sh-top">
        <div className="sh-id">
          <div className="sh-name">{SHORT[vst]}</div>
          <div className="sh-file" />
          <div className="sh-era">{meta.era}</div>
        </div>
        <div className="sh-vis">
          <Scope c="sh-scope" />
          <Meter c="sh-vu" n={16} />
        </div>
        <div className="sh-knobs">
          {knobs.map(([k, label]) => (
            <K key={k} p={k} t={label} />
          ))}
        </div>
      </div>
      <div className="sh-keys">
        <R c="low">
          <Wheels a="HAUTEUR" b="MODUL." />
          <Keys />
        </R>
      </div>
    </div>
  );
}
