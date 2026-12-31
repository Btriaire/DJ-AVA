"use client";
import { Main, VKnob, Pad, Pick, Run, Steps, useMachine, useScreen } from "../drumFrontKit";
import "./FDr55.css";

const VOICE_LABEL: Record<number, string> = {
  0: "BD",
  1: "SD",
  2: "CLAP",
  3: "RIM",
  4: "CH",
  5: "OH",
  6: "TOM",
  7: "CYM",
};

const BIG_PICKS = [0, 1, 3, 4];
const SMALL_PICKS = [2, 5, 6, 7];

export function FDr55() {
  const { kit, bpm, pattern, playing } = useScreen();
  const selectedCh = useMachine().m.selectedCh;

  return (
    <div className="df df-dr55">
      <div className="df-dr55-frame">
        <div className="df-dr55-cheek df-dr55-cheek-l" aria-hidden="true" />
        <section className="df-dr55-box" aria-label="RHYTHM BOX">
          <header className="df-dr55-head">
            <div className="df-dr55-brand">
              <span className="df-dr55-ava">AVA DR-55</span>
              <span className="df-dr55-rhythm">RHYTHM BOX</span>
            </div>
            <div className="df-dr55-meta">
              <span>{kit}</span>
              <span>{pattern}</span>
              <span>{bpm} BPM</span>
              <span>{playing ? "RUN" : "STOP"}</span>
            </div>
          </header>

          <div className="df-dr55-pots">
            <Main k="volume" t="VOLUME" s="l" c="df-dr55-knob df-dr55-knob-vol" />
            <Main k="tempo" t="TEMPO" s="l" c="df-dr55-knob df-dr55-knob-tempo" />
            <VKnob v={0} k="tune" t="TONE" s="l" c="df-dr55-knob df-dr55-knob-tone" />
            <VKnob v={1} k="drive" t="ACCENT" s="l" c="df-dr55-knob df-dr55-knob-accent" />
          </div>

          <div className="df-dr55-mid">
            <div className="df-dr55-voice">
              <div className="df-dr55-picks">
                {BIG_PICKS.map((v) => (
                  <Pick
                    key={v}
                    v={v}
                    c={`df-dr55-pick df-dr55-pick-lg${selectedCh === v ? " df-dr55-pick-on" : ""}`}
                  >
                    {VOICE_LABEL[v]}
                  </Pick>
                ))}
              </div>
              <div className="df-dr55-picks-sm">
                {SMALL_PICKS.map((v) => (
                  <Pick
                    key={v}
                    v={v}
                    c={`df-dr55-pick df-dr55-pick-sm${selectedCh === v ? " df-dr55-pick-on" : ""}`}
                  >
                    {VOICE_LABEL[v]}
                  </Pick>
                ))}
              </div>
            </div>

            <Pad v={selectedCh} c="df-dr55-write">
              WRITE
            </Pad>
            <Run c="df-dr55-run" />
          </div>

          <Steps c="df-dr55-steps" />
        </section>
        <div className="df-dr55-cheek df-dr55-cheek-r" aria-hidden="true" />
      </div>
    </div>
  );
}
