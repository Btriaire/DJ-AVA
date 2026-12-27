// What the phone page and the app share: no audio here, so that the phone loads a light page
import type { FxName } from "./fxTypes";

type SideId = "A" | "B";
export const PHONE_FX: { id: FxName; name: string; x: string }[] = [
  { id: "echo", name: "Écho", x: "Répétitions" }, { id: "dub", name: "Dub", x: "Répétitions" }, { id: "reverb", name: "Salle", x: "Recul" },
  { id: "flanger", name: "Flanger", x: "Profondeur" }, { id: "gate", name: "Trans", x: "Longueur" }, { id: "roll", name: "Roll", x: "Tenue" },
];
export const STEM_MODES = [["voice", "Voix seule"], ["instru", "Sans voix"], ["nobeat", "Sans batterie"]] as const;
export type StemMode = (typeof STEM_MODES)[number][0];
export const keeps = (mode: StemMode, stem: string): boolean => (mode === "voice" ? stem === "vocals" : mode === "instru" ? stem !== "vocals" : stem !== "drums");
export const FADERS = ["volume", "low", "mid", "high", "filter"] as const;
export interface PhoneState { xf: number; hasGel: boolean; busy: string; d: Record<SideId, { name: string; on: boolean; bpm: number; at: number; stems: boolean; mode: StemMode | null; f: number[] }> }
export type Msg = [id: string, v: number, x?: number];
