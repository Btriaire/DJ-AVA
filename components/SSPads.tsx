import { useRef, useState } from "react";
import { useHeldKeys } from "./heldKeys";
import { keyLabel } from "./jam/jamKeys";

export type SSPadsProps = {
  onPlay: (index: number) => void;
  onRelease?: (index: number) => void;
  sliceLabel: (index: number) => string;
};

const KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma"];

export function SSPads({ onPlay, onRelease, sliceLabel }: SSPadsProps) {
  const [pressed, setPressed] = useState(new Set<number>());
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerDown = (index: number) => {
    setPressed((s) => new Set(s).add(index));
    onPlay(index);
  };

  const handlePointerUp = (index: number) => {
    setPressed((s) => {
      const newSet = new Set(s);
      newSet.delete(index);
      return newSet;
    });
    onRelease?.(index);
  };

  useHeldKeys(true, (e) => {
    const i = KEYS.indexOf(e.code);
    if (i === -1) return;
    if (e.repeat) return true;
    handlePointerDown(i);
    return () => handlePointerUp(i);
  });

  return (
    <div ref={ref} className="grid grid-cols-4 gap-2">
      {KEYS.map((code, i) => (
        <button
          key={code}
          type="button"
          className={`hw-pad h-20 touch-none ${pressed.has(i) ? "hw-pad-hit" : ""}`}
          onPointerDown={() => handlePointerDown(i)}
          onPointerUp={() => handlePointerUp(i)}
          onPointerLeave={() => handlePointerUp(i)}
        >
          <span className="absolute left-2 top-1.5 text-[11px]">{keyLabel(code)}</span>
          <span className="block text-[18px] font-bold">{i + 1}</span>
          <span className="block text-[11px]">{sliceLabel(i)}</span>
        </button>
      ))}
    </div>
  );
}
