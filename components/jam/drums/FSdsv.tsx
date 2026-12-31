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
  useScreen,
  useMachine,
  VOICES
} from "../drumFrontKit";
import "./FSdsv.css";

const VOICE_NAMES = ["GC", "CC", "CLAP", "RIM", "CHF", "CHO", "TOM", "CYM"] as const;
const VOICE_CODE = ["GC", "CC", "CL", "RM", "CH", "OH", "TM", "CY"] as const;

export function FSdsv() {
  const screen = useScreen();
  const machine = useMachine();
  const selectedCh = machine.m.selectedCh;

  return (
    <div className="df df-sdsv">
      <div className="rack">
        {VOICES.map((v) => (
          <section
            key={v}
            className={"slice" + (selectedCh === v ? " is-sel" : "")}
          >
            <div className="slice-top">
              <span className="screw s1" />
              <span className="screw s2" />
              <div className="slice-actions">
                <Pick v={v} c="micro pick">{v}</Pick>
                <Mute v={v} c="micro mute">M</Mute>
                <Solo v={v} c="micro solo">S</Solo>
              </div>
            </div>
            <div className="slice-knobs">
              <VKnob v={v} k="tune" t="PITCH" s="s" c="ch-knob k1" />
              <VKnob v={v} k="decay" t="DECAY" s="s" c="ch-knob k2" />
              <VKnob v={v} k="tone" t="NOISE/TONE" s="s" c="ch-knob k3" />
              <VKnob v={v} k="level" t="VOL" s="s" c="ch-knob k4" />
            </div>
            <div className="band">
              <span className="band-name">{VOICE_NAMES[v]}</span>
              <span className={"lamp" + (selectedCh === v ? " on" : "")} />
            </div>
          </section>
        ))}
      </div>

      <div className="pads">
        {VOICES.map((v) => (
          <Pad
            key={v}
            v={v}
            c={"pad pad-" + (v % 3 === 0 ? "r" : v % 3 === 1 ? "k" : "w")}
          >
            <span className="pad-sigil">{VOICE_CODE[v]}</span>
            <span className="pad-num">{v}</span>
          </Pad>
        ))}
      </div>

      <div className="ctrl">
        <div className="ctrl-btns">
          <Run c="btn run" />
          <Fill c="btn fill">FILL</Fill>
          <Clear c="btn clear">CLEAR</Clear>
        </div>
        <Pats c="ctrl-pats" n={8} />
        <Matrix c="ctrl-matrix" />
        <div className="ctrl-main">
          <Main k="tempo" t="TEMPO" s="s" c="main-knob" />
          <Main k="volume" t="VOL" s="s" c="main-knob" />
        </div>
        <div className="ctrl-read">
          <span>{screen.bpm} BPM</span>
          <span>{screen.pattern}</span>
          <span>{screen.playing ? "RUN" : "STOP"}</span>
        </div>
      </div>

      <div className="steps-wrap">
        <span className="steps-label">STEPS</span>
        <Steps c="sdsv-steps" />
      </div>
    </div>
  );
}
