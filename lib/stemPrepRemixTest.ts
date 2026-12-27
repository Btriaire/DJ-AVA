// Fixed contract of the deep reading: it finds the rests, the profiles, the strips and the hits of a small synthetic song, is small once written as JSON, and a stale reading is refused
import { PREP_VERSION, computeRemixPrep, hitsToLite, liteToHits, usable, type RemixPrepData } from "./stemPrepRemix";
import { song } from "./microStemsTest";

const SR = 22050;

export async function stemPrepRemixTest(): Promise<string[]> {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const { x: drums } = song(-80, false);
  const secs = drums.length / SR;
  const voice = new Float32Array(drums.length);
  for (const [a, b] of [[0.2, 2.0], [3.0, 5.0]] as [number, number][]) for (let i = Math.round(a * SR); i < Math.round(b * SR) && i < voice.length; i++) voice[i] = 0.3 * Math.sin(i * 0.2) * Math.min(1, (i - a * SR) / 300, (b * SR - i) / 300);
  const pad = Float32Array.from({ length: drums.length }, (_, i) => 0.2 * Math.sin(i * 0.05));
  const data = await computeRemixPrep({ drums: { x: drums, sr: SR }, vocals: { x: voice, sr: SR }, other: { x: pad, sr: SR } }, 120, 0.05);
  check(data.v === PREP_VERSION && data.bpm === 120 && Math.abs(data.duration - secs) < 0.2, "version, tempo and duration");
  check(data.rests.some((r) => r.start > 1.9 && r.start < 2.2 && r.end > 2.8 && r.end < 3.2), `the voice rests between its phrases (${data.rests.map((r) => r.start + "-" + r.end).join(" ")})`);
  check(Object.keys(data.profiles).sort().join() === "drums,other,vocals" && data.profiles.other.tags.includes("nappes") && data.profiles.vocals.coverage < 0.9, "a profile for each stem");
  check(Object.keys(data.strips).length === 3 && data.strips.vocals.length >= 3, "a strip of bars for each stem");
  check(data.hits.length >= 18 && data.hits.every((h) => h.k >= 0 && h.k < 5 && h.e > h.s), `the drum hits (${data.hits.length})`);
  check(Array.isArray(data.launch) && data.launch.every((l) => l.end > l.start), "the launchable things are part of the reading");
  const auto = await computeRemixPrep({ drums: { x: drums, sr: SR } }, 120, null);
  check(Math.abs(auto.offset - 0.05) < 0.03, `the beat grid is read from the kicks when none is given (${auto.offset})`);
  // JSON round trip, and a size that fits in a cache for a long song (a few hundred bytes per bar of drums)
  const back = JSON.parse(JSON.stringify(data)) as RemixPrepData;
  check(back.hits.length === data.hits.length && JSON.stringify(back).length < 20000, `small as JSON (${JSON.stringify(back).length} bytes)`);
  // hits survive the lite form: start, class and score
  const real = liteToHits(data.hits);
  check(real.length === data.hits.length && Math.abs(real[0].start - data.hits[0].s) < 1e-9 && hitsToLite(real).every((h, i) => h.k === data.hits[i].k), "hits go through the lite form unchanged");
  // refusal
  check(usable(data, 120) && usable(data, 120.3) && !usable(data, 124) && !usable(Object.assign({}, data, { v: 0 }) as unknown as RemixPrepData, 120) && !usable(null, 120) && usable(data, 0), "a reading is good for its tempo only, and a stale version is refused");
  const none = await computeRemixPrep({}, 0, 0);
  check(none.hits.length === 0 && none.rests.length === 0 && Object.keys(none.profiles).length === 0, "no stems, nothing found, no failure");
  return fails;
}
