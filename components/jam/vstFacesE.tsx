"use client";
// The rack of Reason: Subtractor, Malström, Thor, NN-XT, Europa, Grain, Humana. Each unit is screwed between two ears, as in the program.
import { Glyph } from "../Icons";
import type { ReactNode } from "react";
import type { Patch } from "@/lib/vstModels";
import { controlOf, type NumKey } from "@/lib/vstControls";
import type { VstParams, WaveTableId } from "@/lib/vstPresets";
import { B, Bt, Curve, Env, F, Fv, K, Keys, Kv, Menu, Meter, Mountains, NAMES, Next, On, Pad2, Scope, SHAPES, two, useMacro, useParam, useSounds, useUnit, useVolumes, Wave, Wheels, type Choice, type Look, Seg } from "./vstFaceKit";
import { LFO } from "./vstFacesB";
import { cssv, MODES } from "./vstFacesC";

// ---------- what the seven share ----------
const Rack = ({ children }: { children: ReactNode }) => <div className="vf-b rk"><i className="ear" aria-hidden="true" /><div className="rk-in">{children}</div><i className="ear" aria-hidden="true" /></div>;
const Low = () => <div className="vr low"><Wheels /><Keys /></div>;
const Name = () => { const s = useSounds(); return <div className="pn"><span>{s.name}</span><Next d={-1} t={<Glyph k="up" />} c="ud" /><Next d={1} t={<Glyph k="down" />} c="ud" /></div>; };
const Strip = () => { const s = useSounds(); return <span className="tape papr">{s.name.replace(/^(?:ACW|DM) · /, "")}</span>; };
// a number behind red glass, two arrows beside it
const Led = ({ p, t, by = 0 }: { p: NumKey; t: string; by?: number }) => {
  const x = useParam(p), u = useUnit(), v = u.p[p] as number, d = 1 / (x.steps || by || 20), go = (k: number) => x.set(Math.max(0, Math.min(1, x.n + k * d)));
  return <div className="ld" data-v={x.say}><div><output title={`${x.fr} · ${x.say}`}><Seg t={x.steps || Math.abs(v) >= 10 ? String(Math.round(v)) : v.toFixed(1)} /></output><span><Bt go={() => go(1)} t={<Glyph k="up" />} fr={`${x.fr} : plus`} c="ud" d={p} /><Bt go={() => go(-1)} t={<Glyph k="down" />} fr={`${x.fr} : moins`} c="ud" d={p} /></span></div><small>{t}</small></div>;
};
const LedWave = ({ p, t = "Waveform" }: { p: "wave" | "waveB"; t?: string }) => {
  const u = useUnit(), i = NAMES.findIndex(([w]) => w === u.p[p]), go = (k: number) => u.set({ [p]: NAMES[(i + k + NAMES.length) % NAMES.length][0] } as Partial<VstParams>);
  return <div className="ld wv"><div><output title={NAMES[i]?.[1] as string}><Wave w={u.p[p] as WaveTableId} /></output><span><Bt go={() => go(1)} t={<Glyph k="up" />} fr="Onde suivante" c="ud" d={p} /><Bt go={() => go(-1)} t={<Glyph k="down" />} fr="Onde précédente" c="ud" d={p} /></span></div><small>{t}</small></div>;
};
function Lamps<P extends keyof VstParams & keyof Patch>({ p, o, fr, t }: { p: P; o: Choice<Patch[P]>[]; fr: string; t?: ReactNode }) { return <B p={p} o={o} fr={fr} t={t} c="col lst" b="lamp" />; }
type To = [NumKey, string];
// one amount, and the lamp of what it moves
function useDest(to: readonly To[]) {
  const u = useUnit(), here = to.reduce((a, b) => ((u.p[b[0]] as number) > (u.p[a[0]] as number) ? b : a))[0], v = u.p[here] as number;
  return { here, pick: (k: NumKey) => u.set({ ...Object.fromEntries(to.map(([q]) => [q, 0])), [k]: v > 0.02 ? v : 0.4 } as Partial<VstParams>) };
}
const Dest = ({ to, t = "Dest" }: { to: readonly To[]; t?: string }) => { const d = useDest(to); return <div className="vg col lst" role="group" aria-label="Ce que l'oscillation lente fait bouger"><div>{to.map(([k, n]) => <Bt key={k} on={d.here === k} go={() => d.pick(k)} t={n} fr={controlOf(k).fr} c="lamp" d={k} />)}</div><span className="vk-t">{t}</span></div>; };
const Amount = ({ to, ...x }: Look & { to: readonly To[] }) => { const p = useParam(useDest(to).here); return <Kv {...p} set={(n) => p.set(Math.max(0.01, n))} {...x} />; }; // never quite nothing: the lamp would forget where it was
const Sliders = ({ f, c = "", names = ["A", "D", "S", "R"] }: { f?: boolean; c?: string; names?: string[] }) => <div className={`sl ${c}`}>{(f ? ["fAttack", "fDecay", "fSustain", "release"] : ["attack", "aDecay", "aSustain", "release"] as NumKey[]).map((p, i) => <F key={p} p={p as NumKey} t={names[i]} />)}</div>;
const Box = ({ t, c = "", children }: { t?: ReactNode; c?: string; children: ReactNode }) => <section className={`bx ${c}`}>{t !== undefined && <h4>{t}</h4>}<div>{children}</div></section>;
const POLY: Choice<boolean>[] = [[false, "Poly", "Plusieurs notes à la fois"], [true, "Legato", "Une note à la fois, liées"]];
const TO: readonly To[] = [["toPitch", "Osc 1,2"], ["toCut", "F.Freq"], ["toMorph", "Mix"], ["toAmp", "Amp"], ["toPan", "Pan"]];

// ---------- SUBTRACTOR: teal plates on brushed aluminium ----------
export function Subtractor() {
  return (
    <Rack>
      <div className="sg">
        <div className="lf">
          <div className="lg"><i aria-hidden="true" /><b><em>SUB</em>TRACTOR</b><small>POLYPHONIC SYNTHESIZER</small></div>
          <Box c="pt"><Name /><div className="rw"><B p="mono" o={POLY} fr="Mode de jeu" c="col lst" b="lamp" t="Mode" /><K p="glide" t="Portamento" /><Led p="unison" t="Voices" /></div></Box>
          <Box c="sp"><K p="chorus" t="Chorus" s="s" /><K p="delay" t="Echo" s="s" /><K p="reverb" t="Reverb" s="s" /><K p="drive" t="Drive" s="s" /></Box>
        </div>
        <Box t="OSC 1" c="o1"><K p="pwm" t="Phase" s="s" /><LedWave p="wave" /><Led p="octave" t="Oct" /><Led p="tune" t="Semi" /><Led p="detune" t="Cent" by={45} /></Box>
        <Box t="OSC 2" c="o2"><K p="pwmMod" t="Phase" s="s" /><LedWave p="waveB" /><Led p="semi" t="Semi" /><On p="track" to={0.5} t="Kbd.Track" c="lamp" /></Box>
        <Box c="mx"><K p="xmod" t="FM" s="s" /><K p="morph" t="Mix" s="s" /><On p="ring" to={0.6} t="Ring Mod" c="lamp" /></Box>
        <Box t="NOISE" c="no"><K p="noiseLevel" t="Level" s="s" /><K p="subLevel" t="Sub" s="s" /><K p="drift" t="Drift" s="s" /></Box>
        <Box t="LFO 1" c="l1"><div className="rw"><K p="lfoRate" t="Rate" s="s" /><Amount to={TO} t="Amount" s="s" /></div><div className="rw"><Lamps p="lfoShape" o={LFO} fr="Forme de l'oscillation lente" t="Waveform" /><Dest to={TO} /></div></Box>
        <Box t="FILTER 1" c="f1"><F p="cutoff" t="Freq" /><F p="resonance" t="Res" /><Lamps p="filterMode" o={[["highpass", "HP 12"], ["bandpass", "BP 12"], ["lowpass", "LP 24"]]} fr="Type de filtre" t="Type" /></Box>
        <Box t="FILTER 2" c="f2"><F p="hpf" t="Low Cut" /></Box>
        <Box c="lv"><F p="volume" t="Level" /><Meter c="bars" n={9} /></Box>
        <Box t="FILTER ENVELOPE" c="fe"><Sliders f /><K p="envDepth" t="Amt" /></Box>
        <Box t="AMP ENVELOPE" c="ae"><Sliders /></Box>
        <Box t="VELOCITY" c="ve2"><K p="accent" t="Amp" s="s" /><K p="width" t="Spread" s="s" /></Box>
      </div>
      <Low />
    </Rack>
  );
}

// ---------- MALSTRÖM: green, white rounded plates, yellow and blue knobs, dark tabs written upwards ----------
const Tab = ({ t, c = "", children }: { t: string; c?: string; children: ReactNode }) => <section className={`tb2 ${c}`}><h4><i aria-hidden="true" />{t}</h4><div>{children}</div></section>;
export function Malstrom() {
  const { a, b } = useVolumes();
  return (
    <Rack>
      <div className="ml">
        <div className="lf"><div className="lg"><b>MALSTRÖM</b><small>GRAINTABLE SYNTHESIZER</small></div><Name />
          <div className="wh"><Led p="unison" t="voices" /><B p="mono" o={POLY} fr="Mode de jeu" c="col lst" b="lamp" /><K p="glide" t="portamento" s="s" c="gry" /></div>
          <div className="wh"><K p="chorus" t="chorus" s="s" c="blu" /><K p="delay" t="echo" s="s" c="blu" /><K p="reverb" t="reverb" s="s" c="blu" /></div></div>
        <Tab t="MOD A" c="ma"><div className="vf-lcd"><Menu p="lfoShape" fr="Courbe du modulateur A" o={[["sine", "sine"], ["triangle", "triangle"], ["square", "square"], ["saw", "ramp"], ["random", "random"]]} /></div><K p="lfoRate" t="rate" c="yel" s="s" /><K p="toPitch" t="pitch" c="blu" s="s" /><K p="toMorph" t="index" c="blu" s="s" /></Tab>
        <Tab t="MOD B" c="mb2"><K p="toPan" t="motion" c="blu" s="s" /><K p="toAmp" t="vol" c="blu" s="s" /><K p="toCut" t="filter" c="blu" s="s" /><K p="drift" t="drift" c="blu" s="s" /></Tab>
        <Tab t="OSC A" c="oa"><div className="vf-lcd"><Menu p="wave" fr="Table de grains A" o={NAMES} /></div><div className="rw"><K p="grain" t="motion" c="yel" /><F p="morph" h t="index" /></div><div className="rw"><K p="octave" t="octave" s="s" c="gry" /><K p="tune" t="semi" s="s" c="gry" /><K p="detune" t="cent" s="s" c="gry" /></div></Tab>
        <div className="gn a1"><Sliders /><Fv {...a} t="vol A" /></div>
        <Tab t="OSC B" c="ob"><div className="vf-lcd"><Menu p="waveB" fr="Table de grains B" o={NAMES} /></div><div className="rw"><K p="morphY" t="motion" c="yel" /><K p="semi" t="shift" c="blu" /><K p="sync" t="sync" c="gry" /></div></Tab>
        <div className="gn a2"><F p="subLevel" t="sub" /><F p="noiseLevel" t="noise" /><Fv {...b} t="vol B" /></div>
        <Tab t="SHAPER" c="sh"><Lamps p="driveKind" fr="Façon d'écraser le son" t="mode" o={[["fold", "sine"], ["tube", "saturate"], ["bit12", "quant"], ["bit8", "noise"]]} /><K p="drive" t="amt" c="blu" /></Tab>
        <Tab t="FILTER ENV" c="fe"><div className="gn"><Sliders f /></div><K p="envDepth" t="amt" c="blu" /></Tab>
        <Tab t="FILTER A" c="fa"><Lamps p="filterMode" fr="Type de filtre" t="mode" o={[["lowpass", "lp 12"], ["bandpass", "bp 12"], ["highpass", "hp 12"]]} /><div className="drop"><K p="resonance" t="res" c="yel" /><K p="cutoff" t="freq" s="l" c="gry" /></div></Tab>
        <Tab t="OUT" c="ou"><Meter c="bars" n={10} /><K p="width" t="spread" c="gry" /><K p="volume" t="volume" c="yel" /></Tab>
      </div>
      <Low />
    </Rack>
  );
}

// ---------- THOR: a dark workshop. Three slots for the oscillator, a matrix behind green glass, sixteen steps ----------
const SRC: [VstParams["src"] & string, string][] = [["va", "1"], ["ppg", "2"], ["fm", "3"]];
const Slot = ({ n, t, c, children }: { n: 0 | 1 | 2; t: string; c: string; children: ReactNode }) => { const u = useUnit(), on = u.p.src === SRC[n][0]; return <section className={`slot ${c}`} data-off={!on || undefined}><h4><Bt on={on} go={() => u.set({ src: SRC[n][0] })} t={SRC[n][1]} fr={`Joue avec l'oscillateur « ${t} »`} c="rt3" d="src" />{t}</h4><div>{children}</div></section>; };
const Row = ({ s, p, d }: { s: string; p: NumKey; d: string }) => { const x = useParam(p); return <div className="mrow"><span>{s}</span><F p={p} h /><output>{Math.round(x.n * 100)}</output><span>{d}</span></div>; };
export function Thor() {
  const u = useUnit(), v = u.v, sweep = useMacro("Ouvre le filtre et l'enveloppe ensemble", ["cutoff", 0.25, 0.95], ["envDepth", 0.1, 0.6]), wide = useMacro("Élargit : écho, réverbération et largeur ensemble", ["reverb", 0.05, 0.8], ["delay", 0, 0.45], ["width", 0.3, 1]);
  return (
    <Rack>
      <div className="th-top">
        <Name />
        <div className="gp"><B p="mono" o={[[false, "POLYPHONIC", "Plusieurs notes à la fois"], [true, "MONO LEGATO", "Une note à la fois, liées"]]} fr="Mode du clavier" c="col lst" b="lamp" t="Keyboard Modes" /><K p="glide" t="PORTAMENTO" s="s" /><Led p="unison" t="VOICES" /></div>
        <Kv {...sweep} t="Sweep" s="l" /><Kv {...wide} t="Wide" s="l" />
        <div className="gp vol"><b>Master{"\n"}Volume</b><K p="volume" s="l" /></div>
        <div className="lg"><b>THOR</b><small>POLYSONIC SYNTHESIZER</small></div>
      </div>
      <div className="th">
        <div className="slots">
          <Slot n={0} t="Analog Osc" c="gr"><K p="octave" t="OCT" s="s" /><K p="tune" t="SEMI" s="s" /><K p="detune" t="TUNE" s="s" /><B p="wave" o={SHAPES("saw", "square", "triangle", "supersaw")} fr="Onde de l'oscillateur" b="lamp" /><K p="pwm" t="PW" s="s" /></Slot>
          <Slot n={1} t="Wavetable Osc" c="bl"><Menu p="waveB" o={NAMES} fr="Seconde onde, ou table d'ondes" /><K p="morph" t="POSITION" s="s" /><K p="scan" t="X-FADE" s="s" /></Slot>
          <Slot n={2} t="FM Pair Osc" c="br"><Led p="fmRatio" t="RATIO" by={26} /><K p="fmIndex" t="FM" s="s" /><K p="fmDecay" t="DECAY" s="s" /></Slot>
        </div>
        <section className="unit f1"><h4>Low Pass Ladder Filter</h4><div><F p="drive" t="DRIVE" /><K p="cutoff" t="FREQ" s="l" /><K p="resonance" t="RES" /><Lamps p="flt" fr="Le circuit du filtre" t="TYPE" o={[["ladder", "24 TYPE I"], ["diode", "24 TYPE II"], ["ota", "18"], ["sem", "12"], ["ms20", "SELF OSC"]]} /></div><div><K p="envDepth" t="ENV" s="s" /><K p="track" t="KBD" s="s" /><K p="accent" t="VEL" s="s" /></div></section>
        <section className="mixr"><div className="gp"><b>Mixer</b><K p="mix" t="GAIN" s="s" /><F p="subLevel" t="SUB" /><F p="noiseLevel" t="NOISE" /></div><div className="gp"><b>Shaper</b><Menu p="driveKind" fr="Façon d'écraser le son" o={[["tube", "Soft Clip"], ["fold", "Sine Fold"], ["bit12", "12 Bit"], ["bit8", "8 Bit"]]} /></div></section>
        <section className="unit f2"><h4>State Variable Filter</h4><div><Lamps p="filterMode" fr="Ce que le filtre laisse passer" t="MODE" o={MODES.map(([m, , fr]) => [m, fr.toUpperCase(), fr])} /><K p="hpf" t="LOW CUT" s="l" /><K p="comp" t="PRESS" /></div></section>
        <section className="cl"><h5>LFO 1</h5><div className="rw"><K p="lfoRate" t="RATE" s="s" /><Menu p="lfoShape" fr="Forme de l'oscillation lente" o={[["sine", "sine"], ["triangle", "tri"], ["square", "square"], ["saw", "saw"], ["random", "random"]]} /></div><h5>Filter Env</h5><Sliders f /><h5>Amp Env</h5><Sliders /></section>
        <section className="brn"><div className="fxl"><b>Delay</b><K p="delay" t="D/WET" s="s" /><K p="echoBeats" t="TIME" s="s" /></div><div className="fxl"><b>Chorus</b><K p="chorus" t="D/WET" s="s" /></div><div className="fxl"><b>Reverb</b><K p="reverb" t="D/WET" s="s" /></div>
          <section className="unit red"><h4>Formant Filter</h4><div><Pad2 x="cutoff" y="resonance" fr="Glisse : à droite plus clair, en haut plus sifflant" /></div></section></section>
      </div>
      <div className="mtx"><div><header><span>SOURCE →</span><span>AMOUNT</span><span>→ DEST</span></header><Row s="LFO 1" p="toCut" d="Filt1 Freq" /><Row s="LFO 1" p="toPitch" d="Osc Pitch" /><Row s="LFO 1" p="toMorph" d="Osc Position" /></div><div><header><span>SOURCE →</span><span>AMOUNT</span><span>→ DEST</span></header><Row s="LFO 1" p="toAmp" d="Amp Gain" /><Row s="LFO 1" p="toPan" d="Amp Pan" /><Row s="Osc 2" p="sync" d="Osc 1 Sync" /></div></div>
      <div className="sq16"><Bt on={v.seqOn} go={() => { v.toggleSeq(); u.redo(); }} t="RUN" fr="Lance les seize pas" c="run" />
        {v.steps.map((c, k) => <div key={k}><Kv n={c.degree / 6} steps={6} set={(n) => { v.setStep(k, { degree: Math.round(n * 6), active: true }); u.redo(); }} say={c.active ? `degré ${c.degree + 1} de la gamme` : "muet"} fr={`Note du pas ${k + 1}`} name={`Pas ${k + 1}`} s="s" d="steps" /><button type="button" className="stp" data-step={k} data-on={c.active || undefined} aria-pressed={c.active} aria-label={`Pas ${k + 1}`} title={`Pas ${k + 1} : joué ou muet`} onClick={() => { v.setStep(k, { active: !c.active }); u.redo(); }}>{k + 1}</button></div>)}</div>
      <Low />
    </Rack>
  );
}

// ---------- NN-XT: olive, one big blue screen where the sounds lie across the keys ----------
const J = ({ p, t }: { p: NumKey; t: string }) => <div className="jk" style={cssv({ "--j": useParam(p).n.toFixed(3) })}><i aria-hidden="true" /><K p={p} t={t} s="s" /></div>; // a knob at the foot of its bar
const Tear = ({ p, t }: { p: NumKey; t: string }) => <div className="tear"><i aria-hidden="true" /><K p={p} t={t} s="s" /></div>;
export function NnXt() {
  const u = useUnit(), s = useSounds();
  return (
    <Rack>
      <div className="nx-top">
        <div className="nm"><Name /><b>NN-XT</b></div>
        <div className="glo"><h4>GLOBAL CONTROLS</h4><div><Tear p="cutoff" t="FREQ" /><Tear p="resonance" t="RES" /><Tear p="attack" t="ATTACK" /><Tear p="aDecay" t="DECAY" /><Tear p="release" t="RELEASE" /><Tear p="fDecay" t="MOD DEC" /></div></div>
        <div className="glo mv"><Meter c="bars" n={6} /><K p="volume" t={"MASTER\nVOLUME"} /></div>
      </div>
      <div className="nx">
        <aside>
          <Box t="GROUP"><Led p="unison" t="KEY POLY" /><K p="glide" t="PORTAMENTO" s="s" c="rr" /><B p="mono" o={POLY} fr="Mode de jeu" c="col lst" b="lamp" /></Box>
          <Box t="MODULATION"><K p="toCut" t="F. FREQ" s="s" c="gg" /><K p="toPitch" t="PITCH" s="s" c="gg" /><K p="toAmp" t="LEVEL" s="s" c="gg" /><K p="toPan" t="PAN" s="s" c="gg" /></Box>
          <Box t="LFO 1"><K p="lfoRate" t="RATE" s="s" c="rr" /><Lamps p="lfoShape" o={LFO} fr="Forme de l'oscillation lente" /></Box>
        </aside>
        <div className="scr">
          <header><span>Source : <Menu p="src" fr="Ce qui est échantillonné" o={[["string", "Cordes frappées"], ["bowed", "Archets"], ["choir", "Voix"], ["organ", "Anches"], ["fm", "Lames"], ["metal", "Métal"], ["va", "Ondes"]]} /></span>{u.sample && <Bt go={u.sample} t="SAMPLE" fr="Prendre un son dans tes morceaux et le jouer au clavier" c="smp" />}<span>{two(s.i + 1)} / {two(s.n)}</span></header>
          <div className="zones" role="group" aria-label="Sons">{Array.from({ length: s.n }, (_, i) => <button type="button" key={i} aria-pressed={s.i === i} onClick={() => s.go(i)} title={s.at(i)!.name} aria-label={`Son ${i + 1} : ${s.at(i)!.name}`}><span>{s.at(i)!.name.replace(/^(?:ACW|DM) · /, "")}</span><i style={cssv({ "--z": `${((i * 7) % 24) * 3.4}%` })} /></button>)}</div>
        </div>
      </div>
      <div className="nx-bot">
        <Box t="MOD ENVELOPE"><J p="fAttack" t="A" /><J p="fDecay" t="D" /><J p="fSustain" t="S" /><J p="envDepth" t="FILTER" /></Box>
        <Box t="PITCH"><K p="octave" t="OCTAVE" s="s" c="gg" /><K p="tune" t="SEMI" s="s" c="gg" /><K p="detune" t="FINE" s="s" c="gg" /></Box>
        <Box t="FILTER"><K p="track" t="KBD" s="s" c="rr" /><K p="hpf" t="LOW CUT" s="s" c="rr" /><Lamps p="filterMode" fr="Type de filtre" o={[["highpass", "HP 12"], ["bandpass", "BP 12"], ["lowpass", "LP 24"]]} /></Box>
        <Box t="AMP ENVELOPE"><J p="aSustain" t="S" /><K p="width" t="SPREAD" s="s" c="gg" /><K p="drive" t="GRIT" s="s" c="rr" /></Box>
        <Box t="SEND"><K p="chorus" t="CHORUS" s="s" c="rr" /><K p="delay" t="ECHO" s="s" c="rr" /><K p="reverb" t="REVERB" s="s" c="rr" /></Box>
      </div>
      <Low />
    </Rack>
  );
}

// ---------- EUROPA: a red bar, aluminium plates, red screens ----------
const Fx = ({ p, t, to }: { p: NumKey; t: string; to: number }) => <div className="fxc"><b>{t}</b><On p={p} to={to} t="ON" c="onoff" /><K p={p} s="s" /></div>;
export function Europa() {
  const u = useUnit(), { a, b } = useVolumes(), eng: [string, number, () => void, string][] = [["I", a.n, () => a.set(a.n > 0.02 ? 0 : 0.8), "mix"], ["II", b.n, () => b.set(b.n > 0.02 ? 0 : 0.8), "morph"], ["III", u.p.subLevel, () => u.set({ subLevel: u.p.subLevel > 0.02 ? 0 : 0.5 }), "subLevel"]];
  return (
    <Rack>
      <div className="eu-top"><Strip /><Name /><div className="lg"><i aria-hidden="true" /><b>EUROPA</b></div></div>
      <div className="eu">
        <div className="eng"><h4>ENGINE</h4>{eng.map(([t, n, go, d]) => <Bt key={t} on={n > 0.02} go={go} t={t} fr={`Moteur ${t} : allumé ou éteint`} c="mot" d={d} />)}</div>
        <div className="drk wav"><h4>WAVE</h4><div className="rscr"><Mountains c="mt" /><Menu p="wave" o={NAMES} fr="Onde du moteur I" /><Menu p="waveB" o={NAMES} fr="Onde du moteur II" /></div><div className="rw"><K p="morph" t="SHAPE" s="l" /><div className="rw"><K p="octave" t="OCT" s="s" /><K p="semi" t="SEMI" s="s" /><K p="tune" t="TUNE" s="s" /></div></div></div>
        <div className="drk md2"><h4>MODIFIER 1</h4><div className="rw"><K p="sync" t="PHASE SYNC" /></div><h4>MODIFIER 2</h4><Menu p="driveKind" c="rmenu" fr="Façon d'écraser le son" o={[["tube", "Saturate"], ["fold", "Wrap"], ["bit12", "Downsample"], ["bit8", "Bit Crush"]]} /><K p="drive" t="AMOUNT" /></div>
        <div className="alu spf"><h4>SPECTRAL FILTER</h4><div className="rw"><div className="rscr"><Curve /><B p="filterMode" o={MODES} fr="Type de filtre" b="rb" /></div><K p="cutoff" t="FREQ" s="l" /><K p="resonance" t="RESO" /></div><h4>HARMONICS</h4><div className="rw"><K p="morphY" t="POS" /><K p="grain" t="AMOUNT" /><K p="envDepth" t="ENV 1" s="s" /><K p="track" t="KBD" s="s" /></div></div>
        <div className="drk uni"><h4>UNISON</h4><div className="rscr"><svg viewBox="0 0 100 44" aria-hidden="true">{Array.from({ length: u.p.unison }, (_, i) => { const n = u.p.unison, x = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; return <path key={i} d={`M${50 + x * Math.min(44, u.p.detune + 4)} 42V${8 + Math.abs(x) * 20}`} />; })}</svg></div><K p="unison" t="COUNT" s="s" /><K p="detune" t="DETUNE" s="s" /><K p="width" t="SPREAD" s="s" /></div>
        <div className="lvl"><Fv {...a} h t="I" c="red" name="Moteur I" /><Fv {...b} h t="II" c="red" name="Moteur II" /><F p="subLevel" h t="III" c="red" /><span className="vk-t">LEVEL</span></div>
        <div className="drk ev"><h4>ENVELOPES</h4><div className="rscr"><Env f /></div><div className="rw"><K p="fAttack" t="ATTACK" s="s" /><K p="fDecay" t="DECAY" s="s" /><K p="fSustain" t="SUSTAIN" s="s" /></div></div>
        <div className="drk lfo"><h4>LFO</h4><B p="lfoShape" o={LFO} fr="Forme de l'oscillation lente" b="rb" /><div className="rw"><K p="lfoRate" t="RATE" s="s" /><K p="toMorph" t="SHAPE" s="s" /><K p="toCut" t="FREQ" s="s" /><K p="toPitch" t="PITCH" s="s" /></div></div>
        <div className="drk amp"><h4>AMP</h4><div className="rw"><Sliders c="red4" /><K p="volume" t={"MASTER\nVOLUME"} s="l" /></div></div>
        <div className="drk fxr"><Fx p="reverb" t="REV" to={0.4} /><Fx p="delay" t="DLY" to={0.3} /><Fx p="chorus" t="CHOR" to={0.4} /><Fx p="glide" t="PORTA" to={0.1} /></div>
      </div>
      <Low />
    </Rack>
  );
}

// ---------- GRAIN: pale blue, a cream screen with the wave in blue ----------
export function Grain() {
  const u = useUnit();
  return (
    <Rack>
      <div className="gr-top"><div className="lg"><svg viewBox="0 0 90 30" aria-hidden="true"><path d="M2 28C18 28 18 3 32 3S46 28 60 28M16 28C32 28 32 3 46 3S60 28 74 28M30 28C46 28 46 3 60 3S74 28 88 28" /></svg><b>GRAIN</b><small>SAMPLE MANIPULATOR</small></div><Name /><Strip /><Led p="unison" t="VOICES" /><K p="volume" t={"MASTER\nVOLUME"} /></div>
      <div className="gsc"><Scope fr="Le son qui sort" /><div className="rw">{u.sample && <Bt go={u.sample} t="SAMPLE" fr="Prendre un son dans tes morceaux et le découper en grains" c="smp" />}<Menu p="wave" o={NAMES} fr="Matière lue par les grains" /><K p="lfoRate" t="SPEED" s="s" c="jit" /><K p="morphY" t="JITTER" s="s" c="jit" /><K p="toMorph" t="MOTION" s="s" c="jit" /><K p="tape" t="TAPE" s="s" c="jit" /></div></div>
      <div className="ga">
        <Box t="LONG GRAINS" c="lng"><K p="width" t="PAN SPREAD" s="s" /><K p="drift" t="PITCH JITTER" s="s" /><div className="bell" aria-hidden="true"><svg viewBox="0 0 100 50" preserveAspectRatio="none"><path d={`M4 47C${30 - u.p.grain * 14} 47 ${40 - u.p.grain * 10} 6 50 6S${70 + u.p.grain * 14} 47 96 47Z`} /></svg></div><K p="grain" t="GRAIN LEVEL" /></Box>
        <Box t="PITCH" c="pit"><K p="octave" t="OCT" s="s" c="rd" /><K p="tune" t="SEMI" s="s" c="rd" /><K p="detune" t="TUNE" s="s" c="rd" /></Box>
        <Box t="OSCILLATOR" c="osc"><LedWave p="waveB" t="WAVEFORM" /><K p="semi" t="SHIFT" s="s" /><K p="morph" t="MIX" s="s" /></Box>
        <Box t="FILTER" c="fil"><B p="filterMode" o={MODES} fr="Type de filtre" b="lamp" /><div className="rw drop"><K p="cutoff" t="FREQ" s="l" /><K p="resonance" t="RESO" /></div><div className="rw"><K p="envDepth" t="ENV" s="s" /><K p="toCut" t="LFO" s="s" /><K p="track" t="KBD" s="s" /></div></Box>
        <Box t="AMPLIFIER" c="amp"><Sliders /><div className="rw"><K p="subLevel" t="SUB" s="s" /><K p="noiseLevel" t="AIR" s="s" /><K p="toPan" t="PAN" s="s" /></div></Box>
        <Box t="ENVELOPE 2" c="ev"><div className="cre"><Env f /></div><K p="fAttack" t="ATTACK" s="s" /><K p="fDecay" t="DECAY" s="s" /><K p="fSustain" t="SUSTAIN" s="s" /></Box>
        <Box t="EFFECTS" c="fx"><K p="delay" t="DLY" s="s" /><K p="reverb" t="REV" s="s" /><K p="chorus" t="CHOR" s="s" /><K p="drive" t="DIST" s="s" /></Box>
      </div>
      <Low />
    </Rack>
  );
}

// ---------- HUMANA: parchment and brass ----------
export function Humana() {
  const s = useSounds();
  return (
    <Rack>
      <div className="hu-top"><b>HUMANA</b><small>VOCAL ENSEMBLE</small><Name /><Strip /><K p="volume" t={"MASTER\nVOLUME"} /></div>
      <div className="hu">
        <Box t="NOTE" c="nt"><Led p="unison" t="VOICES" /><K p="glide" t="GLIDE" s="s" c="iv" /><K p="width" t="SPREAD" s="s" c="iv" /></Box>
        <div className="vsc"><div><b>{s.name.replace(/^(?:ACW|DM) · /, "")}</b><svg viewBox="0 0 120 40" aria-hidden="true"><path d="M8 20C26 4 44 4 60 13C76 4 94 4 112 20C94 38 76 38 60 34C44 38 26 38 8 20ZM8 20C40 24 80 24 112 20" /></svg><B p="vowel" o={[[0.05, "Ou"], [0.27, "O"], [0.5, "A"], [0.75, "É"], [0.95, "I"]]} fr="Voyelle" b="art" /></div><div className="rw"><K p="octave" t="OCT" s="s" c="iv" /><K p="tune" t="SEMI" s="s" c="iv" /><K p="detune" t="FINE" s="s" c="iv" /><K p="vowel" t="VOWEL" s="s" c="iv" /><K p="breath" t="BREATH" s="s" c="iv" /></div></div>
        <Box t="FILTER" c="fl"><B p="filterMode" o={MODES} fr="Type de filtre" b="lamp" /><div className="rw"><K p="cutoff" t="CUTOFF" /><K p="resonance" t="RESO" /><K p="envDepth" t="ENV" /></div><Sliders f /></Box>
        <Box t="AMP" c="am"><K p="accent" t="VEL" s="s" c="iv" /><Sliders /></Box>
        <Box t="MOTION" c="mo"><K p="lfoRate" t="RATE" /><K p="toPitch" t="VIBRATO" /><K p="toAmp" t="TREMOLO" s="s" c="iv" /><K p="toPan" t="DRIFT" s="s" c="iv" /></Box>
        <Box t="DELAY" c="dl"><K p="echoBeats" t="TIME" /><K p="delay" t="AMOUNT" /></Box>
        <Box t="REVERB" c="rv"><K p="reverb" t="AMOUNT" /><K p="chorus" t="ENSEMBLE" /><K p="hpf" t="LO DAMP" s="s" c="iv" /></Box>
      </div>
      <Low />
    </Rack>
  );
}
