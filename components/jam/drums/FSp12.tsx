"use client";
import { VKnob, VFader, Main, Pad, Pick, Run, Fill, Clear, Steps, Matrix, Pats, useScreen, VOICES } from "../drumFrontKit";
import "./FSp12.css";

const VOICE_SHORT = ["GC", "CC", "CL", "RIM", "CHF", "CHO", "TOM", "CYM"] as const;
const VOICE_LONG = ["Grosse caisse", "Caisse claire", "Clap", "Rim", "Charleston fermé", "Charleston ouvert", "Tom", "Cymbale"] as const;

export function FSp12() {
  const { kit, bpm, pattern, voice, playing } = useScreen();
  const voiceIndex = typeof voice === "number" ? voice : 0;
  const voiceName = VOICE_LONG[voiceIndex] ?? "Voix";

  return (
    <div className="df df-sp12">
      <header className="df-sp12-head">
        <h1 className="df-sp12-title">
          <span className="df-sp12-title-ava">AVA</span>
          <span className="df-sp12-title-sp">SP-1200</span>
        </h1>
        <span className="df-sp12-badge">ÉCHANTILLONNEUR 1987</span>
      </header>

      <div className="df-sp12-body">
        <section className="df-sp12-left">
          <div className="df-sp12-screen" role="status" aria-live="polite">
            <div className="df-sp12-lcd">
              <span className="df-sp12-lcd-strong">{kit}</span>
              <span>VOIX {voiceIndex + 1} {voiceName}</span>
            </div>
            <div className="df-sp12-lcd">
              <span>MOTIF {pattern}</span>
              <span>{bpm} BPM</span>
              <span>{playing ? "RUN" : "STOP"}</span>
            </div>
          </div>
          <div className="df-sp12-matrix">
            <Matrix c="df-sp12-matrix-svg" />
          </div>
        </section>

        <section className="df-sp12-center">
          <div className="df-sp12-faders">
            {VOICES.map((v) => (
              <div className="df-sp12-fcol" key={v}>
                <Pick v={v} c="df-sp12-pick">{v + 1}</Pick>
                <VFader v={v} k="level" c="df-sp12-vf" />
              </div>
            ))}
          </div>
          <div className="df-sp12-pads">
            {VOICES.map((v) => (
              <Pad v={v} c="df-sp12-pad" key={v}>{VOICE_SHORT[v] ?? "V"}</Pad>
            ))}
          </div>
          <div className="df-sp12-tunes">
            {VOICES.map((v) => (
              <VKnob v={v} k="tune" t="TUNE" s="s" c="df-sp12-knob" key={v} />
            ))}
          </div>
        </section>

        <section className="df-sp12-right">
          <div className="df-sp12-master">
            <div className="df-sp12-master-title">MASTER</div>
            <div className="df-sp12-master-grid">
              <Main k="volume" t="VOLUME" s="s" c="df-sp12-main" />
              <Main k="crush" t="12 BIT" s="s" c="df-sp12-main" />
              <Main k="filter" t="FILTER" s="s" c="df-sp12-main" />
              <Main k="swing" t="SWING" s="s" c="df-sp12-main" />
            </div>
          </div>
          <div className="df-sp12-transport">
            <Run c="df-sp12-run" />
            <Fill c="df-sp12-btn">FILL</Fill>
            <Clear c="df-sp12-btn">CLEAR</Clear>
            <Pats n={8} c="df-sp12-pats" />
          </div>
        </section>
      </div>

      <footer className="df-sp12-foot">
        <Steps c="df-sp12-steps" />
      </footer>
    </div>
  );
}
