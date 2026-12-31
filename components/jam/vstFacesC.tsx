"use client";
// Front panels 3/4: the software, the organ, the electric piano and the first digital instruments.
import { Glyph } from "../Icons";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { NumKey } from "@/lib/vstControls";
import type { Drawbars9, LeslieMode } from "@/lib/vstPresets";
import { B, Bt, Curve, Env, F, Fv, G, K, Keypad, Keys, Kv, Menu, Mountains, nameOf, NAMES, Next, On, Pad2, Pick, Prog, R, S, Scope, two, useParam, useSounds, useUnit, useVolumes, Wheels } from "./vstFaceKit";
import { ADSR } from "./vstFacesA";
import { LFO } from "./vstFacesB";

export const cssv = (o: Record<string, string | number>) => o as CSSProperties;
export const MODES: ["lowpass" | "bandpass" | "highpass", string, string][] = [["lowpass", "LP", "Passe-bas"], ["bandpass", "BP", "Passe-bande"], ["highpass", "HP", "Passe-haut"]];
// a block of a software instrument: its lamp, its name, what it contains
export const Mod = ({ t, c = "", on, go, children, head }: { t: string; c?: string; on?: boolean; go?: () => void; children: ReactNode; head?: ReactNode }) => <section className={`md ${c}`} data-off={on === false || undefined}><header>{go ? <Bt on={on} go={go} t={t} fr={`Allume ou éteint ${t}`} c="pw" d="mix" /> : <b>{t}</b>}{head}</header><div className="mb">{children}</div></section>;
export const Bar = ({ t }: { t: string }) => { const s = useSounds(); return <div className="sbar"><b>{t}</b><Next d={-1} t={<Glyph k="left" />} c="nx" /><span>{s.name}</span><Next d={1} t={<Glyph k="right" />} c="nx" /></div>; };

export function Serum() {
  const { a, b } = useVolumes(), flip = (x: typeof a) => () => x.set(x.n > 0.02 ? 0 : 0.8);
  return (
    <div className="vf-b soft">
      <Bar t="SERUM X" />
      <R>
        <G c="subs"><Mod t="SUB" c="o"><K p="subLevel" t="LEVEL" /></Mod><Mod t="NOISE" c="o"><K p="noiseLevel" t="LEVEL" /></Mod></G>
        <Mod t="OSC A" on={a.n > 0.02} go={flip(a)} head={<Menu p="wave" o={NAMES} fr="Table d'ondes de l'oscillateur A" />}><Mountains b="metallic" /><div className="kr"><K p="octave" t="OCT" s="s" /><K p="unison" t="UNISON" s="s" /><K p="detune" t="DETUNE" s="s" /><K p="sync" t="WARP" s="s" /><Kv {...a} t="LEVEL" s="s" /></div></Mod>
        <Mod t="OSC B" c="g" on={b.n > 0.02} go={flip(b)} head={<Menu p="waveB" o={NAMES} fr="Table d'ondes de l'oscillateur B" />}><MountB /><div className="kr"><K p="semi" t="SEM" s="s" /><K p="tune" t="FINE" s="s" /><K p="morph" t="WT POS" s="s" /><K p="width" t="WIDTH" s="s" /><Kv {...b} t="LEVEL" s="s" /></div></Mod>
        <Mod t="FILTER" c="y" head={<B p="filterMode" fr="Filtre" b="tb" o={MODES} />}><Curve /><div className="kr"><K p="cutoff" t="CUTOFF" s="s" /><K p="resonance" t="RES" s="s" /><K p="drive" t="DRIVE" s="s" /><K p="envDepth" t="ENV" s="s" /><K p="track" t="KEY" s="s" /></div></Mod>
      </R>
      <R>
        <Mod t="ENV 1" c="b"><Env /><div className="kr"><ADSR s="s" /><K p="release" t="RELEASE" s="s" /></div></Mod>
        <Mod t="LFO 1" c="p" head={<B p="lfoShape" fr="Forme de la modulation" b="tb" o={LFO} />}><div className="kr"><K p="lfoRate" t="RATE" /><K p="toCut" t="→ CUTOFF" s="s" /><K p="toPitch" t="→ PITCH" s="s" /><K p="toMorph" t="→ WT POS" s="s" /><K p="toPan" t="→ PAN" s="s" /></div></Mod>
        <Mod t="FX" c="o"><div className="kr"><K p="chorus" t="HYPER" s="s" /><K p="delay" t="DELAY" s="s" /><K p="reverb" t="REVERB" s="s" /><K p="glide" t="PORTA" s="s" /><K p="volume" t="MASTER" /></div></Mod>
      </R>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}
const MountB = () => { const u = useUnit(); return <Mountains a={u.p.waveB} b={u.p.wave} fr="La table d'ondes de l'oscillateur B" />; };

export function Alchemy() {
  const { a, b } = useVolumes(), src = (t: string, x: ReactNode, w?: ReactNode) => <div className="src"><b>{t}</b>{w}{x}</div>;
  return (
    <div className="vf-b soft">
      <Bar t="ALCHEMY" />
      <div className="al">
        <section className="srcs">{src("A", <Fv {...a} h name="A" />, <Menu p="wave" o={NAMES} fr="Matière de la source A" />)}{src("B", <Fv {...b} h name="B" />, <Menu p="waveB" o={NAMES} fr="Matière de la source B" />)}{src("C", <F p="subLevel" h />, <span>Grave</span>)}{src("D", <F p="noiseLevel" h />, <span>Souffle</span>)}<div className="spec"><Scope bars fr="Le spectre du son" /></div></section>
        <section className="tp"><b>TRANSFORM PAD</b><Pad2 x="morph" y="morphY" fr="Glisse : à droite la source B, en haut le scintillement à l'octave">{Array.from({ length: 8 }, (_, i) => <span key={i}>{i + 1}</span>)}</Pad2></section>
        <section className="rt"><Mod t="FILTER" head={<B p="filterMode" fr="Filtre" b="tb" o={MODES} />}><Curve /><div className="kr"><K p="cutoff" t="Cutoff" s="s" /><K p="resonance" t="Res" s="s" /><K p="envDepth" t="Env" s="s" /></div></Mod><Mod t="AHDSR"><Env /><div className="kr"><ADSR s="s" /><K p="release" t="RELEASE" s="s" /></div></Mod></section>
      </div>
      <div className="perf"><b>PERFORM</b>{([["unison", "Voices"], ["detune", "Spread"], ["drift", "Drift"], ["lfoRate", "Motion"], ["toMorph", "Movement"], ["toCut", "Pulse"], ["chorus", "Ensemble"], ["reverb", "Space"], ["volume", "Volume"]] as [NumKey, string][]).map(([p, t]) => <K key={p} p={p} t={t} />)}</div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}

const PIPE = ["16'", "5 1/3'", "8'", "4'", "2 2/3'", "2'", "1 3/5'", "1 1/3'", "1'"], CAP = ["brown", "brown", "ivory", "ivory", "ebony", "ivory", "ebony", "ebony", "ivory"];
export function Drawbar({ i, t, c }: { i: number; t: string; c: string }) {
  const u = useUnit(), v = u.p.drawbars[i], set = (n: number) => u.set({ drawbars: u.p.drawbars.map((x, k) => (k === i ? Math.round(n * 8) : x)) as Drawbars9 });
  return <div className={`db ${c}`} style={cssv({ "--n": v / 8 })}><i aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8].map((k) => <span key={k}>{k}</span>)}</i><Fv n={v / 8} steps={8} set={set} say={`${v} sur 8`} fr={`Tirette ${t} : volume de cette harmonique`} name={t} d="drawbars" /></div>;
}
export function Organ() {
  const u = useUnit(), s = useSounds(), tab = (on: boolean, go: () => void, top: string, x: string, y: string, fr: string, d: string) => <button type="button" className="tabl" aria-pressed={on} title={fr} aria-label={fr} data-p={d} onClick={go}><b>{top}</b><span>{x}</span><span>{y}</span></button>;
  const presets = <div className="pk" role="group" aria-label="Sons, sur les touches inversées">{Array.from({ length: 12 }, (_, k) => <button type="button" key={k} data-b={[1, 3, 6, 8, 10].includes(k) || undefined} aria-pressed={s.i === k} disabled={!s.at(k)} title={s.at(k)?.name ?? "Pas de son ici"} aria-label={s.at(k) ? `Son ${k + 1} : ${s.at(k)!.name}` : `${k + 1}, vide`} onClick={() => s.go(k)} />)}</div>;
  return (
    <div className="vf-b wood">
      <div className="ctl">
        <div className="lft"><K p="chorus" t="VIBRATO & CHORUS" /><K p="volume" t="SWELL" /></div>
        <div className="bars">{PIPE.map((t, i) => <Drawbar key={t} i={i} t={t} c={CAP[i]} />)}</div>
        <div className="tbl">
          {tab(u.p.percussion > 0.02, () => u.set({ percussion: u.p.percussion > 0.02 ? 0 : 0.6 }), "PERCUSSION", "OFF", "ON", "Percussion : un petit choc au début de chaque note", "percussion")}
          {tab(u.p.percussion > 0.45, () => u.set({ percussion: u.p.percussion > 0.45 ? 0.3 : 0.8 }), "VOLUME", "SOFT", "NORM", "Percussion douce ou normale", "percussion")}
          {tab(u.p.percSlow, () => u.set({ percSlow: !u.p.percSlow }), "DECAY", "FAST", "SLOW", "Percussion courte ou longue", "percSlow")}
          {tab(u.p.perc2, () => u.set({ perc2: !u.p.perc2 }), "HARMONIC", "THIRD", "SECOND", "Percussion sur la troisième ou la deuxième harmonique", "perc2")}
        </div>
        <div className="rgt"><K p="drive" t="OVERDRIVE" /><K p="cutoff" t="TONE" /></div>
      </div>
      <div className="mans">
        <div className="man">{presets}<Keys from={48} to={84} /></div>
        <div className="man">
          <div className="half" role="group" aria-label="Vitesse de la cabine tournante">{([["fast", "TREMOLO"], ["off", "STOP"], ["slow", "CHORALE"]] as [LeslieMode, string][]).map(([m, t]) => <button type="button" key={m} data-p="leslie" aria-pressed={u.p.leslie === m} title={`Cabine : ${{ fast: "rapide", off: "à l'arrêt", slow: "lente" }[m]}`} onClick={() => u.set({ leslie: m })}>{t}</button>)}<i style={cssv({ "--a": `${{ fast: -32, off: 0, slow: 32 }[u.p.leslie]}deg` })} aria-hidden="true" /></div>
          <Keys from={36} to={72} />
        </div>
      </div>
      <div className="pl"><b>B-3</b><span>{s.name}</span><Next d={-1} t={<Glyph k="left" />} c="pin" /><Next d={1} t={<Glyph k="right" />} c="pin" /></div>
    </div>
  );
}

// a bar drawn on the green screen: the light pen drags it
const Pen = ({ p, t }: { p: NumKey; t: string }) => { const x = useParam(p); return <div className="pen"><span>{t}</span><Fv {...x} h name={t} /><b>{x.say}</b></div>; };
const PAGES = [["2", "INDEX"], ["4", "HARMONICS"], ["6", "WAVEFORM"], ["D", "DISPLAY"]] as const;
export function Cmi() {
  const [pg, setPg] = useState<string>("D"), s = useSounds();
  return (
    <div className="vf-b">
      <div className="top">
        <div className="crt"><div className="scr">
          <div className="ln"><span>PAGE {pg}</span><span>{PAGES.find(([k]) => k === pg)![1]}</span><span>VOICE: {s.name.toUpperCase()}</span></div>
          <div className="pic">{pg === "2" ? <ol>{Array.from({ length: Math.min(12, s.n) }, (_, i) => <li key={i}><button type="button" aria-pressed={s.i === i} onClick={() => s.go(i)}>{two(i + 1)} {s.at(i)!.name.toUpperCase()}</button></li>)}</ol> : pg === "4" ? <Scope bars fr="Les harmoniques de ce qui sort" /> : pg === "6" ? <Scope /> : <Mountains n={26} b="bell" />}</div>
          <div className="pens"><Pen p="damping" t="DAMPING" /><Pen p="attack" t="ATTACK" /><Pen p="brightness" t="BRIGHTNESS" /><Pen p="release" t="RELEASE" /><Pen p="cutoff" t="FILTER" /><Pen p="toPitch" t="VIBRATO" /><Pen p="hpf" t="LOW CUT" /><Pen p="lfoRate" t="SPEED" /></div>
        </div></div>
        <div className="unit">
          <div className="hd"><b>CMI</b><small>COMPUTER MUSICAL INSTRUMENT</small></div>
          <div className="drv">{[0, 1].map((k) => <div key={k}><i data-on={k === 0 || undefined} /><span>{s.at(Math.floor(Math.max(0, s.i) / 2) * 2 + k)?.name ?? ""}</span></div>)}</div>
          <div className="pgs">{PAGES.map(([k, t]) => <Bt key={k} on={pg === k} go={() => setPg(k)} t={`${k} ${t}`} fr={`Page ${t}`} c="kbd" />)}</div>
          <Prog n={Math.max(8, s.n)} b="kbd" c="num" />
          <div className="ks"><K p="volume" t="AUDIO" s="s" /><K p="tune" t="TUNE" s="s" /><K p="octave" t="OCTAVE" s="s" /><K p="reverb" t="ROOM" s="s" /><K p="subLevel" t="BODY" s="s" /></div>
        </div>
      </div>
      <R c="low"><G c="sld"><R><F p="toAmp" t="CTRL 1" /><F p="drive" t="CTRL 2" /><F p="chorus" t="CTRL 3" /></R></G><Wheels /><Keys /></R>
    </div>
  );
}

export function Stage73() {
  const u = useUnit(), keys = u.wide ? [36, 84] : [48, 72];
  return (
    <div className="vf-b">
      <div className="hump"><div className="tines" aria-hidden="true">{Array.from({ length: keys[1] - keys[0] + 1 }, (_, i) => <i key={i} data-on={u.v.keys.has(keys[0] + i) || undefined} style={cssv({ "--h": `${92 - i * (54 / (keys[1] - keys[0]))}%` })} />)}</div></div>
      <div className="rail">
        <div className="kn"><K p="volume" t="VOLUME" /><K p="eqLow" t="BASS" /><K p="eqHigh" t="TREBLE" /></div>
        <div className="plate"><b>STAGE 73</b><small>{nameOf(u)}</small></div>
        <div className="kn"><K p="lfoRate" t="SPEED" /><K p="toPan" t="INTENSITY" /><On p="toPan" to={0.6} t="VIBRATO" c="rock red" /></div>
      </div>
      <div className="harp"><b>HARP ADJUST</b><K p="tine" t="TINE" s="s" /><K p="fmIndex" t="STRIKE" s="s" /><K p="fmDecay" t="TONE BAR" s="s" /><K p="decay" t="DAMPER" s="s" /><K p="release" t="PEDAL" s="s" /><K p="cutoff" t="PICKUP" s="s" /><K p="drive" t="PREAMP" s="s" /><K p="chorus" t="ENSEMBLE" s="s" /><Prog b="pin" n={Math.max(8, u.list.length)} /></div>
      <R c="low"><Keys /></R>
    </div>
  );
}

const SYN: [NumKey, string][] = [["attack", "ATTACK"], ["decay", "INITIAL DECAY"], ["sustain", "SUSTAIN"], ["release", "FINAL DECAY"], ["fmIndex", "HARMONIC ENV"], ["fmRatio", "FM RATIO"], ["fmDecay", "FM DECAY"], ["detune", "CHORUS TUNE"], ["lfoRate", "VIBRATO RATE"], ["toPitch", "VIBRATO DEPTH"], ["toAmp", "TREMOLO"], ["toPan", "STEREO"], ["cutoff", "BRIGHTNESS"], ["glide", "PORTAMENTO"], ["chorus", "CHORUS"], ["volume", "VOLUME"]];
export function Synclavier() {
  const u = useUnit(), s = useSounds(), [k, setK] = useState<NumKey | number>("fmIndex"), num = typeof k === "number", x = useParam(num ? "volume" : k), h = num ? u.p.drawbars[k] / 8 : 0;
  const w = num ? { n: h, set: (n: number) => u.set({ drawbars: u.p.drawbars.map((q, i) => (i === k ? Math.round(n * 8) : q)) as Drawbars9 }), say: `${u.p.drawbars[k]} / 8`, fr: `Harmonique ${k + 1}`, steps: 8, d: "drawbars" } : x, label = num ? `HARMONIC ${k + 1}` : SYN.find(([p]) => p === k)![1];
  const key = (on: boolean, go: () => void, t: ReactNode, fr: string, d?: string) => <button type="button" key={fr} className="sy" aria-pressed={on} title={fr} aria-label={fr} data-p={d} onClick={go}><i aria-hidden="true" /><span>{t}</span></button>;
  return (
    <div className="vf-b">
      <div className="maho">
        <div className="nm"><b>SYNCLAVIER</b><small>DIGITAL MUSIC SYSTEM</small></div>
        <div className="blk">
          <div className="sheet9"><em>ENVELOPES · FM · VIBRATO</em>{SYN.map(([p, t]) => <SynKey key={p} p={p} t={t} on={k === p} pick={() => setK(p)} />)}<div className="vt"><small><span>PARTIAL TIMBRE</span><span>{s.name}</span></small><Env /><Scope fr="L'onde qui sort" /></div></div>
          <div className="sheet9 h"><em>HARMONIC</em>{Array.from({ length: 9 }, (_, i) => key(k === i, () => setK(i), i + 1, `Harmonique ${i + 1} : ${u.p.drawbars[i]} sur 8. La molette la règle.`, "drawbars"))}<div className="hbars" aria-hidden="true">{u.p.drawbars.map((x, i) => <i key={i} data-on={k === i || undefined} style={cssv({ "--n": x / 8 })} />)}</div></div>
          <div className="sheet9 t"><em>TIMBRE</em>{Array.from({ length: Math.max(12, s.n) }, (_, i) => key(s.i === i, () => s.at(i) && s.go(i), i + 1, s.at(i) ? `Timbre ${i + 1} : ${s.at(i)!.name}` : `Timbre ${i + 1}, vide`))}</div>
          <div className="whl"><div className="dsp" aria-live="polite"><b>{w.say}</b><span>{label}</span></div><Kv {...w} s="xl" c="big" t="CONTROL" /></div>
        </div>
      </div>
      <R c="low"><Wheels /><Keys /><div className="nam">{s.name}</div></R>
    </div>
  );
}
const SynKey = ({ p, t, on, pick }: { p: NumKey; t: string; on: boolean; pick: () => void }) => { const x = useParam(p); return <button type="button" className="sy" aria-pressed={on} data-p={p} title={`${x.fr} · ${x.say}. La molette le règle.`} aria-label={`${t} : ${x.say}`} onClick={pick}><i aria-hidden="true" /><span>{t}</span></button>; };

const DISK = ["oklch(0.72 0.15 28)", "oklch(0.8 0.13 90)", "oklch(0.74 0.11 235)", "oklch(0.76 0.13 150)"];
export function Emulator() {
  const u = useUnit(), s = useSounds();
  return (
    <div className="vf-b">
      <div className="fl">
        <div className="slot"><i data-on /><span className="disk" style={cssv({ "--d": DISK[Math.max(0, s.i) % 4] })}><b>{two(s.i + 1)}</b>{s.name}</span></div>
        <div className="disks" role="group" aria-label="Disquettes">{Array.from({ length: s.n }, (_, i) => <button type="button" key={i} aria-pressed={s.i === i} style={cssv({ "--d": DISK[i % 4] })} title={`Disquette ${i + 1} : ${s.at(i)!.name}`} aria-label={`Disquette ${i + 1} : ${s.at(i)!.name}`} onClick={() => s.go(i)}><span>{s.at(i)!.name.replace(/^(?:ACW|DM) · /, "")}</span></button>)}</div>
      </div>
      <div className="navy">
        <div className="hd"><b>EMULATOR II</b><small>DIGITAL SAMPLING KEYBOARD</small></div>
        <R>
          <S t="MASTER CONTROL" c="box" f={2}><G><K p="volume" t="VOLUME" /><K p="tune" t="TUNE" /></G><div className="mid"><div className="lcd"><b>{`B${Math.floor(Math.max(0, s.i) / 8) + 1} ${nameOf(u)}`}</b><span>{`${Math.round(u.p.cutoff)} HZ  Q ${u.p.resonance.toFixed(1)}  12-BIT`}</span></div><div className="sls"><F p="morph" t="A" /><F p="attack" t="B" /><F p="release" t="C" /><F p="detune" t="D" /></div></div><Keypad b="ek" /></S>
          <S t="FILTER" c="box"><div className="vt"><small><span>LOW PASS</span><span>24 DB</span></small><Curve /></div><K p="cutoff" t="FREQUENCY" /><K p="resonance" t="Q" /><K p="envDepth" t="ENVELOPE" /><K p="track" t="KEY TRACK" /></S>
          <S t="VCA / LFO" c="box"><div className="vt"><small><span>ENVELOPE</span><span>ADSR</span></small><Env /></div><ADSR /><K p="lfoRate" t="LFO RATE" /><K p="toPitch" t="VIBRATO" /><K p="toAmp" t="TREMOLO" /></S>
        </R>
        <R>
          <S t="VOICE DEFINITION" c="box"><Pick p="driveKind" fr="Le convertisseur" t="CONVERTER" spread={150} o={[["tube", "ANALOG", "Analogique"], ["bit12", "12 BIT", "Douze bits, comme l'Emulator II"], ["bit8", "8 BIT", "Huit bits, comme le premier"]]} /><K p="drive" t="GRAIN" /><K p="tape" t="WOW" /></S>
          <S t="PRESET DEFINITION" c="box"><K p="subLevel" t="DOUBLE" /><K p="unison" t="VOICES" /><K p="octave" t="OCTAVE" /></S>
          <S t="REAL TIME CONTROL" c="box"><K p="toCut" t="WHEEL → FILTER" /><K p="chorus" t="CHORUS" /><K p="reverb" t="HALL" /></S>
          {u.sample && <S t="SAMPLE" c="box"><Bt go={u.sample} t="SAMPLE" fr="Prendre un son dans tes morceaux et le jouer au clavier" c="rec" /></S>}
        </R>
      </div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}
