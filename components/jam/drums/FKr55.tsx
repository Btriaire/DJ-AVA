"use client";

import {
  Beats,
  Clear,
  Fill,
  Main,
  Matrix,
  Mute,
  Pad,
  Pats,
  Pick,
  Run,
  Solo,
  Steps,
  VKnob,
  VOICES,
  useMachine,
  useScreen,
} from "../drumFrontKit";
import "./FKr55.css";

export function FKr55() {
  const { kit, bpm, pattern, voice, playing } = useScreen();
  const { m } = useMachine();
  const selectedCh = m.selectedCh ?? 0;
  const voiceLabels = ["GC", "CC", "CL", "RIM", "CH", "OH", "TOM", "CYM"];

  return (
    <div className="df df-kr55">
      <div className="kr-cheek kr-cheek-l" />
      <div className="kr-panel">
        <i className="kr-screw kr-screw-tl" />
        <i className="kr-screw kr-screw-tr" />
        <i className="kr-screw kr-screw-bl" />
        <i className="kr-screw kr-screw-br" />

        <header className="kr-header">
          <div className="kr-title-wrap">
            <h1 className="kr-title">AVA RHYTHM KR</h1>
            <div className="kr-sub">PRESET RHYTHM / 1979</div>
            <div className="kr-readout" data-on={playing ? "1" : "0"}>
              <span className="kr-dot" />
              <span>{kit}</span>
              <strong>{bpm}</strong>
              <span>BPM</span>
              <span>{pattern}</span>
              <span>{voice}</span>
            </div>
          </div>
          <div className="kr-main-wrap">
            <Main k="tempo" s="l" c="kr-main-tempo" />
          </div>
          <div className="kr-main-wrap">
            <Main k="volume" s="l" c="kr-main-volume" />
          </div>
          <Run c="kr-run" />
        </header>

        <div className="kr-mid">
          <section className="kr-presets">
            <section className="kr-block">
              <h2 className="kr-block-title">RHYTHM 1</h2>
              <Beats ids={["kr55", "house", "pop80", "newwave"]} c="kr-beats" />
            </section>

            <section className="kr-block">
              <h2 className="kr-block-title">RHYTHM 2</h2>
              <Beats ids={["bossa", "samba", "shuffle", "disco"]} c="kr-beats" />
            </section>

            <section className="kr-block kr-var">
              <h2 className="kr-block-title">VARIATION</h2>
              <div className="kr-var-body">
                <div className="kr-var-top">
                  <Fill c="kr-var-key">Fill</Fill>
                  <Clear c="kr-var-key">Clear</Clear>
                </div>
                <Pats n={4} c="kr-pats" />
              </div>
            </section>
          </section>

          <section className="kr-mixer">
            <h2 className="kr-block-title">MIXER</h2>
            <div className="kr-knobs">
              {VOICES.map((v) => (
                <div className="kr-knob" key={v}>
                  <VKnob v={v} k="level" t={voiceLabels[v]} s="s" c="kr-mix-k" />
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="kr-bottom">
          <section className="kr-seq">
            <div className="kr-voice-row">
              {VOICES.map((v) => (
                <Pick v={v} key={v} c="kr-pick">
                  {voiceLabels[v]}
                </Pick>
              ))}
              <Mute v={selectedCh} c="kr-mute">
                M
              </Mute>
              <Solo v={selectedCh} c="kr-solo">
                S
              </Solo>
              <Pad v={selectedCh} c="kr-pad">
                TAP
              </Pad>
            </div>
            <Steps c="kr-steps" />
          </section>

          <section className="kr-scope">
            <span className="kr-scope-title">MATRICE</span>
            <Matrix c="kr-matrix" />
          </section>
        </div>
      </div>
      <div className="kr-cheek kr-cheek-r" />
    </div>
  );
}
