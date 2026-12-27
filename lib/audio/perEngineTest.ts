// Fixed contract of perEngine: one module per engine, settings back from storage, saved when they change, timer ended with the engine
import { perEngine } from "./perEngine";
import { onModuleGate, setModulesOpen } from "./moduleGate";
import type { DJEngine } from "./engine";

export async function perEngineTest(): Promise<string[]> {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const store = new Map<string, string>();
  const g = globalThis as unknown as { localStorage?: Storage };
  const before = g.localStorage;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } as unknown as Storage;
  const ctl = new AbortController();
  const engineA = { lifeSignal: ctl.signal } as unknown as DJEngine;
  const ctlB = new AbortController();
  const ctls = [ctl, ctlB];
  const engineB = { lifeSignal: ctlB.signal } as unknown as DJEngine;
  let made = 0;
  class Mod { level = 1; constructor() { made++; } snapshot() { return { level: this.level }; } restore(o: Record<string, unknown> | undefined) { if (o && typeof o.level === "number") this.level = o.level; } }
  try {
    store.set("t.mod.v1", JSON.stringify({ level: 7 }));
    const get = perEngine(() => new Mod(), "t.mod.v1");
    const a = get(engineA);
    check(get(engineA) === a && made === 1, "one module per engine, built once");
    check(get(engineB) !== a && made === 2, "another engine, its own module");
    check(a.level === 7, `settings restored from storage: ${a.level}`);
    a.level = 3;
    await new Promise((r) => setTimeout(r, 2300));
    check(store.get("t.mod.v1") === JSON.stringify({ level: 3 }), `a change is saved: ${store.get("t.mod.v1")}`);
    ctl.abort();
    a.level = 9;
    await new Promise((r) => setTimeout(r, 2300));
    check(store.get("t.mod.v1") === JSON.stringify({ level: 3 }), "after the engine is disposed nothing is saved any more");

    // the gate: a module of a replaced engine no longer answers
    const heard: string[] = [];
    onModuleGate("t-gate", (o) => heard.push(`old ${o}`), AbortSignal.abort());
    const life = new AbortController();
    onModuleGate("t-gate", (o) => heard.push(`cut ${o}`), life.signal);
    onModuleGate("t-gate", (o) => heard.push(`new ${o}`));
    life.abort();
    setModulesOpen({ "t-gate": false });
    check(heard.join() === "new false", `only the living engine hears the gate: ${heard.join()}`);

    // no key: no storage access, no timer
    store.clear();
    const plain = perEngine(() => new Mod());
    const p = plain(engineB);
    p.level = 5;
    await new Promise((r) => setTimeout(r, 2300));
    check(store.size === 0, "without a key nothing is stored");

    // a corrupt value and a blocked storage do not break the module
    store.set("t.bad.v1", "{not json");
    const ctlC = new AbortController(); ctls.push(ctlC);
    const bad = perEngine(() => new Mod(), "t.bad.v1")({ lifeSignal: ctlC.signal } as unknown as DJEngine);
    check(bad.level === 1, "a corrupt value leaves the defaults");
    g.localStorage = undefined;
    const ctlD = new AbortController(); ctls.push(ctlD);
    check(perEngine(() => new Mod(), "t.none.v1")({ lifeSignal: ctlD.signal } as unknown as DJEngine).level === 1, "no storage: still works");
  } finally {
    ctls.forEach((c) => c.abort()); // every timer of the test ends with its engine
    g.localStorage = before;
  }
  return fails;
}
