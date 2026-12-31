// A track of the studio: its sound as it is heard now, and what that sound is made of.
import type { RoleId } from "@/lib/studioCompose";
import type { Hit } from "@/lib/audio/vstDrumCore";
import type { DrumKitId } from "@/lib/drumVoices";
import type { Clip } from "@/lib/studioClips";
import type { Rack } from "@/lib/studioRack";
import type { Roll } from "@/lib/studioRoll";
import type { Layer } from "@/lib/studioVstRender";
import type { ChannelStrip } from "@/lib/studioStrip";

export type TrackKind = "audio" | "stem" | "vst" | "drums" | "mic";

export interface Track {
  id: string;
  name: string;
  hue: number;
  buf: AudioBuffer;
  start: number;
  gain: number;
  mute: boolean;
  solo: boolean;
  redo: boolean;
  stem: boolean;
  free: boolean;
  kind?: TrackKind;
  locked?: boolean;
  rack?: Rack;
  roll?: Roll;
  strip?: ChannelStrip;
  role?: RoleId; // its place in the band (« Composer »)
  hits?: Hit[]; // a drum part read in a MIDI file
  clips?: Clip[]; // its blocks, once one was cut, moved or written: the sound above is made from them
  kit?: DrumKitId; // the drums that play the notes of its blocks
  layer?: Layer; // an instrument that plays with the song: its sound can be changed later
}

export const KIND_TAG: Record<TrackKind, string> = {
  audio: "AUD",
  stem: "STM",
  vst: "VST",
  drums: "DRM",
  mic: "MIC",
};

export function kindOfTrack(t: Track): TrackKind {
  if (t.kind) return t.kind;
  if (t.rack) return "drums";
  if (t.roll) return "vst";
  if (t.stem) return "stem";
  return "audio";
}
export interface Cycle { a: number; b: number }

