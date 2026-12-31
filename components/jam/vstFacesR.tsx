"use client";
// Six Roland instruments: SH-101, System-100M, VP-330, D-50, JD-800, JP-8000.
import { Glyph } from "../Icons";
import { Keys, Next, On, Pad2, Patch, Pick, Prog, R, Ribbon, S, Seg, SHAPES, two, useSounds, useUnit, Wheels, B, Bt, F, G, K } from "./vstFaceKit";
import { LFO } from "./vstFacesB";

export function Sh101() {
  const u = useUnit();
  const s = useSounds();

  return (
    <div className="vf-b">
      <div className="vf-head">
        <div className="vf-brand">SH-101</div>
        <div className="vf-sub">SYNTHESIZER</div>
      </div>

      <R c="top">
        <G>
          <K p="volume" t="VOLUME" />
          <K p="glide" t="PORTAMENTO" />
          <K p="tune" t="TUNE" />
        </G>

        <S t="MODULATOR">
          <R>
            <F p="lfoRate" t="LFO/CLK RATE" />
            <B fr="Forme de la modulation" p="lfoShape" o={[LFO[0], LFO[2], LFO[3], LFO[4]]} c="col" b="cap cream lamp" />
          </R>
        </S>

        <S t="VCO">
          <R>
            <F p="toPitch" t="MOD" />
            <Pick
 fr="Octave"              p="octave"
              o={[[-1, "16'"], [0, "8'"], [1, "4'"], [2, "2'"]]}
             
              t="RANGE"
              spread={150}
            />
            <F p="pwm" t="PULSE WIDTH" />
            <F p="pwmMod" t="LFO PWM" />
          </R>
        </S>

        <S t="SOURCE MIXER">
          <R>
            <F p="morph" t="PULSE / SAW" />
            <F p="subLevel" t="SUB OSC" />
            <F p="noiseLevel" t="NOISE" />
          </R>
        </S>

        <S t="VCF">
          <R>
            <F p="cutoff" t="FREQ" />
            <F p="resonance" t="RES" />
            <F p="envDepth" t="ENV" />
            <F p="toCut" t="MOD" />
            <F p="track" t="KYBD" />
          </R>
        </S>

        <S t="VCA">
          <R>
            <F p="toAmp" t="MOD" />
          </R>
        </S>

        <S t="ENV">
          <R>
            <F p="attack" t="A" />
            <F p="decay" t="D" />
            <F p="sustain" t="S" />
            <F p="release" t="R" />
          </R>
        </S>
      </R>

      <R c="seq">
        <div className="vf-name">SH-101</div>

        <Bt
 fr="ARPEGGIO UP"          on={u.p.arpMode === "up"}
          go={() => u.set({ arpMode: u.p.arpMode === "up" ? "off" : "up" })}
          t="ARPEGGIO UP"
         
          c="cap cream"
        />
        <Bt
 fr="U&D"          on={u.p.arpMode === "updown"}
          go={() => u.set({ arpMode: u.p.arpMode === "updown" ? "off" : "updown" })}
          t="U&D"
         
          c="cap cream"
        />
        <Bt
 fr="ARPEGGIO DOWN"          on={u.p.arpMode === "down"}
          go={() => u.set({ arpMode: u.p.arpMode === "down" ? "off" : "down" })}
          t="ARPEGGIO DOWN"
         
          c="cap cream"
        />
        <Bt
 fr="HOLD"          on={u.v.hold}
          go={() => { u.v.setHold(!u.v.hold); u.redo(); }}
          t="HOLD"
         
          c="cap grey lamp"
        />

        <Pick
 fr="Vitesse de l'arpège"          p="arpRate"
          o={[["1/4", "4"], ["3/16", "8."], ["1/8", "8"], ["1/16", "16"]]}
         
          t="RATE"
          spread={150}
        />

        <Prog n={12} from={0} b="cap grey lamp" label={(k) => k + 1} />

        <div className="led7">
          <Seg t={two(s.i + 1)} />
        </div>

        <Next d={-1} t={<Glyph k="left" />} c="cap grey" />
        <Next d={1} t={<Glyph k="right" />} c="cap grey" />
      </R>

      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

export function System100() {

  const s = useSounds();
  return (
    <div className="vf-b">
      <div className="vf-top">
        <span className="vf-brand">SYSTEM-100M</span>
        <span className="vf-sub">MODULAR SYNTHESIZER</span>
        <span className="vf-year">1979</span>
      </div>
      <R c="mods">
        <S t="112 DUAL VCO">
          <div className="vf-picks">
            <Pick fr="Octave" p="octave" t="RANGE" o={[[-1, "16"], [0, "8"], [1, "4"], [2, "2"]]} spread={150} />
            <Pick fr="Onde de l'oscillateur 1" p="wave" t="WAVE" o={SHAPES("saw", "square", "triangle", "metallic")} spread={150} />
            <Pick fr="Onde de l'oscillateur 2" p="waveB" t="WAVE 2" o={SHAPES("saw", "square", "triangle", "metallic")} spread={150} />
          </div>
          <div className="vf-knobs">
            <K p="semi" t="VCO-2" />
            <K p="detune" t="FINE" />
            <K p="pwm" t="PULSE W" />
          </div>
          <div className="vf-ons">
            <On p="sync" to={0.4} t="SYNC" c="cap grey lamp" />
            <On p="ring" to={0.5} t="RING" c="cap red lamp" />
          </div>
        </S>
        <S t="121 DUAL VCF">
          <div className="vf-fads">
            <F p="cutoff" t="CUTOFF" c="white" />
            <F p="resonance" t="RES" c="white" />
            <F p="hpf" t="HPF" c="white" />
            <F p="envDepth" t="ENV" c="white" />
          </div>
          <div className="vf-knobs">
            <K p="track" t="KEY" />
          </div>
        </S>
        <S t="130 DUAL VCA">
          <div className="vf-fads">
            <F p="morph" t="VCO 1/2" c="white" />
            <F p="subLevel" t="SUB" c="white" />
            <F p="noiseLevel" t="NOISE" c="white" />
            <F p="volume" t="LEVEL" c="red" />
          </div>
        </S>
        <S t="140 DUAL ENV">
          <div className="vf-fads">
            <F p="fAttack" t="A" c="white" />
            <F p="fDecay" t="D" c="white" />
            <F p="fSustain" t="S" c="white" />
          </div>
          <div className="vf-fads">
            <F p="attack" t="A" c="yellow" />
            <F p="aDecay" t="D" c="yellow" />
            <F p="aSustain" t="S" c="yellow" />
            <F p="release" t="R" c="yellow" />
          </div>
        </S>
        <S t="150 LFO S/H">
          <div className="vf-knobs">
            <K p="lfoRate" t="RATE" />
          </div>
          <div className="vf-shapes">
            <B fr="Forme de la modulation" p="lfoShape" o={[LFO[0], LFO[2], LFO[3], LFO[4]]} t="SHAPE" b="cap black lamp" />
          </div>
          <div className="vf-knobs">
            <K p="glide" t="PORTA" />
          </div>
        </S>
        <S t="172 PHASE/DELAY">
          <div className="vf-knobs">
            <K p="chorus" t="PHASE" />
            <K p="delay" t="DELAY" />
          </div>
          <div className="vf-knobs">
            <K p="reverb" t="SPRING" />
            <K p="drive" t="DRIVE" />
          </div>
        </S>
      </R>
      <R c="cords">
        <Patch
          w={900}
          h={110}
          from={[[60, 55]]}
          to={[
            ["toPitch", 0.3, 260, 55, "VCO"],
            ["toMorph", 0.5, 390, 55, "MIX"],
            ["toCut", 0.45, 520, 55, "VCF"],
            ["toAmp", 0.5, 650, 55, "VCA"],
            ["toPan", 0.6, 780, 55, "PAN"],
            ["xmod", 0.4, 870, 55, "X-MOD"],
          ]}
        />
        <div className="vf-prog">
          <Prog n={12} from={0} b="cap grey lamp" label={(k) => k + 1} />
          <div className="vf-sndrow">
            <Seg t={two(s.i + 1)} />
            <span className="vf-snd">{s.name}</span>
          </div>
        </div>
      </R>
      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

export function Vp330() {

  const s = useSounds();

  return (
    <div className="vf-b">
      <R c="vp-top">
        <S t="VOCODER">
            <R c="vp-row">
              <F p="vowel" t="VOWEL" c="orange" />
              <F p="breath" t="BREATH" />
              <F p="track" t="TONE" />
            </R>
          </S>

        <S t="HUMAN VOICE" f={2}>
            <G>
              <B fr="Octave" p="octave" b="cap cream lamp" o={[[-1, "MALE 8'"],[0, "MALE 4'"],[1, "FEMALE 4'"]]} />
              <R c="vp-row">
                <F p="attack" t="ATTACK" />
                <F p="release" t="RELEASE" />
                <F p="sustain" t="LEVEL" />
              </R>
            </G>
          </S>

        <S t="STRINGS">
            <R c="vp-row">
              <F p="detune" t="DETUNE" />
              <F p="cutoff" t="TONE" />
              <F p="resonance" t="COLOR" />
              <F p="hpf" t="LOW CUT" />
              <F p="tape" t="WARMTH" />
            </R>
          </S>

        <S t="VIBRATO">
            <R c="vp-row">
              <F p="lfoRate" t="RATE" />
              <F p="toPitch" t="DEPTH" />
              <F p="toCut" t="TREMOLO" />
            </R>
          </S>

        <S t="ENSEMBLE">
            <R c="vp-row">
              <On p="chorus" to={0.8} t="ENSEMBLE" c="cap orange lamp" />
              <On p="reverb" to={0.5} t="HALL" c="cap green lamp" />
              <On p="delay" to={0.35} t="ECHO" c="cap cream lamp" />
            </R>
          </S>

        <S t="PITCH">
            <R c="vp-row">
              <K p="glide" t="PORTA" s="m" />
              <K p="tune" t="TUNE" s="m" />
            </R>
          </S>

        <S t="VOLUME">
            <F p="volume" t="VOLUME" />
          </S>
      </R>

      <R c="vp-mid">
        <div className="vp-name">VP-330<span>VOCODER PLUS</span></div>
        <div className="vp-prog">
          <Prog n={12} b="cap cream" label={(k)=>k+1} />
        </div>
        <div className="vp-sound">{s.name}</div>
        <div className="vp-nav">
          <Next d={-1} t={<Glyph k="left" />} c="cap cream" />
          <Next d={1} t={<Glyph k="right" />} c="cap cream" />
        </div>
      </R>

      

      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

export function D50() {
  const u = useUnit();
  const s = useSounds();
  return (
    <div className="vf-b">
      <div className="brand">
        <span className="logo">D-50</span>
        <span className="tag">LINEAR SYNTHESIZER</span>
      </div>
      <R c="top">
        <Pad2 x="morph" y="morphY" fr="Joystick : dose les quatre sons" c="joy" />
        <div className="scr">
          <div className="lcd">
            <div>{`I-${two(s.i + 1)}  ${s.name}`}</div>
            <div>UPPER  LOWER  STRUCTURE</div>
            <div>{`CUTOFF ${Math.round(u.p.cutoff)} Hz   REVERB ${Math.round(u.p.reverb * 100)}%`}</div>
          </div>
          <R c="progrow">
            <Prog n={12} from={0} b="cap grey" label={(k) => k + 1} />
            <R c="bank">
              <Next d={-1} t={<Glyph k="left" />} c="cap grey" />
              <Next d={1} t={<Glyph k="right" />} c="cap grey" />
            </R>
          </R>
        </div>
        <div className="ctl">
          <K p="volume" t="VOLUME" s="l" />
          <K p="glide" t="PORTAMENTO" s="l" />
        </div>
      </R>
      <R c="pg">
        <S t="WG PITCH">
          <F p="tune" t="COARSE" />
          <F p="detune" t="FINE" />
          <F p="toPitch" t="LFO" />
        </S>
        <S t="PARTIALS">
          <F p="subLevel" t="SUB" />
          <F p="noiseLevel" t="ATTACK" />
          <F p="toMorph" t="MOVE" />
          <F p="width" t="WIDTH" />
        </S>
        <S t="TVF" f={2}>
          <F p="cutoff" t="FREQ" />
          <F p="resonance" t="RES" />
          <F p="envDepth" t="ENV" />
          <F p="track" t="KEY" />
          <F p="fAttack" t="A" />
          <F p="fDecay" t="D" />
          <F p="fSustain" t="S" />
        </S>
        <S t="TVA" f={2}>
          <F p="attack" t="A" />
          <F p="aDecay" t="D" />
          <F p="aSustain" t="S" />
          <F p="release" t="R" />
          <F p="toAmp" t="LFO" />
        </S>
        <S t="LFO">
          <F p="lfoRate" t="RATE" />
        </S>
        <S t="EFFECTS">
          <F p="chorus" t="CHORUS" />
          <F p="reverb" t="REVERB" />
          <F p="delay" t="DELAY" />
          <F p="eqLow" t="LOW" />
          <F p="eqHigh" t="HIGH" />
        </S>
      </R>
      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

export function Jd800() {
  const u = useUnit();
  const s = useSounds();
  return (
    <div className="vf-b">
      <R c="hd">
        <div className="brand">
          <div className="name">JD-800</div>
          <div className="sub">PROGRAMMABLE SYNTHESIZER</div>
        </div>
        <div className="lcd">
          <span className="pnum">{s.i + 1}/{s.n}</span>
          <span className="pname">{s.name}</span>
        </div>
        <Bt fr="A" on={u.p.wave === "saw"} go={() => u.set({ wave: "saw" })} t="A" c="cap grey lamp" />
        <Bt fr="B" on={u.p.wave === "square"} go={() => u.set({ wave: "square" })} t="B" c="cap grey lamp" />
        <Bt fr="C" on={u.p.wave === "bell"} go={() => u.set({ wave: "bell" })} t="C" c="cap grey lamp" />
        <Bt fr="D" on={u.p.wave === "formant"} go={() => u.set({ wave: "formant" })} t="D" c="cap grey lamp" />
        <Prog n={12} from={0} b="cap grey" label={(k) => k + 1} />
        <Next d={-1} t={<Glyph k="left" />} c="cap grey" />
        <Next d={1} t={<Glyph k="right" />} c="cap grey" />
      </R>
      <R c="a">
        <S t="WG">
          <Pick fr="Onde de l'oscillateur 2" p="waveB" t="WAVE" o={SHAPES("saw", "triangle", "organ", "metallic")} spread={150} />
          <F p="tune" t="COARSE" />
          <F p="detune" t="FINE" />
          <F p="unison" t="VOICES" />
        </S>
        <S t="PITCH ENV">
          <F p="glide" t="TIME" />
          <F p="semi" t="LEVEL" />
        </S>
        <S t="TVF" f={2}>
          <F p="cutoff" t="CUTOFF" />
          <F p="resonance" t="RESONANCE" />
          <F p="track" t="KEY FOLLOW" />
          <F p="hpf" t="HPF" />
          <F p="envDepth" t="ENV DEPTH" />
        </S>
        <S t="TVF ENV">
          <F p="fAttack" t="T1" />
          <F p="fDecay" t="T2" />
          <F p="fSustain" t="SUS" />
        </S>
        <S t="TVA ENV" f={2}>
          <F p="attack" t="T1" />
          <F p="aDecay" t="T2" />
          <F p="aSustain" t="SUS" />
          <F p="release" t="T4" />
        </S>
        <S t="LEVEL">
          <F p="volume" t="VOLUME" />
        </S>
      </R>
      <R c="b">
        <S t="LFO 1">
          <F p="lfoRate" t="RATE" />
          <B fr="Forme de la modulation" p="lfoShape" o={[LFO[0], LFO[2], LFO[3], LFO[4]]} c="col" b="cap grey" />
          <F p="toPitch" t="PITCH" />
          <F p="toCut" t="TVF" />
          <F p="toAmp" t="TVA" />
        </S>
        <S t="LFO 2">
          <F p="toMorph" t="WAVE" />
          <F p="toPan" t="PAN" />
        </S>
        <S t="TONE">
          <F p="morph" t="A / B" />
          <F p="sync" t="SYNC" />
          <F p="subLevel" t="SUB" />
          <F p="noiseLevel" t="NOISE" />
        </S>
        <S t="GROUP A">
          <F p="drive" t="DISTORTION" />
          <F p="eqLow" t="LOW" />
          <F p="eqMid" t="MID" />
          <F p="eqHigh" t="HIGH" />
        </S>
        <S t="GROUP B">
          <F p="chorus" t="CHORUS" />
          <F p="delay" t="DELAY" />
          <F p="reverb" t="REVERB" />
        </S>
      </R>
      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

export function Jp8000() {
  const u = useUnit();
  const s = useSounds();
  const p = u.p;
  const setArp = (m: "up" | "down" | "updown" | "random") => () => u.set({ arpMode: p.arpMode === m ? "off" : m });

  return (
    <div className="vf-b">
      <div className="vf-head">
        <div className="vf-id">
          <span className="vf-logo">JP-8000</span>
          <span className="vf-sub">ANALOG MODELING SYNTHESIZER</span>
        </div>
        <div className="vf-chips">
          
          <span className="vf-chip">49 KEYS</span>
          <span className="vf-chip">RIBBON CONTROL</span>
        </div>
      </div>

      <R c="a">
        <S t="LFO 1">
          <B fr="Forme de la modulation" p="lfoShape" o={[LFO[0], LFO[2], LFO[3], LFO[4]]} t="LFO" c="col" b="cap grey lamp" />
          <K p="lfoRate" t="RATE" />
          <K p="toMorph" t="FADE" />
        </S>
        <S t="RIBBON/PORTA">
          <K p="glide" t="TIME" />
        </S>
        <S t="OSC 1" f={2}>
          <Pick fr="Onde de l'oscillateur 1" p="wave" o={SHAPES("supersaw", "triangle", "formant", "square", "saw")} t="WAVEFORM" />
          <K p="unison" t="SUPER SAW" />
          <K p="detune" t="DETUNE" />
        </S>
        <S t="OSC 2">
          <Pick fr="Onde de l'oscillateur 2" p="waveB" o={SHAPES("square", "triangle", "saw", "supersaw")} t="WAVEFORM" />
          <K p="semi" t="RANGE" />
          <On p="sync" to={0.4} t="SYNC" c="cap grey lamp" />
        </S>
        <S t="OSC COMMON">
          <K p="morph" t="BALANCE" />
          <K p="xmod" t="X-MOD" />
          <On p="ring" to={0.5} t="RING" c="cap grey lamp" />
          <K p="toPitch" t="LFO DEPTH" />
        </S>
      </R>

      <R c="b">
        <S t="FILTER" f={3}>
          <K p="cutoff" t="CUTOFF FREQ" s="l" />
          <K p="resonance" t="RESONANCE" s="l" />
          <K p="track" t="KEY FOLLOW" />
          <K p="toCut" t="LFO DEPTH" />
          <K p="envDepth" t="ENV DEPTH" />
          <F p="fAttack" t="A" />
          <F p="fDecay" t="D" />
          <F p="fSustain" t="S" />
        </S>
        <S t="AMP" f={2}>
          <K p="volume" t="LEVEL" />
          <K p="toAmp" t="LFO DEPTH" />
          <K p="toPan" t="PAN" />
          <F p="attack" t="A" />
          <F p="aDecay" t="D" />
          <F p="aSustain" t="S" />
          <F p="release" t="R" />
        </S>
        <S t="TONE CONTROL">
          <K p="eqLow" t="BASS" />
          <K p="eqHigh" t="TREBLE" />
        </S>
        <S t="EFFECTS">
          <K p="chorus" t="MULTI-FX" />
          <K p="delay" t="DELAY" />
          <K p="reverb" t="REVERB" />
        </S>
      </R>

      <R c="c">
        <div className="vf-name">
          <span className="vf-mark">JP-8000</span>
        </div>
        <div className="vf-lcd">
          <span className="vf-lcd-main">{s.name}</span>
          <span className="vf-lcd-meta">PATCH {s.i + 1} / {s.n}</span>
        </div>
        <S t="NOISE">
          <K p="noiseLevel" t="LEVEL" />
          <K p="subLevel" t="SUB" />
        </S>
        <div className="vf-arp">
          <span className="vf-arp-t">ARPEGGIO</span>
          <div className="vf-arp-k">
            <Bt fr="UP" on={p.arpMode === "up"} go={setArp("up")} t="UP" c="cap grey lamp" />
            <Bt fr="DOWN" on={p.arpMode === "down"} go={setArp("down")} t="DOWN" c="cap grey lamp" />
            <Bt fr="U&D" on={p.arpMode === "updown"} go={setArp("updown")} t="U&D" c="cap grey lamp" />
            <Bt fr="RND" on={p.arpMode === "random"} go={setArp("random")} t="RND" c="cap grey lamp" />
          </div>
          <Pick fr="Vitesse de l'arpège" p="arpRate" o={[["1/4", "4"], ["3/16", "8."], ["1/8", "8"], ["1/16", "16"]]} t="RATE" />
          <Bt fr="HOLD" on={u.v.hold} go={() => { u.v.setHold(!u.v.hold); u.redo(); }} t="HOLD" c="cap grey lamp" />
        </div>
        <div className="vf-prog">
          <Prog n={12} from={0} b="cap grey lamp" label={(k) => k + 1} />
          <Next d={-1} t={<Glyph k="left" />} c="cap grey" />
          <Next d={1} t={<Glyph k="right" />} c="cap grey" />
        </div>
      </R>

      <R c="rib">
        <div className="vf-rib">
          <Ribbon />
        </div>
      </R>

      <R c="low">
        <Wheels a="BENDER" b="MOD" />
        <Keys />
      </R>
    </div>
  );
}

