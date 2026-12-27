// Fixed contract of the options chosen at launch: presets, what is in force, and the two points the preparation gives (where to leave a song, where to come into the next)
import { DEFAULT_LAUNCH, MIX_PRESETS, applyPreset, describeLaunch, effectiveDj, entryPoint, setDj, smartOutPoint, type MixPrep } from "./mixLaunch";
import { DEFAULT_DJ, BLEND_FACTOR } from "./mixPlan";

export function mixLaunchTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  check(MIX_PRESETS.length === 6 && new Set(MIX_PRESETS.map((p) => p.id)).size === 6 && MIX_PRESETS.every((p) => p.label && p.hint && p.dj.blend !== undefined && p.dj.blend in BLEND_FACTOR), "six presets with a label, a hint and a blend length");
  // effective options: off = the set's own; on = defaults, then the set, then the launch
  const set = { ...DEFAULT_DJ, blend: "long" as const, force: 2 as const };
  check(effectiveDj(set, DEFAULT_LAUNCH) === set && effectiveDj(undefined, DEFAULT_LAUNCH) === undefined, "off: the set's options, untouched");
  const l = applyPreset(DEFAULT_LAUNCH, "energie");
  const e = effectiveDj(set, l);
  check(l.enabled && l.preset === "energie" && e?.blend === "short" && e?.force === 5 && e?.sync === true, "a preset turns the launch options on and rules the set's blend and force");
  check(effectiveDj(undefined, l)?.stems === "punchy" && effectiveDj(undefined, l)?.auto === true, "with no set, the defaults take the preset on top");
  const hand = setDj(l, { blend: "xlong" });
  check(hand.preset === "" && hand.enabled && hand.dj.blend === "xlong" && hand.dj.force === 5, "a hand change keeps the others and leaves the preset");
  check(applyPreset({ ...l, fixed: "echo" }, "club").fixed === "" && DEFAULT_LAUNCH.fixed === "", "a preset leaves the fixed blend");
  check(applyPreset(DEFAULT_LAUNCH, "nope") === DEFAULT_LAUNCH, "an unknown preset changes nothing");
  check(describeLaunch(DEFAULT_LAUNCH).length > 0 && describeLaunch(l).includes("Énergie") && describeLaunch(hand).includes("à la main"), "a line for the button");

  // the points: 120 BPM, a bar is 2 s; the voice rests 0.3-0.7 s, 8.1-8.9, 20-21
  const strips = { drums: [-60, -60, -4, -3, -3, -3, -3, -3, -3, -3], bass: [-60, -60, -60, -5, -4, -4, -4, -4, -4, -4], other: [-12, -10, -8, -5, -4, -4, -4, -4, -4, -4], vocals: [-60, -60, -60, -60, -2, -2, -2, -2, -2, -2] };
  const p: MixPrep = { rests: [{ start: 0.3, end: 0.7 }, { start: 8.1, end: 8.9 }, { start: 20, end: 21 }], bpm: 120, offset: 0, duration: 200, strips };
  check(smartOutPoint(p, 6, 12) === 8, `leaves on bar 5 (8 s) where the voice rests, the latest bar in the window (${smartOutPoint(p, 6, 12)})`);
  check(smartOutPoint(p, 9.5, 19) === null, "no bar line with a rest in the window: no point");
  check(smartOutPoint(p, 10, 20.1) === 20 && smartOutPoint(p, 18, 21.5) === 20, "the latest bar before the end of the window");
  check(smartOutPoint(null, 0, 10) === null && smartOutPoint({ ...p, rests: [] }, 0, 100) === null && smartOutPoint({ ...p, bpm: 0 }, 0, 100) === null && smartOutPoint(p, 12, 6) === null, "nothing known, no rests, no tempo or an empty window: no point");
  check(smartOutPoint({ ...p, offset: 0.4 }, 6.4, 12.4) !== null && Math.abs((smartOutPoint({ ...p, offset: 0.4 }, 6.4, 12.4) as number) - 8.4) < 1e-9, "the point is a bar line of the grid with its offset");
  // entry: bars 0-1 are quiet intro, the music is on from bar 2 (mix over -20 dB for two bars)
  check(entryPoint(p) === 4, `comes in at bar 3 (4 s), not at 0 (${entryPoint(p)})`);
  const quiet = { ...p, strips: { drums: [-60, -60, -60, -60, -60, -60, -60, -60, -60, -60], other: [-60, -60, -60, -60, -60, -60, -60, -60, -60, -60] } };
  check(entryPoint(quiet) === 0 && entryPoint(null) === 0 && entryPoint({ ...p, bpm: 0 }) === 0, "a silent or unknown song starts at once");
  check(entryPoint({ ...p, strips: { drums: Array(10).fill(-3), other: Array(10).fill(-3) } }) === 0, "a song that starts loud starts at 0");
  check(entryPoint(p, 2) === 0, "never further in than the limit");
  return fails;
}
