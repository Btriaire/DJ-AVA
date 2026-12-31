"use client";
// Front panels 4/4: the tapes, the wavetables, and the four Depeche Mode rigs: the 1981 stage table, the Hansa hall, the PPG and the black rose of 1990.
import { Glyph } from "../Icons";
import type { NumKey } from "@/lib/vstControls";
import type { VstParams } from "@/lib/vstPresets";
import { B, Bt, Curve, Env, F, G, K, Keypad, Keys, Kv, Menu, Mountains, nameOf, NAMES, Next, On, Pad2, Pick, Prog, R, S, Sel, Scope, Seg, SHAPES, two, useMacro, useParam, useSounds, useUnit, useVolumes, Wheels } from "./vstFaceKit";
import { useState, type ReactNode } from "react";
import { ADSR, FEET } from "./vstFacesA";
import { LFO, slides } from "./vstFacesB";
import { Bar, cssv, Mod, MODES } from "./vstFacesC";

// every sound as the spine of a tape box on a shelf
const Shelf = ({ c = "" }: { c?: string }) => { const s = useSounds(); return <div className={`shelf ${c}`} role="group" aria-label="Sons">{Array.from({ length: s.n }, (_, i) => <button type="button" key={i} data-c={i % 5} aria-pressed={s.i === i} title={s.at(i)!.name} aria-label={`Son ${i + 1} : ${s.at(i)!.name}`} onClick={() => s.go(i)}><span>{s.at(i)!.name.replace(/^(?:ACW|DM) · /, "")}</span></button>)}</div>; };

export function Mellotron() {
  const u = useUnit(), s = useSounds(), i = Math.max(0, s.i), frame = Math.floor(i / 3);
  return (
    <div className="vf-b">
      <div className="top">
        <div className="alu">
          <div className="nm"><b>MELLOTRON</b><small>M400</small></div>
          <div className="ks"><K p="volume" t="VOLUME" s="l" /><K p="cutoff" t="TONE" s="l" /><K p="tune" t="PITCH" s="l" /><Sel v={i % 3} o={[[0, "A"], [1, "B"], [2, "C"]]} set={(k) => { if (s.at(frame * 3 + k)) s.go(frame * 3 + k); }} t="TRACK" fr="Laquelle des trois pistes de la bande" c="bar" spread={90} s="l" /></div>
        </div>
        <div className="win" data-run={u.v.keys.size > 0 || u.v.seqOn || undefined} aria-hidden="true">{Array.from({ length: 35 }, (_, k) => <i key={k} data-on={u.v.keys.has(43 + k) || undefined} />)}</div>
      </div>
      <div className="frm">
        <div className="tps" role="group" aria-label="Bandes">{Array.from({ length: s.n }, (_, k) => <button type="button" key={k} aria-pressed={s.i === k} title={s.at(k)!.name} onClick={() => s.go(k)}><small>{Math.floor(k / 3) + 1}{"ABC"[k % 3]}</small><span>{s.at(k)!.name.replace(/^(?:ACW|DM) · /, "")}</span></button>)}</div>
        <div className="svc"><b>MOTOR &amp; HEADS</b><K p="tape" t="WOW" s="s" /><K p="attack" t="START" s="s" /><K p="release" t="PRESSURE PAD" s="s" /><K p="noiseLevel" t="HISS" s="s" /><K p="breath" t="BOW / AIR" s="s" /><K p="width" t="HEAD ALIGN" s="s" /><Bt on={u.p.octave < 0} go={() => u.set({ octave: u.p.octave < 0 ? 0 : -1 })} t="HALF SPEED" fr="Demi-vitesse : une octave plus bas" c="rock black" d="octave" /></div>
      </div>
      <R c="low"><Keys from={43} to={77} /></R>
    </div>
  );
}

// the cloud: each dot a puff of sound. Its number, its size and how far it strays follow the settings
const DUST = Array.from({ length: 160 }, (_, i) => [12.9898, 78.233, 37.719, 4.581, 93.989, 21.13].map((k) => { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v); }));
const Cloud = () => { const { p } = useUnit(); return <svg className="cloud" viewBox="0 0 200 80" preserveAspectRatio="none" role="img" aria-label="Le nuage de grains">{DUST.slice(0, 24 + Math.round(p.grain * 130)).map((d, i) => <ellipse key={i} cx={6 + ((p.morph * 0.5 + d[0] * (0.25 + p.morphY * 0.75)) % 1) * 188} cy={40 + (d[1] + d[2] - 1) * 38 * (0.25 + p.width * 0.75)} rx={1.4 + d[3] * 2} ry={1.4 + d[4] * 2} opacity={0.35 + d[5] * 0.65} />)}</svg>; };
export function Pigments() {
  const m = [useMacro("Brillance : le filtre s'ouvre et l'enveloppe pousse", ["cutoff", 0.35, 1], ["envDepth", 0.05, 0.5]), useMacro("Mouvement : les ondes et le filtre bougent", ["toMorph", 0, 0.8], ["toCut", 0, 0.5]), useMacro("Durée : du pincé à la nappe", ["release", 0.1, 0.85], ["attack", 0.02, 0.6], ["sustain", 0.1, 0.9]), useMacro("Espace : écho, salle et chœur", ["reverb", 0.05, 0.8], ["delay", 0, 0.5], ["chorus", 0, 0.7])];
  return (
    <div className="vf-b soft">
      <Bar t="PIGMENTS" />
      <R>
        <Mod t="ENGINE 1 · WAVETABLE" c="b" head={<Menu p="wave" o={NAMES} fr="Première onde" />}><Mountains n={18} /><div className="kr"><K p="octave" t="COARSE" s="s" /><K p="morph" t="POSITION" /><K p="sync" t="PHASE DIST." s="s" /><K p="unison" t="UNISON" s="s" /><K p="detune" t="DETUNE" s="s" /></div></Mod>
        <Mod t="ENGINE 2 · GRANULAR" c="g" head={<Menu p="waveB" o={NAMES} fr="Matière des grains" />}><Cloud /><div className="kr"><K p="semi" t="COARSE" s="s" /><K p="grain" t="DENSITY" /><K p="morphY" t="SCAN RND" s="s" /><K p="width" t="SPREAD" s="s" /><K p="noiseLevel" t="NOISE" s="s" /></div></Mod>
        <Mod t="FILTER 1" c="r" head={<B p="filterMode" fr="Filtre" b="tb" o={MODES} />}><Curve /><div className="kr"><K p="cutoff" t="CUTOFF" /><K p="resonance" t="RESO" s="s" /><K p="drive" t="DRIVE" s="s" /><K p="envDepth" t="ENV 2" s="s" /></div></Mod>
      </R>
      <div className="macros">{m.map((x, i) => <div key={x.d} className={`mc m${i + 1}`}><small>MACRO {i + 1}</small><Kv {...x} s="l" t={["BRIGHTNESS", "MOVEMENT", "TIME", "SPACE"][i]} /></div>)}</div>
      <R>
        <Mod t="ENV VCA" c="o"><Env /><div className="kr"><ADSR s="s" /><K p="release" t="RELEASE" s="s" /></div></Mod>
        <Mod t="LFO 1" c="y" head={<B p="lfoShape" fr="Forme de la modulation" b="tb" o={LFO} />}><div className="kr"><K p="lfoRate" t="RATE" /><K p="toPitch" t="PITCH" s="s" /><K p="toAmp" t="VCA" s="s" /><K p="toPan" t="PAN" s="s" /></div></Mod>
        <Mod t="UTILITY · OUTPUT" c="p"><div className="kr"><K p="subLevel" t="SUB" s="s" /><K p="glide" t="GLIDE" s="s" /><K p="hpf" t="LOW CUT" s="s" /><K p="volume" t="MASTER" /></div></Mod>
      </R>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}

export const WS: Record<string, [NumKey, string][]> = { MIX: [["morph", "A-B"], ["morphY", "C-D"], ["toMorph", "MOTION"], ["detune", "DETUNE"]], WAVES: [["octave", "OCTAVE"], ["semi", "C-D SEMI"], ["subLevel", "SUB"], ["glide", "PORTA"]], FILTER: [["cutoff", "CUTOFF"], ["resonance", "RESON"], ["envDepth", "ENV AMT"], ["toCut", "LFO AMT"]], ENV1: [["attack", "ATTACK"], ["decay", "DECAY"], ["sustain", "SUSTAIN"], ["release", "RELEASE"]], LFO: [["lfoRate", "RATE"], ["toPitch", "PITCH"], ["toAmp", "AMP"], ["toPan", "PAN"]], EFFECTS: [["chorus", "CHORUS"], ["delay", "DELAY"], ["reverb", "HALL"], ["drive", "OVERDR."]] };
export function Wavestation() {
  const u = useUnit(), [pg, setPg] = useState("MIX"), { morph: x, morphY: y } = u.p, at = (a: number, b: number) => Math.round(100 * Math.max(0, 1 - Math.hypot(x - a, y - b)));
  return (
    <div className="vf-b">
      <div className="top">
        <div className="joy"><Pad2 x="morph" y="morphY" fr="Manche : à gauche A et C, à droite B et D" /><b>VECTOR SYNTHESIS</b></div>
        <div className="mid">
          <div className="glc">
            <div className="l1"><b>{pg === "MIX" ? "MIX EVOLUTION" : pg}</b><span>{two(useSounds().i + 1)}: {nameOf(u)}</span></div>
            <svg viewBox="0 0 150 86" role="img" aria-label="Les quatre ondes et le point qui les mélange"><path d="M75 8L140 43L75 78L10 43Z" /><path d="M75 8V78M10 43H140" strokeDasharray="2 3" /><circle cx={75 + (x - 0.5) * 65 + (y - 0.5) * 0} cy={43 - (y - 0.5) * 35} r="4" /><g><text x="22" y="18">A {at(0, 1)}</text><text x="104" y="18">B {at(1, 1)}</text><text x="22" y="82">C {at(0, 0)}</text><text x="104" y="82">D {at(1, 0)}</text></g></svg>
            <div className="l4">{WS[pg].map(([p, t]) => <WsCell key={p} p={p} t={t} />)}</div>
          </div>
          <div className="soft4">{WS[pg].map(([p]) => <K key={p} p={p} s="s" />)}</div>
          <div className="pgs">{Object.keys(WS).map((k) => <Bt key={k} on={pg === k} go={() => setPg(k)} t={k} fr={`Page ${k}`} c="ws lamp" />)}</div>
        </div>
        <div className="kpd"><div className="logo"><b>WAVESTATION</b><small>VECTOR SYNTHESIS · WAVE SEQUENCING</small></div><Keypad b="ws" /><div className="nxt"><Next d={-1} t={<Glyph k="left" />} c="ws" /><Next d={1} t={<Glyph k="right" />} c="ws" /></div><K p="volume" t="VOLUME" /></div>
      </div>
      <R c="low"><Wheels a="PITCH" b="MOD" /><Keys /></R>
    </div>
  );
}
const WsCell = ({ p, t }: { p: NumKey; t: string }) => { const x = useParam(p); return <span style={cssv({ "--n": x.n })}><small>{t}</small><b>{x.say}</b><i /></span>; };

const TABLES = ["VOX", "STRING", "RESO", "PWM", "BELL", "FORMANT", "ORGAN", "CLANG"] as const;
export function Ppg() {
  const u = useUnit(), s = useSounds();
  return (
    <div className="vf-b">
      <div className="hd"><b>wave 2.2</b><small>WAVETABLE SYNTHESIZER</small><span>HAMBURG 1982</span></div>
      <div className="top">
        <div className="mx">
          <K p="lfoRate" t="LFO RATE" /><K p="toPitch" t="LFO → PITCH" /><K p="toMorph" t="LFO → WAVES" /><Pick p="lfoShape" o={[LFO[1], LFO[2], LFO[0]]} fr="Forme de la modulation" t="WAVESHAPE" spread={110} s="s" />
          <K p="fAttack" t="ATTACK 1" /><K p="fDecay" t="DECAY 1" /><K p="fSustain" t="SUSTAIN 1" /><K p="scan" t="ENV 1 → WAVES" />
          <K p="attack" t="ATTACK 2" /><K p="aDecay" t="DECAY 2" /><K p="aSustain" t="SUSTAIN 2" /><K p="release" t="RELEASE 2" />
        </div>
        <div className="ctr">
          <div className="lcd2"><span>PROGRAM {two(s.i + 1)}  {nameOf(u)}</span><span>WAVETAB {u.p.wave.toUpperCase()}  POS {two(Math.round(u.p.morph * 63))}  OCT {u.p.octave}</span></div>
          <div className="tabsw" role="group" aria-label="Les huit tables d'ondes">{NAMES.map(([w, fr], i) => <button type="button" key={w} data-p="wave" aria-pressed={u.p.wave === w} title={`Table ${i + 1} : ${typeof fr === "string" ? fr : w}`} onClick={() => u.set({ wave: w } as Partial<VstParams>)}><Mountains a={w} n={9} fr={`Table ${i + 1}`} /><span>{i + 1} {TABLES[i]}</span></button>)}</div>
          <div className="kp"><Keypad b="pg" /><G><Next d={1} t={<Glyph k="up" />} c="pg" /><Next d={-1} t={<Glyph k="down" />} c="pg" /></G><G><Bt on={u.v.seqOn} go={() => { u.v.toggleSeq(); u.redo(); }} t="SEQU." fr="Lance la séquence" c="pg lamp" /><On p="unison" to={2} t="DUAL" fr="Deux voix par note" c="pg lamp" /></G></div>
        </div>
        <div className="mx">
          <K p="morph" t="WAVES OSC" /><K p="detune" t="DETUNE" /><K p="subLevel" t="SUB OSC" /><K p="noiseLevel" t="NOISE" />
          <K p="cutoff" t="VCF CUTOFF" /><K p="resonance" t="VCF EMPHASIS" /><K p="envDepth" t="ENV 1 → VCF" /><K p="track" t="KF" />
          <K p="tune" t="TUNING" /><K p="glide" t="BASIS" /><K p="drive" t="8 BIT" /><K p="volume" t="LOUDNESS" />
        </div>
      </div>
      <R c="low"><Wheels a="BENDER" b="WAVES" /><Keys /></R>
    </div>
  );
}

const Reel = ({ run }: { run: boolean }) => <svg className="reel" data-run={run || undefined} viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="33" className="tp" />{[0, 120, 240].map((a) => <path key={a} transform={`rotate(${a} 50 50)`} d="M50 44C38 30 38 14 50 8C62 14 62 30 50 44" />)}<circle cx="50" cy="50" r="7" className="hb" /></svg>;
export function Basildon() {
  const u = useUnit(), v = u.v, { a, b } = useVolumes();
  return (
    <div className="vf-b">
      <div className="back">
        <div className="deck"><Reel run={v.seqOn} /><div className="hd"><b>4-TRACK</b><Bt on={v.seqOn} go={() => { v.toggleSeq(); u.redo(); }} t={v.seqOn ? "STOP" : "PLAY"} fr="Lance la bande : la séquence de ce son" c="rock red" /><small>{Math.round(v.bpm())} BPM</small></div><Reel run={v.seqOn} /></div>
        <Shelf />
      </div>
      <div className="bench">
        <section className="syn one"><header>SOLO ONE</header><div className="pn"><Pick p="octave" o={FEET} fr="Octave" t="OCTAVE" spread={180} s="s" c="bar" /><Pick p="wave" o={SHAPES("triangle", "saw", "square", "supersaw")} fr="Onde de l'oscillateur 1" t="WAVE 1" spread={150} s="s" c="bar" /><Pick p="waveB" o={SHAPES("triangle", "saw", "square", "metallic")} fr="Onde de l'oscillateur 2" t="WAVE 2" spread={150} s="s" c="bar" /><K p="semi" t="INTERVAL" s="s" /><K p="detune" t="BEAT" s="s" /><Kv {...a} t="OSC 1" s="s" /><Kv {...b} t="OSC 2" s="s" /><K p="glide" t="GLIDE" s="s" /><On p="sync" to={0.4} t="SYNC" c="rock blue" /></div></section>
        <section className="syn two"><header>CS-ONE</header><div className="pn">{slides(["cutoff", "CUTOFF", "s"], ["resonance", "RESO", "s"], ["envDepth", "EG INT", "s"], ["attack", "A", "s"], ["decay", "D", "s"], ["sustain", "S", "s"], ["release", "R", "s"], ["noiseLevel", "NOISE", "s"], ["volume", "VOLUME", "s"])}</div></section>
        <section className="syn three"><header>COMPUPHONIC</header><div className="pn"><K p="twin" t="DOUBLE" s="s" /><K p="drift" t="DRIFT" s="s" /><K p="subLevel" t="SUB" s="s" /><K p="lfoRate" t="LFO RATE" s="s" /><K p="toPitch" t="VIBRATO" s="s" /><K p="pwmMod" t="PWM" s="s" /><On p="chorus" to={0.5} t="CHORUS" c="cap orange" /><K p="delay" t="TAPE ECHO" s="s" /></div><Prog from={0} n={8} b="cap" /></section>
      </div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}

const IRON: [VstParams extends { metal?: infer M } ? NonNullable<M> : never, string, number, ReactNode][] = [
  ["pipe", "PIPE", 60, <><path d="M14 72L74 22L86 34L26 86Z" /><ellipse cx="80" cy="28" rx="9" ry="8" className="dk" /></>],
  ["rail", "RAIL", 64, <><path d="M22 20H78V32H58V66H86V80H14V66H42V32H22Z" /><path d="M46 32H54V66H46Z" className="dk" /></>],
  ["anvil", "ANVIL", 57, <><path d="M6 30H40V26H92V42C78 44 70 50 66 58H72V66H80V80H24V66H34V56C30 48 18 42 6 30Z" /><path d="M40 30H88V34H40Z" className="hi" /></>],
  ["gong", "GONG", 48, <><path d="M14 8H86V14H82V92H76V14H24V92H18V14H14Z" className="dk" /><circle cx="50" cy="52" r="27" /><circle cx="50" cy="52" r="10" className="hi" /></>],
  ["glass", "GLASS", 72, <><path d="M20 14L52 8L44 44Z" /><path d="M56 12L88 24L52 48Z" className="hi" /><path d="M12 30L40 52L22 88Z" className="hi" /><path d="M48 54L86 40L78 86L44 90Z" /></>],
  ["sheet", "SHEET", 52, <path key="s" d="M10 24Q17 12 24 24T38 24T52 24T66 24T80 24T94 24V78Q87 90 80 78T66 78T52 78T38 78T24 78T10 78Z" />],
  ["hammer", "HAMMER", 45, <><path d="M46 36H56L60 92H42Z" className="wd" /><path d="M18 14H76L88 26L76 40H18Z" /></>],
  ["chain", "CHAIN", 67, <>{[[24, 26], [42, 42], [60, 58], [78, 74]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="15" ry="9" transform={`rotate(${i % 2 ? 20 : 70} ${x} ${y})`} className="ln" />)}</>],
  ["spring", "SPRING", 40, <>{[16, 28, 40, 52, 64, 76, 88].map((y) => <ellipse key={y} cx="50" cy={y - 2} rx="27" ry="7" className="ln" transform={`rotate(-7 50 ${y})`} />)}</>],
];
export function Hansa() {
  const u = useUnit();
  return (
    <div className="vf-b">
      <div className="hall">
        <div className="sign"><b>HANSA</b><small>THE BIG HALL BY THE WALL · BERLIN 1984</small></div>
        <svg width="0" height="0" aria-hidden="true"><defs><linearGradient id="iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="oklch(0.88 0.01 80)" /><stop offset=".45" stopColor="oklch(0.56 0.015 70)" /><stop offset=".6" stopColor="oklch(0.74 0.015 75)" /><stop offset="1" stopColor="oklch(0.36 0.02 60)" /></linearGradient></defs></svg>
        <div className="objs" role="group" aria-label="Les objets à frapper">{IRON.map(([m, t, note, art]) => <button type="button" key={m} data-p="metal" aria-pressed={u.p.metal === m} title={`${t} : frappe-le. Le clavier joue ensuite cet objet.`} onPointerDown={() => { u.set({ metal: m }); u.on(note, 1); }} onPointerUp={() => u.off(note)} onPointerLeave={() => u.off(note)} onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) { u.set({ metal: m }); u.on(note, 1); } }} onKeyUp={() => u.off(note)}><svg viewBox="0 0 100 100" aria-hidden="true">{art}</svg><span>{t}</span></button>)}</div>
        <Shelf c="reels" />
      </div>
      <div className="desk">
        <S t="THE BLOW"><F p="fmIndex" t="FORCE" c="red" /><F p="fmDecay" t="RING" c="white" /><F p="decay" t="LENGTH" c="white" /><F p="release" t="HAND OFF" c="white" /></S>
        <S t="THE METAL"><F p="fmRatio" t="BEND" c="blue" /><F p="tune" t="PITCH" c="blue" /><F p="noiseLevel" t="RUST" c="blue" /><F p="drive" t="CRUSH" c="orange" /></S>
        <S t="THE HALL"><F p="reverb" t="FAR MICS" c="green" /><F p="width" t="SPREAD" c="green" /><F p="delay" t="SLAPBACK" c="green" /></S>
        <S t="SPACE"><B p="space" c="col" fr="Le lieu" b="dsk" o={[["hansa", "HALL", "La grande salle, micros loin"], ["gated", "GATED", "La salle coupée net"], ["plate", "PLATE", "La plaque"], ["room", "STAIRS", "La cage d'escalier"]]} /></S>
        <S t="CHANNEL"><K p="hpf" t="LOW CUT" s="s" /><K p="cutoff" t="HIGH CUT" s="s" /><K p="envDepth" t="ATTACK EQ" s="s" /><K p="resonance" t="PEAK" s="s" /><K p="toPitch" t="WOBBLE" s="s" /><K p="lfoRate" t="SPEED" s="s" /></S>
        <S t="MASTER"><F p="volume" t="LEVEL" c="red" /></S>
      </div>
      <R c="low"><Wheels /><Keys /></R>
    </div>
  );
}

// my own drawing: a stem, two leaves, petals folded over each other
const Rose = () => <svg className="rose" viewBox="0 0 120 260" aria-hidden="true"><path d="M62 92C58 130 70 160 60 196C56 214 58 236 52 254" /><path d="M62 150C78 132 98 132 108 118C104 144 88 158 63 158" /><path d="M61 190C44 176 28 180 14 166C20 192 38 202 59 200" /><path d="M60 92C36 92 22 74 24 50C34 56 40 58 46 56C38 40 44 22 60 12C76 20 84 38 76 56C82 58 90 54 98 48C100 74 84 92 60 92Z" /><path d="M46 56C50 72 70 74 76 56M60 12C52 26 52 38 60 46C70 38 70 26 60 12M52 50C56 62 68 60 70 48" /></svg>;
export function Violator() {
  const u = useUnit();
  const s = useSounds();
  const page = Math.floor(s.i / 8) * 8;
  const num = String(s.i + 1).padStart(2, "0");
  const pageNo = String(Math.floor(s.i / 8) + 1).padStart(2, "0");
  const pages = String(Math.max(1, Math.ceil(s.n / 8))).padStart(2, "0");

  return (
    <div className="vf-b vl2">
      <div className="vl-body">
        <header className="vl-head">
          <span className="vl-screw vl-screw-1" />
          <span className="vl-screw vl-screw-2" />
          <span className="vl-screw vl-screw-3" />
          <span className="vl-screw vl-screw-4" />

          <div className="vl-grille vl-grille-l" />

          <div className="vl-brand">
            <div className="vl-name">VIOLATOR</div>
            <div className="vl-sub">VOCAL AND STRING SYNTHESIZER</div>
          </div>

          <div className="vl-grille vl-grille-r" />
        </header>

        <div className="vl-main">
          <div className="vl-left">
            <div className="vl-medal" aria-hidden="true">
              <Rose />
            </div>

            <div className="vl-bouche">
              <div className="vl-bouche-title">BOUCHE</div>
              <div className="vl-pad-frame">
                <div className="vl-pad">
                  <Pad2 x="vowel" y="breath" fr="La bouche : à gauche « ou », à droite « i », en haut plus de souffle">{null}</Pad2>
                </div>
                <div className="vl-pad-marks" aria-hidden="true">
                  <span>OU</span>
                  <span>O</span>
                  <span>A</span>
                  <span>É</span>
                  <span>I</span>
                </div>
              </div>
            </div>
          </div>

          <div className="vl-center">
            <div className="vl-lcd-wrap">
              <div className="vl-lcd">
                <div className="vl-screen">
                  <div className="vl-screen-head">
                    <span className="vl-sound-name">{nameOf(u)}</span>
                    <span className="vl-prog-num">{num}</span>
                  </div>

                  <div className="vl-screen-main">
                    <div className="vl-scope">
                      <Scope bars />
                    </div>
                    <div className="vl-env">
                      <Env />
                    </div>
                  </div>

                  <div className="vl-screen-foot">
                    <span>VOCAL / STRING</span>
                    <span>{pageNo} / {pages}</span>
                  </div>
                </div>
                <div className="vl-glass" />
              </div>
            </div>

            <div className="vl-progs">
              <Next d={-1} t={<Glyph k="left" />} c="pg" />

              <div className="vl-prog-bank">
                <Prog n={8} from={page} b="pg" />
              </div>

              <Next d={1} t={<Glyph k="right" />} c="pg" />

              <div className="vl-wheel">
                <span className="vl-wheel-label">PAGE</span>
                <div className="vl-wheel-drum">
                  <Seg t={pageNo} />
                </div>
              </div>
            </div>
          </div>

          <div className="vl-right">
            <div className="vl-bigknobs">
              <div className="vl-knob-xl">
                <K p="cutoff" t="LIGHT" s="xl" />
              </div>
              <div className="vl-knob-xl">
                <K p="reverb" t="CATHEDRAL" s="xl" />
              </div>
            </div>

            <div className="vl-faders">
              <div className="vl-fader">
                <F p="detune" t="ENSEMBLE" />
              </div>
              <div className="vl-fader">
                <F p="unison" t="PLAYERS" />
              </div>
              <div className="vl-fader">
                <F p="subLevel" t="SUB" />
              </div>
              <div className="vl-fader">
                <F p="drive" t="GRIT" />
              </div>
              <div className="vl-fader">
                <F p="volume" t="LEVEL" />
              </div>
            </div>
          </div>
        </div>

        <div className="vl-bank">
          <S t="TIME">
            <R>
              <K p="attack" t="RISE" s="s" />
              <K p="decay" t="FALL" s="s" />
              <K p="sustain" t="HOLD" s="s" />
              <K p="release" t="LEAVE" s="s" />
            </R>
          </S>

          <S t="MOTION">
            <R>
              <K p="lfoRate" t="PULSE" s="s" />
              <K p="toPitch" t="TREMBLE" s="s" />
              <K p="toCut" t="BREATHE" s="s" />
              <K p="toPan" t="DRIFT" s="s" />
            </R>
          </S>

          <S t="TONE">
            <R>
              <K p="resonance" t="EDGE" s="s" />
              <K p="envDepth" t="SWELL" s="s" />
              <K p="hpf" t="AIR" s="s" />
              <K p="width" t="WIDTH" s="s" />
            </R>
          </S>

          <S t="OCTAVE">
            <R>
              <K p="octave" t="OCTAVE" s="s" />
            </R>
          </S>
        </div>
      </div>

      <div className="vl-keybed">
        <R c="low">
          <Wheels />
          <Keys />
        </R>
      </div>
    </div>
  );
}