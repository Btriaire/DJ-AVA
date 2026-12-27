"use client";
// What the step sequencer and the piano roll share: undo, a loop in step with the song, and the keys that lay the pattern on the playlist.
import { useCallback, useEffect, useReducer, useRef, useState, type RefObject } from "react";
import { toBuffer } from "@/lib/studioClient";
import type { Grid } from "@/lib/studioFx";
import type { Stereo } from "@/lib/studioSong";

// What is written in a panel, and what it was before. `taken`: a laid pattern taken up again (a new object each time); it replaces what was there, and that can be undone too.
export function usePast<T>(first: () => T, taken: { of: T } | null) {
  const [s, set] = useState(() => ({ now: taken?.of ?? first(), past: [] as T[], taken }));
  if (taken !== s.taken) set({ now: taken?.of ?? s.now, past: taken ? [...s.past, s.now] : s.past, taken });
  return {
    now: s.now, past: s.past,
    change: (f: (v: T) => T) => set((x) => ({ ...x, now: f(x.now), past: [...x.past, x.now].slice(-60) })),
    live: (f: (v: T) => T) => set((x) => ({ ...x, now: f(x.now) })), // while the finger moves: the same step
    undo: () => set((x) => (x.past.length ? { ...x, now: x.past.at(-1)!, past: x.past.slice(0, -1) } : x)),
    settle: (same: (a: T, b: T) => boolean) => set((x) => (x.past.length && same(x.past.at(-1)!, x.now) ? { ...x, past: x.past.slice(0, -1) } : x)), // a step that changed nothing is not one
  };
}

export interface Clock { t0: number; on: number } // a moment where a bar starts, and how many patterns are turning
export interface LoopOf { ctx: AudioContext; out: AudioNode; grid: () => Grid; position: (now?: number) => number; playing: boolean; from: number | null; clockRef: RefObject<Clock> } // from: where the pattern starts in the song, in seconds

// A pattern that turns, in step with the song, or with the other pattern when the song is stopped. A change is heard at once, without losing the place.
// `show` gets the place in the pattern, 0 to 1; so does whoever calls what comes back.
export function useLoop({ ctx, out, grid, position, playing, from, clockRef }: LoopOf, on: boolean, make: (beat: number) => Stereo, show: (at: number) => void): () => number {
  const start = useRef(0), long = useRef(1), shown = useRef(show), [turn, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { shown.current = show; });
  useEffect(() => { if (!on) return; const c = clockRef.current; c.on++; return () => { c.on--; start.current = 0; }; }, [on, clockRef]);
  useEffect(() => {
    if (!on) return;
    void ctx.resume();
    const g = grid(), buf = toBuffer(ctx, make(g.beat)), len = buf.duration, mod = (x: number) => ((x % len) + len) % len, soon = 0.03, now = ctx.currentTime, when = now + soon, node = ctx.createBufferSource(), gain = ctx.createGain();
    const zero = g.phase + (from === null ? 0 : Math.round((from - g.phase) / g.beat) * g.beat);
    if (!start.current) start.current = playing ? when - mod(position(now) + soon - zero) : clockRef.current.on > 1 ? when - ((when - clockRef.current.t0) % (4 * g.beat)) : when;
    clockRef.current.t0 = start.current; long.current = len;
    node.buffer = buf; node.loop = true; node.connect(gain); gain.connect(out);
    gain.gain.setValueAtTime(0, when); gain.gain.linearRampToValueAtTime(0.9, when + 0.005);
    node.start(when, mod(when - start.current));
    let was = position();
    const id = setInterval(() => {
      const t = ctx.currentTime, at = mod(t - start.current), p = position(t), off = mod(p - zero - at + len / 2) - len / 2;
      shown.current(at / len);
      if (playing && p !== was && Math.abs(off) > 0.02) { start.current = 0; again(); } // the song was started or moved: back in step with it
      was = p;
    }, 40);
    return () => { clearInterval(id); const t = ctx.currentTime + soon; gain.gain.setTargetAtTime(0, t, 0.004); node.stop(t + 0.03); node.onended = () => gain.disconnect(); };
  }, [on, make, ctx, out, grid, position, playing, from, clockRef, turn]);
  return useCallback(() => { const l = long.current; return (((ctx.currentTime - start.current) % l) + l) % l / l; }, [ctx]);
}

export interface PanelOf<T> extends LoopOf {
  taken: { of: T } | null; on: boolean; setOn: (v: boolean) => void; busy: boolean; linked: boolean; onFree: () => void;
  onLay: (name: string, make: (beat: number, bars: number) => Stereo, of: T, at: number | null) => void;
  onSync: (name: string, make: (beat: number, bars: number) => Stereo, of: T) => void; // the laid track follows what is written
}

export function PatternKeys({ on, setOn, linked, busy, onLay, onFree }: Pick<PanelOf<unknown>, "on" | "setOn" | "linked" | "busy" | "onFree"> & { onLay: () => void }) {
  return (
    <>
      <button type="button" className="hw-btn lg-key lg-listen" aria-pressed={on} onClick={() => setOn(!on)}>{on ? "Arrêter la boucle" : "Écouter la boucle"}</button>
      <button type="button" className={linked ? "hw-btn lg-key" : "hw-go lg-key"} disabled={busy} onClick={onLay}>{linked ? "Poser une autre piste" : "Poser dans la playlist"}</button>
      {linked && <span className="lg-linked">La piste suit ce que tu écris <button type="button" className="hw-btn px-2" title="Écrire autre chose sans changer la piste posée" onClick={onFree}>Délier</button></span>}
    </>
  );
}
