"use client";

import {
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
import "./FDrumulator.css";

const VOICE_LABELS = ["GC", "CC", "CL", "RM", "CH", "OH", "TM", "CY"];

export function FDrumulator() {
  const { kit, bpm, pattern, voice } = useScreen();
  const machine = useMachine();
  const selectedCh =
    typeof machine.m.selectedCh === "number"
      ? machine.m.selectedCh
      : typeof voice === "number"
        ? voice
        : 0;
  const selectedLabel = VOICE_LABELS[selectedCh] ?? "—";

  return (
    <div className="df df-drumu">
      <header className="df-drumu-top">
        <div className="df-drumu-brand">
          <span className="df-drumu-kicker">BOÎTE À RYTHMES · 1983</span>
          <h1>AVA DRUMULATION</h1>
          <span className="df-drumu-sub">8 VOIX · 16 PAS · MÉMOIRE A-H</span>
        </div>

        <div className="df-drumu-display" aria-live="polite">
          <div className="df-drumu-display-row">
            <span>KIT</span>
            <strong>{kit || "—"}</strong>
          </div>
          <div className="df-drumu-display-row">
            <span>BPM</span>
            <strong>{Math.round(Number(bpm) || 0)}</strong>
          </div>
          <div className="df-drumu-display-row">
            <span>PAT</span>
            <strong>{pattern || "A"}</strong>
          </div>
          <div className="df-drumu-display-row">
            <span>VOIX</span>
            <strong>{selectedLabel}</strong>
          </div>
        </div>

        <div className="df-drumu-master">
          <div className="df-drumu-main-main">
            <Main k="volume" t="VOLUME" s="l" c="df-drumu-main" />
          </div>
          <div className="df-drumu-main-tempo">
            <Main k="tempo" t="TEMPO" s="m" c="df-drumu-main" />
          </div>
        </div>

        <div className="df-drumu-transport">
          <Run c="df-drumu-run" />
          <Fill c="df-drumu-fill" />
          <Clear c="df-drumu-clear" />
        </div>
      </header>

      <main className="df-drumu-body">
        <section className="df-drumu-pads" aria-label="Pads des voix">
          <div className="df-drumu-padgrid">
            <Pad v={0} c="df-drumu-pad-big">
              <span className="df-drumu-padnum">0</span>
              <span className="df-drumu-padname">GC</span>
            </Pad>
            <Pad v={1} c="df-drumu-pad-big">
              <span className="df-drumu-padnum">1</span>
              <span className="df-drumu-padname">CC</span>
            </Pad>
            <Pad v={2} c="df-drumu-pad-small">
              <span className="df-drumu-padnum">2</span>
              <span className="df-drumu-padname">CL</span>
            </Pad>
            <Pad v={3} c="df-drumu-pad-small">
              <span className="df-drumu-padnum">3</span>
              <span className="df-drumu-padname">RM</span>
            </Pad>
            <Pad v={4} c="df-drumu-pad-big">
              <span className="df-drumu-padnum">4</span>
              <span className="df-drumu-padname">CH</span>
            </Pad>
            <Pad v={5} c="df-drumu-pad-small">
              <span className="df-drumu-padnum">5</span>
              <span className="df-drumu-padname">OH</span>
            </Pad>
            <Pad v={6} c="df-drumu-pad-small">
              <span className="df-drumu-padnum">6</span>
              <span className="df-drumu-padname">TM</span>
            </Pad>
            <Pad v={7} c="df-drumu-pad-big">
              <span className="df-drumu-padnum">7</span>
              <span className="df-drumu-padname">CY</span>
            </Pad>
          </div>
        </section>

        <section className="df-drumu-sequence" aria-label="Séquence et motifs">
          <div className="df-drumu-steps-wrap">
            <Steps c="df-drumu-steps" />
          </div>
          <div className="df-drumu-pats">
            <Pats c="df-drumu-pats" />
          </div>
          <div className="df-drumu-matrix">
            <Matrix c="df-drumu-matrix" />
          </div>
        </section>

        <aside className="df-drumu-voices" aria-label="Voix, mute et solo">
          <div className="df-drumu-voicehead">
            <span>PICK</span>
            <span>MUTE</span>
            <span>SOLO</span>
          </div>
          <div className="df-drumu-voicerows">
            {VOICES.map((v) => (
              <div className="df-drumu-voice-row" key={v}>
                <Pick v={v} c="df-drumu-pick">
                  {VOICE_LABELS[v] ?? String(v)}
                </Pick>
                <Mute v={v} c="df-drumu-mute">
                  M
                </Mute>
                <Solo v={v} c="df-drumu-solo">
                  S
                </Solo>
              </div>
            ))}
          </div>
        </aside>
      </main>

      <footer className="df-drumu-footer">
        <div className="df-drumu-tuning-head">VOICE TUNING</div>
        <div className="df-drumu-tuning-row">
          {VOICES.map((v) => (
            <div className="df-drumu-voice-tune" key={v}>
              <span>{VOICE_LABELS[v] ?? String(v)}</span>
              <div className="df-drumu-knobs">
                <VKnob v={v} k="tune" s="s" c="df-drumu-vknob" />
                <VKnob v={v} k="decay" s="s" c="df-drumu-vknob" />
              </div>
            </div>
          ))}
        </div>
      </footer>
    </div>
  );
}
