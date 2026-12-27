// Fixed contract of the layer sync: no restarts while the deck only drifts or changes speed a little, one restart per real jump
import { RESTART_DRIFT, playedAt, syncDecision, withRate, type SyncState } from "./syncPlan";

export function syncPlanTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  // a simulated minute at 20 ticks a second: the deck wobbles around speed 1 (an auto-sync correcting) and its position estimate jitters by 8 ms
  let s: SyncState | null = null, restarts = 0, rateChanges = 0, maxDrift = 0;
  let song = 0; // the true song position
  let seed = 3; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  for (let i = 0; i < 1200; i++) {
    const now = i * 0.05;
    const deckRate = 1 + 0.004 * Math.sin(now * 0.7);
    song += 0.05 * deckRate;
    const want = song + 0.016 * rnd();
    const a = syncDecision(s, now, want, deckRate);
    if (a.kind === "restart") { restarts++; s = { startAt: now, offset: want, rate: deckRate }; }
    else if (a.kind === "rate" && s) { rateChanges++; s = withRate(s, now, a.rate); }
    if (s) maxDrift = Math.max(maxDrift, Math.abs(song - playedAt(s, now)));
  }
  check(restarts === 1, `only the first start in a minute of wobble, got ${restarts}`);
  check(maxDrift < 0.03, `the layer stays within 30 ms of the song: ${(maxDrift * 1000).toFixed(1)} ms`);
  check(rateChanges < 1200 * 0.6, `speed changes are occasional, not every tick: ${rateChanges}`);

  // a seek is one restart
  let st: SyncState = { startAt: 0, offset: 10, rate: 1 };
  check(syncDecision(st, 1, 11.0, 1).kind === "keep", "right on time: keep");
  check(syncDecision(st, 1, 11 + RESTART_DRIFT + 0.01, 1).kind === "restart", "further than the limit: restart");
  check(syncDecision(st, 1, 11 - RESTART_DRIFT - 0.01, 1).kind === "restart", "a jump backwards: restart");
  check(syncDecision(null, 1, 5, 1).kind === "restart", "nothing playing: start");

  // a layer 80 ms behind catches up by speeding up, never past 3 %
  st = { startAt: 0, offset: 10, rate: 1 };
  const behind = syncDecision(st, 1, 11.08, 1);
  check(behind.kind === "rate" && behind.rate > 1 && behind.rate <= 1.03 + 1e-9, "behind: a little faster");
  const ahead = syncDecision(st, 1, 10.92, 1);
  check(ahead.kind === "rate" && ahead.rate < 1 && ahead.rate >= 0.97 - 1e-9, "ahead: a little slower");
  check(syncDecision(st, 1, 11.003, 1).kind === "keep", "3 ms off: inside the dead band");

  // a change of the deck's speed follows without a restart
  const faster = syncDecision(st, 1, 11, 1.08);
  check(faster.kind === "rate" && Math.abs(faster.rate - 1.08) < 1e-9, "the deck speeds up 8 %: follow");
  const s2 = withRate(st, 1, 1.08);
  check(Math.abs(playedAt(s2, 1) - 11) < 1e-9 && Math.abs(playedAt(s2, 2) - 12.08) < 1e-9, "the anchor moves with the speed change");

  // bad input restarts instead of throwing
  check(syncDecision(st, 1, Number.NaN, 1).kind === "restart" && syncDecision(st, 1, 11, 0).kind === "restart", "NaN or a stopped deck: restart");
  return fails;
}
