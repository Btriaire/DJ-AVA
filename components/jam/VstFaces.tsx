"use client";
// The front panel of each instrument, and the room it has.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { VstInstance } from "@/lib/audio/vstCore";
import { patchFor } from "@/lib/vstModels";
import { plainSounds, presetsFor, type VstKind, type VstPreset } from "@/lib/vstPresets";
import { dial, UnitProvider, useSlimKeys, useWholeFront, type Unit } from "./vstFaceKit";
import { Dx7, Juno, Moog, Tb303 } from "./vstFacesA";
import { Arp2600, Buchla, Cs80, Jupiter8, Ms20, Obxa, Prophet, Solina } from "./vstFacesB";
import { Alchemy, Cmi, Emulator, Organ, Serum, Stage73, Synclavier } from "./vstFacesC";
import { Basildon, Hansa, Mellotron, Pigments, Ppg, Violator, Wavestation } from "./vstFacesD";
import { Europa, Grain, Humana, Malstrom, NnXt, Subtractor, Thor } from "./vstFacesE";
import { D50, Jd800, Jp8000, Sh101, System100, Vp330 } from "./vstFacesR";
import { Guitar } from "./vstFacesG";
import { VstShort } from "./VstShort";
import "./vstFace.css";
import "./vstFace2.css";
import "./vstFace3.css";
import "./vstFace4.css";
import "./vstPhoto.css";
import "./vstViolator.css";
import "./vstAcid.css";
import "./vstSize.css";
import { Strings } from "./vstFacesS";
import "./vstRoland.css";

const FACES: Record<VstKind, () => ReactNode> = { strings: Strings, sh101: Sh101, sys100: System100, vp330: Vp330, d50: D50, jd800: Jd800, jp8000: Jp8000, gtrelec: Guitar, gtrfolk: Guitar, gtrbass: Guitar, juno: Juno, moog: Moog, tb303: Tb303, fm8: Dx7, prophet: Prophet, obxa: Obxa, cs80: Cs80, solina: Solina, arp2600: Arp2600, ms20: Ms20, buchla: Buchla, jupiter8: Jupiter8, serum: Serum, alchemy: Alchemy, organ: Organ, pluck: Cmi, stage73: Stage73, synclavier: Synclavier, emulator: Emulator, mellotron: Mellotron, pigments: Pigments, wavestation: Wavestation, ppgwave: Ppg, basildon: Basildon, hansa: Hansa, violator: Violator, subtractor: Subtractor, malstrom: Malstrom, thor: Thor, nnxt: NnXt, europa: Europa, grain: Grain, humana: Humana };
const WHITE = "#f4f2ec", INK = "#17181a";
const DIAL: Partial<Record<VstKind, string>> = { strings: dial(WHITE, true), sh101: dial(INK, true), sys100: dial(WHITE, true), vp330: dial(WHITE), d50: dial(WHITE), jd800: dial(WHITE), jp8000: dial(WHITE), gtrelec: dial(WHITE, true), gtrfolk: dial(WHITE, true), gtrbass: dial(WHITE, true), moog: dial(WHITE, true), tb303: dial(INK), prophet: dial(WHITE), obxa: dial(WHITE), ms20: dial(WHITE, true), buchla: dial(INK), jupiter8: dial(WHITE), organ: dial(WHITE, true), pluck: dial(INK), stage73: dial(INK, true), emulator: dial(WHITE), mellotron: dial(INK), ppgwave: dial(WHITE), basildon: dial(WHITE), hansa: dial(WHITE), subtractor: dial(WHITE), malstrom: dial("#24382a"), thor: dial(WHITE), nnxt: dial(WHITE), europa: dial("#8d9094"), grain: dial(INK), humana: dial("#3a2a1c") };

export function VstFace({ v, redo, on, off, list, write = -1, setWrite = () => {}, sample }: { v: VstInstance; redo: () => void; on: Unit["on"]; off: Unit["off"]; list?: readonly VstPreset[]; write?: number; setWrite?: (i: number) => void; sample?: () => void }) {
  const root = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false), [slim] = useSlimKeys(), [whole] = useWholeFront();
  // wider than it was drawn for: the whole machine grows, never its width alone
  useEffect(() => { const el = root.current; if (!el) return; const o = new ResizeObserver(([e]) => { const w = e.contentRect.width; setWide(w > 900); el.style.setProperty("--fit", `${Math.max(1, Math.round((w / 1240) * 100) / 100)}`); }); o.observe(el); return () => o.disconnect(); }, []);
  const unit: Unit = { v, p: patchFor(v.vst, v.params), list: plainSounds(list ?? presetsFor(v.vst), v.presetId), set: (x) => { v.setParams(x); redo(); }, load: (id) => { v.loadPreset(id); redo(); }, on, off, redo, wide, slim, write, setWrite, sample };
  const Face = FACES[v.vst];
  return <UnitProvider value={unit}><div ref={root} className="vf" data-vst={v.vst} data-wide={wide || undefined} data-slim={slim || undefined} style={{ "--dial": DIAL[v.vst] ?? "none" } as React.CSSProperties}>{whole || v.vst === "strings" ? <Face /> : <VstShort />}</div></UnitProvider>;
}
