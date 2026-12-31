"use client";

import {
  Beats,
  Main,
  Mute,
  Run,
  Steps,
  VFader,
  VOICES,
  useMachine,
  useScreen,
} from "../drumFrontKit";
import "./FCr78.css";

const RHYTHM_IDS: string[] = [
  "cr78",
  "bossa",
  "samba",
  "mambo",
  "chacha",
  "disco",
  "shuffle",
  "jazzride",
  "slowrock",
  "rockstraight",
  "ballad",
  "onedrop",
];

const VOICE_NAMES: string[] = [
  "GROSSE CAISSE",
  "CAISSE CLAIRE",
  "CLAP",
  "RIM",
  "CHARL. FERMÉ",
  "CHARL. OUVERT",
  "TOM",
  "CYMBALE",
];

const BALANCE_VALUES: number[] = [0, 1, 4, 7];

export function FCr78() {
  const { kit, bpm, pattern, playing } = useScreen();
  const { m } = useMachine();
  const selectedCh = typeof m.selectedCh === "number" ? m.selectedCh : 0;
  const selectedName = VOICE_NAMES[selectedCh] ?? VOICE_NAMES[0];

  return (
    <div className="df df-cr78">
      <div className="cr78-frame">
        <div className="cr78-plate">
          <div className="cr78-head">
            <h1 className="cr78-title">AVA COMPURHYTHM 78</h1>
            <div className="cr78-status" aria-label={`Kit ${kit}`}>
              <span className="cr78-status-item">{bpm} BPM</span>
              <span className="cr78-status-item">{pattern}</span>
              <span
                className="cr78-status-item cr78-status-run"
                data-on={playing ? "1" : "0"}
              >
                {playing ? "RUN" : "STOP"}
              </span>
            </div>
          </div>

          <div className="cr78-top">
            <div className="cr78-mains" aria-label="Réglages généraux">
              <Main k="volume" t="VOLUME" s="xl" c="cr-main cr-main-vol" />
              <Main k="tempo" t="TEMPO" s="xl" c="cr-main cr-main-tempo" />
            </div>

            <div className="cr78-center">
              <Beats ids={RHYTHM_IDS} c="cr-beats" />
            </div>

            <div className="cr78-right">
              <div className="cr78-balance">
                <div className="cr78-balance-title">BALANCE</div>
                <div className="cr78-faders">
                  {BALANCE_VALUES.map((v, i) => (
                    <VFader key={i} v={v} k="level" c={`cr-vf cr-vf-${i}`} />
                  ))}
                </div>
              </div>
              <div className="cr78-run-wrap">
                <Run c="cr-run" />
                <span className="cr78-run-label">START/STOP</span>
              </div>
            </div>
          </div>

          <div className="cr78-bottom">
            <div className="cr78-mutes" role="group" aria-label="CANCEL VOICE">
              {VOICES.map((v) => (
                <Mute key={v} v={v} c="cr-mute">
                  {VOICE_NAMES[v] ?? `VOIX ${v}`}
                </Mute>
              ))}
            </div>
            <div className="cr78-steps-wrap">
              <div className="cr78-steps-head">
                <span>STEPS</span>
                <span>{selectedName}</span>
              </div>
              <Steps c="cr-steps" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
