// Rewriting a rhythm from the song's own groove (pure, deterministic): the 16-step rows of the Beat Lab, in five moods.
import type { Groove } from "./microStems";
import { SEQ_ROWS, type SeqRow } from "./beatPresets";

export type Mood = "fidele" | "epure" | "dense" | "syncope" | "euclid";
export const MOODS: { id: Mood; label: string; hint: string }[] = [
  { id: "fidele", label: "Fidèle", hint: "Le rythme que le morceau joue, relu sur ses propres coups" },
  { id: "epure", label: "Épuré", hint: "Les temps forts seulement : grosse caisse sur les temps, caisse claire, charley en croches" },
  { id: "dense", label: "Dense", hint: "Le rythme du morceau avec des doubles croches de charley et des coups fantômes" },
  { id: "syncope", label: "Syncopé", hint: "Des coups décalés d'une croche : le rythme glisse, le temps fort reste" },
  { id: "euclid", label: "Euclidien", hint: "Des motifs répartis régulièrement (5 sur 16, 7 sur 16...) autour des coups du morceau" },
];
export type Rows = Record<SeqRow, boolean[]>;

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const empty = (): Rows => Object.fromEntries(SEQ_ROWS.map((r) => [r, Array(16).fill(false)])) as unknown as Rows;
const steps = (row: boolean[]) => row.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);

// k hits spread as evenly as possible over 16 steps, turned by `rot`
export function euclid(k: number, rot = 0): boolean[] {
  const out = Array(16).fill(false);
  const n = Math.max(0, Math.min(16, Math.round(k)));
  for (let i = 0; i < n; i++) out[(Math.floor((i * 16) / n) + rot + 16) % 16] = true;
  return out;
}

// a plain four-on-the-floor, for a song with no hits to read
const FALLBACK: Rows = { ...empty(), kick: euclid(4), snare: Array.from({ length: 16 }, (_, i) => i === 4 || i === 12), hat: euclid(4, 2) };

// the steps of the sixteen step bar that fall before the horizon
export interface StepEvent { step: number; at: number }
export function dueSteps(nextTime: number, nextStep: number, horizon: number, stepSec: number, swing: number): { events: StepEvent[]; nextTime: number; nextStep: number } {
  if (!(stepSec > 0)) {
    return { events: [], nextTime, nextStep };
  }
  const events: StepEvent[] = [];
  let t = nextTime;
  let k = nextStep;
  while (t < horizon && events.length < 64) {
    events.push({ step: k % 16, at: t + (k % 2 === 1 ? swing * stepSec : 0) });
    t += stepSec;
    k += 1;
  }
  return { events, nextTime: t, nextStep: k };
}
export function recreate(g: Groove, mood: Mood, seed = 1): Rows {
  const none = !g.kick.some(Boolean) && !g.snare.some(Boolean);
  const base = empty();
  if (none) { for (const r of SEQ_ROWS) base[r] = FALLBACK[r].slice(); } else {
    base.kick = g.kick.slice(); base.snare = g.snare.slice(); base.hat = g.hat.slice(); base.open = g.open.slice(); base.perc = g.perc.slice();
  }
  const rand = rng(seed * 7919 + mood.length);
  const out = empty();
  for (const r of SEQ_ROWS) out[r] = base[r].slice();
  switch (mood) {
    case "fidele": break;
    case "epure":
      out.kick = base.kick.map((v, i) => v && i % 4 === 0);
      out.hat = Array.from({ length: 16 }, (_, i) => i % 2 === 0 && (base.hat[i] || base.hat[i + 1 < 16 ? i + 1 : i]));
      out.open = Array(16).fill(false); out.perc = Array(16).fill(false); out.tom = Array(16).fill(false);
      break;
    case "dense":
      for (let i = 0; i < 16; i++) {
        if (i % 2 === 1 && rand() < 0.6) out.hat[i] = true;
        if ([3, 6, 7, 10, 11, 14, 15].includes(i) && !base.kick[i] && !base.snare[i] && !base.kick[i - 1] && rand() < 0.22) out.kick[i] = true;
        if (i % 4 === 3 && rand() < 0.3) out.perc[i] = true;
      }
      break;
    case "syncope":
      for (const row of ["kick", "snare", "perc"] as SeqRow[]) {
        for (const i of steps(base[row])) {
          const main = i === 0 || ((row === "snare") && (i === 4 || i === 12));
          if (main || rand() < 0.5) continue;
          const to = (i + (rand() < 0.5 ? 2 : 14)) % 16; // an eighth later or earlier
          if (!out[row][to]) { out[row][i] = false; out[row][to] = true; }
        }
      }
      break;
    case "euclid": {
      const nk = Math.max(3, Math.min(6, steps(base.kick).length + (rand() < 0.5 ? 1 : 0)));
      out.kick = euclid(nk, 0);
      out.snare = base.snare.some(Boolean) ? base.snare.slice() : euclid(2, 4);
      out.hat = euclid(Math.max(5, Math.min(11, steps(base.hat).length + 2 + Math.floor(rand() * 3))), Math.floor(rand() * 2));
      break;
    }
  }
  if (!out.kick.some(Boolean)) out.kick[0] = true; // never a bar with no kick
  return out;
}

// how many steps a rhythm fills: the density the moods are measured by
export function density(r: Rows): number { return SEQ_ROWS.reduce((n, k) => n + r[k].filter(Boolean).length, 0); }

// the mood a remix scene asks of the rhythm: the verse plays the song's own, the build gets busier, the drop is the song's, the break is bare
export function moodFor(role: string): Mood {
  switch (role) {
    case "build": return "dense";
    case "break": case "intro": case "outro": return "epure";
    default: return "fidele";
  }
}
