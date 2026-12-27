// Fixed contract of the Synth macros: defaults leave the Synth as it is, each macro moves what it says, bounded and monotonic
import { MACRO_DEFAULT, macroParams, type MacroKind } from "./synthMacros";

export function synthMacrosTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number | undefined, b: number, t = 1e-9) => a !== undefined && Math.abs(a - b) <= t;
  // the Synth's own defaults: tone 0.55, chords triad, human 0.35, gate 0.9, step 1/16, no pump, no width, echo or release
  const t = macroParams("timbre", MACRO_DEFAULT.timbre), m = macroParams("motion", MACRO_DEFAULT.motion), s = macroParams("space", MACRO_DEFAULT.space);
  check(near(t.tone, 0.55) && t.color === "triad", "timbre at its default: the Synth's tone and triads");
  check(near(m.human, 0.35) && near(m.gateLen, 0.9) && m.rate === 0.25 && m.pumpOn === false, "motion at its default: human 0.35, gate 0.9, 1/16, no pump");
  check(near(s.width, 0) && near(s.echo, 0) && near(s.release, 0), "space at its default: dry");

  // each macro is monotonic in what it drives
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);
  const inc = (f: (v: number) => number | undefined) => steps.every((v, i) => i === 0 || (f(v) ?? 0) >= (f(steps[i - 1]) ?? 0) - 1e-12);
  check(inc((v) => macroParams("timbre", v).tone) && inc((v) => macroParams("motion", v).human) && inc((v) => macroParams("space", v).width) && inc((v) => macroParams("space", v).echo) && inc((v) => macroParams("space", v).release), "tone, human, width, echo and release only grow with their macro");
  check(steps.every((v, i) => i === 0 || (macroParams("motion", v).gateLen ?? 0) <= (macroParams("motion", steps[i - 1]).gateLen ?? 0) + 1e-12), "notes get shorter as the motion grows");
  check(near(macroParams("motion", 1).gateLen, 0.45) && near(macroParams("motion", 0).gateLen, 0.9), "gate from 0.9 down to 0.45");

  // the discrete ones switch where they should
  check(macroParams("timbre", 0.3).color === "triad" && macroParams("timbre", 0.7).color === "seventh" && macroParams("timbre", 0.95).color === "ninth", "richer chords with more timbre");
  check(macroParams("motion", 0.1).rate === 0.5 && macroParams("motion", 0.5).rate === 0.25 && macroParams("motion", 0.69).pumpOn === false && macroParams("motion", 0.7).pumpOn === true, "slower at the bottom, pump from 0.7");

  // bounds: the Synth's own ranges (gate 0.2..1, release 0..4, everything else 0..1), NaN and out of range tolerated
  const kinds: MacroKind[] = ["timbre", "motion", "space"];
  const ok = kinds.every((k) => [-5, 0, 0.5, 1, 9, Number.NaN].every((v) => {
    const p = macroParams(k, v);
    return (p.tone === undefined || (p.tone >= 0 && p.tone <= 1)) && (p.human === undefined || (p.human >= 0 && p.human <= 1)) && (p.gateLen === undefined || (p.gateLen >= 0.2 && p.gateLen <= 1)) && (p.width === undefined || (p.width >= 0 && p.width <= 1)) && (p.echo === undefined || (p.echo >= 0 && p.echo <= 1)) && (p.release === undefined || (p.release >= 0 && p.release <= 4));
  }));
  check(ok, "every value stays inside the Synth's own ranges");
  check(near(macroParams("space", 1).release, 2.5) && near(macroParams("space", 1).echo, 0.6) && near(macroParams("space", 1).width, 1), "space at full: width 1, echo 0.6, release 2.5 s");
  return fails;
}
