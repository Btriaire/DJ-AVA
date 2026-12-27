import { useSyncExternalStore } from "react";
import { DEFAULT_LAUNCH, type MixLaunch } from "./mixLaunch";

// The launch options of the classic mix, kept in the browser: the panel writes them, the relay reads them at every change of song.
const KEY = "djsynth.mixlaunch.v1";
function load(): MixLaunch {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MixLaunch> | null;
    return v && typeof v === "object" ? { ...DEFAULT_LAUNCH, ...v, dj: v.dj && typeof v.dj === "object" ? v.dj : {} } : DEFAULT_LAUNCH;
  } catch {
    return DEFAULT_LAUNCH;
  }
}
let state: MixLaunch = typeof window === "undefined" ? DEFAULT_LAUNCH : load();
const listeners = new Set<() => void>();
export const getMixLaunch = () => state;
export const setMixLaunch = (l: MixLaunch) => {
  state = l;
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    // storage blocked: the choice lasts for this session
  }
  listeners.forEach((f) => f());
};
export const useMixLaunch = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    getMixLaunch,
    () => DEFAULT_LAUNCH
  );
