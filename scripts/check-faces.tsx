// npx tsx scripts/check-faces.tsx [instrument, ...]   (SHARD=0/2: half of them): draws the front panel of each of the 33 synthesizers, collects everything one can turn, slide or press on it,
// and plays the instrument with each of them at both ends: no control may be there for show only.
import { renderToStaticMarkup } from "react-dom/server";
import { VstInstance } from "../lib/audio/vstCore";
import { CONTROLS, fromNorm, shown, toNorm, type NumKey } from "../lib/vstControls";
import { patchFor, type Patch } from "../lib/vstModels";
import { ALL_VSTS, presetsFor, type VstKind } from "../lib/vstPresets";
import { play } from "./check-vst";

const deck = { playing: false, position: () => 0, playbackRate: 1, stemReady: false, name: "", effectiveBPM: 0 };
const engine = { lifeSignal: new AbortController().signal, deckA: deck, deckB: { ...deck }, ctx: { currentTime: 0 }, getCrossfade: () => 0 } as unknown as ConstructorParameters<typeof VstInstance>[0];
// the choices that are not numbers: two values that must not sound the same
const CHOICE: Partial<Record<keyof Patch, unknown[]>> = { src: ["va", "fm"], gtrAmp: ["clean", "lead"], flt: ["ladder", "ms20"], mono: [false, true], wave: ["saw", "organ"], waveB: ["saw", "bell"], lfoShape: ["sine", "square"], filterMode: ["lowpass", "highpass"], driveKind: ["tube", "bit8"], metal: ["pipe", "gong"], space: ["hansa", "gated"], leslie: ["off", "fast"], perc2: [false, true], percSlow: [false, true], drawbars: [[8, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 8, 0, 0, 8, 0, 0, 0]] };
const ELSEWHERE = new Set(["arpMode", "arpRate", "steps", "freeBpm", "pattern", "write"]); // for the sequencer: tried in vstSeq
const NEEDS: [RegExp, Partial<Patch>][] = [[/^(width|detune)$/, { singers: 3 }], [/^release$/, { damping: 0.02 }], [/^aDecay$/, { attack: 0.01, aSustain: 0 }], [/^[af](Decay|Sustain)$/, { attack: 0.01, fAttack: 0.01, envDepth: 3000, cutoff: 900 }], [/^lfo/, { toCut: 0.7, toPitch: 0.3, lfoRate: 6 }], [/^pwm/, { wave: "square", waveB: "square", lfoRate: 5 }], [/^(perc2|percSlow)$/, { percussion: 0.8 }], [/^toMorph$/, { lfoRate: 6, wave: "square", waveB: "bell" }], [/^to/, { lfoRate: 6 }], [/^(fm|tine)/, { fmIndex: 400 }], [/^driveKind$/, { drive: 0.7 }], [/^space$/, { reverb: 0.6 }], [/^echoBeats$/, { delay: 0.9 }], [/^(envDepth|fAttack|fDecay|fSustain|track|resonance)$/, { cutoff: 700, envDepth: 3000 }], [/^morphY$/, { grain: 0.6 }], [/^scan$/, { morph: 0.2 }], [/^(drift|detune|width)$/, { unison: 3 }]];
const song = (p: Patch) => { const x = play({ ...p, trim: -14 }, [{ k: "on", at: 0.01, m: 48, v: 0.7, d: 0.3 }, { k: "on", at: 0.24, m: 60, v: 1, d: 0.26, a: 1, l: 1 }], 0.62); return [x.l, x.r]; };
const apart = (a: Float32Array[], b: Float32Array[]) => { let d = 0, e = 1e-9; for (const c of [0, 1]) for (let i = 0; i < a[c].length; i++) { d += (a[c][i] - b[c][i]) ** 2; e += a[c][i] ** 2 + b[c][i] ** 2; } return Math.sqrt(d / e); };

async function main() {
require.extensions[".css"] = () => {}; // the sheets are for the browser
const { VstFace } = await import("../components/jam/VstFaces"), { WS } = await import("../components/jam/vstFacesD");
const controlsOf = (vst: VstKind): string[] => {
  const v = new VstInstance(engine, vst), html = renderToStaticMarkup(<VstFace v={v} redo={() => {}} on={() => {}} off={() => {}} />);
  if (/NaN|undefined|\[object/.test(html)) throw new Error(`${vst}: ${/.{40}(NaN|undefined|\[object).{40}/.exec(html)?.[0]}`);
  return [...new Set([...html.matchAll(/data-p2?="([^"]+)"/g)].map((m) => m[1]).concat(vst === "wavestation" ? Object.values(WS).flat().map(([p]) => p) : []))]; // its other pages
};

const [part, parts] = (process.env.SHARD ?? "0/1").split("/").map(Number), only = process.argv.slice(2), dead: string[] = []; let seen = 0;
for (const vst of ALL_VSTS.filter((v, i) => i % parts === part && (!only.length || only.includes(v)))) {
  const sounds = presetsFor(vst).slice(0, 8), keys = controlsOf(vst), quiet: string[] = [];
  for (const k of keys) {
    if (ELSEWHERE.has(k)) continue; seen++;
    const two = CHOICE[k as keyof Patch]; if (!two && !(k in CONTROLS)) { quiet.push(`${k} (inconnu)`); continue; }
    const extra = NEEDS.find(([r]) => r.test(k))?.[1] ?? {}; let best = 0;
    for (const s of sounds) {
      const p = { ...patchFor(vst, s.params, s.id), drift: 0, noiseLevel: 0, breath: 0, tape: 0, ...extra } as Patch, n = two ? 0 : toNorm(k as NumKey, shown(p, k as NumKey));
      const with_ = (x: unknown) => song({ ...p, [k]: x } as Patch), a = two ? two[0] : fromNorm(k as NumKey, n > 0.5 ? 0.1 : n), b = two ? two[1] : fromNorm(k as NumKey, n > 0.5 ? n : 0.9);
      best = Math.max(best, apart(with_(a), with_(b))); if (best > 0.06) break;
    }
    if (best <= 0.06) quiet.push(`${k} (${best.toFixed(3)})`);
  }
  console.log(`${vst}: ${keys.length} réglages${quiet.length ? `, sans effet : ${quiet.join(", ")}` : ""}`); dead.push(...quiet.map((q) => `${vst} ${q}`));
}
console.log(dead.length ? `${dead.length} réglages sans effet` : `faces ok: ${seen} controls, all heard`);
process.exit(dead.length ? 1 : 0); // the instruments keep a timer
}
void main();
