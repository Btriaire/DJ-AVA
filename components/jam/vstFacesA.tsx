"use client";
// Front panels 1/3: the classics with knobs and sliders. Each is laid out like its original, with its own names; what a name does is said in French.
import { Glyph } from "../Icons";
import { useState } from "react";
import type { NumKey } from "@/lib/vstControls";
import { PATTERN_PRESETS, type PatternPresetId, type StepPresetCell } from "@/lib/vstPresets";
import { B, Bt, F, G, K, Keys, Kv, nameOf, Next, On, Pick, Prog, R, S, Sel, SHAPES, two, useParam, useSounds, useUnit, useVolumes, Wave, Waves, Wheels, type Choice, Seg } from "./vstFaceKit";

export const FEET: Choice<number>[] = [[-2, "32'", "32 pieds, deux octaves plus bas"], [-1, "16'", "16 pieds, une octave plus bas"], [0, "8'", "8 pieds"], [1, "4'", "4 pieds, une octave plus haut"], [2, "2'", "2 pieds, deux octaves plus haut"]];
export const ADSR = ({ f, s }: { f?: boolean; s?: "s" | "m" }) => <>{([["ATTACK", f ? "fAttack" : "attack"], ["DECAY", f ? "fDecay" : "aDecay"], ["SUSTAIN", f ? "fSustain" : "aSustain"]] as [string, NumKey][]).map(([t, p]) => <K key={t} p={p} t={t} s={s} />)}</>;

export function Juno() {
  const s = useSounds(), [bank, setBank] = useState(Math.max(0, Math.floor(s.i / 8))), banks = Math.max(1, Math.ceil(s.n / 8));
  return (
    <div className="vf-b">
      <R c="top">
        <S t="LFO"><F p="lfoRate" t="RATE" /></S>
        <S t="DCO" f={3}>
          <B p="octave" fr="Octave" c="col" b="cream lamp" t="RANGE" o={[[-1, "16'"], [0, "8'"], [1, "4'"]]} />
          <F p="toPitch" t="LFO" /><F p="pwm" t="PWM" /><Waves c="col" b="cream lamp" o={[["square"], ["saw"]]} /><F p="subLevel" t="SUB" /><F p="noiseLevel" t="NOISE" />
        </S>
        <S t="HPF"><F p="hpf" t="FREQ" /></S>
        <S t="VCF" f={3}><F p="cutoff" t="FREQ" /><F p="resonance" t="RES" /><F p="envDepth" t="ENV" /><F p="toCut" t="LFO" /><F p="track" t="KYBD" /></S>
        <S t="VCA"><F p="volume" t="LEVEL" /></S>
        <S t="ENV" f={2}><F p="attack" t="A" /><F p="decay" t="D" /><F p="sustain" t="S" /><F p="release" t="R" /></S>
        <S t="CHORUS"><B p="chorus" fr="Chorus" c="col" b="cream lamp" o={[[0, "OFF"], [0.45, "I"], [0.75, "II"]]} /></S>
      </R>
      <R c="mid">
        <div className="vg bank"><span className="vk-t">BANK</span><div>{Array.from({ length: banks }, (_, k) => <Bt key={k} on={bank === k} go={() => setBank(k)} t={k + 1} fr={`Banque ${k + 1}`} c="blue" />)}</div></div>
        <Prog from={bank * 8} n={8} b="blue" c="patch" />
        <div className="led7" aria-label={`Son ${s.i + 1}`}><Seg t={s.i < 0 ? "--" : `${Math.floor(s.i / 8) + 1}${(s.i % 8) + 1}`} /></div>
        <Next d={-1} t={<Glyph k="left" />} c="cream" /><Next d={1} t={<Glyph k="right" />} c="orange" />
        <div className="logo"><b>JUNO-106</b><small>PROGRAMMABLE POLYPHONIC SYNTHESIZER</small></div>
      </R>
      <R c="low"><Wheels a="BENDER" b="LFO" /><Keys /></R>
    </div>
  );
}

export function Moog() {
  const vol = useVolumes(), u = useUnit(), k1 = u.p.track, W = ["triangle", "saw", "supersaw", "square", "formant", "metallic"] as const;
  return (
    <div className="vf-b wood">
      <div className="vf-p">
        <R>
          <S t="CONTROLLERS"><G><K p="tune" t="TUNE" s="l" /></G><G><K p="glide" t="GLIDE" /><K p="toPitch" t="MODULATION MIX" /></G></S>
          <S t="OSCILLATOR BANK" f={2}>
            <div className="bank3">
              <b>OSCILLATOR-1</b><Pick p="octave" o={FEET} t="RANGE" fr="Octave" c="bar" /><span /><Pick p="wave" o={SHAPES(...W)} t="WAVEFORM" fr="Forme d'onde de l'oscillateur 1" c="bar" spread={225} />
              <b>OSCILLATOR-2</b><K p="semi" t="FREQUENCY" /><K p="detune" t="FINE" /><Pick p="waveB" o={SHAPES(...W)} t="WAVEFORM" fr="Forme d'onde de l'oscillateur 2" c="bar" spread={225} />
              <b>OSCILLATOR-3</b><K p="lfoRate" t="LO FREQUENCY" /><On p="toMorph" to={0.4} t="OSC-3 CONTROL" c="rock orange" /><Pick p="lfoShape" t="WAVEFORM" fr="Forme de la modulation lente" c="bar" o={[["triangle", <Wave key="t" w="triangle" />, "Triangle"], ["saw", <Wave key="s" w="saw" />, "Scie"], ["square", <Wave key="q" w="square" />, "Carrée"], ["random", <Wave key="r" w="metallic" />, "Hasard"], ["sine", <Wave key="i" w="organ" />, "Ronde"]]} />
            </div>
          </S>
          <S t="MIXER">
            <div className="mix5">
              <Kv {...vol.a} t="OSC-1" /><Bt on={vol.a.n > 0.02} go={() => vol.a.set(vol.a.n > 0.02 ? 0 : 0.8)} t="ON" fr="Oscillateur 1" c="rock blue" d="mix" />
              <Kv {...vol.b} t="OSC-2" /><Bt on={vol.b.n > 0.02} go={() => vol.b.set(vol.b.n > 0.02 ? 0 : 0.8)} t="ON" fr="Oscillateur 2" c="rock blue" d="morph" />
              <K p="subLevel" t="OSC-3" /><On p="subLevel" to={0.6} t="ON" c="rock blue" />
              <K p="noiseLevel" t="NOISE" /><On p="noiseLevel" to={0.3} t="ON" c="rock blue" />
              <K p="drive" t="EXTERNAL INPUT" /><i className="lamp-o" data-on={u.p.drive > 0.35 || undefined} title="Surcharge : l'entrée externe reboucle la sortie" />
            </div>
          </S>
          <S t="MODIFIERS" f={2}>
            <div className="mod">
              <G c="rocks"><On p="toCut" to={0.35} t="FILTER MODULATION" c="rock orange" /><Bt on={k1 % 0.66 > 0.2} go={() => u.set({ track: k1 % 0.66 > 0.2 ? k1 - 0.33 : k1 + 0.33 })} t="KEYBOARD CONTROL 1" fr="Le filtre suit le clavier, d'un tiers" c="rock orange" d="track" /><Bt on={k1 > 0.6} go={() => u.set({ track: k1 > 0.6 ? k1 - 0.66 : k1 + 0.66 })} t="KEYBOARD CONTROL 2" fr="Le filtre suit le clavier, de deux tiers" c="rock orange" d="track" /></G>
              <div><em>FILTER</em><R><K p="cutoff" t="CUTOFF FREQUENCY" /><K p="resonance" t="EMPHASIS" /><K p="envDepth" t="AMOUNT OF CONTOUR" /></R><R><ADSR f /></R></div>
              <div><em>LOUDNESS CONTOUR</em><R><ADSR /></R></div>
            </div>
          </S>
          <S t="OUTPUT"><G><K p="volume" t="VOLUME" s="l" /><K p="release" t="FINAL DECAY" /></G><i className="lamp-r" data-on title="Sous tension" /></S>
        </R>
      </div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}

const ACID: PatternPresetId[] = ["acid", "rolling", "offbeat", "pulse", "trance", "dm_jcge", "dm_enjoy", "house"];
export function Tb303() {
  const u = useUnit(), v = u.v, i = u.write >= 0 ? u.write : 0, step = v.steps[i], edit = (x: Partial<StepPresetCell>) => { v.setStep(i, x); u.redo(); }, same = ACID.findIndex((id) => PATTERN_PRESETS[id].steps.every((c, k) => c.active === v.steps[k].active && (!c.active || c.degree === v.steps[k].degree)));
  const deck = v.activeDeck(), led = u.v.activeDeck()?.playing ? Math.round(v.bpm()) : Math.round(v.freeBpm), hop = (d: number) => u.setWrite((((u.write < 0 ? 0 : u.write + d) % 16) + 16) % 16);
  return (
    <div className="vf-b t3">
      <div className="t3-body">
        <div className="t3-face">
          <div className="t3-screw t3-s1" />
          <div className="t3-screw t3-s2" />
          <div className="t3-screw t3-s3" />
          <div className="t3-screw t3-s4" />

          <div className="t3-top">
            <div className="t3-wave">
              <div className="t3-brand">
                <b>TB-303</b>
                <span>BASS LINE</span>
              </div>
              <span className="t3-cap">WAVEFORM</span>
              <B
                p="wave"
                fr="Forme d'onde"
                b="t3-waveb"
                o={[
                  ["saw", <Wave key="s" w="saw" />, "Dent de scie"],
                  ["square", <Wave key="q" w="square" />, "Carrée"],
                ]}
              />
            </div>

            <div className="t3-knobs">
              <K p="tune" t="TUNING" s="m" />
              <K p="cutoff" t="CUT OFF FREQ" s="l" />
              <K p="resonance" t="RESONANCE" s="l" />
              <K p="envDepth" t="ENV MOD" s="m" />
              <K p="decay" t="DECAY" s="m" />
              <K p="accent" t="ACCENT" s="m" />
            </div>

            <div className="t3-aux">
              <Kv
                n={(led - 60) / 130}
                set={(n) => {
                  v.setFreeBpm(Math.round(60 + n * 130));
                  u.redo();
                }}
                say={deck?.playing ? `${led} BPM, celui de la platine` : `${led} BPM`}
                fr="Tempo de la machine quand aucune platine ne joue"
                t="TEMPO"
                s="l"
                d="freeBpm"
              />
              <K p="volume" t="VOLUME" s="m" />
            </div>
          </div>

          <S t="SEQUENCER" c="t3-seq">
            <div className="t3-mid">
              <div className="t3-mid-head">
                <span className="t3-engraved t3-pattern-title">PATTERN</span>
                <div className="t3-sel">
                  <Sel
                    v={same < 0 ? 0 : same}
                    o={ACID.map((id, k) => [k, k + 1, PATTERN_PRESETS[id].label] as Choice<number>)}
                    set={(k) => {
                      v.loadPatternPreset(ACID[k]);
                      u.redo();
                    }}
                    t="PATT. GROUP"
                    fr="Motif de départ"
                    c="bar"
                    s="m"
                    spread={250}
                    d="pattern"
                  />
                </div>
                <div className="t3-sel">
                  <Sel
                    v={u.write >= 0 ? 1 : 0}
                    o={[
                      [0, "PLAY", "Les touches jouent"],
                      [1, "WRITE", "Chaque touche écrit un pas"],
                    ]}
                    set={(k) => u.setWrite(k ? 0 : -1)}
                    t="MODE"
                    fr="Mode du séquenceur"
                    c="bar"
                    s="m"
                    spread={70}
                  />
                </div>
              </div>

              <div className="t3-steps-row">
                <div className="t3-steps" role="group" aria-label="Pas du motif">
                  {v.steps.map((c, k) => (
                    <button
                      key={k}
                      type="button"
                      data-step={k}
                      data-on={c.active || undefined}
                      data-at={k === u.write || undefined}
                      aria-label={`Pas ${k + 1}${k === i ? ", courant" : ""}${c.active ? ", actif" : ""}`}
                      title={`Pas ${k + 1}`}
                      onClick={() => u.setWrite(k)}
                    />
                  ))}
                </div>
                <Bt
                  on={v.seqOn}
                  go={() => { v.toggleSeq(); u.redo(); }}
                  fr="Lance ou arrête le séquenceur"
                  t="RUN/STOP"
                  c="key lamp t3-run"
                />
              </div>
            </div>

            <div className="t3-controls">
              <R c="t3-btn-row">
                <Bt
                  on={false}
                  go={() => { v.clearSteps(); u.redo(); }}
                  fr="Efface le motif"
                  t="PATTERN CLEAR"
                  c="key t3-clear"
                />
                <Bt
                  on={u.write >= 0}
                  go={() => u.setWrite(u.write >= 0 ? -1 : 0)}
                  fr="Mode de hauteur"
                  t="PITCH MODE"
                  c="key t3-pitch"
                />
                <Bt
                  on={false}
                  go={() => hop(1)}
                  fr="Pas suivant"
                  t="STEP"
                  c="key t3-step"
                />
                <Bt
                  on={false}
                  go={() => hop(-1)}
                  fr="Pas précédent"
                  t="BACK"
                  c="key t3-back"
                />
                <Bt
                  on={false}
                  go={() => { v.inventPattern(); u.redo(); }}
                  fr="Écrit un nouveau motif"
                  t="WRITE/NEXT"
                  c="key t3-write"
                />
              </R>
              <R c="t3-btn-row">
                <Bt
                  on={false}
                  go={() => u.set({ octave: Math.max(-2, u.p.octave - 1) })}
                  fr="Octave inférieure"
                  t="DOWN"
                  c="key t3-oct"
                />
                <Bt
                  on={false}
                  go={() => u.set({ octave: Math.min(2, u.p.octave + 1) })}
                  fr="Octave supérieure"
                  t="UP"
                  c="key t3-oct"
                />
                <Bt
                  on={step.accent}
                  go={() => edit({ accent: !step.accent })}
                  fr="Accent du pas"
                  t="ACCENT"
                  c="key lamp t3-acc"
                />
                <Bt
                  on={step.slide}
                  go={() => edit({ slide: !step.slide })}
                  fr="Glissando du pas"
                  t="SLIDE"
                  c="key lamp t3-slide"
                />
                <Bt
                  on={step.active}
                  go={() => edit({ active: !step.active })}
                  fr="Note ou silence"
                  t="NOTE/REST"
                  c="key lamp t3-note"
                />
              </R>
            </div>
          </S>

          <div className="t3-trim" />
        </div>

        <div className="t3-keybed">
          <Keys from={48} to={60} c="acid" label={() => <i />} />
        </div>
      </div>
    </div>
  );
}

const DX: [NumKey, string][] = [["fmRatio", "FREQ COARSE"], ["fmIndex", "OUTPUT LEVEL"], ["fmDecay", "EG RATE"], ["tine", "OP 4 LEVEL"], ["detune", "DETUNE"], ["octave", "TRANSPOSE"], ["attack", "ATTACK"], ["decay", "DECAY"], ["sustain", "SUSTAIN"], ["release", "RELEASE"], ["lfoRate", "LFO SPEED"], ["toPitch", "PITCH MOD"], ["toAmp", "AMP MOD"], ["toMorph", "MOD SENS."], ["cutoff", "BRILLIANCE"], ["track", "KEY SCALE"]];
export function Dx7() {
  const u = useUnit(), s = useSounds(), [k, setK] = useState<NumKey>("fmIndex"), { n, say, fr, set, home, steps } = useParam(k), label = DX.find(([x]) => x === k)![1], hop = (d: number) => set(Math.max(0, Math.min(1, n + d * (steps ? 1 / steps : 0.02)))), lit = Math.min(1, u.p.fmIndex / 500);
  return (
    <div className="vf-b">
      <R c="top">
        <G c="cs"><F p="volume" t="VOLUME" /><div className="vf-f"><span className="vf-r" data-v={say}><input type="range" className="fd-v" min={0} max={1000} value={Math.round(n * 1000)} title={`${label} : ${say}`} aria-label={`DATA ENTRY : ${fr}`} aria-valuetext={say} onChange={(e) => set(+e.target.value / 1000)} onDoubleClick={home} /></span><span className="vk-t">DATA ENTRY</span></div><div className="ny"><Bt go={() => hop(-1)} t="NO −1" fr={`${label} : un peu moins`} c="mem teal" /><Bt go={() => hop(1)} t="YES +1" fr={`${label} : un peu plus`} c="mem teal" /></div></G>
        <G c="scr"><div className="led7"><Seg t={two(s.i + 1)} /></div><div className="lcd" aria-live="polite"><b>{nameOf(u)}</b><span>{label} = {say}</span></div></G>
        <svg className="algo" viewBox="0 0 176 74" role="img" aria-label="Algorithme : l'opérateur 2 module le 1, le 4 module le 3"><text x="0" y="9">ALGORITHM</text><g fill="none" stroke="currentColor"><path d="M34 38v10M94 38v10M34 64v7H94V64" /><path d="M46 21h9v-7H34v8" /><rect x="22" y="48" width="24" height="16" /><rect x="82" y="48" width="24" height="16" /></g><rect x="22" y="22" width="24" height="16" fill="currentColor" fillOpacity={0.15 + lit * 0.5} stroke="currentColor" /><rect x="82" y="22" width="24" height="16" fill="currentColor" fillOpacity={0.15 + u.p.tine * 0.5} stroke="currentColor" /><g textAnchor="middle"><text x="34" y="34">2</text><text x="94" y="34">4</text><text x="34" y="60">1</text><text x="94" y="60">3</text></g><text x="120" y="34">× {u.p.fmRatio.toFixed(2)}</text><text x="120" y="60">× 1.00</text></svg>
        <div className="logo"><b>DX7</b><small>DIGITAL PROGRAMMABLE ALGORITHM SYNTHESIZER</small></div>
      </R>
      <div className="mems">
        <div className="mrow" role="group" aria-label="Les sons">{Array.from({ length: 16 }, (_, i) => { const x = s.at(i); return <span key={i}><small>{i + 1}</small><button type="button" className="vb mem teal" disabled={!x} aria-pressed={s.i === i} title={x?.name} aria-label={x ? `Son ${i + 1} : ${x.name}` : `${i + 1}, vide`} onClick={() => s.go(i)} /><em>{x?.name.replace(/^(?:ACW|DM) · /, "") ?? ""}</em></span>; })}</div>
        <div className="mrow edit" role="group" aria-label="Les réglages">{DX.map(([p, t], i) => <Mem key={p} p={p} t={t} n={i + 17} on={k === p} pick={() => setK(p)} />)}</div>
      </div>
      <R c="low"><Wheels a="PITCH" b="MODULATION" /><Keys /></R>
    </div>
  );
}
function Mem({ p, t, n, on, pick }: { p: NumKey; t: string; n: number; on: boolean; pick: () => void }) {
  const x = useParam(p);
  return <span><small>{n}</small><button type="button" className={`vb mem ${n > 26 ? "pink" : "teal"}`} aria-pressed={on} data-p={p} title={`${x.fr} · ${x.say}. Le curseur DATA ENTRY le règle.`} aria-label={`${t} : ${x.say}`} onClick={pick} /><em>{t}</em><b>{x.say}</b></span>;
}
