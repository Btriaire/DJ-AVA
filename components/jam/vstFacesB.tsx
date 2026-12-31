"use client";
// Front panels 2/3: the large analog instruments, 1970 to 1981.
import { Glyph } from "../Icons";
import { B, Bt, F, Fv, G, K, Keys, Kv, Next, On, Patch, Pick, Prog, R, Ribbon, S, Sel, SHAPES, Meter, two, useSounds, useUnit, useVolumes, Wave, Waves, Wheels, type Choice, Seg } from "./vstFaceKit";
import { ADSR, FEET } from "./vstFacesA";

const LFO: Choice<"sine" | "triangle" | "square" | "saw" | "random">[] = [["saw", <Wave key="s" w="saw" />, "Dent de scie"], ["triangle", <Wave key="t" w="triangle" />, "Triangle"], ["square", <Wave key="q" w="square" />, "Carrée"], ["sine", <Wave key="i" w="organ" />, "Ronde"], ["random", <Wave key="r" w="metallic" />, "Au hasard, un palier à chaque tour"]];
const slides = (...k: [Parameters<typeof F>[0]["p"], string, string?][]) => k.map(([p, t, c]) => <F key={p + t} p={p} t={t} c={c} />);
// two lines of an instrument that shows its sounds with a number
const Led = () => { const s = useSounds(); return <div className="led7" title={s.name} aria-label={`Son ${s.i + 1} : ${s.name}`}><Seg t={s.i < 0 ? "--" : two(s.i + 1)} /></div>; };
const Tape = () => <div className="tape" title="Le son chargé">{useSounds().name}</div>; // a strip of white tape, as on stage

export function Prophet() {
  const vol = useVolumes(), u = useUnit();
  return (
    <div className="vf-b wood">
      <div className="vf-p">
        <R>
          <S t="POLY-MOD" c="box"><K p="xmod" t="FILT ENV" /><K p="ring" t="OSC B" /><On p="toMorph" to={0.35} t="PULSE W" c="sq lamp" /></S>
          <S t="OSCILLATOR A" c="box" f={2}><K p="octave" t="FREQUENCY" /><Waves o={[["saw"], ["square"], ["triangle"]]} b="sq lamp" t="SHAPE" /><K p="pwm" t="PULSE WIDTH" /><On p="sync" to={0.5} t="SYNC" c="sq lamp" /></S>
          <S t="MIXER" c="box"><Kv {...vol.a} t="OSC A" /><Kv {...vol.b} t="OSC B" /><K p="noiseLevel" t="NOISE" /></S>
          <S t="FILTER" c="box" f={2}><K p="cutoff" t="CUTOFF" /><K p="resonance" t="RESONANCE" /><K p="envDepth" t="ENV AMOUNT" /><On p="track" to={0.6} t="KEYBOARD" c="sq lamp" /></S>
        </R>
        <R>
          <S t="LFO" c="box"><K p="lfoRate" t="FREQUENCY" /><B p="lfoShape" fr="Forme de la modulation" b="sq lamp" t="SHAPE" o={LFO.slice(0, 3)} /></S>
          <S t="OSCILLATOR B" c="box" f={2}><K p="semi" t="FREQUENCY" /><K p="detune" t="FINE" /><B p="waveB" fr="Forme de l'oscillateur B" b="sq lamp" t="SHAPE" o={SHAPES("saw", "triangle", "square")} /></S>
          <S t="GLIDE" c="box"><K p="glide" t="RATE" /></S>
          <S t="UNISON" c="box"><On p="unison" to={5} t="" c="sq lamp" /><K p="drift" t="VINTAGE" /></S>
          <S t="FILTER ENVELOPE" c="box" f={2}><ADSR f /></S>
        </R>
        <R>
          <S t="WHEEL-MOD" c="box"><K p="toPitch" t="FREQ" /><K p="toCut" t="FILTER" /></S>
          <S t="PROGRAMMER" c="box" f={3}><Led /><Prog n={u.list.length > 8 ? 16 : 8} b="sq lamp pr" /></S>
          <S t="MASTER" c="box"><K p="tune" t="TUNE" /><K p="volume" t="VOLUME" /></S>
          <S t="AMPLIFIER" c="box" f={2}><ADSR /><K p="release" t="RELEASE" /></S>
        </R>
      </div>
      <R c="low"><Wheels /><Keys /><div className="plate"><b>prophet-5</b><small>polyphonic synthesizer</small></div></R>
    </div>
  );
}

export function Obxa() {
  const u = useUnit(), s = useSounds(), vol = useVolumes();
  return (
    <div className="vf-b wood">
      <div className="vf-p">
        <div className="logo"><b>OB-Xa</b><small>POLYPHONIC SYNTHESIZER</small></div>
        <R c="top">
          <S t="MANUAL"><K p="volume" t="VOLUME" /><K p="tune" t="MASTER TUNE" /></S>
          <S t="CONTROL"><K p="glide" t="PORTAMENTO" /><On p="unison" to={6} t="UNISON" c="sq lamp" /></S>
          <S t="MODULATION" f={2}><K p="lfoRate" t="LFO RATE" /><B p="lfoShape" c="col" fr="Forme de la modulation" b="sq lamp" o={[["sine", "SINE"], ["square", "SQUARE"], ["random", "S/H"]]} /><K p="toPitch" t="OSC 1-2" /><K p="toCut" t="FILTER" /><K p="pwmMod" t="PWM" /></S>
          <S t="OSCILLATORS" f={3}><K p="octave" t="FREQUENCY 1" /><Waves c="col" b="sq lamp" o={[["saw", "SAW"], ["square", "PULSE"], ["triangle", "TRI"]]} /><K p="pwm" t="PULSE WIDTH" /><G><On p="sync" to={0.45} t="SYNC" c="sq lamp" /><On p="xmod" to={0.35} t="F-ENV" c="sq lamp" /></G><K p="semi" t="FREQUENCY 2" /><K p="detune" t="DETUNE" /></S>
          <S t="FILTER" f={2}><K p="cutoff" t="FREQUENCY" /><K p="resonance" t="RESONANCE" /><K p="envDepth" t="MODULATION" /><G><Bt on={vol.a.n > 0.02} go={() => vol.a.set(vol.a.n > 0.02 ? 0 : 0.8)} t="OSC 1" fr="Oscillateur 1 dans le filtre" c="sq lamp" d="mix" /><Bt on={vol.b.n > 0.02} go={() => vol.b.set(vol.b.n > 0.02 ? 0 : 0.8)} t="OSC 2" fr="Oscillateur 2 dans le filtre" c="sq lamp" d="morph" /></G><G><On p="noiseLevel" to={0.25} t="NOISE" c="sq lamp" /><On p="track" to={0.7} t="TRACK" c="sq lamp" /></G></S>
          <S t="ENVELOPES" f={2}><div className="two"><em>FILTER</em><ADSR f /><em>LOUDNESS</em><ADSR /></div></S>
        </R>
        <R c="top bas">
          <S t="KEYBOARD"><Bt on={u.v.hold} go={() => { u.v.setHold(!u.v.hold); u.redo(); }} t="HOLD" fr="Tient les notes jouées" c="sq lamp" /><B p="octave" fr="Octave" b="sq lamp" o={[[-1, "DOWN"], [0, "NORMAL"], [1, "UP"]]} /></S>
          <S t="PROGRAMMER" f={4}><div className="vg"><div>{["A", "B", "C", "D"].map((x, k) => <Bt key={x} on={s.i >= 0 && Math.floor(s.i / 8) === k} go={() => s.at(k * 8) && s.go(k * 8)} t={x} fr={s.at(k * 8) ? `Groupe ${x}` : `Groupe ${x}, vide`} c="sq lamp" />)}</div></div><Prog from={Math.max(0, Math.floor(s.i / 8)) * 8} b="sq lamp" /></S>
          <S t="RELEASE"><K p="release" t="LOUDNESS" /></S>
        </R>
      </div>
      <R c="low"><Wheels a="PITCH" b="MODULATION" /><Keys /></R>
    </div>
  );
}

const TONES = ["STRINGS", "BRASS", "BELL", "FLUTE", "STRINGS 2", "HARP", "BASS", "PAD"], TAB = ["yellow", "yellow", "red", "red", "red", "white", "green", "green"];
export function Cs80() {
  const s = useSounds();
  return (
    <div className="vf-b">
      <R c="lev">
        <S t="VCO"><R>{slides(["pwmMod", "PWM", "white"], ["pwm", "PW", "white"], ["noiseLevel", "NOISE", "grey"])}</R><Waves b="tab grey" o={[["square"], ["saw"]]} /></S>
        <S t="VCF" f={2}><R>{slides(["hpf", "HPF", "green"], ["cutoff", "LPF", "red"], ["resonance", "RES L", "red"], ["envDepth", "AL", "grey"], ["fAttack", "A", "green"], ["fDecay", "D", "red"], ["fSustain", "S", "yellow"])}</R></S>
        <S t="VCA" f={2}><R>{slides(["subLevel", "SINE", "white"], ["volume", "LEVEL", "grey"], ["attack", "A", "green"], ["aDecay", "D", "red"], ["aSustain", "S", "yellow"], ["release", "R", "grey"])}</R></S>
        <S t="TOUCH RESPONSE"><R>{slides(["accent", "INITIAL", "white"], ["track", "BRILL", "green"])}</R></S>
        <div className="logo"><b>CS-80</b><small>POLYPHONIC SYNTHESIZER</small></div>
      </R>
      <R c="lev">
        <S t="SUB OSCILLATOR"><Pick p="lfoShape" fr="Forme de la modulation" t="FUNCTION" o={LFO} s="s" c="bar" spread={200} /><R>{slides(["lfoRate", "SPEED", "black"], ["toPitch", "VCO", "white"], ["toCut", "VCF", "green"], ["toAmp", "VCA", "grey"])}</R></S>
        <S t="RING MODULATOR"><R>{slides(["ring", "DEPTH", "red"], ["semi", "SPEED", "green"])}</R></S>
        <S t="FEET"><Pick p="octave" o={FEET.slice(0, 4)} fr="Octave" s="s" c="bar" /></S>
        <S t="MIX"><R>{slides(["morph", "I — II", "white"], ["detune", "DETUNE CH II", "grey"])}</R></S>
        <S t="TREMOLO / CHORUS"><On p="chorus" to={0.6} t="CHORUS" c="tab red" /><On p="toPan" to={0.5} t="TREMOLO" c="tab green" /></S>
        <S t="PORTAMENTO"><R>{slides(["glide", "TIME", "black"])}</R></S>
        <S t="TONE SELECTORS" f={3}><div className="tones">{Array.from({ length: Math.max(8, s.n) }, (_, k) => <button type="button" key={k} className={`vb tab ${TAB[k % 8]}`} aria-pressed={s.i === k} title={s.at(k)?.name} aria-label={`Son ${k + 1} : ${s.at(k)?.name ?? "vide"}`} disabled={!s.at(k)} onClick={() => s.go(k)}><span>{TONES[k % 8]}</span></button>)}</div><div className="lbl">{s.name}</div></S>
      </R>
      <Ribbon t="PORTAMENTO / GLISSANDO RIBBON" />
      <R c="low"><Keys from={36} to={84} /></R>
    </div>
  );
}

export function Solina() {
  const u = useUnit(), v = useVolumes(), s = useSounds(), put = (x: { n: number; set: (n: number) => void }) => x.set(x.n > 0.02 ? 0 : 0.8);
  return (
    <div className="vf-b wood">
      <div className="strip">
        <div className="plq"><b>SOLINA</b><small>STRING-ENSEMBLE</small></div>
        <div className="tabs" role="group" aria-label="Registres">
          <On p="subLevel" to={0.7} t="CONTRA BASS" fr="Contrebasse : une octave plus bas" c="flip red" />
          <Bt on={u.p.semi < 0} go={() => u.set({ semi: u.p.semi < 0 ? 0 : -12 })} t="CELLO" fr="Violoncelle : le deuxième rang descend d'une octave" c="flip red" d="semi" />
          <Bt on={v.b.n > 0.02} go={() => put(v.b)} t="VIOLA" fr="Alto : le deuxième rang de cordes" c="flip white" d="morph" />
          <Bt on={v.a.n > 0.02} go={() => put(v.a)} t="VIOLIN" fr="Violon : le premier rang de cordes" c="flip white" d="mix" />
          <On p="envDepth" to={2600} t="TRUMPET" fr="Trompette : le son s'ouvre à l'attaque" c="flip white" />
          <On p="resonance" to={5} t="HORN" fr="Cor : le timbre se resserre" c="flip white" />
        </div>
        <div className="sl"><F p="volume" h t="VOLUME" c="s" /><F p="attack" h t="CRESCENDO" c="s" /><F p="release" h t="SUSTAIN LENGTH" c="s" /></div>
        <div className="tabs"><On p="chorus" to={0.85} t="ENSEMBLE" fr="L'ensemble : trois retards qui tournent, c'est lui qui fait la Solina" c="flip red" /><On p="toPitch" to={0.25} t="VIBRATO" c="flip white" /></div>
        <div className="ks"><K p="cutoff" t="TONE" s="s" /><K p="tune" t="TUNE" s="s" /><K p="subLevel" t="BASS VOL" s="s" /><K p="noiseLevel" t="BOW" s="s" /></div>
        <i className="pwr" title="Sous tension" />
      </div>
      <R c="low"><Keys from={48} to={84} /></R>
      <div className="foot"><Prog n={Math.max(8, s.n)} b="pin" label={(k) => two(k + 1)} /><Tape /><Next d={-1} t={<Glyph k="left" />} c="pin" /><Next d={1} t={<Glyph k="right" />} c="pin" /></div>
    </div>
  );
}

const Grille = () => <i className="grille" aria-hidden="true" />;
export function Arp2600() {
  const vol = useVolumes();
  return (
    <div className="vf-b">
      <div className="vf-p">
        <R c="h">
          <S t="VOLTAGE CONTROLLED OSCILLATOR 1"><F p="octave" h t="INITIAL FREQUENCY" c="s" /><F p="tune" h t="FINE TUNE" c="s" /><Waves o={[["saw"], ["square"], ["triangle"]]} b="hole" t="WAVEFORM" /></S>
          <S t="VOLTAGE CONTROLLED OSCILLATOR 2"><F p="semi" h t="INITIAL FREQUENCY" c="s" /><F p="detune" h t="FINE TUNE" c="s" /><F p="pwm" h t="PULSE WIDTH" c="s" /></S>
          <S t="VOLTAGE CONTROLLED FILTER / RESONATOR"><F p="cutoff" h t="INITIAL FILTER FREQUENCY" c="s" /><F p="resonance" h t="RESONANCE" c="s" /><F p="glide" h t="PORTAMENTO" c="s" /></S>
        </R>
        <R c="v">
          <S t="NOISE"><F p="noiseLevel" t="LEVEL" c="s" /></S>
          <S t="VCO 1"><Fv {...vol.a} t="VCO 1" c="s" />{slides(["sync", "SYNC", "s"], ["xmod", "ADSR", "s"])}</S>
          <S t="VCO 2"><Fv {...vol.b} t="VCO 2" c="s" />{slides(["pwmMod", "PWM", "s"], ["ring", "RING MOD", "s"])}</S>
          <S t="VCO 3"><F p="subLevel" t="SUB" c="s" /></S>
          <S t="VCF">{slides(["track", "KYBD CV", "s"], ["envDepth", "ADSR", "s"], ["drive", "OVERLOAD", "s"])}</S>
          <S t="ENVELOPE · ADSR">{slides(["attack", "ATTACK", "s"], ["decay", "DECAY", "s"], ["sustain", "SUSTAIN", "s"], ["release", "RELEASE", "s"])}</S>
          <S t="VCA">{slides(["volume", "GAIN", "s"], ["accent", "TRIGGER", "s"])}</S>
          <S t="REVERB"><F p="reverb" t="MIX" c="s" /></S>
        </R>
        <div className="bas">
          <Grille />
          <Patch w={560} h={150} from={[[46, 38], [46, 106]]} to={[["toPitch", 0.3, 168, 38, "VCO FM"], ["toMorph", 0.5, 250, 38, "PWM"], ["toCut", 0.45, 332, 38, "VCF"], ["toAmp", 0.5, 414, 38, "VCA"], ["toPan", 0.6, 496, 38, "PAN"], ["xmod", 0.4, 168, 106, "VCO 2", 1], ["sync", 0.4, 250, 106, "SYNC", 1], ["envDepth", 2600, 332, 106, "VCF", 1]]}>
            {([["S/H OUT", 46], ["VCO FM", 168], ["PWM", 250], ["VCF", 332], ["VCA", 414], ["PAN", 496]] as [string, number][]).map(([t, x]) => <span key={t} style={{ left: `${(x / 560) * 100}%` }}>{t}</span>)}
            {([["ADSR", 46], ["VCO 2", 168], ["SYNC", 250], ["VCF", 332]] as [string, number][]).map(([t, x]) => <span key={t} style={{ left: `${(x / 560) * 100}%`, top: "46%" }}>{t}</span>)}
          </Patch>
          <div className="sh"><b>SAMPLE &amp; HOLD</b><F p="lfoRate" h t="RATE" c="s" /><B p="lfoShape" fr="Ce que le générateur envoie" b="hole" o={[LFO[4], LFO[0], LFO[2], LFO[3]]} /></div>
          <div className="name"><b>2600</b><Tape /><div><Next d={-1} t={<Glyph k="left" />} c="hole" /><Next d={1} t={<Glyph k="right" />} c="hole" /></div></div>
          <Grille />
        </div>
      </div>
      <R c="low"><Wheels a="BEND" b="LAG" /><Keys /></R>
    </div>
  );
}

export function Ms20() {
  const vol = useVolumes(), W = ["triangle", "saw", "square", "metallic"] as const, u = useUnit(), v = u.v;
  return (
    <div className="vf-b">
      <R c="top">
        <div className="knobs">
          <R>
            <S t="VCO 1"><Pick p="wave" o={SHAPES(...W)} fr="Forme de l'oscillateur 1" t="WAVE FORM" spread={150} /><K p="pwm" t="PW" /><Pick p="octave" o={FEET.slice(0, 4)} fr="Octave" t="SCALE" spread={150} /></S>
            <S t="VCO MIXER"><Kv {...vol.a} t="VCO 1 LEVEL" /><Kv {...vol.b} t="VCO 2 LEVEL" /></S>
            <S t="HIGHPASS FILTER"><K p="hpf" t="CUTOFF FREQUENCY" /></S>
            <S t="LOWPASS FILTER"><K p="cutoff" t="CUTOFF FREQUENCY" /><K p="resonance" t="PEAK" /></S>
            <S t="VCA"><K p="volume" t="VOLUME" /></S>
          </R>
          <R>
            <S t="VCO 2"><Pick p="waveB" o={SHAPES(...W)} fr="Forme de l'oscillateur 2" t="WAVE FORM" spread={150} /><K p="semi" t="PITCH" /><On p="ring" to={0.7} t="RING" c="tog" /></S>
            <S t="FREQUENCY MODULATION"><K p="toPitch" t="MG / T.EXT" /><K p="xmod" t="EG 1 / EXT" /></S>
            <S t="CUTOFF FREQUENCY MODULATION"><K p="toCut" t="MG / T.EXT" /><K p="envDepth" t="EG 2 / EXT" /></S>
            <S t="MG"><Pick p="lfoShape" o={[LFO[0], LFO[1], LFO[2], LFO[4]]} fr="Forme du générateur lent" t="WAVE FORM" spread={150} /><K p="lfoRate" t="FREQUENCY" /></S>
          </R>
          <R>
            <S t="MASTER"><K p="tune" t="TUNE" /><K p="glide" t="PORTAMENTO" /></S>
            <S t="EG 1"><K p="fAttack" t="ATTACK" /><K p="fDecay" t="RELEASE" /></S>
            <S t="EG 2"><ADSR /><K p="release" t="RELEASE" /></S>
          </R>
        </div>
        <div className="field">
          <div className="hd"><b>MS-20</b><small>MONOPHONIC SYNTHESIZER</small></div>
          <Patch w={330} h={250} from={[[52, 58], [52, 138]]} to={[["toPitch", 0.35, 160, 58, "VCO 1+2 CV IN"], ["toCut", 0.5, 262, 58, "VCF CUTOFF IN"], ["toMorph", 0.5, 160, 138, "PW IN"], ["toAmp", 0.6, 262, 138, "INITIAL GAIN"], ["toPan", 0.6, 262, 212, "PAN IN"], ["envDepth", 3000, 160, 212, "EG TO CUTOFF", 1], ["xmod", 0.4, 52, 212, "EG TO VCO", 1]]}>
            <svg className="print" viewBox="0 0 330 250" aria-hidden="true"><path d="M52 58H262M52 138H262M52 138V212M106 138V212H160M262 138V212" /><rect x="22" y="8" width="60" height="22" /><rect x="130" y="8" width="60" height="22" /><rect x="232" y="8" width="60" height="22" /><g textAnchor="middle"><text x="52" y="23">MG OUT</text><text x="160" y="23">VCO 1+2</text><text x="262" y="23">CUTOFF</text><text x="52" y="114">EG OUT</text><text x="160" y="164">PW</text><text x="262" y="164">GAIN</text><text x="262" y="238">PAN</text><text x="160" y="196">EG · VCF</text><text x="52" y="238">EG · VCO</text></g></svg>
          </Patch>
          <div className="esp"><em>EXTERNAL SIGNAL PROCESSOR</em><K p="drive" t="SIGNAL LEVEL" /><K p="noiseLevel" t="NOISE" /></div>
        </div>
      </R>
      <R c="low"><Wheels a="BEND" b="WHEEL" /><Keys /><div className="sel"><Tape /><div><Next d={-1} t={<Glyph k="left" />} c="tog" /><Next d={1} t={<Glyph k="right" />} c="tog" /><Bt on={v.hold} go={() => { v.setHold(!v.hold); u.redo(); }} t="HOLD" fr="Tient les notes" c="tog" /></div></div></R>
    </div>
  );
}

export function Buchla() {
  const u = useUnit(), v = u.v, s = useSounds();
  return (
    <div className="vf-b">
      <div className="lid">
        <div className="logo"><b>208</b><small>STORED PROGRAM SOUND SOURCE</small></div>
        <S t="SEQUENTIAL VOLTAGE SOURCE" f={2}>{[0, 1, 2, 3, 4].map((k) => { const c = v.steps[k * 3]; return <Fv key={k} n={c.degree / 6} steps={6} set={(n) => { v.setStep(k * 3, { degree: Math.round(n * 6), active: true }); u.redo(); }} say={c.active ? `degré ${c.degree + 1} de la gamme` : "muet"} fr={`Palier ${k + 1} : la note du pas ${k * 3 + 1}`} t={k + 1} c="red" d="steps" />; })}<Bt on={v.seqOn} go={() => { v.toggleSeq(); u.redo(); }} t="RUN" fr="Lance le motif" c="btn lamp" /></S>
        <S t="PULSER">{slides(["lfoRate", "PERIOD", "orange"])}<i className="eye" data-on={v.seqOn || undefined} /></S>
        <S t="ENVELOPE GENERATOR">{slides(["attack", "ATTACK", "yellow"], ["sustain", "SUSTAIN", "yellow"], ["decay", "DECAY", "yellow"], ["release", "RELEASE", "yellow"])}</S>
        <S t="MODULATION OSCILLATOR">{slides(["semi", "FREQUENCY", "green"], ["ring", "AM", "green"], ["xmod", "FM", "green"])}</S>
        <S t="COMPLEX OSCILLATOR" f={2}><K p="tune" t="PITCH" s="l" /><F p="morph" t="SHAPE" c="blue" /><F p="drive" t="TIMBRE" c="blue" /><F p="envDepth" t="MODULATION" c="blue" /><B p="wave" c="col" fr="Forme de l'onde" b="btn lamp" o={SHAPES("triangle", "square", "saw")} /></S>
      </div>
      <div className="easel">
        <S t="DUAL LO PASS GATE"><F p="cutoff" t="LEVEL 1" c="white" /><F p="subLevel" t="LEVEL 2" c="white" /><G><K p="reverb" t="REVERB" /><K p="volume" t="MASTER" /></G></S>
        <Patch w={600} h={156} from={[[48, 34], [48, 108]]} to={[["toPitch", 0.3, 170, 34, "PITCH"], ["toMorph", 0.6, 262, 34, "WAVE SHAPE"], ["toCut", 0.5, 354, 34, "GATE 1"], ["toAmp", 0.6, 446, 34, "GATE 2"], ["toPan", 0.7, 538, 34, "PAN"], ["xmod", 0.35, 170, 108, "PITCH", 1], ["envDepth", 3000, 354, 108, "GATE 1", 1]]}>
          {([["PULSER", 48], ["PITCH", 170], ["SHAPE", 262], ["GATE 1", 354], ["GATE 2", 446], ["PAN", 538]] as [string, number][]).map(([t, x]) => <span key={t} style={{ left: `${(x / 600) * 100}%` }}>{t}</span>)}
          {([["ENVELOPE", 48], ["PITCH", 170], ["GATE 1", 354]] as [string, number][]).map(([t, x]) => <span key={t} style={{ left: `${(x / 600) * 100}%`, top: "48%" }}>{t}</span>)}
        </Patch>
        <G c="pre"><div className="tape">{s.name}</div><div><Next d={-1} t={<Glyph k="left" />} c="btn" /><Next d={1} t={<Glyph k="right" />} c="btn" /></div></G>
        <Meter c="nd" />
      </div>
      <div className="touch"><G><K p="glide" t="PORTAMENTO" s="s" /><K p="octave" t="TRANSPOSE" s="s" /></G><Keys from={48} to={76} only="touch" /></div>
    </div>
  );
}

export function Jupiter8() {
  const u = useUnit(), v = u.v, s = useSounds(), arp = (m: "up" | "down" | "updown" | "random") => u.set({ arpMode: u.p.arpMode === m ? "off" : m });
  return (
    <div className="vf-b">
      <div className="hd"><b>JUPITER-8</b><span>{s.name}</span></div>
      <R c="top">
        <S t="ARPEGGIO"><Pick p="arpRate" fr="Vitesse de l'arpège" t="RATE" s="s" spread={150} o={[["1/4", "4"], ["3/16", "8."], ["1/8", "8"], ["1/16", "16"]]} /></S>
        <S t="LFO">{slides(["lfoRate", "RATE"])}<B p="lfoShape" c="col" fr="Forme de la modulation" b="sw" o={[LFO[3], LFO[0], LFO[2], LFO[4]]} /></S>
        <S t="VCO MODULATOR">{slides(["toPitch", "LFO"], ["xmod", "ENV-1"], ["pwm", "PULSE W"], ["pwmMod", "PWM"])}</S>
        <S t="VCO-1">{slides(["ring", "CROSS MOD"])}<Pick p="octave" o={FEET.slice(1, 5)} fr="Octave" t="RANGE" s="s" spread={150} /><Pick p="wave" o={SHAPES("triangle", "saw", "square", "supersaw")} fr="Forme de l'oscillateur 1" t="WAVEFORM" s="s" spread={150} /></S>
        <S t="VCO-2"><On p="sync" to={0.4} t="SYNC" c="sw" /><K p="semi" t="RANGE" s="s" /><K p="detune" t="FINE TUNE" s="s" /><Pick p="waveB" o={SHAPES("triangle", "saw", "square", "metallic")} fr="Forme de l'oscillateur 2" t="WAVEFORM" s="s" spread={150} /></S>
        <S t="SOURCE MIX"><K p="morph" t="VCO-1 / VCO-2" s="s" /><K p="subLevel" t="SUB" s="s" /></S>
        <S t="HPF">{slides(["hpf", "FREQ"])}</S>
        <S t="VCF" f={2}>{slides(["cutoff", "CUTOFF"], ["resonance", "RES"], ["envDepth", "ENV"], ["toCut", "LFO"], ["track", "KEY FLW"])}</S>
        <S t="VCA">{slides(["volume", "LEVEL"], ["toAmp", "LFO"])}</S>
        <S t="ENV-1">{slides(["fAttack", "A"], ["fDecay", "D"], ["fSustain", "S"])}</S>
        <S t="ENV-2">{slides(["attack", "A"], ["aDecay", "D"], ["aSustain", "S"], ["release", "R"])}</S>
      </R>
      <R c="bas">
        <div className="vg"><span className="vk-t">ARPEGGIO MODE</span><div>{([["up", "UP"], ["down", "DOWN"], ["updown", "U & D"], ["random", "RND"]] as ["up" | "down" | "updown" | "random", string][]).map(([m, t]) => <Bt key={m} on={u.p.arpMode === m} go={() => arp(m)} t={t} fr={`Arpège ${t}`} c="cap yellow" d="arpMode" />)}</div></div>
        <div className="vg"><span className="vk-t">ASSIGN MODE</span><div><Bt on={u.p.unison > 3} go={() => u.set({ unison: u.p.unison > 3 ? 1 : 6 })} t="UNISON" fr="Toutes les voix sur la même note" c="cap orange" d="unison" /><Bt on={v.hold} go={() => { v.setHold(!v.hold); u.redo(); }} t="HOLD" fr="Tient les notes" c="cap orange" /></div></div>
        <Led />
        <Prog n={Math.min(16, Math.max(8, s.n))} b="cap" c="pt" label={(k) => k + 1} />
        <div className="vg"><span className="vk-t">EFFECT</span><div><On p="chorus" to={0.5} t="CHORUS" c="cap green" /><On p="reverb" to={0.3} t="HALL" c="cap green" /></div></div>
      </R>
      <R c="low"><Wheels a="BENDER" b="LFO" /><Keys /></R>
    </div>
  );
}
export { LFO, slides, Led, Tape, Sel };
