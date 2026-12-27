// Fixed contract of the calm listening: the leveler lowers before a peak and stays still on steady music, peaks and the calm score, the breath, the descent, the presets
import { BREATHS, DEFAULT_SERENITY, LEVEL_DEFAULTS, SERENITY_PRESETS, breathAt, breathGain, calmScore, descentAt, levelCurve, rmsEnvelope, scanPeaks } from "./calmLevel";

const db = (g: number) => 20 * Math.log10(g);

export function calmLevelTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const hop = 0.5;
  // a steady pad: nothing to do
  const steady = Array(240).fill(0.05);
  const gs = levelCurve(steady, hop);
  check(gs.every((g) => Math.abs(db(g)) < 0.01), "a steady level is left alone (gain 1)");
  // a pad with small natural swells (+-1 dB): inside the deadband, still left alone
  const swell = steady.map((v, i) => v * Math.pow(10, Math.sin(i / 7) / 20));
  check(levelCurve(swell, hop).every((g) => Math.abs(db(g)) < 0.01), "swells under 1.5 dB are not corrected (no pumping on pads)");
  // a quiet piece with a sudden +14 dB burst at 60 s
  const spiky = steady.map((v, i) => (i >= 120 && i < 124 ? v * 5 : v));
  const gp = levelCurve(spiky, hop);
  const atPeak = db(gp[120]), before = db(gp[119]), long = db(gp[100]);
  check(atPeak <= -8 && atPeak >= -LEVEL_DEFAULTS.maxCutDb - 0.01, `the gain is down ${atPeak.toFixed(1)} dB when the peak arrives, within the limit of ${LEVEL_DEFAULTS.maxCutDb} dB`);
  const calmBefore = db(gp[110]);
  check(before < -2 && Math.abs(calmBefore) < 0.5 && long > -0.5, `it goes down just before the peak (${before.toFixed(1)} dB half a second ahead) and leaves the calm passage before it alone (${calmBefore.toFixed(1)} dB 5 s ahead)`);
  check(db(gp[120]) - db(gp[119]) <= 0.01 && 20 * Math.log10(5) + db(gp[120]) <= 6, `the peak itself is brought from +14 dB to ${(20 * Math.log10(5) + db(gp[120])).toFixed(1)} dB over the calm level`);
  let maxRise = 0, maxFall = 0; for (let i = 1; i < gp.length; i++) { const dd = db(gp[i]) - db(gp[i - 1]); maxRise = Math.max(maxRise, dd); maxFall = Math.min(maxFall, dd); }
  check(maxRise <= LEVEL_DEFAULTS.maxRampDbPerSec * hop + 1e-6 && -maxFall <= LEVEL_DEFAULTS.maxFallDbPerSec * hop + 1e-6, `no jump: rises at most ${maxRise.toFixed(2)} dB per window, falls ${(-maxFall).toFixed(2)}`);
  check(db(gp[gp.length - 1]) > -1, "it comes back to nothing after the peak");
  // a long quiet passage inside a louder piece is lifted, at most +6 dB
  const dip = steady.map((v, i) => (i >= 60 && i < 140 ? v / 4 : v));
  const gd = levelCurve(dip, hop);
  check(db(Math.max(...gd)) <= LEVEL_DEFAULTS.maxBoostDb + 0.01 && db(Math.max(...gd)) > 1, "a dip is lifted a little, never more than the boost limit");
  check(levelCurve([0, 0, 0], hop).every((g) => g === 1) && levelCurve([], hop).length === 0, "silence and nothing: gain 1");
  // peaks and score
  const pk = scanPeaks(spiky, hop);
  check(pk.length === 1 && Math.abs(pk[0].t - 60) < 1 && pk[0].jumpDb > 12 && scanPeaks(steady, hop).length === 0, `one peak found at 60 s, none in a steady piece (${pk.map((p) => p.t + "s +" + p.jumpDb.toFixed(0)).join()})`);
  check(calmScore(steady, hop) === 100 && calmScore(spiky, hop) < 100 && calmScore(spiky, hop) > calmScore(steady.map((v, i) => (i % 20 < 4 ? v * 6 : v)), hop), "a steady piece is 100, one with a peak less, one full of peaks the least");
  // the envelope
  const sr = 8000, tone = Float32Array.from({ length: sr * 5 }, (_, i) => 0.2 * Math.sin(i * 0.3));
  const env = rmsEnvelope(tone, sr, 0.5);
  check(env.length === 10 && env.every((v) => Math.abs(v - 0.2 / Math.SQRT2) < 0.01), "the RMS envelope of a tone, 10 windows of half a second");
  // breath: periodic, smooth, in then out
  const b = BREATHS[0].b;
  check(breathAt(0, b).value === 0 && Math.abs(breathAt(4, b).value - 1) < 1e-9 && breathAt(4, b).phase === "out" && breathAt(1, b).phase === "in" && Math.abs(breathAt(10, b).value - breathAt(0, b).value) < 1e-9 && Math.abs(breathAt(-3, b).value - breathAt(7, b).value) < 1e-9, "breath: empty at 0, full at the end of the inhale, periodic, also before 0");
  let bj = 0, pv = 0; for (let t = 0; t <= 20; t += 0.01) { const v = breathAt(t, b).value; bj = Math.max(bj, Math.abs(v - pv)); pv = v; }
  check(bj < 0.02, `breath: no jump (${bj.toFixed(3)})`);
  check(Math.abs(db(breathGain(4, b, 0.3)) - 0.3) < 1e-9 && Math.abs(db(breathGain(0, b, 0.3)) + 0.3) < 1e-9 && breathGain(2, b, 0) === 1, "the volume coupling stays within +-0.3 dB");
  // descent: starts at 0 dB and 16 kHz, falls 18 dB on a smooth curve, fades out in the last 12 s, waits before the stop
  const d0 = descentAt(30, 0), dm = descentAt(30, 900), de = descentAt(30, 1788 - 0.001), dl = descentAt(30, 1800), dz = descentAt(30, 1800.6);
  check(Math.abs(d0.levelDb) < 1e-9 && Math.abs(d0.cutoffHz - 16000) < 1 && Math.abs(dm.levelDb + 9) < 0.1 && Math.abs(de.levelDb + 18) < 0.1 && Math.abs(de.cutoffHz - 3000) < 5, `descent: 0 dB and 16 kHz, -9 dB in the middle, -18 dB and 3 kHz at the end of the body (${d0.levelDb}, ${dm.levelDb.toFixed(1)}, ${de.levelDb.toFixed(1)})`);
  check(dl.levelDb <= -79 && !dl.done && dz.done, "the fade ends at -80 dB, then half a second of silence before the stop");
  let mono = true, prev = 20000, big = 0, pl = 0; for (let t = 0; t <= 1800; t += 1) { const x = descentAt(30, t); if (x.levelDb > pl + 1e-9) mono = false; big = Math.max(big, Math.abs(x.levelDb - pl)); pl = x.levelDb; if (x.cutoffHz > prev + 1e-6) mono = false; prev = x.cutoffHz; }
  check(mono && big < 12, `descent: level and filter only go down (largest step ${big.toFixed(2)} dB a second, in the final fade)`);
  check(descentAt(0.01, 1).levelDb <= 0 && Number.isFinite(descentAt(0, 5).cutoffHz), "a tiny or zero length is safe");
  // presets
  check(SERENITY_PRESETS.length === 5 && SERENITY_PRESETS.every((p) => p.label && p.hint && Object.keys(p.s).sort().join() === Object.keys(DEFAULT_SERENITY).sort().join()), "five presets with every setting");
  check(SERENITY_PRESETS.every((p) => (p.s.breath === "" || BREATHS.some((x) => x.id === p.s.breath)) && p.s.minutes >= 20 && p.s.breathDepth <= 0.5 && [p.s.amount, p.s.comfort, p.s.depth, p.s.veil, p.s.halo].every((v) => v >= 0 && v <= 1)), "presets stay in range: known breath, a descent of at least 20 minutes, coupling at most 0.5 dB");
  return fails;
}
