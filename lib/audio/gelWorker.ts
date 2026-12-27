// PaulStretch away from the audio and the screen: an instant held for ever, or a passage slowed down until it becomes a cloud
import { freeze, stretch } from "@arraypress/paulstretch";
import { loopOf, rms, type Pcm } from "../gelMath";

export interface GelJob { id: number; mode: "geler" | "etirer"; l: Float32Array; r: Float32Array; sampleRate: number }
const FOLD = 3, LONG = { geler: 15, etirer: 33 };
self.onmessage = async ({ data }: MessageEvent<GelJob>) => {
  const { id, mode, l, r, sampleRate } = data, src = { l, r, sampleRate };
  try {
    const pad = mode === "geler"
      ? await freeze(src, LONG.geler, { positionNorm: 0.25, scan: 0.5, smear: 0.04, windowSec: 0.35 })
      : await stretch(src, LONG.etirer / (l.length / sampleRate), { windowSec: 0.3 });
    const out: Pcm = loopOf(pad, FOLD * sampleRate, Math.max(0.03, rms(src)));
    (self as unknown as Worker).postMessage({ id, l: out.l, r: out.r }, [out.l.buffer, out.r.buffer]);
  } catch (e) { (self as unknown as Worker).postMessage({ id, error: String(e) }); }
};
