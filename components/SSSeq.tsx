import { useEffect, useRef, useState } from "react";
import { HwKnob as Knob } from "./hw/HwKnob";

export type SSSeqProps = {
  keyBase: number;
  deckBpm: number;
  now: () => number;
  playStep: (note: number, lengthSec: number, when: number) => void;
  stepsCount: 16;
};

// the note a vertical drag gives, from the step's own note; null under 4 px: still a click
export const dragNote = (startNote: number, deltaY: number): number | null =>
  Math.abs(deltaY) < 4 ? null : Math.max(0, Math.min(15, startNote + Math.round((deltaY / 120) * 15)));

export const SSSeq = ({
  keyBase,
  deckBpm,
  now,
  playStep,
  stepsCount,
}: SSSeqProps) => {
  const [steps, setSteps] = useState(() =>
    Array.from({ length: stepsCount }, () => ({
      on: false,
      note: 0,
    }))
  );
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [ownBpm, setOwnBpm] = useState(120);
  const [swing, setSwing] = useState(0);
  const [gate, setGate] = useState(0.6);

  const stepsRef = useRef(steps);
  const nextTimeRef = useRef(0);
  const stepIndexRef = useRef(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const pointerTargetRef = useRef<number | null>(null);
  const pointerYStartRef = useRef(0);
  const pointerNoteRef = useRef(0);
  const draggedRef = useRef(false);

  const bpm = deckBpm > 0 ? deckBpm : ownBpm;
  const stepSec = 60 / bpm / 4;

  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  useEffect(() => {
    if (!playing) return;

    nextTimeRef.current = now() + 0.05;
    stepIndexRef.current = 0;

    const interval = setInterval(() => {
      const currentTime = now();
      const lookahead = currentTime + 0.12;

      while (nextTimeRef.current < lookahead) {
        const stepIndex = stepIndexRef.current;
        const step = stepsRef.current[stepIndex];

        if (step.on) {
          const when = nextTimeRef.current;
          const adjustedWhen =
            stepIndex % 2 === 1 ? when + swing * stepSec : when;
          playStep(
            keyBase + step.note,
            stepSec * gate,
            adjustedWhen
          );
          setCurrent(stepIndex);
        }

        stepIndexRef.current = (stepIndex + 1) % stepsCount;
        nextTimeRef.current += stepSec;
      }
    }, 25);

    intervalRef.current = interval;
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playing, swing, gate, bpm, stepSec, keyBase, now, playStep, stepsCount]);

  const handlePlayToggle = () => {
    if (playing) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setPlaying(false);
      setCurrent(-1);
    } else {
      setPlaying(true);
    }
  };

  const handleStepClick = (index: number) => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    setSteps((prev) => prev.map((step, i) => (i === index ? { ...step, on: !step.on } : step)));
  };

  const handlePointerDown = (index: number, e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerTargetRef.current = index;
    pointerYStartRef.current = e.clientY;
    pointerNoteRef.current = stepsRef.current[index].note;
    draggedRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointerTargetRef.current === null) return;

    const index = pointerTargetRef.current;
    const deltaY = pointerYStartRef.current - e.clientY;
    const moved = dragNote(pointerNoteRef.current, deltaY);
    if (moved === null && !draggedRef.current) return;
    draggedRef.current = true;
    const newNote = moved ?? pointerNoteRef.current;

    setSteps((prev) => {
      const newSteps = [...prev];
      newSteps[index] = { on: true, note: newNote };
      return newSteps;
    });
  };

  const handlePointerUp = () => {
    pointerTargetRef.current = null;
  };

  const handleClear = () => {
    setSteps((prev) => prev.map(() => ({ on: false, note: 0 })));
  };

  const handleRandomize = () => {
    if (playing) return;
    setSteps((prev) =>
      prev.map(() => ({
        on: Math.random() < 0.4,
        note: Math.floor(Math.random() * 12),
      }))
    );
  };

  const handleBpmChange = (delta: number) => {
    if (deckBpm > 0) return;
    setOwnBpm((prev) => Math.max(60, Math.min(200, prev + delta)));
  };

  return (
    <div className="hw-group p-4">
      <div className="flex items-center gap-4 mb-4">
        <button
          onClick={handlePlayToggle}
          className="hw-go px-6"
        >
          {playing ? "Arrêter" : "Lire"}
        </button>
        <div className="hw-screen px-3 py-1 text-[15px] font-bold tabular-nums text-led">
          {bpm} BPM {deckBpm > 0 ? "(Platine)" : "(Interne)"}
        </div>
        <button
          onClick={() => handleBpmChange(-1)}
          disabled={deckBpm > 0}
          className="hw-btn w-9"
        >
          −
        </button>
        <button
          onClick={() => handleBpmChange(1)}
          disabled={deckBpm > 0}
          className="hw-btn w-9"
        >
          +
        </button>
      </div>

      <div className="grid grid-cols-16 gap-1 mb-4">
        {steps.map((step, index) => (
          <div
            key={index}
            className={`h-60 flex flex-col items-center ${
              current === index ? "bg-lane-beat" : ""
            }`}
            onClick={() => handleStepClick(index)}
            onPointerDown={(e) => handlePointerDown(index, e)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <div className="flex w-8 flex-1 items-end rounded-t bg-well">
            <div
              className={`w-full rounded-t ${
                step.on ? "bg-led" : "bg-lane"
              } ${current === index ? "outline-2 outline-ink" : ""}`}
              style={{ height: `${((step.note + 1) / 16) * 100}%` }}
            />
          </div>
            <div className="mt-1 text-[11px] tabular-nums">
              {index + 1}
              {index % 4 === 0 && (
                <span className="inline-block w-1 h-1 bg-led rounded-full ml-1" />
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mb-4">
        <Knob
          value={swing}
          min={0}
          max={0.3}
          onChange={setSwing}
          label="Swing"
          format={(v) => `${Math.round(v * 100)}%`}
          size={44}
        />
        <Knob
          value={gate}
          min={0.2}
          max={1}
          onChange={setGate}
          label="Gate"
          format={(v) => `${Math.round(v * 100)}%`}
          size={44}
        />
      </div>

      <div className="flex gap-2">
        <button
          onClick={handleClear}
          className="hw-btn px-4"
        >
          Effacer
        </button>
        <button
          onClick={handleRandomize}
          disabled={playing}
          className="hw-btn px-4"
        >
          Au hasard
        </button>
      </div>
    </div>
  );
};
