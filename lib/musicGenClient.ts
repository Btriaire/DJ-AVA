// One creation at a time for the whole app, followed here and not in a panel: closing or folding a panel loses nothing.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { encodeWav } from "@/lib/soundBank";
import type { GenEngine, GenPlan } from "@/lib/musicGenPlan";

export type Owner = "atelier" | "maker" | "acemusic";
export type Ask = Omit<GenPlan, "seed">;
export interface GenDone { owner: Owner; name: string; bytes: ArrayBuffer; plan: Ask; source: Blob | null }
interface State { owner: Owner | null; name: string; pct: number; since: number; waits: boolean; plan: Ask | null; msg: string; done: GenDone | null; installed: Record<GenEngine, boolean> | null }

export const HEADERS = { "x-djsynth-ram": "1" }; // the header only this app can send (isLocalRequest)
let state: State = { owner: null, name: "", pct: 0, since: 0, waits: false, plan: null, msg: "", done: null, installed: null }, job = "", asked = false;
const ears = new Set<() => void>(), set = (p: Partial<State>) => { state = { ...state, ...p }; ears.forEach((f) => f()); };
const listen = (f: () => void) => {
  ears.add(f);
  if (!asked) { asked = true; fetch("/api/generate", { headers: HEADERS }).then((r) => r.json()).then((d) => set({ installed: d.installed ?? { musicgen: false, ace: false, flash: false } })).catch(() => { asked = false; }); }
  return () => { ears.delete(f); };
};
const stopped = (msg: string) => { job = ""; set({ owner: null, pct: 0, msg }); };

export function extract(buf: AudioBuffer, from: number, to: number): Blob {
  const a = Math.max(0, Math.floor(from * buf.sampleRate)), b = Math.floor(to * buf.sampleRate);
  return new Blob([encodeWav(Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c).slice(a, b)), buf.sampleRate)], { type: "audio/wav" });
}

export async function create(owner: Owner, name: string, plan: Ask, source: Blob | null): Promise<void> {
  if (state.owner) return;
  set({ owner, name, pct: 0, msg: "", since: Date.now(), waits: false, plan });
  try {
    const form = new FormData();
    form.set("plan", JSON.stringify({ ...plan, seed: Math.floor(Math.random() * 2 ** 31) }));
    if (source) form.set("source", source);
    const r = await fetch("/api/generate", { method: "POST", headers: HEADERS, body: form }), d = await r.json();
    if (!r.ok) return stopped(d.error ?? "La création n'a pas démarré.");
    const id = (job = d.job as string);
    if (!state.owner) return cancel(id); // stopped while it was being sent
    while (job === id) {
      await new Promise((ok) => setTimeout(ok, 1000));
      const s = await fetch(`/api/generate?job=${id}`, { headers: HEADERS }), look = await s.json();
      if (job !== id) return;
      if (!s.ok || look.state === "error") return stopped(look.error ?? "La création a échoué.");
      if (look.state !== "done") { const waits = look.state === "wait"; set({ pct: look.pct, waits, ...(waits || state.waits ? { since: Date.now() } : {}) }); continue; } // counted from the real start
      if (plan.studio) { stopped(""); set({ done: { owner, name, bytes: new ArrayBuffer(0), plan, source } }); return; } // the studio reads its songs from its own list
      const w = await fetch(`/api/generate?job=${id}&wav=1`, { headers: HEADERS });
      if (!w.ok) return stopped("Le son créé ne se lit pas.");
      const bytes = await w.arrayBuffer();
      stopped("");
      set({ done: { owner, name, bytes, plan, source } });
    }
  } catch { stopped("DJSynth ne répond plus."); }
}
const cancel = (id: string) => { if (id) void fetch(`/api/generate?job=${id}`, { method: "DELETE", headers: HEADERS }).catch(() => {}); };
export function stopCreation(): void { cancel(job); stopped("Création arrêtée."); }

// onDone gets the sounds this panel asked for, even those finished while it was away
export function useMusicGen(owner: Owner, onDone: (d: GenDone) => void): State & { busy: boolean; mine: boolean } {
  const s = useSyncExternalStore(listen, () => state, () => state), fn = useRef(onDone);
  useEffect(() => { fn.current = onDone; });
  useEffect(() => { const d = s.done; if (d?.owner === owner && state.done === d) { set({ done: null }); fn.current(d); } }, [s.done, owner]);
  return { ...s, busy: !!s.owner, mine: s.owner === owner };
}
