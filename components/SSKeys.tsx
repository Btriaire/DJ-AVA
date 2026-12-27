import { useEffect, useRef } from "react";
import { useHeldKeys } from "./heldKeys";
import { keyLabel } from "./jam/jamKeys";

export type SSKeysProps = {
  baseNote: number;
  activeMask: number;
  onDown: (note: number) => void;
  onUp: (note: number) => void;
  onOctave: (delta: number) => void;
};

const KEY_IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false, false, true, false, true];
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEYBOARD_CODES = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma"];

export function SSKeys({ baseNote, activeMask, onDown, onUp, onOctave }: SSKeysProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const getNoteName = (index: number): string => {
    const note = baseNote + index;
    const octave = Math.floor(note / 12) - 1;
    return `${NOTE_NAMES[note % 12]}${octave}`;
  };

  // a key is let go on the note it started, even when the octave moved meanwhile
  const up = useRef(onUp);
  useEffect(() => { up.current = onUp; });
  useHeldKeys(true, (e) => {
    const index = KEYBOARD_CODES.indexOf(e.code), octave = e.code === "BracketLeft" ? -1 : e.code === "BracketRight" ? 1 : 0;
    if (index === -1 && !octave) return;
    if (e.repeat) return true;
    if (octave) { onOctave(octave); return true; }
    const note = baseNote + index;
    onDown(note);
    return () => up.current(note);
  });

  const renderKey = (index: number) => {
    const isBlack = KEY_IS_BLACK[index];
    const isActive = (activeMask & (1 << index)) !== 0;
    const note = baseNote + index;
    const whiteBefore = KEY_IS_BLACK.slice(0, index).filter(b => !b).length;
    const whiteWidth = 100 / 9.3; // 9 touches blanches + marge pour la 16e touche noire
    const left = isBlack ? `${whiteBefore * whiteWidth - whiteWidth * 0.3}%` : `${whiteBefore * whiteWidth}%`;
    const width = isBlack ? `${whiteWidth * 0.6}%` : `${whiteWidth}%`;
    const height = isBlack ? "62%" : "100%";
    const zIndex = isBlack ? 1 : 0;
    const bgGradient = isBlack ? "linear-gradient(to bottom, #34343a, #050507)" : "linear-gradient(to bottom, #fbfaf5, #d9d5c9)";
    const boxShadow = isBlack ? "0 2px 4px rgba(0, 0, 0, 0.5)" : "0 3px 6px rgba(0, 0, 0, 0.3)";

    return (
      <div
        key={index}
        style={{
          position: "absolute",
          left,
          width,
          height,
          zIndex,
          background: bgGradient,
          borderRadius: isBlack ? "0 0 4px 4px" : "0 0 6px 6px",
          boxShadow,
          cursor: "pointer",
          ...(isActive ? { boxShadow: "inset 0 0 0 3px var(--sk-led)" } : {}) }}
        onPointerDown={() => onDown(note)}
        onPointerUp={() => onUp(note)}
        onPointerLeave={() => onUp(note)}
      >
        {!isBlack && (
          <div style={{ position: "absolute", bottom: "4px", width: "100%", textAlign: "center", fontSize: "12px", fontWeight: 700, color: "#1a1a1a" }}>
            {getNoteName(index)}
          </div>
        )}
        {isBlack && (
          <div style={{ position: "absolute", bottom: "4px", width: "100%", textAlign: "center", fontSize: "10px", color: "var(--sk-ink)" }}>
            {getNoteName(index)}
          </div>
        )}
        <div style={{ position: "absolute", top: "4px", width: "100%", textAlign: "center", fontSize: "11px", fontWeight: 700, color: isBlack ? "#fff" : "#1a1a1a" }}>
          {keyLabel(KEYBOARD_CODES[index])}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 450, // keys keep their real size on a wide module
        height: "220px",
        background: "var(--sk-well)",
        borderRadius: "var(--sk-r)",
        padding: "10px",
        border: "1px solid var(--sk-rim)",
        boxShadow: "inset 0 2px 4px rgba(0, 0, 0, 0.3)" }}
    >
      <div className="flex items-center justify-between pb-2 text-[11px]">
        <span className="hw-cap">Clavier</span>
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <span>Oct {Math.floor(baseNote / 12) - 1}</span>
          <button className="hw-btn w-8"
            onClick={() => onOctave(-1)}
          >
            −
          </button>
          <button className="hw-btn w-8"
            onClick={() => onOctave(1)}
          >
            +
          </button>
        </div>
      </div>
      <div style={{ position: "relative", height: "176px" }}>
        {Array.from({ length: 16 }).map((_, index) => renderKey(index))}
      </div>
    </div>
  );
}
