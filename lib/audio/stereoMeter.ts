import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";

export interface StereoMeter { levels(): [number, number] }

// Left and right RMS of the master output (after the effects), read from the meter tap through a channel splitter.
export const stereoMeter = perEngine((engine: DJEngine): StereoMeter => {
  const ctx = engine.ctx;
  const split = ctx.createChannelSplitter(2);
  const an = [ctx.createAnalyser(), ctx.createAnalyser()];
  an.forEach((a) => { a.fftSize = 1024; });
  engine.meterTap.connect(split);
  split.connect(an[0], 0);
  split.connect(an[1], 1);
  const buf = new Float32Array(1024);
  const rms = (a: AnalyserNode) => {
    a.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  };
  return { levels: () => [rms(an[0]), rms(an[1])] };
});
