import { useEffect, useRef } from "react";

// The computer keyboard as an instrument. `press` plays a key and gives back what lets it go, `true` for a key that only acts, nothing when the key is not its own.
// The module opened last is asked first: one key never plays two instruments. A held key is always let go, even when the window, a text field or Cmd takes the release.
export const PIANO_CODES = ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK", "KeyO", "KeyL", "KeyP", "Semicolon"]; // two rows of letters, laid out as a piano from a C
export type Press = (e: KeyboardEvent) => (() => void) | boolean | void;
const players: Press[] = [];
const held = new Map<string, { by: Press; off: () => void }>();

const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? "")); };
function letGo(by?: Press) { for (const [code, h] of [...held]) if (!by || h.by === by) { held.delete(code); h.off(); } }
const blur = () => letGo();
function keyDown(e: KeyboardEvent) {
  if (e.key === "Meta") { letGo(); return; } // macOS sends no release for the other keys while Cmd is down
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
  if (held.has(e.code)) { e.preventDefault(); return; }
  for (let i = players.length - 1; i >= 0; i--) {
    const by = players[i], r = by(e);
    if (!r) continue;
    e.preventDefault();
    if (typeof r === "function") held.set(e.code, { by, off: r });
    return;
  }
}
function keyUp(e: KeyboardEvent) { const h = held.get(e.code); held.delete(e.code); h?.off(); }

function join(press: Press): () => void {
  if (!players.length && typeof window !== "undefined") { window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp); window.addEventListener("blur", blur); }
  players.push(press);
  return () => {
    letGo(press);
    players.splice(players.indexOf(press), 1);
    if (!players.length && typeof window !== "undefined") { window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp); window.removeEventListener("blur", blur); }
  };
}

export function useHeldKeys(enabled: boolean, press: Press) {
  const latest = useRef(press);
  useEffect(() => { latest.current = press; });
  useEffect(() => (enabled ? join((e) => latest.current(e)) : undefined), [enabled]);
}

export function selfTest(): void {
  const log: string[] = [], ok = (want: string, m: string) => { if (log.splice(0).join() !== want) throw new Error(`heldKeys: ${m}`); };
  const ev = (code: string, o: object = {}) => ({ code, key: code, target: null, preventDefault() {}, ...o }) as unknown as KeyboardEvent;
  const player = (n: string, codes: string[]): Press => (e) => { if (!codes.includes(e.code)) return; log.push(`${n}+${e.code}`); return () => log.push(`${n}-${e.code}`); };
  const offA = join(player("a", ["KeyA", "KeyS"])), offB = join(player("b", ["KeyA"]));
  keyDown(ev("KeyA")); keyDown(ev("KeyA", { repeat: true })); keyUp(ev("KeyA", { target: { tagName: "INPUT" } })); ok("b+KeyA,b-KeyA", "the last one opened plays, once, and is let go from a text field");
  keyDown(ev("KeyS")); keyDown(ev("Meta")); ok("a+KeyS,a-KeyS", "Cmd lets the held keys go");
  keyDown(ev("KeyS", { metaKey: true })); keyDown(ev("KeyS", { target: { tagName: "INPUT" } })); ok("", "no note on a shortcut or in a text field");
  keyDown(ev("KeyA")); offB(); ok("b+KeyA,b-KeyA", "a closed module lets its keys go");
  keyDown(ev("KeyA")); blur(); ok("a+KeyA,a-KeyA", "the window left");
  offA();
}
