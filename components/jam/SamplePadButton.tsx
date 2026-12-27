"use client";
import { useHeldKeys } from "../heldKeys";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { PadSpectrum } from "./PadSpectrum";
import { hzLabel, type PadSpectrumData } from "@/lib/padSpectrum";

export const PAD_ROW_COLORS = ["#5ef2ff", "#a78bfa", "#fbbf24", "#fdba74", "#34d399", "#38bdf8"];
export const PAD_KEYS: { code: string; label: string }[][] = [
  [["Digit1","1"],["Digit2","2"],["Digit3","3"],["Digit4","4"],["Digit5","5"]],
  [["KeyQ","A"],["KeyW","Z"],["KeyE","E"],["KeyR","R"],["KeyT","T"]],
  [["KeyA","Q"],["KeyS","S"],["KeyD","D"],["KeyF","F"],["KeyG","G"]],
  [["KeyZ","W"],["KeyX","X"],["KeyC","C"],["KeyV","V"],["KeyB","B"]],
].map(r => r.map(([code, label]) => ({ code, label })));

export function SamplePadButton({ label, info, kind, color, on, keyLabel, spectrum, wave, onPress }: { label: string; info: string; kind: "loop" | "shot"; color: string; on: boolean; keyLabel?: string; spectrum?: PadSpectrumData | null; wave?: ReactNode; onPress: (down: boolean) => void }) {
  const [hit, setHit] = useState(false);

  useEffect(() => {
    if (hit) {
      const timer = setTimeout(() => setHit(false), 120);
      return () => clearTimeout(timer);
    }
  }, [hit]);

  return (
    <button
      type="button"
      aria-pressed={on}
      title={(kind === "loop" ? "Boucle : frappe pour lancer ou arrêter, calée sur la grille" : "Coup : joue une fois") + (spectrum && spectrum.peakHz > 0 ? ` · dominante ${hzLabel(spectrum.peakHz)}` : "")}
      className={`hw-pad ${on ? "hw-pad-loaded" : ""} ${hit ? "hw-pad-hit" : ""} relative flex aspect-square w-full min-w-[48px] flex-col items-center justify-center gap-1 p-2 text-center select-none touch-none`}
      style={{ ["--rgb" as string]: color }}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (err) {
          console.error("Failed to set pointer capture:", err);
        }
        setHit(true);
        onPress(true);
      }}
      onPointerUp={() => onPress(false)}
      onPointerCancel={() => onPress(false)}
    >
      {wave ?? (spectrum && <PadSpectrum bands={spectrum.bands} color={color} active={on} />)}
      <span className="text-[13px] font-bold leading-tight">{label}</span>
      <span className="text-[11px] leading-tight">{info}</span>
      <span className={`absolute ${spectrum ? "bottom-[22px]" : "bottom-2"} text-[10px] font-bold`}>
        {kind === "loop" ? "Boucle" : "Coup"}
      </span>
      {keyLabel && (
        <span className="absolute left-3 top-2 font-mono text-[12px] font-bold">
          {keyLabel}
        </span>
      )}
    </button>
  );
}

export function usePadKeys(enabled: boolean, rows: number, onKey: (row: number, col: number, down: boolean) => void) {
  const latest = useRef(onKey);
  useEffect(() => { latest.current = onKey; });
  useHeldKeys(enabled, (e) => {
    const row = PAD_KEYS.slice(0, rows).findIndex((r) => r.some((k) => k.code === e.code));
    if (row === -1) return;
    if (e.repeat) return true;
    const col = PAD_KEYS[row].findIndex((k) => k.code === e.code);
    onKey(row, col, true);
    return () => latest.current(row, col, false);
  });
}
