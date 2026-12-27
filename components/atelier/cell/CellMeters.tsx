"use client";

import { useEffect, useRef } from "react";
import { VuPair } from "../../hw/VuMeter";
import { HwTube } from "../../hw/HwTube";
import { Fader } from "../../Fader";

export function CellMeters({ getLevels, monitor, onMonitor, color, busy }: { getLevels: () => [number, number]; monitor: number; onMonitor: (v: number) => void; color: string; busy: boolean }) {
  const peakLRef = useRef<HTMLDivElement>(null);
  const peakRRef = useRef<HTMLDivElement>(null);
  const calcRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(busy);
  useEffect(() => { busyRef.current = busy; }, [busy]);

  useEffect(() => {
    let raf = 0;
    let holdL = 0;
    let holdR = 0;
    let lastL = false;
    let lastR = false;
    let lastCalc = false;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      let l = 0;
      let r = 0;
      try {
        const lv = getLevels();
        l = lv[0];
        r = lv[1];
      } catch {
        l = 0;
        r = 0;
      }

      if (l > holdL) holdL = l;
      if (r > holdR) holdR = r;
      holdL = Math.max(0, holdL - dt / 400);
      holdR = Math.max(0, holdR - dt / 400);

      const pL = holdL > 0.89;
      const pR = holdR > 0.89;
      const c = busyRef.current;

      if (pL !== lastL) {
        lastL = pL;
        if (peakLRef.current) {
          peakLRef.current.style.background = pL ? "oklch(0.65 0.24 28)" : "oklch(0.25 0.02 28)";
          peakLRef.current.style.boxShadow = pL ? "0 0 6px oklch(0.65 0.24 28)" : "none";
        }
      }
      if (pR !== lastR) {
        lastR = pR;
        if (peakRRef.current) {
          peakRRef.current.style.background = pR ? "oklch(0.65 0.24 28)" : "oklch(0.25 0.02 28)";
          peakRRef.current.style.boxShadow = pR ? "0 0 6px oklch(0.65 0.24 28)" : "none";
        }
      }
      if (c !== lastCalc) {
        lastCalc = c;
        if (calcRef.current) {
          calcRef.current.style.background = c ? "oklch(0.82 0.16 80)" : "oklch(0.25 0.02 80)";
          calcRef.current.style.boxShadow = c ? "0 0 6px oklch(0.82 0.16 80)" : "none";
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getLevels]);

  return (
    <div
      className="flex items-end gap-3 flex-wrap rounded-md p-2"
    >
      <div className="flex flex-col gap-1">
        <span className="hw-cap">
          Niveaux
        </span>
        <VuPair getLevels={getLevels} width={300} />
      </div>

      <div className="flex flex-col gap-1">
        <span className="hw-cap">
          Lampes
        </span>
        <div className="flex gap-2">
          <HwTube getLevel={() => getLevels()[0]} label="Lampe G" width={40} hue={55} />
          <HwTube getLevel={() => getLevels()[1]} label="Lampe D" width={40} hue={55} />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="hw-cap">
          Peak
        </span>
        <div className="flex flex-col gap-2 items-center">
          <div className="flex gap-2">
            <div ref={peakLRef} className="w-3 h-3 rounded-full" style={{ background: "var(--sk-group)" }} />
            <div ref={peakRRef} className="w-3 h-3 rounded-full" style={{ background: "var(--sk-group)" }} />
          </div>
          <div className="flex items-center gap-1">
            <div ref={calcRef} className="w-3 h-3 rounded-full" style={{ background: "var(--sk-group)" }} />
            <span className="text-[11px]">Calcul</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1 items-center">
        <span className="hw-cap">
          Écoute
        </span>
        <Fader value={monitor} min={0} max={1.5} step={0.01} onChange={onMonitor} vertical label="Volume d'écoute" led={color} neutral={1} className="h-[110px]" />
        <span className="text-[11px]">
          {Math.round(monitor * 100)}%
        </span>
      </div>
    </div>
  );
}
