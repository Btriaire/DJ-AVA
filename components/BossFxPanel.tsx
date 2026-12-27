"use client";
import { FxIcon } from "./hw/FxIcon";
import { useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import { FX_LIST, FxName } from "@/lib/audio/FXRack";
import { HwKnob as Knob } from "./hw/HwKnob";
import { useFrameLoop } from "./frameLoop";

interface Props {
  engine: DJEngine;
  tick: number;
}

const BOSS_FX_COLOR = "var(--sk-led)";
const KNOB_FX: FxName[] = ["echo", "reverb", "phaser", "crush"];
const KNOB_LABELS: Partial<Record<FxName, string>> = {
  echo: "Écho",
  reverb: "Réverb",
  phaser: "Phaser",
  crush: "Crush"
};

function fmtTC(sec: number) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${ss
    .toString()
    .padStart(2, "0")}`;
}

function fmtClock(d: Date) {
  const p = (n: number) => n.toString().padStart(2, "0");
  return {
    date: `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
  };
}

export function BossFxPanel({ engine, tick }: Props) {
  void tick;
  const [, force] = useState(0);
  const rerender = () => force((n) => n + 1);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [selectedFx, setSelectedFx] = useState<FxName | null>(null);
  const clockRef = useRef(new Date());
  // eslint-disable-next-line react-hooks/refs -- valeur d'animation ou d'horloge lue au rendu ; en faire un état re-rendrait à chaque frame
  clockRef.current = new Date();

  const meters = engine.getMeters(8);
  const playing = engine.anyPlaying;
  const SCALE = [0, -15, -30, -45, -60];

  const toggleFx = (id: FxName) => {
    const on = engine.getMasterFx(id) > 0.001;
    const v = on ? 0 : 0.6;
    engine.setMasterFx(id, v);
    if (!on) setSelectedFx(id);
    rerender();
  };

  const toggleRec = () => {
    if (engine.isRecording) {
      const blob = engine.stopRecording();
      // eslint-disable-next-line react-hooks/immutability -- objet audio externe mutable, hors état React
      engine.dlRecorder.onProgress = undefined;
      setRecording(false);
      setRecSec(0);
      if (blob) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `djsynth-mix-${Date.now()}.wav`;
        a.click();
        URL.revokeObjectURL(a.href);
      }
      return;
    }
    engine.dlRecorder.onProgress = (s) => {
      setRecSec(s);
      if (!engine.isRecording) setRecording(false);
    };
    engine.startRecording();
    setRecording(true);
    setRecSec(0);
  };

  const cutAllFx = () => {
    FX_LIST.forEach(fx => engine.setMasterFx(fx.id, 0));
    setSelectedFx(null);
    rerender();
  };

  const rootRef = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  useFrameLoop(rootRef, (now) => {
    if (now - last.current >= (engine.anyPlaying ? 33 : 250)) {
      last.current = now;
      rerender();
    }
  });

  // eslint-disable-next-line react-hooks/refs -- valeur d'animation ou d'horloge lue au rendu ; en faire un état re-rendrait à chaque frame
  const { date, time } = fmtClock(clockRef.current);

  return (
    <div ref={rootRef} className="zoom-zone flex w-full flex-col items-stretch gap-2 p-2.5">
      <div className="flex flex-col items-start gap-1.5 pt-3">
        <div className="hw-cap">Boss Master FX</div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            className={`hw-btn px-2.5 ${playing ? "hw-btn-on" : ""}`}
            onClick={() => {
              engine.togglePlayAll();
              rerender();
            }}
            title="Lecture / pause des deux decks"
          >
            Lecture
          </button>
          <button
            className={`hw-btn px-2.5 ${recording ? "hw-btn-on" : ""}`}
            // eslint-disable-next-line react-hooks/immutability -- objet audio externe mutable, hors état React
            onClick={toggleRec}
            title="Enregistrer le mix (WAV)"
          >
            Enreg.
          </button>
          <button
            className="hw-btn px-2.5"
            onClick={cutAllFx}
            title="Couper tous les effets"
          >
            Tout couper
          </button>
        </div>
      </div>

      <div className="text-xs text-neutral-400 px-2">
        Touche un effet pour l&apos;activer (niveau 60 %) ou le couper. Sélectionne-le pour régler son niveau.
      </div>

      <div className="hw-screen relative flex flex-col">
        <div className="flex items-center justify-between border-b border-white/10 px-2 py-1 text-neutral-300">
          <div className="font-mono text-[10px] leading-tight text-neutral-400">
            <div>{date}</div>
            <div>{time}</div>
          </div>
          <div className="flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
            <i aria-hidden="true" className="hw-lamp" data-on={recording || undefined} style={{ ["--led" as string]: "var(--sk-bad)" }} />
            <span className={recording ? "text-bad" : "text-neutral-200"}>
              {fmtTC(recSec)}
            </span>
          </div>
        </div>

        <div className="flex h-20 items-stretch gap-[3px] px-2 py-1.5">
          <div className="flex flex-col justify-between py-[2px] pr-0.5 font-mono text-[10px] text-neutral-600">
            {SCALE.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
          {meters.map((lvl, i) => (
            <div key={i} className="overflow-hidden rounded-[1px] bg-lane relative flex-1">
              <div className="absolute inset-x-0 bottom-0 bg-led" style={{ height: `${Math.min(100, lvl * 135)}%` }} />
              {SCALE.slice(1, -1).map((_, k) => (
                <div
                  key={k}
                  className="absolute left-0 right-0 h-px bg-black/40"
                  style={{ top: `${((k + 1) / (SCALE.length - 1)) * 100}%` }}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-0.5 border-t border-line px-1 py-1.5">
          {FX_LIST.map((fx) => {
            const on = engine.getMasterFx(fx.id) > 0.001;
            return (
              <button
                key={fx.id}
                onClick={() => toggleFx(fx.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSelectedFx(fx.id);
                }}
                aria-pressed={on}
                className={`hw-pad flex h-12 flex-col items-center justify-center gap-0.5 text-[10px] font-bold tracking-tight ${selectedFx === fx.id ? "outline-2 outline-offset-1 outline-ink" : ""}`}
                style={{ ["--rgb" as string]: BOSS_FX_COLOR }}
                title={fx.title}
              >
                <FxIcon id={fx.id} size={16} />
                <span>{fx.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedFx && (
        <div className="border-t border-white/10 pt-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold">{FX_LIST.find(f => f.id === selectedFx)?.label}</div>
              <div className="text-xs text-neutral-400">{FX_LIST.find(f => f.id === selectedFx)?.title}</div>
            </div>
            <button
              className="hw-btn px-2.5"
              onClick={() => {
                engine.setMasterFx(selectedFx, 0);
                rerender();
              }}
            >
              Couper
            </button>
          </div>
          <Knob
            label="Niveau"
            value={engine.getMasterFx(selectedFx)}
            min={0}
            max={1}
            defaultValue={0}
            size={40}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => {
              engine.setMasterFx(selectedFx, v);
              rerender();
            }}
          />
        </div>
      )}

      <div className="border-t border-white/10 pt-2">
        <div className="hw-cap mb-1">Réglages rapides</div>
        <div className="grid grid-cols-2 gap-2">
          {KNOB_FX.map((id) => (
            <Knob
              key={id}
              label={KNOB_LABELS[id] ?? ""}
              value={engine.getMasterFx(id)}
              min={0}
              max={1}
              defaultValue={0}
              size={32}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => {
                engine.setMasterFx(id, v);
                rerender();
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
