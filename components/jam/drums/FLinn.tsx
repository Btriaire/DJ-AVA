"use client";

import {
  VKnob,
  VFader,
  Main,
  Pad,
  Pick,
  Run,
  Fill,
  Clear,
  Steps,
  Matrix,
  Pats,
  useScreen,
  useMachine,
} from "../drumFrontKit";
import "./FLinn.css";

export function FLinn() {
  const { kit, bpm, pattern, voice, playing } = useScreen();
  const { m } = useMachine();
  const VOICES = [0, 1, 2, 3, 4, 5, 6, 7];
  const PAD_NAMES = ["BASS", "SNARE", "CLAPS", "STICK", "HI-HAT", "OPEN HAT", "TOM", "CRASH"];
  const tuneVoices = [0, 1, 6];
  const selectedRaw = Number(m.selectedCh);
  const voiceRaw = Number(voice);
  const selectedVoice = Number.isInteger(selectedRaw)
    ? selectedRaw
    : Number.isInteger(voiceRaw)
      ? voiceRaw
      : 0;

  return (
    <div className="df df-linn">
      <div className="linn-cheek linn-cheek-left" />

      <main className="linn-panel">
        <section className="linn-top">
          {VOICES.map((i) => (
            <div className="linn-strip" key={i}>
              <div className="linn-knobs">
                <VKnob v={i} k="pan" t="PAN" s="s" c="linn-pan" />
                {tuneVoices.includes(i) ? (
                  <VKnob v={i} k="tune" t="TUNE" s="s" c="linn-tune" />
                ) : null}
              </div>
              <VFader v={i} k="level" c="linn-fader" />
              <span className="linn-voice-num">{i + 1}</span>
            </div>
          ))}

          <div className="linn-strip linn-main-strip">
            <div className="linn-knobs">
              <span className="linn-main-label">VOLUME</span>
            </div>
            <Main k="volume" t="" c="linn-main-fader" fader />
          </div>
        </section>

        <section className="linn-mid">
          <aside className="linn-controls">
            <Run c="linn-run" />
            <Fill c="linn-fill" />
            <Clear c="linn-clear" />
            <Pats c="linn-pats" n={8} />
          </aside>

          <div className="linn-pads">
            {VOICES.map((i) => (
              <Pad v={i} c="linn-pad" key={i}>
                {PAD_NAMES[i]}
              </Pad>
            ))}
          </div>

          <div className="linn-display">
            <div className="linn-screen">
              <div className="linn-screen-row">
                <span>{kit}</span>
                <span>{playing ? "RUN" : "STOP"}</span>
              </div>
              <div className="linn-screen-row">
                <span>BPM {bpm}</span>
                <span>PAT {pattern}</span>
              </div>
              <div className="linn-screen-row">
                <span>VOICE {selectedVoice + 1}</span>
                <span>{PAD_NAMES[selectedVoice] ?? "VOICE"}</span>
              </div>
              <Matrix c="linn-matrix" />
            </div>

            <div className="linn-tempo-row">
              <Main k="tempo" t="TEMPO" s="m" c="linn-tempo" />
              <Main k="swing" t="SWING" s="m" c="linn-swing" />
            </div>
          </div>
        </section>

        <section className="linn-bottom">
          <div className="linn-pick-row">
            <span className="linn-mini-label">VOICE</span>
            {VOICES.map((i) => (
              <Pick v={i} c="linn-pick" key={i}>
                {i + 1}
              </Pick>
            ))}
          </div>
          <Steps c="linn-steps" />
        </section>
      </main>

      <div className="linn-cheek linn-cheek-right" />
    </div>
  );
}
