"use client";
import { Glyph } from "./Icons";
import { useEffect, useRef, useState } from "react";
import { useFrameLoop } from "./frameLoop";

// Top-of-rack LCD: live wall-clock time on the left, a performance stopwatch
// (minutes:seconds.milliseconds) on the right with start/stop + RAZ (reset).
export function LcdClock() {
  // Start null so SSR and the first client render produce identical markup
  // (a live Date() would differ between server and client → hydration mismatch,
  // which makes React throw away & rebuild the tree, breaking event handlers).
  const [now, setNow] = useState<Date | null>(null);
  const [elapsed, setElapsed] = useState(0); // ms
  const [running, setRunning] = useState(false);
  const startRef = useRef(0); // perf time the run started
  const accRef = useRef(0); // accumulated ms from previous runs

  // wall clock — refresh ~4x/s is plenty for HH:MM:SS
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec le stockage local ou une prop au montage/changement ; pas de cascade de rendus
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 250);
    return () => clearInterval(id);
  }, []);

  // stopwatch, at the shared 30 fps loop while running
  const clockRef = useRef<HTMLDivElement>(null);
  const runningRef = useRef(running);
  useEffect(() => { runningRef.current = running; }, [running]);
  useFrameLoop(clockRef, () => {
    if (runningRef.current) setElapsed(accRef.current + (performance.now() - startRef.current));
  });

  const toggle = () => {
    if (running) {
      accRef.current += performance.now() - startRef.current;
      setRunning(false);
    } else {
      startRef.current = performance.now();
      setRunning(true);
    }
  };
  const raz = () => {
    accRef.current = 0;
    startRef.current = performance.now();
    setElapsed(0);
  };

  const hh = now ? now.getHours().toString().padStart(2, "0") : "--";
  const mm = now ? now.getMinutes().toString().padStart(2, "0") : "--";
  const ss = now ? now.getSeconds().toString().padStart(2, "0") : "--";

  const totalMs = Math.floor(elapsed);
  const cm = Math.floor(totalMs / 60000).toString().padStart(2, "0");
  const cs = Math.floor((totalMs % 60000) / 1000).toString().padStart(2, "0");
  const cms = (totalMs % 1000).toString().padStart(3, "0");

  return (
    <div ref={clockRef} className="hw-screen flex items-center gap-3 px-2.5 py-1">
      {/* wall clock */}
      <div className="flex flex-col items-center leading-none">
        <span className="hw-cap !text-[10px]">
          Heure
        </span>
        <span className="font-mono text-lg font-bold tabular-nums text-led">
          {hh}:{mm}
          <span>:{ss}</span>
        </span>
      </div>

      <div className="h-7 w-px bg-line" />

      {/* stopwatch */}
      <div className="flex flex-col items-center leading-none">
        <span className="hw-cap !text-[10px]">
          Chrono
        </span>
        <span className="font-mono text-lg font-bold tabular-nums text-led">
          {cm}:{cs}
          <span>.{cms}</span>
        </span>
      </div>

      {/* transport */}
      <div className="ml-1 flex items-center gap-1.5">
        <button
          onClick={toggle}
          className={`hw-btn px-2 ${running ? "hw-btn-on" : ""}`}
          title={running ? "Pause" : "Démarrer le chrono"}
        >
          {running ? <Glyph k="pause" /> : <Glyph k="play" />}
        </button>
        <button
          onClick={raz}
          className="hw-btn px-2"
          title="Remettre le chrono à zéro"
        >
          RAZ
        </button>
      </div>
    </div>
  );
}
