import { ROLE_LABELS, buildRemix, markGaps, sceneFor, type Block, type RemixOpts, type Scene } from "./remixPlan";
import { styleOf, type FormItem, type RecipeId, type Role } from "./remixStyles";
import { clamp } from "./mathUtil";

export function composeForm(recipe: RecipeId, targetBars: number): FormItem[] {
  const st = styleOf(recipe);
  const fixed = st.intro.bars + st.outro.bars;
  const cycleBars = st.cycle.reduce((sum, item) => sum + item.bars, 0);

  let t = targetBars;
  if (!Number.isFinite(t) || t <= 0) {
    t = 0;
  }

  let n = 1;
  if (cycleBars > 0) {
    n = clamp(Math.round((t - fixed) / cycleBars), 1, 8);
  }

  const result: FormItem[] = [{ ...st.intro }];

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < st.cycle.length; j++) {
      result.push({ ...st.cycle[j] });
    }
  }

  result.push({ ...st.outro });

  // Find the last drop in the last repetition of the cycle
  if (n > 0 && st.cycle.length > 0) {
    const lastRepStart = result.length - 1 - st.cycle.length; // the outro is the last item
    let lastDropIdx = -1;
    for (let i = lastRepStart; i < result.length - 1; i++) {
      if (result[i].role === "drop") {
        lastDropIdx = i;
      }
    }
    if (lastDropIdx !== -1) {
      result[lastDropIdx] = { ...result[lastDropIdx], bars: result[lastDropIdx].bars * 2 };
    }
  }

  return result;
}

export function pickBlock(blocks: Block[], role: Role, occurrence: number): Block | null {
  if (blocks.length === 0) return null;

  let occ = occurrence;
  if (!Number.isFinite(occ) || occ < 0) {
    occ = 0;
  }

  const candidates = blocks.filter((b) => b.role === role);

  if (candidates.length > 0) {
    let sorted: Block[];
    if (role === "drop") {
      sorted = [...candidates].sort((a, b) => {
        if (b.energy !== a.energy) return b.energy - a.energy;
        return a.start - b.start;
      });
    } else if (role === "break") {
      sorted = [...candidates].sort((a, b) => {
        if (a.energy !== b.energy) return a.energy - b.energy;
        return a.start - b.start;
      });
    } else {
      sorted = [...candidates].sort((a, b) => a.start - b.start);
    }
    return sorted[occ % sorted.length];
  }

  // Fallbacks when no candidate
  switch (role) {
    case "intro":
      return blocks[0];
    case "outro":
      return blocks[blocks.length - 1];
    case "build": {
      const verse = blocks.find((b) => b.role === "verse");
      return verse ?? blocks[0];
    }
    case "drop": {
      let best = blocks[0];
      for (const b of blocks) {
        if (b.energy > best.energy || (b.energy === best.energy && b.start < best.start)) {
          best = b;
        }
      }
      return best;
    }
    case "break": {
      let best = blocks[0];
      for (const b of blocks) {
        if (b.energy < best.energy || (b.energy === best.energy && b.start < best.start)) {
          best = b;
        }
      }
      return best;
    }
    case "verse": {
      const sorted = [...blocks].sort((a, b) => {
        if (a.energy !== b.energy) return a.energy - b.energy;
        return a.start - b.start;
      });
      return sorted[Math.floor((sorted.length - 1) / 2)];
    }
    default:
      return blocks[0];
  }
}

// where the analysis says each role should take its source from: song seconds, best first
export interface Prefer { drop: number[]; break: number[]; build: number[]; verse: number[] }

// the block that holds a song position (else the nearest one)
export function blockAt(blocks: Block[], sec: number): Block | null {
  if (blocks.length === 0 || !Number.isFinite(sec)) return null;
  const inside = blocks.find((b) => b.start <= sec && sec < b.end);
  if (inside) return inside;
  return blocks.reduce((a, b) => (Math.abs((b.start + b.end) / 2 - sec) < Math.abs((a.start + a.end) / 2 - sec) ? b : a));
}

export function composeRemix(blocks: Block[], recipe: RecipeId, stemNames: string[], opts: RemixOpts, bpm: number, prefer?: Prefer): Scene[] {
  if (blocks.length === 0) return [];

  if (opts.length === 1) {
    return buildRemix(blocks, recipe, stemNames, opts);
  }

  const barSec = bpm > 0 ? 240 / bpm : 2;
  const origBars = blocks.reduce((sum, b) => sum + b.bars, 0);
  const target = Math.round(origBars * opts.length);
  const form = composeForm(recipe, target);

  // the song's last, shorter block is its fade-out: it stays the outro's, a drop or a verse is never made of it
  const barsPer = styleOf(recipe).barsPer;
  const full = blocks.filter((b) => b.bars >= barsPer);
  const body = full.length >= 2 ? full : blocks;
  // a slice that ends in the song's own hole (it stops just before its drop) is only good before a drop, as a build; anywhere else it is heard as a dead stop
  const solid = body.filter((b) => (b.tail ?? 1) >= 0.4);
  const solidBody = solid.length >= 2 ? solid : body;
  // and one that opens on that stop is only good right after a build, where a held breath is expected
  const clean = solidBody.filter((b) => (b.head ?? 1) >= 0.4);
  const cleanBody = clean.length >= 2 ? clean : solidBody;

  const scenes: Scene[] = [];
  const occurrenceCount: Record<string, number> = {};
  const pickCount: Record<string, number> = {};

  for (const item of form) {
    const role = item.role;
    const occ = occurrenceCount[role] ?? 0;
    occurrenceCount[role] = occ + 1;

    let remaining = item.bars;
    const label = ROLE_LABELS[role] + (occ >= 1 ? " " + (occ + 1) : "");

    while (remaining > 0) {
      // every slice takes the next block of its role (loudest drop first, then the next, and round again): a long item is not the same eight bars twice in a row
      const pick = pickCount[role] ?? 0;
      pickCount[role] = pick + 1;
      // the analysis comes first: the n-th source of a role is the n-th place it recommends, then the usual order
      const wants = opts.smart && prefer && (role === "drop" || role === "break" || role === "build" || role === "verse") ? prefer[role] : undefined;
      const afterBuild = scenes.length > 0 && scenes[scenes.length - 1].role === "build";
      const pool = role === "intro" || role === "outro" ? blocks : role === "build" ? body : afterBuild ? solidBody : cleanBody;
      const block = (wants && pick < wants.length ? blockAt(pool, wants[pick]) : null) ?? pickBlock(pool, role, pick);
      if (!block) break;
      const take = Math.max(1, Math.min(remaining, block.bars));
      if (take < Math.min(4, block.bars)) break; // a stub of one to three bars is a phrase cut in half: the form just ends a little short
      const scene = sceneFor(
        recipe,
        role,
        block.start,
        Math.min(block.end, block.start + take * barSec),
        take,
        stemNames,
        opts,
        label
      );
      scenes.push(scene);
      remaining -= take;
      if (role === "intro" || role === "outro") break; // an intro or an outro is one slice, never a replayed fragment
    }
  }

  return markGaps(scenes, recipe, opts);
}

export function planOffsets(scenes: Scene[]): number[] {
  const offsets: number[] = [0];
  for (let i = 0; i < scenes.length; i++) {
    offsets.push(offsets[i] + (scenes[i].end - scenes[i].start));
  }
  return offsets;
}

export function planDuration(scenes: Scene[]): number {
  if (scenes.length === 0) return 0;
  return planOffsets(scenes)[scenes.length];
}

export function elapsedAt(scenes: Scene[], idx: number, pos: number): number {
  if (!Number.isInteger(idx) || idx < 0 || idx >= scenes.length) {
    return 0;
  }
  const scene = scenes[idx];
  const offsets = planOffsets(scenes);
  return offsets[idx] + clamp(pos - scene.start, 0, scene.end - scene.start);
}

export function locateScene(scenes: Scene[], pos: number, from: number): number {
  if (!Number.isFinite(pos)) return -1;

  let startIdx = from;
  if (!Number.isInteger(startIdx) || startIdx < 0 || startIdx >= scenes.length) {
    startIdx = 0;
  }

  const n = scenes.length;
  for (let i = 0; i < n; i++) {
    const idx = (startIdx + i) % n;
    const scene = scenes[idx];
    if (pos >= scene.start && pos < scene.end) {
      return idx;
    }
  }

  return -1;
}

export function needsJump(scenes: Scene[], i: number): number | null {
  if (!Number.isInteger(i) || i < 0 || i + 1 >= scenes.length) {
    return null;
  }

  const gap = Math.abs(scenes[i].end - scenes[i + 1].start);
  if (gap < 0.05) {
    return null;
  }

  return scenes[i + 1].start;
}
