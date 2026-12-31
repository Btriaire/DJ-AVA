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
  VFader,
  VKnob,
  VOICES,
  useMachine,
  useScreen,
} from "../drumFrontKit";
import "./FR8.css";

const VOICE_NAMES = [
  "GROSSE CAISSE",
  "CAISSE CLAIRE",
  "CLAP",
  "RIM",
  "CHARLESTON FERMÉ",
  "OUVERT",
  "TOM",
  "CYMBALE",
] as const;

const VOICE_SHORT = ["GC", "CC", "CL", "RM", "CH", "OH", "TM", "CY"] as const;

const BEAT_IDS = ["1", "2", "3", "4"];

export function FR8() {
  const { kit, bpm, pattern, voice, playing } = useScreen();
  const { m } = useMachine();
  const ch = m.selectedCh;
  const scrVoice = typeof voice === "number" && voice >= 0 && voice < VOICE_NAMES.length ? voice : ch;
  const patN = typeof pattern === "number" ? ((pattern % 8) + 8) % 8 : 0;

  return (
    <div className="df df-r8">
      <div className="left">
        <div className="brand">AVA HUMAN R-8</div>
        <div className="screen" role="status" aria-label="Écran">
          <div className="sc-row">
            <span className="sc-k">KIT</span>
            <span className="sc-v">{String(kit)}</span>
          </div>
          <div className="sc-row">
            <span className="sc-k">BPM</span>
            <span className="sc-v">{bpm}</span>
          </div>
          <div className="sc-row">
            <span className="sc-k">PAT</span>
            <span className="sc-v">{String(pattern)}</span>
          </div>
          <div className={playing ? "sc-state on" : "sc-state"}>{playing ? "RUN" : "STOP"}</div>
          <div className="sc-row wide">
            <span className="sc-k">VOIX</span>
            <span className="sc-v">{scrVoice} {VOICE_NAMES[scrVoice]}</span>
          </div>
        </div>
        <div className="faders">
          <VFader v={ch} k="tune" t="PITCH" c="vf cap-noir" />
          <VFader v={ch} k="decay" t="DECAY" c="vf cap-noir" />
          <VFader v={ch} k="tone" t="NUANCE" c="vf cap-noir" />
          <VFader v={ch} k="level" t="LEVEL" c="vf cap-noir" />
        </div>
      </div>
      <div className="mid">
        <div className="picks">
          {VOICES.map((v) => (
            <Pick key={v} v={v} c="pk">
              <span className="pk-i">{v}</span>
              <span className="pk-n" title={VOICE_NAMES[v]}>{VOICE_SHORT[v]}</span>
            </Pick>
          ))}
        </div>
        <div className="voix">
          <Mute v={ch} c="rnd rnd-s ms">M</Mute>
          <Solo v={ch} c="rnd rnd-s ms">S</Solo>
          <Matrix c="mx" />
        </div>
        <Beats ids={BEAT_IDS} c="bt" />
      </div>
      <div className="pads">
        {VOICES.map((v) => (
          <Pad key={v} v={v} c="touche-gomme-claire">
            <span className="pad-l">{VOICE_NAMES[v]}</span>
          </Pad>
        ))}
      </div>
      <div className="foot">
        <div className="trans">
          <Run c="rnd run" />
          <Fill c="rnd rnd-s">FILL</Fill>
          <Clear c="rnd rnd-s">CLEAR</Clear>
        </div>
        <div className="masters">
          <div className="mast">
            <Main k="volume" t="VOLUME" s="s" c="k-noir" />
          </div>
          <div className="mast">
            <Main k="tempo" t="TEMPO" s="s" c="k-alu" />
          </div>
          <div className="mast">
            <VKnob v={ch} k="reverb" t="REVERB" s="s" c="k-moog" />
          </div>
        </div>
        <Pats c="pat" n={patN} />
        <Steps c="stp" />
      </div>
    </div>
  );
}
