"use client";

import {
  VKnob,
  Main,
  Pad,
  Pick,
  Mute,
  Solo,
  Run,
  Fill,
  Clear,
  Steps,
  Matrix,
  Pats,
  Beats,
  useScreen,
  useMachine,
  VOICES,
} from "../drumFrontKit";
import "./F606.css";

const VOICE_NAMES = [
  "Grosse caisse",
  "Caisse claire",
  "Clap",
  "Rim",
  "Charleston fermé",
  "Charleston ouvert",
  "Tom",
  "Cymbale",
];

export function F606() {
  const { kit, bpm, pattern, playing } = useScreen();
  const { m } = useMachine();
  const selected = typeof m.selectedCh === "number" ? m.selectedCh : 0;
  const selectedName = VOICE_NAMES[selected] ?? "Voix";

  return (
    <div className="df df-606">
      <div className="df-606__band">
        <div className="df-606__brand">
          <strong>AVA 606</strong>
          <span>COMPUTER RHYTHM</span>
        </div>
        <div className="df-606__screen" aria-label="Écran Matrix">
          <Matrix />
        </div>
        <div className="df-606__readout">
          <span>{kit}</span>
          <span>{bpm} BPM</span>
          <span>{pattern}</span>
          <span>{playing ? "RUN" : "STOP"}</span>
        </div>
      </div>

      <div className="df-606__panel">
        <div className="df-606__knobs">
          {VOICES.map((v) => (
            <VKnob
              key={v}
              v={v}
              k="level"
              t={VOICE_NAMES[v]}
              s="l"
              c="bouton-alu"
            />
          ))}
        </div>
        <div className="df-606__mains">
          <Main k="volume" t="VOLUME" s="m" c="bouton-alu" />
          <Main k="tempo" t="TEMPO" s="l" c="bouton-noir" />
        </div>
      </div>

      <div className="df-606__steps">
        <Steps />
      </div>

      <div className="df-606__lower">
        <div className="df-606__picks" aria-label="Choix de voix">
          {VOICES.map((v) => (
            <Pick key={v} v={v} c="df-pick">
              {v + 1}
            </Pick>
          ))}
        </div>

        <div className="df-606__transport">
          <Run c="df-run" />
          <Fill c="df-fill">Fill</Fill>
          <Clear c="df-clear">Clear</Clear>
          <Mute v={selected} c="df-mute">Mute</Mute>
          <Solo v={selected} c="df-solo">Solo</Solo>
          <Pad v={selected} c="df-pad-trigger">Pad</Pad>
        </div>

        <div className="df-606__pattern">
          <Pats />
          <Beats ids={["1", "2", "3", "4"]} />
          <div className="df-606__now">{selectedName}</div>
        </div>
      </div>
    </div>
  );
}
