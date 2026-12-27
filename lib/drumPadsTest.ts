// Fixed contract of the drum pad surface
import { PAD_VOICES, REPEAT_DIVISIONS, padHit, repeatSeconds, repeatVel, stepKind } from "./drumPads";

export function drumPadsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
  check(PAD_VOICES.length === 8 && new Set(PAD_VOICES).size === 8, "eight distinct voices");
  check(padHit(0, "snare", false).voice === "kick" && padHit(7, "snare", false).voice === "perc" && padHit(8, "snare", false).voice === "kick" && padHit(15, "snare", false).voice === "perc", "pads 1-8 are the voices, 9-16 the same again");
  check(padHit(3, "kick", false).vel < padHit(11, "kick", false).vel && near(padHit(11, "kick", false).vel, 1), "the second bank hits harder");
  const lv = Array.from({ length: 16 }, (_, i) => padHit(i, "tom", true));
  check(lv.every((p) => p.voice === "tom") && lv.every((p, i) => i === 0 || p.vel > lv[i - 1].vel) && near(lv[15].vel, 1) && lv[0].vel < 0.1, "16 levels: the selected voice at a rising velocity, from soft to full");
  check(padHit(-4, "kick", false).voice === "kick" && padHit(99, "kick", false).voice === "perc" && padHit(Number.NaN, "kick", false).voice === "kick", "bad pad numbers are clamped");
  check(near(repeatSeconds(120, 3), 0.125) && near(repeatSeconds(120, 0), 0.5) && near(repeatSeconds(60, 1), 0.5) && near(repeatSeconds(120, 5), 0.0625), "repeat intervals at 120 bpm: 1/16 is 125 ms");
  check(near(repeatSeconds(0, 3), 0.125) && near(repeatSeconds(Number.NaN, 0), 0.5) && repeatSeconds(120, 99) === repeatSeconds(120, 5), "no tempo counts as 120, a bad division is clamped");
  check(REPEAT_DIVISIONS.length === 6 && REPEAT_DIVISIONS.every((d, i) => i === 0 || d.beats !== REPEAT_DIVISIONS[i - 1].beats), "six divisions");
  check(near(repeatVel(1, 0), 1) && near(repeatVel(1, 2), 0.4) && near(repeatVel(1, 9), 0.4) && near(repeatVel(0.5, 1), 0.35) && repeatVel(2, 0) <= 1 && Number.isFinite(repeatVel(Number.NaN, Number.NaN)), "a repeat fades to 40 % over two seconds");
  check(stepKind("x") === "hit" && stepKind("X") === "accent" && stepKind(".") === "off" && stepKind(undefined) === "off", "step kinds");
  return fails;
}
