// Fixed contract of the stem measures: power, brightness, attacks per hop, then per bar (synthetic signals, no audio context)
import { analyzeSong, barFeatures, hopFeatures, type BarFeatures } from "./remixAnalysis";

export function remixAnalysisTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
  const sr = 8000;
  const sine = (hz: number, sec: number, amp = 0.5) => Float32Array.from({ length: Math.round(sec * sr) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr));

  // power: mean square, channels averaged in power; the last short hop kept
  const hf = hopFeatures([sine(100, 1)], 800);
  check(hf.power.length === 10 && hf.power.every((p) => near(p, 0.125, 5e-3)), "a 0.5 sine has a mean square of 0.125 in every hop");
  const two = hopFeatures([sine(100, 1, 1), sine(100, 1, 0)], 800);
  check(near(two.power[3], 0.25, 5e-3), "two channels, one silent: the average power");
  check(hopFeatures([sine(100, 0.25)], 800).power.length === 3 && hopFeatures([], 800).power.length === 0 && hopFeatures([sine(100, 1)], 0).power.length === 0, "short last hop kept, nothing to measure gives nothing");

  // brightness: a high tone is brighter than a low one, silence is 0
  const lo = hopFeatures([sine(100, 1)], 800).bright[4], hi = hopFeatures([sine(2000, 1)], 800).bright[4];
  check(hi > 20 * lo, `a 2 kHz tone is much brighter than a 100 Hz one: ${hi.toFixed(4)} vs ${lo.toFixed(4)}`);
  check(hopFeatures([new Float32Array(1600)], 800).bright.every((b) => b === 0), "silence has no brightness");

  // flux: an attack after quiet stands out, a steady tone does not
  const burst = new Float32Array(8000); burst.set(sine(300, 0.1, 0.8), 4000);
  const fb = hopFeatures([burst], 400);
  const peak = Math.max(...fb.flux), at = fb.flux.indexOf(peak);
  check(peak > 5 && at === 10, `the attack is found at its hop (10): peak ${peak.toFixed(1)} at ${at}`);
  check(Math.max(...hopFeatures([sine(300, 1)], 400).flux.slice(2)) < 0.1, "a steady tone has no attacks");

  // per bar at 120 bpm: bars of 2 s, grid offset 0.5 s
  const hop = 0.1, dur = 12;
  const power = Array.from({ length: 120 }, (_, i) => (i * hop >= 6.5 ? 0.4 : 0.1)); // louder from the fourth bar on (6.5 s)
  const flux = Array.from({ length: 120 }, (_, i) => (i === 25 || i === 27 || i === 70 ? 1 : 0));
  const bars = barFeatures({ power, bright: Array(120).fill(0.05), flux }, hop, 120, 0.5, dur);
  check(bars.length >= 5 && near(bars[0].start, 0) && near(bars[1].start, 0.5) && near(bars[2].start, 2.5), `bars start on the grid: ${bars.slice(0, 3).map((b) => b.start).join(", ")}`);
  check(bars.every((b, i) => i === 0 || near(b.start, bars[i - 1].end)), "bars are contiguous");
  check(near(bars[1].power, 0.1, 1e-9) && near(bars[4].power, 0.4, 0.01), "power per bar");
  check(bars[2].onsets === 2 && bars[4].onsets === 1 && bars[1].onsets === 0, `attacks per bar: ${bars.map((b) => b.onsets).join(",")}`);
  check(near(bars[1].bright, 0.05, 1e-9), "brightness per bar");
  check(barFeatures({ power: [], bright: [], flux: [] }, hop, 120, 0, dur).length === 0 && barFeatures({ power, bright: power, flux }, hop, 0, 0, dur).length === 0 && barFeatures({ power, bright: power, flux }, 0, 120, 0, dur).length === 0, "nothing to measure");

  // ---- the analysis of a song: 64 bars at 120 bpm built like a real track: intro, verse, chorus, verse, chorus, breakdown, build, drop
  const SILENT = 1e-9;
  const section = (b: number) => (b < 8 ? "intro" : b < 16 ? "verse" : b < 24 ? "chorus" : b < 32 ? "verse" : b < 40 ? "chorus" : b < 48 ? "breakdown" : b < 56 ? "build" : "drop");
  const level = (stem: string, b: number): number => {
    const sec = section(b);
    const t = sec === "build" ? (b - 48) / 7 : 0; // 0..1 through the build
    const table: Record<string, Record<string, number>> = {
      intro: { drums: SILENT, bass: 0.01, other: 0.02, vocals: SILENT },
      verse: { drums: 0.03, bass: 0.02, other: 0.02, vocals: 0.05 },
      chorus: { drums: 0.08, bass: 0.06, other: 0.06, vocals: 0.1 },
      breakdown: { drums: SILENT, bass: 0.02, other: 0.05, vocals: SILENT },
      build: { drums: 0.03 + 0.07 * t, bass: 0.03 + 0.05 * t, other: 0.03 + 0.07 * t, vocals: 0.02 + 0.04 * t },
      drop: { drums: 0.12, bass: 0.1, other: 0.08, vocals: 0.12 },
    };
    return table[sec][stem];
  };
  const mkBars = (stem: string, count = 64, tweak?: (b: number, f: BarFeatures) => BarFeatures): BarFeatures[] => Array.from({ length: count }, (_, b) => {
    const l = level(stem, b);
    const quiet = l <= SILENT * 2;
    const f = { start: b * 2, end: b * 2 + 2, power: l, bright: quiet ? 0 : 0.04 + l * 0.5, onsets: quiet ? 0 : stem === "drums" ? Math.round(6 + l * 80) : Math.round(2 + l * 20) };
    return tweak ? tweak(b, f) : f;
  });
  const song = { drums: mkBars("drums"), bass: mkBars("bass"), other: mkBars("other"), vocals: mkBars("vocals") };
  const an = analyzeSong(song, 120);
  check(an !== null && an.bars.length === 64, "64 bars analysed");
  if (an) {
    const kind = (k: string) => an.insights.filter((x) => x.kind === k);
    const drop = kind("drop")[0], bd = kind("breakdown")[0], hook = kind("hook")[0], build = kind("build")[0];
    check(!!drop && drop.startBar >= 54 && drop.startBar <= 56 && drop.endBar - drop.startBar === 8, `the drop is the last block (bar 56): ${drop?.startBar}`);
    check(!!bd && bd.startBar >= 40 && bd.startBar <= 41 && bd.endBar <= 49, `the breakdown is bars 40-47: ${bd?.startBar}-${bd?.endBar}`);
    check(!!hook && (hook.startBar === 16 || hook.startBar === 32), `the hook is a chorus (bar 16 or 32): ${hook?.startBar}`);
    check(!!hook && /répété [23]×/.test(hook.text), `the hook says it comes back: ${hook?.text}`);
    check(!!build && build.startBar >= 46 && build.startBar <= 49, `the build is bars 48-55: ${build?.startBar}`);
    check(an.prefer.drop[0] === an.insights.find((x) => x.kind === "drop")!.startSec && an.prefer.break.length >= 1 && an.prefer.verse.length === 1 && an.prefer.build.length === 1, "the preferred sources follow the insights, in seconds");
    check(an.insights.every((x) => x.startSec >= 0 && x.endSec > x.startSec && x.text.length > 20 && x.score >= 0 && x.score <= 100), "every insight has times, a score and a sentence");
    check(an.insights.every((x, i) => i === 0 || x.startBar >= an.insights[i - 1].startBar), "insights are in song order");
    check(/mesures \d+–\d+ \(\d+ mesures, \d+ s à 120 BPM\)/.test(drop.text), `the sentence gives bars and seconds: ${drop?.text}`);
    check(JSON.stringify(analyzeSong(song, 120)) === JSON.stringify(an), "deterministic");
    check(an.bars[20].rel.vocals > -6 && an.bars[44].rel.drums < -30, "relative levels: a loud chorus is near its stem's top, a breakdown has no drums");
  }

  // a voice alone for four bars is found; two bars are not enough
  const solo = (len: number) => {
    const f = (stem: string) => mkBars(stem, 24, (b, x) => ({ ...x, power: stem === "vocals" ? 0.08 : b >= 8 && b < 8 + len ? SILENT : 0.05, bright: stem === "vocals" ? 0.06 : b >= 8 && b < 8 + len ? 0 : 0.05, onsets: stem === "vocals" ? 3 : b >= 8 && b < 8 + len ? 0 : 4 }));
    return analyzeSong({ drums: f("drums"), bass: f("bass"), other: f("other"), vocals: f("vocals") }, 120);
  };
  check(!!solo(5)?.insights.some((x) => x.kind === "voice" && x.startBar === 8 && x.endBar === 13), "a cappella for five bars is proposed");
  check(!solo(2)?.insights.some((x) => x.kind === "voice"), "two bars alone are not proposed");

  // not enough to analyse
  check(analyzeSong({ drums: song.drums.slice(0, 3), bass: song.bass.slice(0, 3) }, 120) === null && analyzeSong({ drums: song.drums }, 120) === null && analyzeSong(song, 0) === null && analyzeSong({}, 120) === null, "too short, one stem, no tempo, nothing: no analysis");
  const flat = () => Array.from({ length: 32 }, (_, b) => ({ start: b * 2, end: b * 2 + 2, power: 0.05, bright: 0.05, onsets: 4 }) as BarFeatures);
  const none = analyzeSong({ drums: flat(), bass: flat(), other: flat(), vocals: flat() }, 120);
  check(none !== null && Number.isFinite(none.bars[0].mix) && none.insights.every((x) => x.kind !== "build" && x.kind !== "breakdown"), "a song that never changes proposes no build and no breakdown");
  return fails;
}
