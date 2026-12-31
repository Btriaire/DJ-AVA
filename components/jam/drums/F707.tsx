"use client";

import {
  Clear,
  Fill,
  Main,
  Matrix,
  Pats,
  Pick,
  Run,
  Steps,
  VFader,
  VOICES,
  useMachine,
  useScreen,
} from "../drumFrontKit";
import "./F707.css";

const VOICE_NAMES = ["Grosse caisse", "Caisse claire", "Clap", "Rim", "Charleston", "Ouvert", "Tom", "Cymbale"];

export function F707() {
  const screen = useScreen();
  const { m } = useMachine();
  const current = m.selectedCh;

  return (
    <div className="df df-707">
      <div className="df-707-brand">AVA 707 DIGITAL</div>

      <div className="df-707-top">
        <div className="df-707-screen">
          <div className="df-707-lcd">
            <Matrix c="df-707-matrix" />
            <div className="df-707-lcdline">
              <span>KIT {screen.kit}</span>
              <span>{screen.bpm} BPM</span>
              <span>PAT {screen.pattern}</span>
              <span>{screen.voice}</span>
              <span className="df-707-play" data-on={screen.playing ? "true" : "false"}>
                PLAY
              </span>
            </div>
          </div>
        </div>

        <div className="df-707-mix">
          <div className="df-707-faders">
            {VOICES.map((v) => (
              <div
                className={`df-707-fader-slot${current === v ? " df-707-on" : ""}`}
                key={v}
              >
                <span className="df-707-vname">{VOICE_NAMES[v]}</span>
                <VFader v={v} k="level" c="df-707-vf" />
              </div>
            ))}

            <div className="df-707-fader-slot df-707-main-slot">
              <span className="df-707-vname df-707-volume-name">
                <span>VOLUME</span>
              </span>
              <Main k="volume" fader c="df-707-main-fader" />
            </div>
          </div>
        </div>
      </div>

      <div className="df-707-band" />

      <div className="df-707-lower">
        <div className="df-707-side">
          <div className="df-707-transport">
            <Run c="df-707-run" />
            <Fill c="df-707-fill" />
            <Clear c="df-707-clear" />
          </div>

          <div className="df-707-patternline">
            <Pats c="df-707-pats" />
            <Main k="tempo" t="TEMPO" s="m" c="df-707-tempo" />
          </div>
        </div>

        <div className="df-707-program">
          <div className="df-707-pick-row">
            {VOICES.map((v) => (
              <Pick
                v={v}
                key={v}
                c={`df-707-pick${current === v ? " df-707-pick-on" : ""}`}
              >
                {VOICE_NAMES[v]}
              </Pick>
            ))}
          </div>

          <Steps c="df-707-steps" />
        </div>
      </div>
    </div>
  );
}
