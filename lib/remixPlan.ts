import { STYLES, styleOf, type Role, type RecipeId } from "./remixStyles";
import { clamp01 } from "./mathUtil";
import { DEFAULT_CYCLE, defaultShape, type CellShape } from "./remixShapes";
import type { TransSpec } from "./remixFx";
export type { Role, RecipeId };
export const ROLE_LABELS: Record<Role, string> = { intro: "Intro", verse: "Couplet", build: "Montée", drop: "Drop", break: "Break", outro: "Outro" };
export interface RemixMap { hop: number; duration: number; energy: number[]; drums: number[]; vocals: number[] }
export interface Block { start: number; end: number; bars: number; energy: number; drums: number; vocals: number; role: Role; tail?: number; head?: number } // tail: the energy of its last 0.4 s over its mean (a song that stops before its drop has a small one); head: the same for the first quarter second (a slice that opens on that stop)

// how loud the last 0.4 s of [a, b) is next to the whole of it: near 0 when the song drops into a hole before the next section
export function tailRatio(map: RemixMap, a: number, b: number): number {
  const at = (from: number, to: number) => {
    let sum = 0, n = 0;
    for (let j = Math.max(0, Math.floor(from / map.hop)); j <= Math.min(map.energy.length - 1, Math.ceil(to / map.hop) - 1); j++) if (Number.isFinite(map.energy[j])) { sum += map.energy[j]; n++; }
    return n > 0 ? sum / n : 0;
  };
  const whole = at(a, b);
  return whole > 1e-9 ? at(Math.max(a, b - 0.4), b) / whole : 1;
}

export function blocksOf(map: RemixMap, bpm: number, offset: number, barsPer = 8): Block[] {
  if (map.duration <= 0 || map.energy.length === 0 || map.hop <= 0) return [];

  const barSec = bpm > 0 ? 240 / bpm : 2;
  const blockSec = barsPer * barSec;

  const edges = [0];
  for (let k = Math.ceil((0.001 - offset) / blockSec); ; k++) {
    const t = offset + k * blockSec;
    if (t >= map.duration - 0.5 * blockSec) break;
    if (t - edges[edges.length - 1] >= 0.5 * blockSec) edges.push(t);
  }
  edges.push(map.duration);

  const blocks: Block[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const mean = (arr: number[]) => {
      let sum = 0;
      let count = 0;
      const start = Math.max(0, Math.floor(a / map.hop));
      const end = Math.min(arr.length - 1, Math.ceil(b / map.hop) - 1);
      for (let j = start; j <= end; j++) {
        if (Number.isFinite(arr[j])) {
          sum += arr[j];
          count++;
        }
      }
      return count > 0 ? sum / count : 0;
    };
    blocks.push({
      start: a,
      end: b,
      bars: Math.round((b - a) / barSec),
      energy: mean(map.energy),
      drums: mean(map.drums),
      vocals: mean(map.vocals),
      role: "verse",
      tail: tailRatio(map, a, b)
    });
  }

  const n = blocks.length;
  const energies = blocks.map(block => block.energy).sort((a, b) => a - b);
  const lo = energies[Math.floor(0.1 * (n - 1))];
  const hi = energies[Math.ceil(0.9 * (n - 1))];
  const drums = blocks.map(block => block.drums).sort((a, b) => a - b);
  const dref = drums[Math.ceil(0.9 * (n - 1))];
  const rel = blocks.map(block => hi - lo < 1e-6 ? 0.5 : Math.min(1, Math.max(0, (block.energy - lo) / (hi - lo))));
  const high = blocks.map((block, i) => rel[i] >= 0.7 && (dref < 0.05 || block.drums >= 0.5 * dref));

  const roles: Role[] = [];
  for (let i = 0; i < n; i++) {
    if (n >= 3 && i === 0) roles.push("intro");
    else if (n >= 3 && i === n - 1) roles.push("outro");
    else if (high[i]) roles.push("drop");
    else if (rel[i] < 0.35) roles.push("break");
    else roles.push("verse");
  }

  const series: { start: number; end: number; role: Role }[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || roles[i] !== roles[i - 1]) series.push({ start: i, end: i + 1, role: roles[i] });
    else series[series.length - 1].end = i + 1;
  }

  for (const s of series) {
    const L = s.end - s.start;
    const cycle: Role[] | null = s.role === "drop" && L >= 4 ? ["drop", "drop", "break", "build"] : s.role === "verse" && L >= 5 ? ["verse", "verse", "break"] : null;
    if (cycle) {
      for (let j = 0; j < L; j++) roles[s.start + j] = cycle[j % cycle.length];
      if (roles[s.end - 1] !== s.role) roles[s.end - 1] = s.role;
      if (s.role === "drop" && L >= 2 && roles[s.end - 2] === "break") roles[s.end - 2] = "build";
    } else if (s.role === "break" && L >= 3) {
      for (let j = 2; j < L; j++) roles[s.start + j] = "verse";
      if (L - 2 >= 5) {
        for (let j = 2; j < L; j++) roles[s.start + j] = (["verse", "verse", "break"] as Role[])[(j - 2) % 3];
        if (roles[s.end - 1] !== "verse") roles[s.end - 1] = "verse";
      }
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (roles[i] === "verse" && roles[i + 1] === "drop") roles[i] = "build";
  }

  for (let i = 0; i < n; i++) blocks[i].role = roles[i];
  return blocks;
}

export const RECIPES: { id: RecipeId; label: string; hint: string; gap: boolean; barsPer: number }[] = STYLES.map(({ id, label, hint, gap, barsPer }) => ({ id, label, hint, gap, barsPer }));

export type SceneLayer = "A" | "B" | "C" | "D";
export interface AddFlags { beat: boolean; bass: boolean; synth: boolean; harmony: boolean }
export type RemixLength = 1 | 1.5 | 2 | 3;
export interface RemixOpts { length: RemixLength; intensity: 0 | 1 | 2; added: "none" | "fill" | "rich"; transitions: boolean; voice: "keep" | "wash" | "cut"; smart: boolean; micro: "off" | "rhythm" | "both" }
export const DEFAULT_OPTS: RemixOpts = { length: 1, intensity: 1, added: "fill", transitions: true, voice: "keep", smart: true, micro: "off" };
export const LAYER_OF: Record<Role, SceneLayer> = { intro: "A", verse: "B", build: "D", drop: "C", break: "D", outro: "A" };
const NO_ADD: AddFlags = { beat: false, bass: false, synth: false, harmony: false };

export function levelsFor(recipe: RecipeId, role: Role, stemNames: string[]): Record<string, number> {
  const spec = styleOf(recipe).specs[role];
  const levels: Record<string, number> = {};
  for (const name of stemNames) {
    if (name === "drums") levels[name] = spec.d;
    else if (name === "bass") levels[name] = spec.b;
    else if (name === "vocals") levels[name] = spec.v;
    else levels[name] = spec.o;
  }
  return levels;
}

export interface Scene { start: number; end: number; bars: number; role: Role; label: string; levels: Record<string, number>; wash: number; washStem: string | null; kit: string | null; choir: boolean; on: boolean; gapBefore: boolean; sweep: { stem: string; to: number } | null; hold: { stem: string; x: number } | null; add: AddFlags; layer: SceneLayer; shapes: Record<string, CellShape>; cycles: Record<string, number>; tails: Record<string, number>; trans: TransSpec }


// one scene for a role over [start, end) of the song, with the options applied (contrast, voice, transitions, added sounds)
export function sceneFor(recipe: RecipeId, role: Role, start: number, end: number, bars: number, stemNames: string[], opts: RemixOpts = DEFAULT_OPTS, label: string = ROLE_LABELS[role]): Scene {
  const st = styleOf(recipe);
  const spec = st.specs[role];
  const k = opts.intensity === 0 ? 0.6 : opts.intensity === 2 ? 1.4 : 1;
  const levels = levelsFor(recipe, role, stemNames);
  for (const name of Object.keys(levels)) levels[name] = clamp01(1 - (1 - levels[name]) * k);
  let washStem: string | null = spec.washStem !== null && stemNames.includes(spec.washStem) ? spec.washStem : null;
  let wash = washStem === null ? 0 : clamp01(spec.wash * k);
  if (opts.voice === "cut" && "vocals" in levels) {
    levels.vocals = 0;
    if (washStem === "vocals") { washStem = null; wash = 0; }
  } else if (opts.voice === "wash" && stemNames.includes("vocals") && role !== "intro" && role !== "outro") {
    washStem = "vocals";
    wash = Math.max(wash, 0.6);
  }
  const sweepStem = st.sweepStem !== null && stemNames.includes(st.sweepStem) ? st.sweepStem : null;
  const holdStem = st.holdStem !== null && stemNames.includes(st.holdStem) ? st.holdStem : null;
  const kit = spec.kit;
  const add: AddFlags = { ...NO_ADD };
  if (opts.added !== "none" && st.jam !== null) {
    const rich = opts.added === "rich";
    add.beat = st.addBeat && (kit !== null || (levels.drums ?? 1) <= 0.5 || (rich && (role === "verse" || role === "drop")));
    add.bass = (levels.bass ?? 1) <= 0.45;
    add.synth = (levels.other ?? 1) <= 0.5 || (rich && (role === "build" || role === "drop" || role === "outro"));
    add.harmony = (levels.vocals ?? 0) >= 0.8 && (role === "drop" || (rich && role === "verse"));
  }
  return {
    start, end, bars, role, label, levels, wash, washStem, kit, choir: spec.choir, on: true,
    gapBefore: false,
    sweep: role === "build" && sweepStem !== null && opts.transitions ? { stem: sweepStem, to: Math.min(0.95, 0.75 * k) } : null,
    hold: role === "break" && holdStem !== null && opts.transitions ? { stem: holdStem, x: Math.max(-0.95, -0.7 * k) } : null,
    add,
    layer: LAYER_OF[role],
    shapes: Object.fromEntries(Object.keys(levels).map((n) => [n, defaultShape(role, n)])),
    cycles: Object.fromEntries(Object.keys(levels).map((n) => [n, DEFAULT_CYCLE])),
    tails: Object.fromEntries(Object.keys(levels).map((n) => [n, 0])), // beats a stem rings on into the next scene (0 = it does not)
    trans: { style: "auto", beats: 0 }, // how this scene is entered
  };
}

// the gap (a held breath) before a drop that comes after something else, for the styles that have it and when transitions are on
export function markGaps(scenes: Scene[], recipe: RecipeId, opts: RemixOpts = DEFAULT_OPTS): Scene[] {
  const gap = styleOf(recipe).gap && opts.transitions;
  for (let i = 1; i < scenes.length; i++) scenes[i].gapBefore = gap && scenes[i].role === "drop" && scenes[i - 1].role !== "drop"; // a drop that follows a drop just carries on
  return scenes;
}

// the song in its own order: one scene per run of blocks with the same role
export function buildRemix(blocks: Block[], recipe: RecipeId, stemNames: string[], opts: RemixOpts = DEFAULT_OPTS): Scene[] {
  const scenes: Scene[] = [];
  for (const block of blocks) {
    const last = scenes[scenes.length - 1];
    if (last && last.role === block.role) {
      last.end = block.end;
      last.bars += block.bars;
    } else {
      scenes.push(sceneFor(recipe, block.role, block.start, block.end, block.bars, stemNames, opts));
    }
  }
  return markGaps(scenes, recipe, opts);
}

export function sceneAt(scenes: Scene[], t: number): number {
  for (let i = 0; i < scenes.length; i++) {
    if (scenes[i].start <= t && t < scenes[i].end) {
      return i;
    }
  }
  return -1;
}

export function sweepAt(scene: Scene, t: number): number {
  if (scene.sweep === null || t < scene.start || t >= scene.end || scene.end <= scene.start) return 0;
  const p = (t - scene.start) / (scene.end - scene.start);
  return scene.sweep.to * p * p;
}

export function gapActive(scenes: Scene[], i: number, t: number, beatSec: number): boolean {
  const next = scenes[i + 1];
  return next !== undefined && next.on && next.gapBefore && t >= next.start - beatSec && t < next.start;
}

export function isJump(prevPos: number, pos: number, elapsedSec: number, rate: number): boolean {
  if (!Number.isFinite(prevPos) || !Number.isFinite(pos)) return false;
  return Math.abs(pos - prevPos - elapsedSec * rate) > 0.5;
}

export function validatePlan(scenes: Scene[], edgeBars = 16): string[] {
    const out: string[] = [];

    // a) Check for build without drop behind
    for (let i = 0; i < scenes.length; i++) {
        if (scenes[i].role === "build" && i + 1 < scenes.length && scenes[i + 1].role !== "drop") {
            out.push(`Montée ${i + 1} sans drop derrière`);
        }
    }

    // b) Check for consecutive breaks
    for (let i = 0; i < scenes.length - 1; i++) {
        if (scenes[i].role === "break" && scenes[i + 1].role === "break") {
            out.push(`Deux breaks de suite (scènes ${i + 1} et ${i + 2})`);
        }
    }

    // c) Check for short scenes
    for (let i = 0; i < scenes.length; i++) {
        if (scenes[i].bars < 4) {
            out.push(`Scène ${i + 1} courte (${scenes[i].bars} mesures)`);
        }
    }

    // d) Check for missing drop
    if (scenes.length >= 3 && !scenes.some(s => s.role === "drop")) {
        out.push("Aucun drop dans le plan");
    }

    // e) Check intro and outro lengths
    const intro = scenes.find((s) => s.role === "intro");
    if (intro && intro.bars > edgeBars) {
        out.push(`Intro de ${intro.bars} mesures (plus de ${edgeBars})`);
    }

    let outro: Scene | undefined;
    for (const s of scenes) {
        if (s.role === "outro") {
            outro = s;
        }
    }
    if (outro && outro.bars > edgeBars) {
        out.push(`Outro de ${outro.bars} mesures (plus de ${edgeBars})`);
    }

    // f) Check for early drop
    const fd = scenes.findIndex((s) => s.role === "drop");
    if (fd >= 0) {
        let before = 0;
        for (let i = 0; i < fd; i++) {
            before += scenes[i].bars;
        }
        if (before < 8) {
            out.push(`Premier drop après ${before} mesures seulement`);
        }
    }

    return out;
}

export function describePlan(scenes: Scene[]): string {
  const lines = ["#  rôle     mes.  début   batt basse reste voix  kit    réverb  chœur  notes"];
  scenes.forEach((s, i) => {
    const lv = (name: string) => (s.levels[name] ?? 1).toFixed(1).padEnd(5);
    const notes = [s.sweep !== null ? "filtre" : "", s.hold !== null ? "sourdine" : "", s.gapBefore ? "trou" : "", s.on ? "" : "off"].filter(Boolean).join(", ");
    lines.push(String(i + 1).padEnd(3) + s.label.padEnd(9) + String(s.bars).padEnd(6) + `${s.start.toFixed(1)}s`.padEnd(8) + lv("drums") + lv("bass") + lv("other") + lv("vocals") + (s.kit ?? "-").padEnd(7) + (s.washStem ? `${s.washStem} ${s.wash.toFixed(1)}` : "-").padEnd(8) + (s.choir ? "oui" : "-").padEnd(7) + notes);
  });
  return lines.join("\n");
}

export function remixFileName(name: string, recipe: string): string {
  // Strip known audio extensions
  let slug = name.replace(/\.(mp3|wav|flac|m4a|webm|ogg|aiff?|opus)$/i, "");
  // Normalize unicode, strip accents, lowercase, sanitize to hyphens
  slug = slug
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  // Trim leading/trailing hyphens
  slug = slug.replace(/^-+/, "").replace(/-+$/, "");
  // Limit length to 60 chars and ensure no trailing hyphen
  slug = slug.slice(0, 60).replace(/-+$/, "");
  return slug ? `remix-${recipe}-${slug}.wav` : `remix-${recipe}.wav`;
}

export function recordLimitMessage(duration: number, maxSec = 600): string | null {
  // Validate duration
  if (!Number.isFinite(duration) || duration <= 0) {
    return "Durée du morceau inconnue : enregistrement impossible";
  }
  
  // Check if duration exceeds limit
  if (duration > maxSec) {
    const minutes = Math.round(maxSec / 60);
    return `Le morceau dépasse ${minutes} min : l'enregistrement du remix est limité à ${minutes} min`;
  }
  
  return null;
}
