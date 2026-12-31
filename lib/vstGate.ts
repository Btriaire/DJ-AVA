// The module of the rack each synthesizer lives in (lib/moduleCatalog.ts)
import type { VstKind } from "./vstPresets";

export const VST_GATE: Record<VstKind, string> = {
  serum: "vstserum", juno: "vstjuno", moog: "vstmoog", alchemy: "vstalchemy", tb303: "vsttb303", fm8: "vstfm8", organ: "vstorgan", pluck: "vstpluck", prophet: "vstprophet", obxa: "vstobxa", cs80: "vstcs80", solina: "vstsolina", arp2600: "vstarp",
  stage73: "vstpiano", ms20: "vstms20", buchla: "vstbuchla", jupiter8: "vstjup8", synclavier: "vstsync", emulator: "vstemu", mellotron: "vstmello", pigments: "vstpigments", wavestation: "vstwave", ppgwave: "vstppg", basildon: "vstbasildon", hansa: "vsthansa", violator: "vstviolator",
  subtractor: "vstsub", malstrom: "vstmal", thor: "vstthor", nnxt: "vstnnxt", europa: "vsteuropa", grain: "vstgrain", humana: "vsthumana",
  sh101: "vstsh101", sys100: "vstsys100", vp330: "vstvp330", d50: "vstd50", jd800: "vstjd800", jp8000: "vstjp8000",
  gtrelec: "vstgtre", gtrfolk: "vstgtra", gtrbass: "vstgtrb", strings: "vstcordes",
};
