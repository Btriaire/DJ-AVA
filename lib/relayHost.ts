// The automix relay runs in ONE place: the Playlist view, which the page keeps mounted (hidden) so that the
// transitions go on whatever tab is shown. The other libraries (the Console's) start, stop and display the relay
// through this small shared object instead of running their own, which would die when the Console is left.

export interface QueueTrack {
  id: string;
  name: string;
  bpm?: number;
  camelot?: string;
  art?: string;
}
// how the Hi-Fi view wants the set played: the order (ids of the songs, null = the order of the set) and one single pass
export interface RelayPlan { order: string[] | null; once: boolean; again?: boolean } // again: the set starts over, nothing is added to it
export interface RelayHostApi {
  start: (playlistId: string | null, startIdx?: number, plan?: RelayPlan) => void; // null = the singles filed on the decks
  follow: (playlistId: string) => boolean; // blend from the song playing (it must be the first of this set) into the rest of the set
  stop: () => void;
  zap: (k: number) => void; // send the k-th song to come to the end of the set
  swap: (a: number, b: number) => void; // exchange the a-th and the b-th songs to come
  plan: (p: RelayPlan) => void; // the same set, played in another way from here on
  skipNow: () => void; // go to the next song now (the change starts at once)
  jump: (i: number) => void; // the i-th song of the queue that plays, now
}
export interface RelayHostState {
  running: boolean;
  fg: "A" | "B";
  cur: { A: number; B: number };
  now: QueueTrack | null; // the song that plays
  upcoming: QueueTrack[]; // the songs to come, in order (the first is already waiting on the other deck)
  editable: boolean; // the order of the set can be changed (a set is playing, not the singles filed on the decks)
  setId: string | null; // the set that plays
  ids: string[]; // its songs, in the order they are played: cur gives the places in this list
  once: boolean; // stops after its last song
  firstLocked: boolean; // the next song is already blending in: it cannot be changed any more
}

let api: RelayHostApi | null = null;
let state: RelayHostState = { running: false, fg: "A", cur: { A: -1, B: -1 }, now: null, upcoming: [], editable: false, setId: null, ids: [], once: false, firstLocked: false };
const listeners = new Set<() => void>();

export const getRelayHost = () => state;
export const subscribeRelayHost = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function registerRelayHost(a: RelayHostApi): () => void {
  api = a;
  return () => {
    if (api === a) api = null;
  };
}

// what the host publishes after every change (only when something really changed)
export function publishRelayHost(next: RelayHostState): void {
  const same = (a: QueueTrack[], b: QueueTrack[]) => a.length === b.length && a.every((t, i) => t.id === b[i].id);
  if (
    next.running === state.running &&
    next.fg === state.fg &&
    next.cur.A === state.cur.A &&
    next.cur.B === state.cur.B &&
    next.now?.id === state.now?.id &&
    next.editable === state.editable &&
    next.setId === state.setId &&
    next.once === state.once &&
    next.ids.join() === state.ids.join() &&
    next.firstLocked === state.firstLocked &&
    same(next.upcoming, state.upcoming)
  )
    return;
  state = next;
  listeners.forEach((l) => l());
}

// true = the host took the order
export function relayHostStart(playlistId: string | null, startIdx?: number, plan?: RelayPlan): boolean {
  if (!api) return false;
  api.start(playlistId, startIdx, plan);
  return true;
}
export function relayHostFollow(playlistId: string): boolean {
  return api?.follow(playlistId) ?? false;
}
export function relayHostJump(i: number): boolean {
  if (!api || !state.running) return false;
  api.jump(i);
  return true;
}

// « Enchaîner »: when the songs asked for are over, the mix goes on with others of the library. On unless the user turned it off.
const CHAIN_KEY = "djsynth.chain.v1";
let chain: boolean | null = null;
export const getChain = (): boolean => {
  if (chain === null) { try { chain = localStorage.getItem(CHAIN_KEY) !== "0"; } catch { chain = true; } }
  return chain;
};
export function setChain(on: boolean): void {
  chain = on;
  try { localStorage.setItem(CHAIN_KEY, on ? "1" : "0"); } catch { /* storage blocked: the choice lasts the session */ }
  listeners.forEach((l) => l());
}
export function relayHostStop(): boolean {
  if (!api) return false;
  api.stop();
  return true;
}

export function relayHostPlan(p: RelayPlan): void {
  api?.plan(p);
}
export function relayHostZap(k: number): void {
  api?.zap(k);
}
export function relayHostSwap(a: number, b: number): void {
  api?.swap(a, b);
}
export function relayHostSkipNow(): void {
  api?.skipNow();
}

// the songs after the first `keep` ones in another order; those stay where they are
export function shuffled<T>(list: readonly T[], keep: number, rnd: () => number = Math.random): T[] {
  const q = [...list];
  for (let i = q.length - 1; i > keep; i--) { const j = keep + Math.floor(rnd() * (i - keep + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  return q;
}
export function selfTest(): void {
  const a = [1, 2, 3, 4, 5, 6, 7, 8];
  for (let k = 0; k < 40; k++) { const b = shuffled(a, 2); if (b[0] !== 1 || b[1] !== 2 || [...b].sort((x, y) => x - y).join() !== a.join()) throw new Error("shuffled: a song lost or a kept one moved"); }
  if (shuffled(a, 0, () => 0).join() === a.join() || shuffled([], 0).length) throw new Error("shuffled: nothing moved");
}
