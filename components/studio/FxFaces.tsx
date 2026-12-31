"use client";
// The front panels of the effects, one per machine. They hold no logic: every part turns one setting (see fxKit.tsx), its look is in fxFace.css.
import type { CSSProperties, ReactNode } from "react";
import { DIAL_INK } from "@/lib/fxPlugs";
import { dial, G, R, S } from "../jam/vstFaceKit";
import { FxEq } from "./FxEq";
import { Fb, Fk, Fm, Fo, Fs, Fv, Lamps, Needle, Plot, useFx, useSetting } from "./fxKit";
import "../jam/vstFace.css";
import "./fxFace.css";
import "../jam/vstPhoto.css";

const css = (o: Record<string, string | number>) => o as CSSProperties;
const Screws = () => <><i className="sc a" /><i className="sc b" /><i className="sc c" /><i className="sc d" /></>;
const Plate = ({ t, s }: { t: string; s?: string }) => <div className="fx-name"><b>{t}</b>{s && <small>{s}</small>}</div>;

function Fet() { return <div className="vf-b rackunit"><Screws /><Fk k="input" s="xl" /><Fk k="output" s="l" /><G><Fk k="attack" s="s" /><Fk k="release" s="s" /></G><Fb k="ratio" b="key" t="TAUX" col /><G><Needle what="gr" /><Plate t="FET 67" s="Amplificateur limiteur" /></G></div>; }
function Opto() { return <div className="vf-b rackunit"><Screws /><G><Fb k="limit" b="key" col /></G><Fk k="gain" s="l" /><G><Plate t="Opto Lampe" s="Niveleur" /><Needle what="gr" /></G><Fk k="peak" s="l" /><Fk k="emph" s="s" /></div>; }
function Vca() { return <div className="vf-b rackunit"><Screws /><Needle what="gr" t="dB" /><S t="COMPRESSEUR DE BUS" f={3}><Fk k="thresh" s="m" c="k-red" /><Fs k="attack" s="s" /><Fs k="ratio" s="s" /><Fs k="release" s="s" /><Fk k="makeup" s="m" c="k-blue" /><Fk k="hpf" s="s" /></S></div>; }
function Limit() {
  const g = useSetting("gain").v, c = useSetting("ceil").v;
  return <div className="vf-b rackunit"><Plot label="Ce qui entre, ce qui sort" y={(x) => Math.min(c, x * 36 - 36 + g) / 36 + 1}><path d={`M0 ${(-72 * c) / 36 + 6}H200`} className="t" vectorEffect="non-scaling-stroke" /></Plot><Fk k="gain" s="l" /><Fk k="ceil" s="m" /><Fk k="release" s="m" /><R><Lamps what="in" t="ENTRÉE" /><Lamps what="gr" t="RETENU" /><Lamps what="out" t="SORTIE" /></R></div>;
}
function Env() {
  const a = useSetting("attack").v, s = useSetting("sustain").v;
  return <div className="vf-b"><Plot n={180} label="La forme d'un coup" y={(x) => { const t = x * 1.06 - 0.06; return t < 0 ? 0 : Math.min(1, t / 0.012) * (0.42 * 2 ** a * Math.exp(-t * 26) + 0.4 * 2 ** (s * 0.9) * Math.exp((-t * 4.2) / 2 ** (s * 1.6))); }} /><R c="mid"><Fk k="attack" s="xl" /><Fk k="speed" s="s" /><Fk k="sustain" s="xl" /></R></div>;
}
function Tube() {
  const d = useSetting("drive").v;
  return (
    <div className="vf-b"><Screws />
      <R c="mid"><Fk k="drive" s="xl" />
        <G c="cage"><svg viewBox="0 0 320 118" style={css({ "--hot": 0.35 + 0.65 * d })} aria-hidden="true">
          <defs><linearGradient id="fxGlass" x1="0" x2="1"><stop offset="0" stopColor="oklch(0.95 0.01 90)" stopOpacity="0.42" /><stop offset="0.18" stopColor="oklch(0.95 0.01 90)" stopOpacity="0.08" /><stop offset="0.8" stopColor="oklch(0.95 0.01 90)" stopOpacity="0.04" /><stop offset="1" stopColor="oklch(0.95 0.01 90)" stopOpacity="0.3" /></linearGradient><radialGradient id="fxHot"><stop offset="0" stopColor="oklch(0.86 0.17 65)" /><stop offset="0.35" stopColor="oklch(0.68 0.19 48)" stopOpacity="0.55" /><stop offset="1" stopColor="oklch(0.5 0.18 38)" stopOpacity="0" /></radialGradient></defs>
          {[0, 1, 2, 3].map((i) => <g key={i} transform={`translate(${40 + i * 80} 0)`}>
            <ellipse cy="70" rx="44" ry="56" fill="url(#fxHot)" style={{ opacity: "var(--hot)" }} />
            <rect x="-15" y="34" width="30" height="46" rx="2" fill="oklch(0.3 0.008 260)" stroke="oklch(0.5 0.01 260)" /><path d="M-15 46H15M-15 58H15M-15 70H15" stroke="oklch(0.2 0.005 260)" strokeWidth="2" /><path d="M-3 84V32M3 84V32" stroke="oklch(0.88 0.16 70)" strokeWidth="2" style={{ opacity: "var(--hot)" }} />
            <path d="M-9 34L-6 24H6L9 34" fill="none" stroke="oklch(0.55 0.01 260)" strokeWidth="1.5" /><ellipse cy="19" rx="10" ry="5" fill="oklch(0.5 0.01 260 / 0.75)" />
            <path d="M-22 100V28Q-22 6 0 6Q22 6 22 28V100Z" fill="url(#fxGlass)" stroke="oklch(0.9 0.01 90 / 0.4)" /><path d="M-15 92V30Q-15 16 -6 12" fill="none" stroke="oklch(1 0 0 / 0.5)" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="-24" y="98" width="48" height="20" rx="2" fill="oklch(0.17 0.005 60)" /><path d="M-24 101H24" stroke="oklch(1 0 0 / 0.2)" />
          </g>)}
        </svg><Fb k="kind" b="key lamp" /></G>
        <div className="four"><Fk k="bias" s="s" /><Fk k="tone" s="s" /><Fk k="low" s="s" /></div></R>
    </div>
  );
}
const Reel = ({ x, r }: { x: number; r: number }) => <g transform={`translate(${x} 56)`}><circle r="50" fill="oklch(0.78 0.006 260)" stroke="oklch(0.45 0.006 260)" /><circle r={r} fill="oklch(0.27 0.035 45)" stroke="oklch(0.2 0.03 45)" />{[0.82, 0.9].map((k) => <circle key={k} r={r * k} fill="none" stroke="oklch(0.36 0.04 45)" strokeWidth="0.7" />)}{[0, 120, 240].map((a) => <path key={a} transform={`rotate(${a + x})`} d="M-9 -20Q0 -24 9 -20L15 -40Q0 -48 -15 -40Z" fill="oklch(0.3 0.03 45)" stroke="oklch(0.6 0.006 260)" strokeWidth="1.5" />)}<circle r="13" fill="oklch(0.86 0.006 260)" stroke="oklch(0.4 0 0)" /><circle r="4" fill="oklch(0.25 0 0)" />{[0, 120, 240].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -5V-12" stroke="oklch(0.3 0 0)" strokeWidth="3" />)}</g>;
function Tape() {
  return <div className="vf-b"><div className="deck"><svg viewBox="0 0 420 116" aria-hidden="true"><Reel x={62} r={42} /><Reel x={358} r={30} /><path d="M96 82L150 98H270L332 72" fill="none" stroke="oklch(0.3 0.045 45)" strokeWidth="2.5" /><rect x="152" y="66" width="116" height="38" rx="3" fill="oklch(0.6 0.005 260)" stroke="oklch(0.4 0 0)" />{[172, 210, 248].map((x) => <rect key={x} x={x - 11} y="76" width="22" height="26" rx="2" fill="oklch(0.36 0.005 260)" stroke="oklch(0.85 0 0)" strokeWidth="0.8" />)}{[142, 278].map((x) => <circle key={x} cx={x} cy="98" r="8" fill="oklch(0.85 0 0)" stroke="oklch(0.4 0 0)" />)}</svg><Needle what="out" t="VU" /></div><R c="mid"><Fk k="drive" s="l" /><Fk k="bump" s="s" /><Fk k="age" s="s" /><Fb k="speed" b="key lamp" t="VITESSE (POUCES/S)" /><Fk k="wow" s="s" /><Fk k="flutter" s="s" /><Fk k="hiss" s="s" /></R></div>;
}
function Crush() {
  const b = useSetting("bits").v, r = useSetting("rate").v, q = 2 ** (b - 1), hold = Math.max(1, Math.round(160 / (6 + 54 * (r / 48000) ** 0.5)));
  return <div className="vf-b"><div className="stripe"><Plate t="Broyeur" s="Échantillonneur" /><div className="lcd"><Plot n={160} label="L'onde en marches" y={(x) => 0.5 + 0.46 * (Math.round(Math.sin(2 * Math.PI * 2 * (Math.floor((x * 160) / hold) * hold / 160)) * q) / q)} /><p><Fv k="bits" /> bits <Fv k="rate" /></p></div></div><R c="mid"><Fk k="bits" s="l" /><Fk k="rate" s="l" /><Fk k="drive" s="m" /><Fk k="smooth" s="m" /><Fb k="clip" b="key" t="ÉCRÊTAGE" /></R></div>;
}
function Knob() {
  const a = useSetting("amount").v;
  return <div className="vf-b"><Lamps what="gr" t="SERRE" /><div className="halo"><svg viewBox="-110 -110 220 220" aria-hidden="true">{Array.from({ length: 31 }, (_, i) => <path key={i} transform={`rotate(${-140 + (280 * i) / 30})`} d="M0 -99V-90" strokeWidth="4" strokeLinecap="round" stroke={i / 30 <= a + 0.001 && a > 0 ? "oklch(0.8 0.17 62)" : "oklch(0.34 0.01 60)"} />)}</svg><Fk k="amount" s="xl" c="giant" t="" /></div><Lamps what="out" t="SORTIE" /><Fb k="mode" b="key round" /></div>;
}
function Width() {
  const w = useSetting("width").v, t = useSetting("turn").v, m = useSetting("monoF").v, half = Math.min(88, 44 * w + 2), at = (deg: number, r: number) => { const a = ((deg + t * 45) * Math.PI) / 180; return `${(120 + r * Math.sin(a)).toFixed(1)} ${(112 - r * Math.cos(a)).toFixed(1)}`; };
  return <div className="vf-b"><svg className="field" viewBox="0 0 240 120" role="img" aria-label="Ouverture de l'image stéréo"><path d="M20 112A100 100 0 0 1 220 112Z" className="bg" />{[35, 70, 100].map((r) => <path key={r} d={`M${120 - r} 112A${r} ${r} 0 0 1 ${120 + r} 112`} className="gr" />)}<path d="M120 112L49 41M120 112V12M120 112L191 41" className="gr" /><path d={`M120 112L${at(-half, 96)}A96 96 0 0 1 ${at(half, 96)}Z`} className="fan" />{m > 20 && <rect x="115" y={112 - 14 - m / 6} width="10" height={14 + m / 6} rx="2" className="mono" />}<text x="30" y="34">G</text><text x="204" y="34">D</text></svg><R c="mid"><Fk k="width" s="xl" /><Fk k="spread" s="m" /><Fk k="monoF" s="m" /><Fk k="turn" s="m" /></R></div>;
}
function Chorus() { return <div className="vf-b"><Plate t="Chorus 81" s="Ensemble stéréo" /><i className="band r" /><i className="band b" /><R c="mid"><Fb k="mode" b="key lamp" t="CHORUS" /><Fk k="rate" s="m" /><Fk k="depth" s="m" /><Fk k="width" s="m" /><Fk k="warm" s="m" /></R></div>; }
function Phaser() {
  const c = useSetting("center").v, fb = useSetting("fb").v, st = [4, 6, 8, 12][useSetting("stages").v], n = st / 2;
  return <div className="vf-b"><Plate t="Phaser 12" s="Déphaseur" /><R c="mid"><Fk k="rate" s="xl" /><G><Plot n={200} label="Les creux du filtre" y={(x) => { const hz = 40 * 2 ** (x * 9), ph = st * Math.atan(hz / c), q = 0.5 + 0.5 * Math.cos(ph); return n ? 0.12 + 0.8 * q ** (1 - 0.7 * fb) : 1; }} /><R><Fs k="stages" s="s" /><Fm k="sync" /></R></G><div className="four"><Fk k="depth" s="m" /><Fk k="center" s="m" /><Fk k="fb" s="m" /><Fk k="spread" s="m" /></div></R></div>;
}
function Flanger() { return <div className="vf-b"><Screws /><div className="fl-top"><Plate t="Flanger Jet" s="Deux bandes" /><Fo k="through" t="ZÉRO" c="key lamp" /><Fm k="sync" /></div><R c="mid"><Fk k="manual" s="l" /><Fk k="rate" s="l" /><Fk k="depth" s="l" /><Fk k="fb" s="l" /><Fk k="spread" s="l" /></R></div>; }
function Ladder() { return <div className="vf-b wood"><div className="panel"><S t="FILTRE" f={3}><Fk k="drive" s="m" /><Fk k="cutoff" s="xl" /><Fk k="reso" s="l" /><Fs k="mode" s="m" spread={240} /></S><S t="ENVELOPPE"><Fk k="envAmt" s="m" /><Fk k="attack" s="s" /><Fk k="release" s="s" /></S><S t="MODULATION" f={2}><Fk k="lfoAmt" s="m" /><Fk k="lfoRate" s="m" /><Fs k="shape" s="m" spread={240} /><Fm k="sync" /></S></div></div>; }

// the patterns, drawn as the processor plays them (BeatCut in public/fx-worklet.js)
const VOL = ["9999999999999999", "9090909090909090", "1479147914791479", "0099009900990099", "9009009090090090", "9909909099099090", "9999999999999090", "9999999900000000", "9393939393939393", "1122334455667789", "9099090990990909", "9999999999990000"];
const TIME = ["M0 24L60 0", "M0 24L7.5 21M7.5 24L15 21M15 18L22.5 15M22.5 18L30 15M30 12L37.5 9M37.5 12L45 9M45 6L52.5 3M52.5 6L60 3", "M0 24L45 6M45 6L49 4.500M49 6L53 4.500M53 6L56.500 4.500M56.500 6L60 4.500", "M0 24L30 18M30 12L60 6", "M0 24L45 6Q54 1 60 2.500", "M0 24L45 6L60 12", "M0 24L45 6L49 9L52 3L56 8L60 1", "M0 24L15 18M15 24L30 18M30 24L45 18M45 24L60 18", "M0 24L30 12M30 12L35 10M35 12L40 10M40 12L45 10M45 12L50 10M50 12L55 10M55 12L60 10", "M0 24L60 12"];
function Tiles({ k, draw }: { k: string; draw: (i: number) => ReactNode }) { const u = useFx(), { q, v } = useSetting(k); return <div className="tiles" role="group" aria-label={q.fr}>{q.o!.map((l, i) => <button key={l} type="button" aria-pressed={v === i} data-p={k} onClick={() => u.set({ [k]: i })}><svg viewBox="0 0 60 24" aria-hidden="true">{draw(i)}</svg><span>{l}</span></button>)}</div>; }
function Beat() { return <div className="vf-b"><S t="VOLUME" f={3}><Tiles k="vol" draw={(i) => [...VOL[i]].map((c, j) => <rect key={j} x={j * 3.75 + 0.4} width="3" y={24 - 2.6 * +c - 0.6} height={2.6 * +c + 0.6} />)} /></S><S t="TEMPS" f={3}><Tiles k="time" draw={(i) => <path d={TIME[i]} />} /></S><G><Fk k="volAmt" s="m" /><Fk k="timeAmt" s="m" /><Fk k="smooth" s="s" /></G></div>; }

function Techo() { return <div className="vf-b tolex"><div className="panel"><Screws /><G><Needle what="out" t="NIVEAU" /><Fk k="sat" s="s" /></G><G><Plate t="Écho à Bande" s="Trois têtes de lecture" /><Fs k="mode" s="l" spread={260} /></G><div className="four"><Fk k="time" s="l" /><Fk k="fb" s="l" /><Fk k="wow" s="s" /><Fm k="sync" /></div><div className="four"><Fk k="bass" s="m" /><Fk k="treble" s="m" /><Fk k="spring" s="m" /></div></div></div>; }
function Delay() {
  const u = useFx(), [L, Rr, fb, ping, sl, sr] = ["timeL", "timeR", "fb", "ping", "syncL", "syncR"].map((k) => u.x.p[k]), DIV = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 4, 8, 16], sec = (s: number, t: number) => Math.min(4, DIV[s] ? (DIV[s] * 60) / u.bpm : t), tl = sec(sl, L), tr = sec(sr, Rr), end = 4;
  const spikes = (up: boolean) => { const out: [number, number][] = []; for (let t = up ? tl : ping ? tl + tr : tr, g = ping && !up ? fb : 1, step = ping ? tl + tr : up ? tl : tr, i = 0; t < end && g > 0.03 && i < 60; t += step, g *= ping ? fb * fb : fb, i++) out.push([t, g]); return out; };
  const ms = (x: number) => (x < 1 ? `${Math.round(x * 1000)}` : x.toFixed(2).replace(".", ","));
  return <div className="vf-b"><div className="top">{([["G", "syncL", tl], ["D", "syncR", tr]] as const).map(([n, k, t]) => <div key={n} className="clock"><small>{n}</small><output>{ms(t)}<i>{t < 1 ? "ms" : "s"}</i></output><Fm k={k} t="" /></div>)}<svg className="spikes" viewBox="0 0 200 60" preserveAspectRatio="none" role="img" aria-label="Les répétitions, à gauche en haut, à droite en bas"><path d="M0 30H200" className="z" />{([[true, "l"], [false, "r"]] as const).map(([up, c]) => <path key={c} className={c} vectorEffect="non-scaling-stroke" d={spikes(up).map(([t, g]) => `M${(t / end) * 200} 30V${up ? 30 - 27 * g : 30 + 27 * g}`).join("") || "M0 30"} />)}</svg><Fo k="ping" t="PING-PONG" c="key lamp" /></div><R c="mid"><Fk k="timeL" s="m" /><Fk k="timeR" s="m" /><Fk k="fb" s="l" /><Fk k="low" s="s" /><Fk k="high" s="s" /><Fk k="mod" s="s" /><Fk k="duck" s="m" /></R></div>;
}
function PlateFx() { return <div className="vf-b"><Screws /><div className="four"><Fk k="pre" s="m" /><Fk k="low" s="m" /></div><G><svg className="sheet" viewBox="0 0 260 64" aria-hidden="true"><rect x="1" y="1" width="258" height="62" rx="3" fill="oklch(0.17 0.01 180)" /><path d="M34 12H226L222 54H38Z" fill="oklch(0.62 0.012 220)" /><path d="M34 12H226L225 22H35Z" fill="oklch(0.8 0.01 220)" /><path d="M60 12L120 54M96 12L170 54M150 12L212 54" stroke="oklch(0.9 0.006 220 / 0.25)" strokeWidth="9" /><path d="M34 12L14 4M226 12L246 4M38 54L16 61M222 54L244 61" stroke="oklch(0.85 0 0)" strokeWidth="1.5" /></svg><Fk k="decay" s="xl" c="wheel" /><Plate t="Plaque 140" s="Réverbération à plaque" /></G><div className="four"><Fk k="damp" s="m" /><Fk k="mod" s="m" /><Fk k="width" s="m" /></div></div>; }
function Spring() {
  const n = useSetting("springs").v + 1, t = useSetting("tension").v, turns = Math.round(56 - 24 * t);
  return <div className="vf-b"><svg className="coils" viewBox="0 0 520 96" aria-hidden="true"><rect width="520" height="96" rx="3" fill="oklch(0.2 0.006 60)" /><path d="M0 1H520" stroke="oklch(0 0 0 / 0.8)" strokeWidth="6" />{Array.from({ length: n }, (_, j) => { const y = (96 * (j + 1)) / (n + 1), at = Array.from({ length: turns }, (_, i) => 34 + (452 * i) / turns), w = 452 / turns; return <g key={j}><path d={`M8 ${y}H34M486 ${y}H512`} stroke="oklch(0.75 0 0)" strokeWidth="2.5" />{at.map((x) => <g key={x}><path d={`M${x} ${y + 9}C${x + w * 0.2} ${y + 13} ${x + w * 0.9} ${y + 9} ${x + w} ${y - 9}`} stroke="oklch(0.4 0.005 260)" strokeWidth="2.4" fill="none" /><path d={`M${x} ${y + 9}C${x - w * 0.5} ${y} ${x + w * 0.1} ${y - 14} ${x + w * 0.7} ${y - 9}`} stroke="oklch(0.86 0.006 260)" strokeWidth="2.6" fill="none" /></g>)}</g>; })}{[5, 515].map((x) => <rect key={x} x={x - 5} y="10" width="10" height="76" fill="oklch(0.55 0.005 260)" />)}</svg><R c="mid"><Plate t="Ressorts" s="Bac de réverbération" /><Fb k="springs" b="key lamp" t="RESSORTS" /><Fk k="decay" s="l" /><Fk k="tension" s="m" /><Fk k="drip" s="m" /><Fk k="tone" s="m" /><Fk k="shake" s="m" /></R></div>;
}
function Room() {
  const d = useSetting("decay").v, damp = useSetting("damp").v, size = useSetting("size").v;
  const ridge = (j: number) => { const len = 26 + 150 * Math.log10(1 + d * (1 - (j / 7) * (0.35 + 0.6 * damp))) / Math.log10(21), y = 118 - j * 9, h = 62 - j * 4; return `M10 ${y}${Array.from({ length: 61 }, (_, i) => { const x = i / 60, e = Math.exp((-x * 330) / len), r = 0.82 + 0.18 * Math.sin(i * (1.7 + j * 0.31) + j * 2); return `L${(10 + 380 * x).toFixed(1)} ${(y - h * Math.min(1, x * (26 / size)) * e * r).toFixed(1)}`; }).join("")}V${y}Z`; };
  return <div className="vf-b"><Fb k="type" b="key" /><svg className="land" viewBox="0 0 400 126" preserveAspectRatio="none" role="img" aria-label="La réverbération qui s'éteint, des graves devant aux aigus derrière">{[6, 5, 4, 3, 2, 1, 0].map((j) => <path key={j} d={ridge(j)} vectorEffect="non-scaling-stroke" style={{ "--j": j / 6 } as CSSProperties} />)}</svg><R c="mid"><Fk k="decay" s="xl" /><Fk k="size" s="m" /><Fk k="pre" s="m" /><Fk k="damp" s="m" /><Fk k="low" s="s" /><Fk k="dense" s="s" /><Fk k="width" s="s" /><Fo k="freeze" t="GELER" c="key lamp" /></R></div>;
}

function Gate() {
  const t = useSetting("thr").v, r = useSetting("range").v, flip = useSetting("flip").v;
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Porte" s="Ouvre sur les coups, ferme les silences" /><Fo k="flip" t="INVERSE" c="key lamp" /><Lamps what="gr" t="RETENU" /></div><Plot n={200} label="Ce qui entre, ce qui sort" y={(x) => { const db = x * 80 - 80; return (db + (db >= t !== !!flip ? 0 : r)) / 80 + 1; }} /><R c="mid"><Fk k="thr" s="xl" /><Fk k="range" s="l" /><Fk k="attack" s="m" /><Fk k="hold" s="m" /><Fk k="release" s="m" /><Fk k="key" s="m" /></R></div>;
}
const swing = (shape: number, x: number) => { const p = x % 1; return shape === 1 ? (p < 0.5 ? 1 : 0) : shape === 2 ? p : shape === 3 ? 1 - p : 0.5 - 0.5 * Math.cos(2 * Math.PI * p); };
function Trem() {
  const d = useSetting("depth").v, shape = useSetting("shape").v, pan = useSetting("pan").v, soft = 0.002 + 0.05 * useSetting("smooth").v;
  const side = (off: number) => (x: number) => { let s = 0; for (let k = 0; k < 9; k++) s += swing(shape, x * 2 + 2 + off + (k - 4) * soft); return 0.04 + 0.92 * (1 - d * (1 - s / 9)); };
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Trémolo Pan" s="Le volume se balance, ou passe d'un côté à l'autre" /><Fm k="sync" /></div><div className="two"><Plot n={200} label="Volume à gauche, sur deux tours" y={side(0)} /><Plot n={200} label="Volume à droite, sur deux tours" y={(x) => side(0)(x) * (1 - pan) + side(0.5)(x) * pan} /></div><R c="mid"><Fk k="rate" s="l" /><Fk k="depth" s="xl" /><Fk k="pan" s="l" /><Fk k="smooth" s="m" /><Fb k="shape" b="key" t="FORME" /></R></div>;
}
function Ring() {
  const f = useSetting("freq").v, mode = useSetting("mode").v, n = 2 + 5 * Math.log10(Math.max(1, f));
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Anneau" s="Deux sons multipliés" /><Fb k="mode" b="key" /></div><R c="mid"><Plot n={260} label={mode ? "Une note dont la hauteur a glissé" : "Une note dans l'anneau"} y={(x) => 0.5 + 0.46 * (mode ? Math.sin(2 * Math.PI * x * (mode === 1 ? 6 + n : Math.max(1, 14 - n))) : Math.sin(12 * Math.PI * x) * Math.sin(2 * Math.PI * n * x))} /><Fk k="freq" s="xl" /><Fk k="lfo" s="m" /><Fk k="rate" s="m" /><Fk k="fb" s="m" /><Fk k="spread" s="m" /></R></div>;
}
const LIPS = [[44, 26], [50, 13], [54, 7], [27, 23], [17, 14]]; // half width, half opening of A, É, I, O, OU
function Vowel() {
  const a = LIPS[Math.round(useSetting("from").v)], b = LIPS[Math.round(useSetting("to").v)], m = useSetting("morph").v, w = a[0] + (b[0] - a[0]) * m, h = a[1] + (b[1] - a[1]) * m;
  const lip = (x: number, y: number) => `M${70 - x} 45C${70 - x * 0.5} ${45 - y * 1.33} ${70 + x * 0.5} ${45 - y * 1.33} ${70 + x} 45C${70 + x * 0.5} ${45 + y * 1.33} ${70 - x * 0.5} ${45 + y * 1.33} ${70 - x} 45Z`;
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Voyelles" s="Une bouche devant le son" /><Fm k="sync" /></div><R c="mid"><Fb k="from" b="key" t="DE" col /><svg className="mouth" viewBox="0 0 140 90" role="img" aria-label="La forme de la bouche"><path d={lip(w + 11, h + 9)} className="lip" /><path d={lip(w, h)} className="in" /><path d={`M${70 - w * 0.62} ${45 - h * 0.72}Q70 ${45 - h * 0.98} ${70 + w * 0.62} ${45 - h * 0.72}L${70 + w * 0.5} ${45 - h * 0.45}Q70 ${45 - h * 0.6} ${70 - w * 0.5} ${45 - h * 0.45}Z`} className="teeth" /></svg><Fb k="to" b="key" t="VERS" col /></R><R c="mid"><Fk k="morph" s="xl" /><Fk k="lfo" s="l" /><Fk k="rate" s="m" /><Fk k="env" s="m" /><Fk k="sharp" s="m" /><Fk k="size" s="m" /></R></div>;
}
function Harmo() { return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Harmoniseur" s="Deux voix de plus, à la hauteur voulue" /></div><R><S t="VOIX 1"><Fv k="a" c="big" /><Fk k="a" s="l" /><Fk k="lvlA" s="m" /></S><S t="VOIX 2"><Fv k="b" c="big" /><Fk k="b" s="l" /><Fk k="lvlB" s="m" /></S></R><R c="mid"><Fk k="dry" s="m" /><Fk k="fine" s="m" /><Fk k="delay" s="m" /><Fk k="fb" s="m" /></R></div>; }
function Rotary() {
  const v = Math.round(useSetting("speed").v), sp = useSetting("spread").v * 90, turn = v === 2 ? undefined : { animationDuration: v ? "0.15s" : "1.25s" }, slow = v === 2 ? undefined : { animationDuration: v ? "0.18s" : "1.5s" }; // the true speeds of the two rotors
  const mic = (a: number) => { const t = ((a - 90) * Math.PI) / 180; return <circle key={a} cx={60 + 54 * Math.cos(t)} cy={60 + 54 * Math.sin(t)} r="4" className="mic" />; };
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Cabine Tournante" s="Pavillon et tambour, ampli à lampes" /><Fb k="speed" b="key lamp" /></div><div className="cab"><svg viewBox="0 0 120 120" role="img" aria-label="Le pavillon vu de dessus, et les deux micros"><circle cx="60" cy="60" r="44" className="well" /><g className={turn && "spin"} style={turn}><path d="M56 56L38 24Q60 12 82 24L64 56Z" className="horn" /><path d="M56 64L44 92Q60 98 76 92L64 64Z" className="dummy" /><circle cx="60" cy="60" r="7" className="hub" /></g>{mic(-sp)}{mic(sp)}</svg><svg viewBox="0 0 120 120" role="img" aria-label="Le tambour des graves vu de dessus"><circle cx="60" cy="60" r="44" className="well" /><g className={slow && "spin"} style={slow}><circle cx="60" cy="60" r="38" className="tub" /><path d="M60 60L30 37A38 38 0 0 1 90 37Z" className="horn" /><circle cx="60" cy="60" r="7" className="hub" /></g></svg></div><R c="mid"><Fk k="horn" s="l" /><Fk k="drum" s="l" /><Fk k="drive" s="m" /><Fk k="doppler" s="m" /><Fk k="spread" s="m" /><Fk k="accel" s="m" /></R></div>;
}
const spot = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
function Cloud() {
  const size = useSetting("size").v, n = Math.round(useSetting("density").v), spray = useSetting("spray").v, w = useSetting("width").v, up = useSetting("shine").v, pitch = useSetting("pitch").v;
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Nuage" s="Le son en poussière de grains" /><Fo k="freeze" t="GELER" c="key lamp" /></div><svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Les grains d'une seconde : à droite le présent, plus haut les plus aigus">{Array.from({ length: n }, (_, i) => <ellipse key={i} cx={388 - 14 * spot(i, 1) - 360 * spray * spot(i, 2)} cy={58 - pitch * 1.1 - (spot(i, 3) < up ? 24 : 0) + (spot(i, 4) - 0.5) * 46 * w} rx={2 + size / 22} ry={2.2 + size / 90} style={{ opacity: 0.35 + 0.5 * spot(i, 5) }} />)}</svg><R c="mid"><Fk k="size" s="l" /><Fk k="density" s="l" /><Fk k="spray" s="l" /><Fk k="pitch" s="m" /><Fk k="shine" s="m" /><Fk k="back" s="m" /><Fk k="width" s="m" /><Fk k="fb" s="m" /></R></div>;
}
function Reverse() {
  const s = useSetting("swell").v, fb = useSetting("fb").v;
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Écho à l'envers" s="La note revient par la fin" /><Fm k="sync" /></div><Plot n={240} label="Le volume des tours : chacun gonfle, puis s'arrête net" y={(x) => { const k = Math.floor(x * 4), t = x * 4 - k; return k > 3 ? 0 : 0.94 * fb ** (k * 0.7) * (1 - s + s * t) * Math.min(1, (1 - t) * 30, t * 30 + 0.05); }} /><R c="mid"><Fk k="time" s="xl" /><Fk k="swell" s="l" /><Fk k="fb" s="l" /><Fk k="low" s="m" /><Fk k="high" s="m" /></R></div>;
}
function Shimmer() {
  const s = useSetting("shimmer").v, d = useSetting("decay").v, damp = useSetting("damp").v, mod = useSetting("mod").v;
  const veil = (j: number) => { const foot = 112, top = (x: number) => 96 - (34 + 52 * s) * (0.45 + 0.55 * Math.sin(x * 5 + j * 1.3) ** 2) * Math.exp((-x * 3.2) / Math.log2(1.5 + d)) - j * 2 * (1 - damp * 0.7) + mod * 7 * Math.sin(x * 21 + j * 2); return `M0 ${foot}${Array.from({ length: 81 }, (_, i) => `L${i * 5} ${top(i / 80).toFixed(1)}`).join("")}L400 ${foot}Z`; };
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Aurore" s="Une réverbération qui monte vers l'aigu" /><Fb k="step" b="key" /></div><svg className="sky" viewBox="0 0 400 110" preserveAspectRatio="none" role="img" aria-label="Sept voiles de lumière : la hauteur suit le scintillement, la longueur suit la durée">{[6, 5, 4, 3, 2, 1, 0].map((j) => <path key={j} d={veil(j)} style={{ "--j": j / 6 } as CSSProperties} />)}</svg><R c="mid"><Fk k="decay" s="xl" /><Fk k="shimmer" s="xl" /><Fk k="damp" s="m" /><Fk k="mod" s="m" /><Fk k="pre" s="m" /><Fk k="low" s="m" /><Fk k="width" s="m" /></R></div>;
}
function Stutter() {
  const n = Math.round(useSetting("times").v), d = useSetting("decay").v, g = useSetting("gate").v, p = useSetting("pitch").v;
  return <div className="vf-b"><Screws /><div className="fx-top"><Plate t="Répéteur" s="Un morceau du son, encore et encore" /><Fb k="len" b="key" /></div><Fb k="every" b="key lamp" /><svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Le premier passage, puis ses répétitions">{Array.from({ length: n }, (_, i) => { const w = 392 / n, h = 84 * (1 - d) ** i; return <rect key={i} x={4 + i * w} y={Math.max(2, 100 - h - i * p * 0.5)} width={Math.max(2, (w - 4) * (i ? 1 - 0.9 * g : 1))} height={Math.max(2, h)} rx="2" data-first={!i || undefined} />; })}</svg><R c="mid"><Fk k="times" s="l" /><Fk k="decay" s="l" /><Fk k="pitch" s="m" /><Fk k="gate" s="m" /><Fk k="back" s="m" /></R></div>;
}

// ---- fourteen more boxes ----
function MultiFace() {
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top">
        <Plate t="Trois Bandes" s="Compresseur à trois bandes, début des années 80" />
      </div>
      <R c="mid">
        <S t="COUPURES">
          <Fk k="lo" s="m" />
          <Fk k="hi" s="m" />
        </S>
        <S t="GRAVES"><Fk k="t1" s="l" /></S>
        <S t="MILIEU"><Fk k="t2" s="l" /></S>
        <S t="AIGUS"><Fk k="t3" s="l" /></S>
        <S t="FORCE"><Fk k="ratio" s="xl" /></S>
      </R>
      <R c="mid">
        <Needle what="gr" />
        <S t="REPRISE">
          <Fk k="speed" s="m" />
          <Fk k="up" s="m" />
        </S>
      </R>
    </div>
  );
}

function DeessFace() {
  const freq = useSetting("freq").v;
  const thr = useSetting("thr").v;
  const most = useSetting("most").v;
  const f = Math.max(0, Math.min(1, (freq - 2500) / 9500));
  const cx = 0.2 + 0.62 * f;
  const w = 0.17 - 0.06 * Math.max(0, Math.min(1, (thr + 60) / 60));
  const duck = Math.max(0, Math.min(1, most / 24));
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top">
        <Plate t="Chut" s="Dé-essileur analogique, milieu des années 70" />
      </div>
      <Plot
        n={220}
        label="La bande des S s'incline sous le seuil"
        y={(x) => {
          const b = Math.exp(-Math.pow((x - cx) / w, 2));
          const d = Math.exp(-Math.pow((x - cx) / (w * 0.45), 2));
          return Math.max(0, Math.min(1, 0.12 + 0.78 * b - 0.52 * duck * d));
        }}
      />
      <R c="mid">
        <Fk k="freq" s="l" />
        <Fk k="thr" s="m" />
        <Fk k="most" s="m" />
        <Fo k="split" t="Que les aigus" />
        <Fo k="hear" t="Écouter les S" />
        <Needle what="gr" />
      </R>
    </div>
  );
}

const TAPS = [[0.125, 0.1875, 0.5, 0.625], [0.25, 0.5, 0.75, 1], [1 / 3, 2 / 3, 1], [0.25, 0.5, 0.75, 1], [0.0625, 0.1875, 0.3125, 0.4375, 0.6875, 0.9375], [0.375, 0.75]];
function TapsFace() {
  const pat = useSetting("pattern").v;
  const tm = useSetting("time").v;
  const fb = useSetting("fb").v;
  const heads = TAPS[Math.round(pat)] ?? TAPS[0]; // where the repeats really fall in the length of the pattern
  const xs = heads.map((h) => 80 + h * 240);
  const echoes = Math.round(Math.max(0, Math.min(0.9, fb)) * 5);
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Quatre Têtes" s="Écho à têtes mécaniques, milieu des années 70" /></div>
      <svg className="sky" viewBox="0 0 400 110" aria-hidden="true">
        <rect fill="oklch(0.2 0.01 250)" x="6" y="6" width="388" height="98" rx="8" />
        <path fill="none" stroke="oklch(0.5 0.07 50)" strokeWidth="3" d="M60 20 H340 A35 35 0 0 1 340 90 H60 A35 35 0 0 1 60 20 Z" />
        <circle fill="oklch(0.32 0.01 250)" stroke="oklch(0.75 0.01 250)" strokeWidth="1.5" cx="60" cy="55" r="35" />
        <circle fill="oklch(0.32 0.01 250)" stroke="oklch(0.75 0.01 250)" strokeWidth="1.5" cx="340" cy="55" r="35" />
        <circle fill="oklch(0.85 0.01 250)" cx="60" cy="55" r="9" />
        <circle fill="oklch(0.85 0.01 250)" cx="340" cy="55" r="9" />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i * Math.PI) / 3 + tm * 0.9;
          return <line key={i} stroke="oklch(0.75 0.01 250)" strokeWidth="2.5" x1={60 + Math.cos(a) * 9} y1={55 + Math.sin(a) * 9} x2={60 + Math.cos(a) * 30} y2={55 + Math.sin(a) * 30} />;
        })}
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2 - tm * 0.6;
          return <line key={i} stroke="oklch(0.75 0.01 250)" strokeWidth="2.5" x1={340 + Math.cos(a) * 9} y1={55 + Math.sin(a) * 9} x2={340 + Math.cos(a) * 30} y2={55 + Math.sin(a) * 30} />;
        })}
        {xs.map((x, i) => (
          <g key={i}>
            <rect fill="oklch(0.82 0.01 250)" x={x - 7} y="74" width="14" height="17" rx="2" />
            <rect fill="oklch(0.3 0.02 250)" x={x - 3} y="78" width="6" height="8" rx="1" />
            <line stroke="oklch(0.7 0.01 250)" strokeWidth="1" x1={x} y1="91" x2={x} y2="103" />
            {Array.from({ length: echoes }).map((_, j) => (
              <circle key={j} fill="oklch(0.82 0.16 75)" cx={x + 14 + j * 6} cy="82" r={2.2 - j * 0.3} />
            ))}
          </g>
        ))}
        <line stroke="oklch(0.82 0.16 75)" strokeWidth="2" x1="40" y1="105" x2={40 + Math.min(1, tm / 2) * 320} y2="105" />
      </svg>
      <Fb k="pattern" b="key lamp" />
      <R>
        
        <S t="Tempo"><Fm k="sync" /><Fk k="time" s="xl" /></S>
        <S t="Retour"><Fk k="fb" s="m" /></S>
      </R>
      <R c="mid">
        <Fk k="spread" s="m" />
        <Fk k="tone" s="m" />
        <Fk k="low" s="m" />
      </R>
    </div>
  );
}

function FreezeFace() {
  const hold = useSetting("hold").v;
  const size = useSetting("size").v;
  const smear = useSetting("smear").v;
  const move = useSetting("move").v;
  const width = useSetting("width").v;
  const sz = Math.min(1, Math.max(0, size / 20));
  const sm = Math.max(0, Math.min(1, smear));
  const mv = Math.max(0, Math.min(1, move));
  const wd = Math.max(0, Math.min(1, width));
  const shards: { x: number; h: number; w: number; skew: number }[] = [];
  for (let i = 0; i < 26; i++) {
    const base = Math.abs(Math.sin(i * 1.7 + mv * 5.5));
    const h = 10 + 72 * (0.25 + 0.75 * base) * (0.45 + 0.55 * sz) * (1 - 0.35 * sm) + (hold ? 6 : 0);
    shards.push({ x: 12 + i * 15, h, w: 8 + sm * 6, skew: Math.sin(i * 2.3) * (3 + 6 * wd) });
  }
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Gel" s="Garde le son du moment, sans fin" /><Fo k="hold" t="Geler" c="key lamp" /></div>
      <svg className="sky" viewBox="0 0 400 110" aria-hidden="true">
        <rect fill="oklch(0.17 0.03 240)" x="4" y="4" width="392" height="102" rx="10" />
        <path stroke="oklch(0.85 0.05 230)" strokeWidth="1.5" d="M0 104 H400" />
        {shards.map((s, i) => (
          <path key={i} fill={`oklch(${0.62 + (i % 3) * 0.12} 0.07 230 / 0.8)`} d={`M${s.x} 104 L${s.x + s.skew} ${104 - s.h} L${s.x + s.w / 2 + s.skew} ${104 - s.h - 8} L${s.x + s.w} 104 Z`} />
        ))}
        <path fill="none" stroke="oklch(0.95 0.03 220 / 0.5)" strokeWidth="2" d={`M20 104 Q200 ${104 - 20 - 40 * sz} 380 104`} />
      </svg>
      <R c="mid">
        <S t="Durée"><Fk k="size" s="xl" /><Fk k="smear" s="l" /></S>
        <S t="Vie"><Fk k="move" s="m" /><Fk k="width" s="m" /></S>
        <S t="Filtres"><Fk k="low" s="m" /><Fk k="high" s="m" /></S>
      </R>
    </div>
  );
}

function SubFace() {
  const one = useSetting("one").v;
  const two = useSetting("two").v;
  const drive = useSetting("drive").v;
  const dry = useSetting("dry").v;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Sous-Sol" s="Ajoute une et deux octaves sous le son" /></div>
      <S t="Octaves sous le direct">
        <R c="mid">
          <Fk k="one" s="m" />
          <Fk k="two" s="m" />
          <Fk k="track" s="l" />
        </R>
        <R c="mid">
          <Fk k="tone" s="l" />
          <Fk k="drive" s="m" />
          <Fk k="dry" s="m" />
        </R>
      </S>
      <Plot n={300} label="L'onde qui sort : le son, et dessous ses deux octaves plus lentes" y={(x: number) => 0.5 + (0.2 * dry * Math.sin(x * 75.4) + 0.2 * one * Math.sin(x * 37.7) + 0.2 * two * Math.sin(x * 18.85)) * (1 + drive * 0.4)} />
    </div>
  );
}

function ExciteFace() {
  const freq = useSetting("freq").v;
  const amount = useSetting("amount").v;
  const odd = useSetting("odd").v;
  const low = useSetting("low").v;
  const air = useSetting("air").v;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Éclat" s="De la brillance fabriquée au-dessus de la fréquence" /></div>
      <S t="Harmoniques au-dessus de la fréquence">
        <R c="mid">
          <Fk k="freq" s="l" />
          <Fk k="amount" s="m" />
          <Fk k="odd" s="m" />
        </R>
        <R c="mid">
          <Fk k="low" s="m" />
          <Fk k="air" s="m" />
        </R>
      </S>
      <Plot n={240} label="Harmoniques de plus en plus fins au-dessus de la fréquence" y={(x: number) => {
        const u = x;
        const f = (freq - 1000) / 9000;
        const h1 = Math.sin(u * Math.PI * 2 * (3 + f * 12)) * 0.20 * amount * (0.6 + air * 0.4);
        const h2 = Math.sin(u * Math.PI * 2 * (7 + f * 24)) * 0.12 * amount * odd;
        const h3 = Math.sin(u * Math.PI * 2 * (13 + f * 36)) * 0.08 * amount * air;
        const base = Math.sin(u * Math.PI * 2 * (1 + f * 2)) * 0.18 * (0.4 + low * 0.6);
        const v = 0.5 + base + h1 + h2 + h3;
        return Math.max(0, Math.min(1, v));
      }} />
    </div>
  );
}

function FoldFace() {
  const fold = useSetting("fold").v;
  const bias = useSetting("bias").v;
  const lfo = useSetting("lfo").v;
  const rate = useSetting("rate").v;
  const sync = useSetting("sync").v;
  const env = useSetting("env").v;
  const tone = useSetting("tone").v;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Plieuse" s="Replie l'onde sur elle-même" /></div>
      <S t="Repli et balayage">
        <R c="mid">
          <Fk k="fold" s="m" />
          <Fk k="bias" s="m" />
          <Fk k="lfo" s="m" />
          <Fk k="rate" s="l" />
        </R>
        <R c="mid">
          <Fm k="sync" />
          <Fk k="env" s="m" />
          <Fk k="tone" s="l" />
        </R>
      </S>
      <Plot n={240} label="Onde repliée selon le pliage et le décalage" y={(x: number) => {
        const u = x;
        const rateN = (rate - 0.05) / 11.95;
        const toneN = (tone - 800) / 17200;
        const phase = u * (1 + rateN * 3) + sync * 0.13;
        const w = Math.sin(phase * Math.PI * 2) + (bias - 0.5) * 1.4;
        const folded = Math.abs((((w * (0.5 + fold * 2) + 1) % 2) + 2) % 2 - 1);
        const l = Math.sin(u * Math.PI * 2 * (1 + lfo * 5)) * 0.16 * lfo;
        const e = env * 0.18 * Math.exp(-u * 4);
        const v = 0.5 + (folded - 0.5) * 0.55 + l + e;
        return Math.max(0, Math.min(1, v * (0.78 + toneN * 0.22)));
      }} />
    </div>
  );
}

function CombFace() {
  const note = useSetting("note").v;
  const chord = useSetting("chord").v;
  const decay = useSetting("decay").v;
  const damp = useSetting("damp").v;
  const spread = useSetting("spread").v;
  const dry = useSetting("dry").v;
  const chordIndex = Math.max(0, Math.min(5, Math.round(chord)));
  const intervalsByChord: number[][] = [[0], [0, 7], [0, 3, 7], [0, 5, 7], [0, 5, 7, 12], [0, 12]];
  const intervals: number[] = intervalsByChord[chordIndex] ?? [0];
  const decayN = (decay - 0.05) / 7.95;
  const noteN = (note - 24) / 48;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Résonateur" s="Des cordes accordées que le son fait chanter" /></div>
      <S t="Accord et résonance">
        <R c="mid">
          <Fk k="note" s="l" />
          <Fm k="chord" />
        </R>
        <R c="mid">
          <Fk k="decay" s="l" />
          <Fk k="damp" s="m" />
          <Fk k="spread" s="m" />
          <Fk k="dry" s="m" />
        </R>
      </S>
      <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Cordes de l'accord qui vibrent">
        <rect x="0" y="0" width="400" height="110" fill="oklch(0.28 0.05 55)" />
        <rect x="20" y="18" width="360" height="74" rx="8" fill="oklch(0.42 0.08 60)" />
        {intervals.map((semis: number, i: number) => {
          const y = 28 + (i + 0.5) * (54 / intervals.length) + (semis / 24) * 6 * (0.4 + noteN);
          const amp = 8 * (1 - decayN * 0.7) * (1 - damp * 0.6) * (0.35 + dry * 0.65);
          const x0 = 26 + spread * 14;
          const x1 = 374 - spread * 14;
          const mid = (x0 + x1) / 2;
          const d = `M ${x0} ${y} Q ${mid} ${y - amp} ${x1} ${y}`;
          return <path key={i} d={d} fill="oklch(0.78 0.03 85 / 0)" stroke="oklch(0.78 0.03 85)" strokeWidth={1 + dry} />;
        })}
      </svg>
    </div>
  );
}

function VinylFace() {
  const crackle = useSetting("crackle").v, wow = useSetting("wow").v, age = useSetting("age").v;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Vieux Disque" s="Poussière, souffle et plateau voilé" /></div>
      <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Le disque vu du bras : ses poussières suivent les craquements, il penche avec le pleurage">
        <rect width="400" height="110" fill="oklch(0.16 0.01 50)" />
        <g transform={`rotate(${wow * 5} 200 55)`}>
          <ellipse cx="200" cy="58" rx="188" ry="48" fill="oklch(0.1 0.004 60)" stroke="oklch(0.5 0.02 60)" />
          {Array.from({ length: 13 }, (_, i) => <ellipse key={i} cx="200" cy="56" rx={180 - i * 9} ry={(180 - i * 9) * 0.25} fill="none" stroke={`oklch(${0.3 + (i % 4) * 0.05} ${0.01 + age * 0.05} 60)`} strokeWidth={0.8 + age} />)}
          <path d="M200 56L30 38A180 45 0 0 1 80 24Z M200 56L370 74A180 45 0 0 1 320 88Z" fill="oklch(1 0 0 / 0.09)" />
          <ellipse cx="200" cy="56" rx="58" ry="14.5" fill="oklch(0.62 0.15 40)" /><ellipse cx="200" cy="56" rx="5" ry="2" fill="oklch(0.9 0.01 60)" />
          {Array.from({ length: Math.round(crackle * 60) }, (_, i) => { const a = i * 2.399, r = 66 + ((i * 37) % 112); return <circle key={i} cx={200 + Math.cos(a) * r} cy={56 + Math.sin(a) * r * 0.25} r={0.7 + (i % 3) * 0.5} fill="oklch(0.93 0.02 80)" />; })}
        </g>
      </svg>
      <R c="mid"><Fk k="crackle" s="l" /><Fk k="hiss" s="m" /><Fk k="wow" s="l" /><Fk k="age" s="l" /><Fk k="mono" s="m" /><Fk k="dust" s="m" /></R>
    </div>
  );
}

function GatedFace() {
  const length = useSetting("length").v;
  const shape = useSetting("shape").v;
  const size = useSetting("size").v;
  const density = useSetting("density").v;
  const pre = useSetting("pre").v;
  const sh = Math.round(shape);
  const x0 = 18 + pre * 80;
  const x1 = 24 + length * 350;
  const topAt = (x: number): number => {
    const t = (x - x0) / Math.max(1, x1 - x0);
    if (sh === 0) return 34;
    if (sh === 1) return 72 - 42 * t;
    return 30 + 42 * t;
  };
  const botAt = (x: number): number => {
    const t = (x - x0) / Math.max(1, x1 - x0);
    if (sh === 0) return 76;
    if (sh === 1) return 96 - 42 * t;
    return 54 + 42 * t;
  };
  const scale = 0.65 + size * 0.7;
  const yCent = 55;
  const adjTop = (x: number): number => yCent - (yCent - topAt(x)) * scale;
  const adjBot = (x: number): number => yCent + (botAt(x) - yCent) * scale;
  const topPts: string[] = [];
  const botPts: string[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = x0 + (x1 - x0) * t;
    topPts.push(`${x.toFixed(1)},${adjTop(x).toFixed(1)}`);
  }
  for (let i = 8; i >= 0; i--) {
    const t = i / 8;
    const x = x0 + (x1 - x0) * t;
    botPts.push(`${x.toFixed(1)},${adjBot(x).toFixed(1)}`);
  }
  const d = `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
  const grid = Math.round(4 + density * 14);
  const lines: number[] = Array.from({ length: grid }, (_, i) => i);
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Salle Coupée" s="Une grande salle qui s'arrête net" /></div>
        <R c="mid">
          <Fk k="length" s="m" />
          <Fs k="shape" s="l" />
          <Fk k="size" s="m" />
        </R>
        <R c="mid">
          <Fk k="density" s="m" />
          <Fk k="low" s="m" />
          <Fk k="high" s="m" />
          <Fk k="pre" s="m" />
        </R>
      <R c="mid">
        <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Enveloppe de salle coupée à la longueur">
          <rect x="10" y="10" width="380" height="90" rx="4" fill="oklch(0.22 0.02 240)" stroke="oklch(0.55 0.03 240)" strokeWidth="1" />
          {lines.map((i) => {
            const x = 20 + (i * 360) / Math.max(1, grid - 1);
            return <line key={i} x1={x} y1="14" x2={x} y2="96" stroke="oklch(0.38 0.02 240)" strokeWidth="0.7" />;
          })}
          <path d={d} fill="oklch(0.48 0.03 240 / 0.55)" stroke="oklch(0.82 0.04 240)" strokeWidth="2" />
          <line x1={x1} y1="12" x2={x1} y2="98" stroke="oklch(0.9 0.12 90)" strokeWidth="2" />
        </svg>
        <Needle what="out" />
      </R>
    </div>
  );
}

const SEQF = [[0, 0.3, 0.7, 1, 0.7, 0.3, 0.1, 0.5], [0, 0.14, 0.29, 0.43, 0.57, 0.71, 0.86, 1], [1, 0.1, 1, 0.1, 1, 0.1, 1, 0.1], [1, 0.1, 0.2, 0.9, 0.1, 0.2, 1, 0.3], [0.4, 0.8, 0.2, 0.6, 1, 0.3, 0.7, 0.1], [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 1], [1, 0.9, 0.8, 0.7, 0.5, 0.3, 0.2, 0.1], [1, 0.2, 0.6, 0.6, 1, 0.2, 0.6, 0.6]];

function SeqfFace() {
  const pattern = useSetting("pattern").v;
  const low = useSetting("low").v;
  const high = useSetting("high").v;
  const res = useSetting("res").v;
  const glide = useSetting("glide").v;
  const pat = Math.round(pattern);
  const base = SEQF[pat] ?? SEQF[0]; // the steps the effect really plays; the fifth is drawn by chance
  const r = glide * 8;
  const cols: number[] = Array.from({ length: 8 }, (_, i) => i);
  const norm = (freq: number): number => {
    const a = Math.log(40);
    const b = Math.log(16000);
    const v = (Math.log(Math.max(1, freq)) - a) / (b - a);
    return Math.max(0, Math.min(1, v));
  };
  const heightAt = (i: number): number => {
    const f = low * (high / low) ** base[i];
    return 10 + norm(f) * 70;
  };
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Filtre à Pas" s="Le filtre saute de pas en pas, en mesure" /></div>
        <R c="mid">
          <Fb k="pattern" b="key lamp" />
          <Fm k="sync" />
          <Fb k="mode" b="key" />
        </R>
        <R c="mid">
          <Fk k="low" s="m" />
          <Fk k="high" s="m" />
          <Fk k="res" s="m" />
          <Fk k="glide" s="m" />
        </R>
      <R c="mid">
        <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Huit colonnes filtrées entre bas et haut">
          <rect x="10" y="8" width="380" height="94" rx="4" fill="oklch(0.18 0.03 250)" stroke="oklch(0.5 0.04 250)" strokeWidth="1" />
          {cols.map((i) => {
            const h = heightAt(i);
            const x = 18 + i * 46;
            const y = 98 - h;
            return (
              <g key={i}>
                <rect x={x} y={y} width="32" height={h} rx={r} fill="oklch(0.7 0.13 195)" stroke="oklch(0.82 0.04 250)" strokeWidth={1 + res * 0.2} />
              </g>
            );
          })}
        </svg>
      </R>
    </div>
  );
}

function DoubleFace() {
  const cents = useSetting("cents").v;
  const delay = useSetting("delay").v;
  const level = useSetting("level").v;
  const width = useSetting("width").v;
  const human = useSetting("human").v;
  const dry = useSetting("dry").v;
  const ampCenter = 8 + dry * 18;
  const ampSide = level * 16;
  const detune = cents / 50;
  const phase = delay * 140;
  const dx = width * 34;
  const wave = (phaseShift: number, amp: number, det: number, xoff: number): string => {
    const pts: string[] = [];
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      const x = 20 + t * 360 + xoff;
      const h = Math.sin(t * Math.PI * 6 + phaseShift + det * t * Math.PI) * amp;
      const j = Math.sin(t * Math.PI * 23 + phaseShift * 3) * human * 2;
      const y = 55 + h + j;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return `M ${pts.join(" L ")}`;
  };
  const center = wave(0, ampCenter, 0, 0);
  const left = wave(phase, ampSide, detune, -dx);
  const right = wave(-phase, ampSide, -detune, dx);
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Doubleur" s="Deux copies à peine décalées, à gauche et à droite" /></div>
        <R c="mid">
          <Fk k="cents" s="m" />
          <Fk k="delay" s="m" />
          <Fk k="level" s="m" />
        </R>
        <R c="mid">
          <Fk k="width" s="m" />
          <Fk k="human" s="m" />
          <Fk k="dry" s="m" />
        </R>
      <R c="mid">
        <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Trois silhouettes d'onde du doubleur">
          <rect x="10" y="8" width="380" height="94" rx="4" fill="oklch(0.18 0.05 265)" stroke="oklch(0.45 0.08 265)" strokeWidth="1" />
          <line x1="20" y1="55" x2="380" y2="55" stroke="oklch(0.35 0.05 265)" strokeWidth="0.7" />
          <path d={left} fill="none" stroke="oklch(0.66 0.12 210)" strokeWidth="1.6" strokeOpacity={0.35 + level * 0.55} />
          <path d={right} fill="none" stroke="oklch(0.72 0.12 330)" strokeWidth="1.6" strokeOpacity={0.35 + level * 0.55} />
          <path d={center} fill="none" stroke="oklch(0.9 0.08 120)" strokeWidth="2.2" />
        </svg>
        <Needle what="out" />
      </R>
    </div>
  );
}

function SheetFace() {
  const body = useSetting("body").v;
  const tune = useSetting("tune").v;
  const decay = useSetting("decay").v;
  const hard = useSetting("hard").v;
  const spread = useSetting("spread").v;
  const dry = useSetting("dry").v;
  const bodyIdx = Math.round(body);
  const scale = 0.7 + ((tune + 24) / 48) * 0.6;
  const ringCount = Math.round(1 + decay * 5);
  const rings: number[] = Array.from({ length: ringCount }, (_, i) => i);
  const ringR = (i: number): number => 14 + i * (6 + spread * 18) + hard * 4;
  const strikeLen = 6 + hard * 20;
  const dimples: number[] = Array.from({ length: 24 }, (_, i) => i);
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Tôle" s="Le son frappe un objet et le fait sonner" /></div>
        <Fb k="body" b="key lamp" />
        <R c="mid">
          <Fk k="tune" s="m" />
          <Fk k="decay" s="m" />
        </R>
        <R c="mid">
          <Fk k="hard" s="m" />
          <Fk k="spread" s="m" />
          <Fk k="dry" s="m" />
        </R>
      <R c="mid">
        <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Tôle martelée et anneaux de vibration">
          <rect x="10" y="8" width="380" height="94" rx="4" fill="oklch(0.24 0.02 240)" stroke="oklch(0.52 0.03 240)" strokeWidth="1" />
          {dimples.map((i) => {
            const x = 28 + (i % 8) * 46 + ((i * 17) % 13);
            const y = 18 + Math.floor(i / 8) * 26 + ((i * 7) % 9);
            return <circle key={i} cx={x} cy={y} r="2" fill="oklch(0.36 0.02 240)" />;
          })}
          {rings.map((i) => (
            <circle key={i} cx="200" cy="55" r={ringR(i)} fill="none" stroke="oklch(0.78 0.11 190)" strokeWidth="1" strokeOpacity={Math.max(0.15, 0.8 - i * 0.12)} />
          ))}
          <g opacity={0.45 + dry * 0.55} transform={`translate(200 55) scale(${scale}) translate(-200 -55)`}>
            {bodyIdx === 0 && <rect x="170" y="36" width="60" height="38" rx="3" fill="oklch(0.68 0.03 240)" stroke="oklch(0.88 0.03 240)" strokeWidth="1.5" />}
            {bodyIdx === 1 && <rect x="150" y="44" width="100" height="22" rx="11" fill="oklch(0.62 0.04 200)" stroke="oklch(0.84 0.04 200)" strokeWidth="1.5" />}
            {bodyIdx === 2 && <path d="M 170 70 Q 175 30 200 28 Q 225 30 230 70 Z" fill="oklch(0.72 0.08 80)" stroke="oklch(0.9 0.06 80)" strokeWidth="1.5" />}
            {bodyIdx === 3 && <g><rect x="175" y="35" width="50" height="42" rx="4" fill="oklch(0.58 0.05 150)" stroke="oklch(0.84 0.04 150)" strokeWidth="1.5" /><ellipse cx="200" cy="35" rx="25" ry="6" fill="oklch(0.7 0.05 150)" /></g>}
            {bodyIdx === 4 && <path d="M 180 34 L 220 34 L 212 76 L 188 76 Z" fill="oklch(0.75 0.06 190 / 0.7)" stroke="oklch(0.92 0.04 190)" strokeWidth="1.5" />}
            {bodyIdx === 5 && <path d="M 175 40 L 225 46 L 175 52 L 225 58 L 175 64 L 225 70" fill="none" stroke="oklch(0.82 0.09 90)" strokeWidth="3" />}
          </g>
          <line x1="200" y1="55" x2={200 + strikeLen} y2={55 - strikeLen} stroke="oklch(0.95 0.16 100)" strokeWidth="2" />
        </svg>
        <Needle what="out" />
      </R>
    </div>
  );
}

function SpeakerFace() {
  const kind = useSetting("kind").v;
  const drive = useSetting("drive").v;
  const noise = useSetting("noise").v;
  const brk = useSetting("break").v;
  const size = useSetting("size").v;
  const kindIdx = Math.round(kind);
  const r = 16 + size * 15;
  const dotsCount = Math.round(14 + size * 22);
  const dots: number[] = Array.from({ length: dotsCount }, (_, i) => i);
  const noiseCount = Math.round(noise * 18);
  const noiseDots: number[] = Array.from({ length: noiseCount }, (_, i) => i);
  const cracks: number[] = Array.from({ length: Math.round(brk * 5) }, (_, i) => i);
  const memL = 0.35 + drive * 0.25;
  return (
    <div className="vf-b">
      <Screws />
      <div className="fx-top"><Plate t="Haut-Parleur" s="Téléphone, radio, mégaphone, petite télé" /></div>
        <Fb k="kind" b="key lamp" />
        <R c="mid">
          <Fk k="drive" s="m" />
          <Fk k="noise" s="m" />
        </R>
        <R c="mid">
          <Fk k="break" s="m" />
          <Fk k="size" s="m" />
        </R>
      <R c="mid">
        <svg className="sky" viewBox="0 0 400 110" role="img" aria-label="Petit poste à grille ronde perforée">
          <rect x="10" y="8" width="380" height="94" rx="4" fill="oklch(0.2 0.03 250)" stroke="oklch(0.5 0.04 250)" strokeWidth="1" />
          {kindIdx === 2 && <path d="M 150 38 L 250 22 L 250 88 L 150 72 Z" fill="oklch(0.34 0.04 250)" stroke="oklch(0.65 0.04 250)" strokeWidth="2" />}
          {kindIdx !== 2 && <rect x="120" y="18" width="160" height="74" rx={kindIdx === 0 ? 16 : kindIdx === 5 ? 12 : 8} fill="oklch(0.32 0.03 250)" stroke="oklch(0.62 0.04 250)" strokeWidth="2" />}
          {kindIdx === 3 && <line x1="260" y1="24" x2="270" y2="10" stroke="oklch(0.75 0.04 250)" strokeWidth="3" />}
          {kindIdx === 4 && <rect x="132" y="24" width="34" height="24" rx="3" fill="oklch(0.55 0.08 150)" />}
          {kindIdx === 5 && <path d="M 130 24 Q 200 6 270 24" fill="none" stroke="oklch(0.7 0.04 250)" strokeWidth="4" />}
          <rect x="120" y="18" width="10" height="10" fill="oklch(0.72 0.03 240)" />
          <rect x="270" y="18" width="10" height="10" fill="oklch(0.72 0.03 240)" />
          <rect x="120" y="82" width="10" height="10" fill="oklch(0.72 0.03 240)" />
          <rect x="270" y="82" width="10" height="10" fill="oklch(0.72 0.03 240)" />
          <circle cx="200" cy="55" r={r} fill="oklch(0.42 0.03 240)" stroke="oklch(0.78 0.03 240)" strokeWidth="2" />
          <circle cx="200" cy="55" r={r * 0.42} fill={`oklch(${memL.toFixed(2)} 0.08 30)`} stroke="oklch(0.2 0.02 30)" strokeWidth="1.5" />
          {dots.map((i) => {
            const a = i * 2.399;
            const rad = r * 0.74 * Math.sqrt((i + 0.5) / dotsCount);
            const x = 200 + Math.cos(a) * rad;
            const y = 55 + Math.sin(a) * rad;
            return <circle key={i} cx={x} cy={y} r={1.3 + size * 0.4} fill="oklch(0.12 0.01 240)" />;
          })}
          {noiseDots.map((i) => {
            const a = i * 2.1;
            const rad = r + 8 + (i % 3) * 4;
            const x = 200 + Math.cos(a) * rad;
            const y = 55 + Math.sin(a) * rad * 0.55;
            return <circle key={i} cx={x} cy={y} r="1.2" fill="oklch(0.85 0.18 90 / 0.7)" />;
          })}
          {cracks.map((i) => {
            const a = (i * Math.PI * 2) / Math.max(1, cracks.length) + 0.4;
            const x2 = 200 + Math.cos(a) * r * 0.85;
            const y2 = 55 + Math.sin(a) * r * 0.85;
            return <line key={i} x1="200" y1="55" x2={x2} y2={y2} stroke="oklch(0.95 0.02 0)" strokeWidth="1" />;
          })}
        </svg>
        <Needle what="out" />
      </R>
    </div>
  );
}

const FACES: Record<string, () => ReactNode> = { eq: FxEq, ladder: Ladder, width: Width, fet: Fet, opto: Opto, vca: Vca, limit: Limit, env: Env, tube: Tube, tape: Tape, crush: Crush, knob: Knob, chorus: Chorus, phaser: Phaser, flanger: Flanger, beat: Beat, techo: Techo, delay: Delay, plate: PlateFx, spring: Spring, room: Room, gate: Gate, trem: Trem, ring: Ring, vowel: Vowel, harmo: Harmo, rotary: Rotary, cloud: Cloud, reverse: Reverse, shimmer: Shimmer, stutter: Stutter, multi: MultiFace, deess: DeessFace, sub: SubFace, excite: ExciteFace, fold: FoldFace, comb: CombFace, vinyl: VinylFace, taps: TapsFace, freeze: FreezeFace, gated: GatedFace, seqf: SeqfFace, double: DoubleFace, sheet: SheetFace, speaker: SpeakerFace };
export function FxFace() {
  const { d } = useFx(), Face = FACES[d.id];
  return <div className="vf" data-fx={d.id} style={css({ "--dial": DIAL_INK[d.id] ? dial(DIAL_INK[d.id]) : "none" })}><Face /></div>;
}
