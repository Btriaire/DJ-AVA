// Fixed contract of the Remix transitions: how long each change takes, when it starts, how the stems stagger, and the smoothing laws (no audio)
import { dbDelta, equalPower, filterStep, gapSeconds, jumpFade, stemTiming, transitionFor, worthMoving } from "./remixTransitions";

export function remixTransitionsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;
  const beat = 0.5; // 120 bpm

  // kinds: a drop is a cut (with a gap before it for the dance styles), the same role is a short fade, everything else a long one
  check(transitionFor("build", "drop", 120, false).kind === "cut" && transitionFor("build", "drop", 120, true).kind === "gapdrop", "drop: cut, or gapdrop after a gap");
  check(transitionFor("verse", "verse", 120, false).kind === "short" && transitionFor(null, "intro", 120, false).kind === "short", "same role or the first scene: short");
  check(transitionFor("verse", "build", 120, false).kind === "long" && transitionFor("drop", "break", 120, false).kind === "long" && transitionFor("break", "verse", 120, true).kind === "long", "a change of section: long");

  // durations: 60 ms for a cut, one beat short, two beats long (at 120 bpm), scaling with the tempo; centred on the boundary
  const cut = transitionFor("build", "drop", 120, false), sh = transitionFor("verse", "verse", 120, false), lg = transitionFor("verse", "build", 120, false);
  check(near(cut.fade, 0.06) && near(cut.lead, 0), "cut: 60 ms, starts on the boundary");
  check(near(sh.fade, beat) && near(sh.lead, beat / 2), "short: one beat, centred");
  check(near(lg.fade, 2 * beat) && near(lg.lead, beat), "long: two beats, centred");
  check(near(transitionFor("verse", "build", 60, false).fade, 2) && near(transitionFor("verse", "build", 60, false).lead, 1), "the tempo scales it");
  check(near(transitionFor("verse", "build", 0, false).fade, 1) && near(transitionFor("verse", "build", Number.NaN, false).fade, 1), "no tempo: half a second a beat");
  check(transitionFor("verse", "build", 20, false).fade <= 2.5 && transitionFor("verse", "build", 400, false).fade >= 0.3, "bounded for extreme tempos");

  // stems: rising ones come in drums first, falling ones leave voice first, 18 ms apart; a cut and a gapdrop have their own
  const t = (k: "cut" | "short" | "long" | "gapdrop", stem: string, rising: boolean) => stemTiming(k, stem, rising, 1);
  check(near(t("long", "drums", true).delay, 0) && near(t("long", "bass", true).delay, 0.018) && near(t("long", "other", true).delay, 0.036) && near(t("long", "vocals", true).delay, 0.054), "rising: drums, bass, other, vocals");
  check(near(t("long", "vocals", false).delay, 0) && near(t("long", "other", false).delay, 0.018) && near(t("long", "bass", false).delay, 0.036) && near(t("long", "drums", false).delay, 0.054), "falling: the reverse");
  check(near(t("long", "drums", true).ramp, 1) && near(t("short", "vocals", false).ramp, 1), "a stem ramps over the whole fade");
  check(["drums", "bass", "other"].every((s) => near(t("cut", s, true).delay, 0) && near(t("cut", s, true).ramp, 0.06)) && near(t("cut", "vocals", true).ramp, 0.3) && near(t("cut", "vocals", true).delay, 0), "cut: all together over 60 ms, the voice over 300 ms");
  check(near(t("gapdrop", "drums", true).ramp, 0.02) && near(t("gapdrop", "bass", true).ramp, 0.045) && near(t("gapdrop", "other", true).ramp, 0.06) && near(t("gapdrop", "vocals", true).ramp, 0.3), "gap return: drums 20 ms, bass 45, other 60, vocals 300");
  check(near(t("gapdrop", "drums", true).delay, 0) && near(t("gapdrop", "vocals", true).delay, 0), "gap return starts on the boundary");
  check(t("long", "guitar", true).delay > 0 && t("long", "guitar", true).delay < 0.1, "an unknown stem is staggered like the others, never lost");

  // the gap: half a beat on fast tempos, a whole beat on slow ones
  check(near(gapSeconds(128), 0.5 * 60 / 128) && near(gapSeconds(105), 0.5 * 60 / 105) && near(gapSeconds(0), 0.25), "gap is half a beat at any tempo");

  // equal power: constant power through the middle of two levels, exact ends, clamped
  check(near(equalPower(1, 0, 0), 1) && near(equalPower(1, 0, 1), 0) && near(equalPower(0.2, 0.8, 0), 0.2) && near(equalPower(0.2, 0.8, 1), 0.8), "ends");
  check(near(equalPower(1, 0, 0.5) ** 2, 0.5) && near(equalPower(0.6, 0.6, 0.37), 0.6), "half way: half the power; no change stays");
  let mono = true; let prev = 1; for (let s = 0.05; s <= 1.0001; s += 0.05) { const v = equalPower(1, 0, s); if (v >= prev) mono = false; prev = v; }
  check(mono, "a fall is monotonic");
  check(near(equalPower(1, 0, -5), 1) && near(equalPower(1, 0, 9), 0) && Number.isFinite(equalPower(Number.NaN, 1, 0.5)), "clamped, NaN tolerated");

  // dB and the 0.5 dB rule
  check(near(dbDelta(1, 0.5), -6.0206, 1e-3) && near(dbDelta(0.5, 1), 6.0206, 1e-3) && dbDelta(0, 0) === 0, "dB delta");
  check(worthMoving(1, 0.9) && !worthMoving(1, 0.97) && !worthMoving(0.5, 0.5) && worthMoving(0, 0.3) && !worthMoving(0, 0), "a change under half a dB is not written");

  // the filter never moves faster than 0.9 a second going to an effect, and returns at 4 a second
  check(near(filterStep(0, 0.75, 0.1, true), 0.09) && near(filterStep(0.75, 0, 0.1, false), 0.35), "speed limits");
  check(near(filterStep(0.5, 0.52, 0.1, true), 0.52) && near(filterStep(0.5, 0.5, 0.1, true), 0.5), "it stops on the target");
  check(near(filterStep(0, -0.7, 0.5, true), -0.45) && near(filterStep(-0.7, 0, 0.1, false), -0.3), "both directions");
  check(near(filterStep(0, 1, -1, true), 0) && near(filterStep(Number.NaN, 1, 0.1, true), 0.09), "no time, no move; NaN starts from 0");
  check(jumpFade("cut", 1) === 0.012 && jumpFade("gapdrop", 1) === 0.012 && jumpFade("long", 10) === 0.3 && jumpFade("short", 0.1) === 0.08 && jumpFade("long", Number.NaN) > 0, "a hit lands in 12 ms, a blend overlaps 80 to 300 ms");
  return fails;
}
