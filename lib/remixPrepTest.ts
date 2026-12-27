// Fixed contract of the Remix preparation: loudness of each stem over time, what each scene will sound like, and the trims that keep the level steady across boundaries (no audio)
import { ROLE_DB, powerCurve, prepareTrims, scenePowerDb, tailDepth, type PrepScene, type StemPower } from "./remixPrep";

export function remixPrepTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

  // powerCurve: mean square per hop (hop = number of samples), channels averaged, the last short hop kept
  const ch = (n: number, v: number) => Float32Array.from({ length: n }, () => v);
  const pc = powerCurve([ch(1000, 0.5)], 100);
  check(pc.length === 10 && pc.every((v) => near(v, 0.25)), "constant 0.5: power 0.25 in every hop");
  const two = powerCurve([ch(400, 1), ch(400, 0)], 100);
  check(two.length === 4 && two.every((v) => near(v, 0.5)), "two channels are averaged in power");
  check(powerCurve([ch(250, 1)], 100).length === 3 && near(powerCurve([ch(250, 1)], 100)[2], 1), "a short last hop is kept and normalised by its own length");
  check(powerCurve([], 100).length === 0 && powerCurve([ch(10, 1)], 0).length === 0 && powerCurve([ch(10, 1)], -5).length === 0, "nothing to measure");

  // scenePowerDb: the sum over stems of level^2 times the stem's mean power over the scene, in dB
  const sp: StemPower = { hop: 1, power: { drums: Array(20).fill(0.04), bass: Array(20).fill(0.01), other: [...Array(10).fill(0.0001), ...Array(10).fill(0.09)], vocals: Array(20).fill(0) } };
  const full = scenePowerDb(sp, { start: 0, end: 5, levels: { drums: 1, bass: 1, other: 1, vocals: 1 } });
  check(near(full, 10 * Math.log10(0.05 + 0.0001), 1e-3), `0..5 s, all up: ${full.toFixed(2)} dB`);
  check(scenePowerDb(sp, { start: 10, end: 15, levels: { drums: 1, bass: 1, other: 1, vocals: 1 } }) > full + 3, "the loud half of 'other' is louder");
  check(near(scenePowerDb(sp, { start: 0, end: 5, levels: { drums: 0.5, bass: 0, other: 0, vocals: 0 } }), 10 * Math.log10(0.25 * 0.04), 1e-3), "levels are squared: half level = -6 dB");
  check(scenePowerDb(sp, { start: 0, end: 5, levels: { drums: 0, bass: 0, other: 0, vocals: 0 } }) <= -90, "silence reads very low");
  check(scenePowerDb(sp, { start: 5, end: 5, levels: { drums: 1 } }) <= -90 && scenePowerDb(sp, { start: 100, end: 110, levels: { drums: 1 } }) <= -90, "an empty or out-of-song scene reads very low");
  check(Number.isFinite(scenePowerDb(sp, { start: Number.NaN, end: 4, levels: { drums: 1 } })), "NaN does not propagate");

  // prepareTrims: levels of the song sit by the role, no boundary jumps more than the limit, trims bounded
  const mk = (role: PrepScene["role"], db: number): PrepScene => ({ role, db });
  const plan: PrepScene[] = [mk("intro", -30), mk("verse", -24), mk("build", -20), mk("drop", -14), mk("break", -34), mk("verse", -24), mk("drop", -12), mk("outro", -40)];
  const trims = prepareTrims(plan);
  check(trims.length === plan.length && trims.every((t) => t >= -6 - 1e-9 && t <= 4 + 1e-9), "one trim per scene, within -6..+4 dB");
  const total = plan.map((s, i) => s.db + trims[i]);
  const limit = (i: number) => (plan[i - 1].role === "build" && plan[i].role === "drop" ? 5 : 3.5);
  // a quiet break after a drop is a real drop in level, the bounded trims cannot hide it: the rule is that a boundary is never made worse than the raw one, and is within the limit whenever the bounds allow
  const raw = (i: number) => Math.abs(plan[i].db - plan[i - 1].db);
  check(plan.every((_, i) => i === 0 || Math.abs(total[i] - total[i - 1]) <= Math.max(limit(i), 0) + 1e-6 || Math.abs(total[i] - total[i - 1]) < raw(i)), `no boundary is worse than the raw one: ${total.map((v) => v.toFixed(1)).join(", ")}`);
  const sumRaw = plan.reduce((a, _, i) => a + (i ? raw(i) : 0), 0), sumNow = plan.reduce((a, _, i) => a + (i ? Math.abs(total[i] - total[i - 1]) : 0), 0);
  check(sumNow < sumRaw, `the trims calm the level overall: ${sumRaw.toFixed(1)} dB of jumps become ${sumNow.toFixed(1)}`);
  const gentle: PrepScene[] = [mk("verse", -24), mk("verse", -21), mk("build", -22), mk("drop", -17), mk("verse", -25)];
  const tg = prepareTrims(gentle), totG = gentle.map((s, i) => s.db + tg[i]);
  check(gentle.every((_, i) => i === 0 || Math.abs(totG[i] - totG[i - 1]) <= (gentle[i - 1].role === "build" && gentle[i].role === "drop" ? 5 : 3.5) + 1e-6), `when the bounds allow it every jump is within the limit: ${totG.map((v) => v.toFixed(1)).join(", ")}`);
  check(total[3] > total[4] && total[6] > total[5] && total[7] < total[5], "a drop is louder than the break and the verse around it, the outro quieter");
  check(JSON.stringify(prepareTrims(plan)) === JSON.stringify(trims), "deterministic");
  const flat = prepareTrims([mk("verse", -20), mk("verse", -20), mk("verse", -20)]);
  check(flat.every((t) => near(t, flat[0], 1e-9)), "identical scenes get identical trims");
  check(prepareTrims([]).length === 0 && prepareTrims([mk("drop", -20)]).length === 1 && prepareTrims([mk("drop", Number.NaN)]).every(Number.isFinite), "empty, single, NaN");
  check(prepareTrims([mk("drop", -100), mk("verse", -10)]).every((t) => t >= -6 && t <= 4), "extreme levels are bounded, not chased");
  check(ROLE_DB.drop > ROLE_DB.verse && ROLE_DB.verse > ROLE_DB.break && ROLE_DB.break > ROLE_DB.outro && ROLE_DB.build >= ROLE_DB.verse, "the role offsets order");
  // tailDepth: steady music is about 1, a stretch that falls silent in its last 0.3 s is near 0, a quiet-but-steady one is not mistaken for a hole
  const sr = 8000, tone = (secs: number, amp: number, cut = 0) => Float32Array.from({ length: Math.round(secs * sr) }, (_, i) => (i / sr > secs - cut ? 0 : amp * Math.sin(i * 0.3)));
  check(Math.abs(tailDepth([tone(4, 0.5)], sr, 0, 4) - 1) < 0.15, "steady tone: depth about 1");
  check(tailDepth([tone(4, 0.5, 0.3)], sr, 0, 4) < 0.1, "a tone that stops 0.3 s before the end: depth near 0");
  check(tailDepth([tone(4, 0.01)], sr, 0, 4) > 0.8, "a quiet steady tone is not a hole");
  check(tailDepth([tone(4, 0.5, 0.3), tone(4, 0.5, 0.3)], sr, 0, 4) < 0.1 && tailDepth([tone(4, 0.5), tone(4, 0.5, 0.3)], sr, 0, 4) > 0.5, "all stems must stop for it to be a hole");
  check(tailDepth([], sr, 0, 4) === 1 && tailDepth([tone(0.1, 0.5)], sr, 0, 0.1) === 1 && tailDepth([tone(4, 0)], sr, 0, 4) === 1, "no stems, a tiny stretch or silence: no verdict (1)");
  const lead = (secs: number, amp: number, hole: number) => Float32Array.from({ length: Math.round(secs * sr) }, (_, i) => (i / sr < hole ? 0 : amp * Math.sin(i * 0.3)));
  check(tailDepth([lead(4, 0.5, 0.15)], sr, 0, 4, true) < 0.1 && tailDepth([lead(4, 0.5, 0.15)], sr, 0, 4) > 0.8 && tailDepth([lead(4, 0.5, 0)], sr, 0, 4, true) > 0.8, "head: a stretch that opens on 0.15 s of silence is a hole at its head, not at its tail");
  return fails;
}
