"use client";
import { Beats, Clear, Fill, Main, Matrix, Pad, Pats, Pick, Run, Steps, VFader, VOICES, useMachine, useScreen } from "../drumFrontKit";
import "./FDmx.css";

export function FDmx() {
  const { kit, bpm, pattern, voice, playing } = useScreen();
  const machine = useMachine();
  const selected = machine.m.selectedCh ?? voice ?? 0;
  const labels = ["BASS", "SNARE", "CLAP", "RIM", "HI-HAT", "OPEN", "TOM", "CYMBAL"];
  const faderValues = [5, 6, 4, 7, 5, 4, 6, 3];
  const patIndex = typeof pattern === "number" ? pattern : undefined;

  return (
    <div className="df df-dmx">
      <div className="df-display">
        <div className="df-display-screen">
          <span className="df-mode">{playing ? "RUN" : "STOP"}</span>
          <span className="df-bpm">{bpm}</span>
          <span className="df-unit">BPM</span>
          <span className="df-pattern">P{String(pattern ?? "")}</span>
          <span className="df-kit">{String(kit ?? "")}</span>
          <Matrix c="df-matrix" />
          <Beats ids={["1", "2", "3", "4"]} c="df-beats" />
        </div>
      </div>

      <aside className="df-left">
        <div className="df-section-title">COMMAND</div>
        <div className="df-command-grid">
          <Run c="df-blue-key" />
          <Fill c="df-blue-key">FILL</Fill>
          <Clear c="df-blue-key df-clear">CLEAR</Clear>
          <Pats c="df-pats-mini" n={patIndex} />
        </div>
        <div className="df-pick-grid">
          {VOICES.map((i) => (
            <Pick key={i} v={i} c={selected === i ? "df-selected" : undefined}>
              {i + 1}
            </Pick>
          ))}
        </div>
      </aside>

      <main className="df-center">
        <div className="df-pads">
          {VOICES.map((i) => (
            <Pad key={i} v={i} c={`df-p${i}`}>
              {labels[i]}
            </Pad>
          ))}
        </div>
      </main>

      <aside className="df-right">
        <div className="df-fader-bank">
          {VOICES.map((i) => (
            <VFader key={i} v={faderValues[i]} k="level" t={`${i + 1}`} c="df-vf" />
          ))}
        </div>
        <div className="df-main-bank">
          <Main k="volume" t="VOLUME" c="df-main df-main-vol" fader />
          <Main k="tempo" t="TEMPO" c="df-main df-main-tempo" />
        </div>
      </aside>

      <div className="df-strip">
        <Steps c="df-steps-main" />
      </div>
    </div>
  );
}
