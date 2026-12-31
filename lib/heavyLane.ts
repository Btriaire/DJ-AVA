// The analyses of a song (pads, notes, voice, layers) load hundreds of megabytes each. Opened together when the stems of a
// song arrive, they took up to 6 GB: they now go one at a time, whatever route asks. The queue lives on globalThis because
// each route may carry its own copy of this file.
interface Job { key: string; run: () => Promise<unknown>; done: Promise<unknown>; settle: (v: unknown) => void; fail: (e: unknown) => void }
export interface Lane { waiting: Job[]; current: Job | null }
const held = globalThis as { djsynthLane?: Lane };

function next(lane: Lane): void {
  if (lane.current) return;
  const job = (lane.current = lane.waiting.shift() ?? null);
  if (!job) return;
  void Promise.resolve().then(job.run).then(job.settle, job.fail).finally(() => { lane.current = null; next(lane); });
}

// what already waits and matches goes before the rest, in its own order
export const hurry = (lane: Lane, match: (key: string) => boolean): void => { lane.waiting = [...lane.waiting.filter((j) => match(j.key)), ...lane.waiting.filter((j) => !match(j.key))]; };

// key: the same work asked twice is done once (a deck asks again every few seconds). first: someone is waiting for it.
export function heavy<T>(key: string, run: () => Promise<T>, first = false, lane: Lane = (held.djsynthLane ??= { waiting: [], current: null })): Promise<T> {
  if (lane.current?.key === key) return lane.current.done as Promise<T>;
  let job = lane.waiting.find((j) => j.key === key);
  if (!job) {
    let settle!: Job["settle"], fail!: Job["fail"];
    const done = new Promise<unknown>((a, b) => { settle = a; fail = b; });
    job = { key, run, done, settle, fail };
    lane.waiting.push(job);
  }
  if (first) lane.waiting = [job, ...lane.waiting.filter((j) => j !== job)];
  next(lane);
  return job.done as Promise<T>;
}

export async function selfTest(): Promise<void> {
  const lane: Lane = { waiting: [], current: null }, log: string[] = [];
  let open = 0, most = 0;
  const job = (n: string) => async () => { most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 1)); open--; log.push(n); if (n === "c") throw new Error("c"); return n; };
  const all = [heavy("a", job("a"), false, lane), heavy("b", job("b"), false, lane), heavy("c", job("c"), false, lane), heavy("b", job("b"), false, lane), heavy("d", job("d"), true, lane)];
  hurry(lane, (k) => k === "c");
  if (lane.waiting.map((j) => j.key).join("") !== "cdb") throw new Error("heavy: hurry");
  hurry(lane, (k) => k === "d" || k === "b");
  const got = await Promise.allSettled(all);
  if (most !== 1) throw new Error(`heavy: ${most} jobs at once`);
  if (log.join("") !== "adbc") throw new Error(`heavy: order ${log.join("")}`);
  if (got[2].status !== "rejected" || got[3].status !== "fulfilled") throw new Error("heavy: a failure must not touch the others");
}
