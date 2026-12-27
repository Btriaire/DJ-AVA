// Fixed contract of the remix composer: long forms, which block plays each role, the extended plan, and the playlist clock (no audio here)
import { blocksOf, buildRemix, sceneFor, DEFAULT_OPTS, type RemixMap, type RemixOpts } from "./remixPlan";
import { STYLES, styleOf, type RecipeId } from "./remixStyles";
import { blockAt, composeForm, composeRemix, elapsedAt, locateScene, needsJump, pickBlock, planDuration, planOffsets } from "./remixCompose";

export function remixComposeTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;
  const stems = ["drums", "bass", "other", "vocals"];

  // the same eight-block song as the plan test: intro, two quiet blocks, a loud one, a break, two loud ones, an outro (8 bars of 2 s at 120 bpm each)
  const hop = 0.5, per = 32;
  const spread = (v: number[]) => v.flatMap((x) => new Array(per).fill(x));
  const energyL = [0.2, 0.5, 0.5, 0.9, 0.2, 0.9, 0.9, 0.2];
  const map: RemixMap = { hop, duration: 128, energy: spread(energyL), drums: spread(energyL.map((x) => x * 0.8)), vocals: spread([0, 0.6, 0.6, 0.5, 0, 0.5, 0.5, 0]) };
  const blocks = blocksOf(map, 120, 0);
  const ext = (length: RemixOpts["length"], extra: Partial<RemixOpts> = {}): RemixOpts => ({ ...DEFAULT_OPTS, length, ...extra });

  // styles: ten, each with its jam known and a usable form
  check(STYLES.length === 10 && new Set(STYLES.map((s) => s.id)).size === 10, "ten styles");
  check(STYLES.every((s) => s.label.length > 0 && s.hint.length > 0 && s.cycle.length >= 3 && s.intro.bars >= 4 && s.outro.bars >= 4), "label, hint, intro, outro and a cycle of three roles or more");
  check(STYLES.every((s) => s.cycle.some((c) => c.role === "drop") || s.id === "ambient"), "every cycle has a drop (ambient aside)");

  // composeForm: intro, whole cycles, outro; the last drop doubled
  for (const st of STYLES) {
    const f = composeForm(st.id, 200);
    check(f[0].role === "intro" && f[f.length - 1].role === "outro", `${st.id}: starts with the intro, ends with the outro`);
    const bars = f.reduce((a, x) => a + x.bars, 0);
    check(bars >= 120 && bars <= 300, `${st.id}: about 200 bars, got ${bars}`);
    check(JSON.stringify(composeForm(st.id, 200)) === JSON.stringify(f), `${st.id}: deterministic`);
    const drops = f.filter((x) => x.role === "drop");
    if (drops.length >= 2) check(drops[drops.length - 1].bars === 2 * drops[0].bars, `${st.id}: the last drop is the peak, twice as long`);
  }
  const small = composeForm("club", 10), huge = composeForm("club", 5000);
  check(small.filter((x) => x.role === "intro").length === 1 && small.filter((x) => x.role === "drop").length >= 1, "a tiny target still gets one full cycle");
  check(huge.filter((x) => x.role === "drop").length <= 9, `cycles are capped at 8 (plus the doubled peak): ${huge.filter((x) => x.role === "drop").length} drops`);
  check(composeForm("club", 300).length > composeForm("club", 120).length, "a larger target gives more items");
  check(composeForm("club", Number.NaN).length > 0 && composeForm("club", -5).length > 0, "a bad target is not fatal");

  // pickBlock: the loudest block for drops, the quietest for breaks, rotating on the occurrence
  const b = (start: number, role: "intro" | "verse" | "build" | "drop" | "break" | "outro", energy: number) => ({ start, end: start + 16, bars: 8, energy, drums: energy, vocals: energy, role });
  const set = [b(0, "intro", 0.2), b(16, "verse", 0.5), b(32, "drop", 0.8), b(48, "drop", 0.95), b(64, "break", 0.3), b(80, "break", 0.1), b(96, "outro", 0.2)];
  check(pickBlock(set, "drop", 0)?.start === 48 && pickBlock(set, "drop", 1)?.start === 32 && pickBlock(set, "drop", 2)?.start === 48, "drops: loudest first, then rotating");
  check(pickBlock(set, "break", 0)?.start === 80 && pickBlock(set, "break", 1)?.start === 64, "breaks: quietest first");
  check(pickBlock(set, "verse", 0)?.start === 16 && pickBlock(set, "verse", 3)?.start === 16, "a single verse block is reused");
  check(pickBlock(set, "build", 0)?.start === 16, "no build block: a verse stands in");
  check(pickBlock(set, "intro", 0)?.start === 0 && pickBlock(set, "outro", 0)?.start === 96, "intro and outro");
  check(pickBlock([b(0, "verse", 0.5), b(16, "verse", 0.9)], "drop", 0)?.start === 16, "no drop block: the loudest block");
  check(pickBlock([b(0, "verse", 0.5), b(16, "verse", 0.9)], "break", 0)?.start === 0, "no break block: the quietest block");
  check(pickBlock([], "drop", 0) === null, "no block, no pick");

  // composeRemix with length 1 is the song in its own order
  const own = composeRemix(blocks, "club", stems, ext(1), 120);
  check(JSON.stringify(own) === JSON.stringify(buildRemix(blocks, "club", stems, ext(1))), "length 1 = the song's own order");
  check(composeRemix([], "club", stems, ext(2), 120).length === 0, "no block, no scene");

  // extended: longer by about the factor, built from real pieces of the song, in a form that makes sense
  const origSec = planDuration(own);
  for (const st of STYLES) {
    for (const f of [1.5, 2, 3] as const) {
      const sc = composeRemix(blocks, st.id, stems, ext(f), 120);
      const dur = planDuration(sc);
      check(dur > origSec * f * 0.6 && dur < origSec * f * 1.7, `${st.id} x${f}: ${dur.toFixed(0)} s for a ${origSec.toFixed(0)} s song`);
      check(sc.every((s) => s.end > s.start && s.start >= 0 && s.end <= 128 + 1e-6 && s.bars >= 1), `${st.id} x${f}: every scene is a real slice of the song`);
      check(sc[0].role === "intro" && sc[sc.length - 1].role === "outro", `${st.id} x${f}: intro first, outro last`);
      check(sc.some((s) => s.role === "drop") || st.id === "ambient", `${st.id} x${f}: a drop`);
    }
  }
  const two = composeRemix(blocks, "club", stems, ext(2), 120), three = composeRemix(blocks, "club", stems, ext(3), 120);
  check(planDuration(three) > planDuration(two) && planDuration(two) > origSec, "x3 is longer than x2, longer than the song");
  check(two.some((s, i) => i > 0 && !near(s.start, two[i - 1].end, 0.05)), "an extended plan jumps back and forth in the song");
  check(JSON.stringify(composeRemix(blocks, "house", stems, ext(2), 120)) === JSON.stringify(composeRemix(blocks, "house", stems, ext(2), 120)), "deterministic");
  const labels = two.filter((s) => s.role === "drop").map((s) => s.label).filter((l, i, a) => i === 0 || l !== a[i - 1]); // a slice repeated to fill a long item keeps one label
  check(new Set(labels).size === labels.length || labels.length < 2, `repeated roles are numbered: ${labels.join(", ")}`);

  // gaps only before drops, for the styles that have them; none when transitions are off
  check(two.every((s, i) => s.gapBefore === (i > 0 && s.role === "drop" && two[i - 1].role !== "drop")), "club: a gap before a drop that follows something else, none between two drops");
  check(composeRemix(blocks, "club", stems, ext(2, { transitions: false }), 120).every((s) => !s.gapBefore && s.sweep === null && s.hold === null), "no transitions: no gap, no rise, no hold");
  check(composeRemix(blocks, "dub", stems, ext(2), 120).every((s) => !s.gapBefore), "dub: no gap");

  // options reach the scenes
  const soft = sceneFor("club", "break", 0, 10, 4, stems, { ...DEFAULT_OPTS, intensity: 0 }), norm = sceneFor("club", "break", 0, 10, 4, stems, DEFAULT_OPTS), hard = sceneFor("club", "break", 0, 10, 4, stems, { ...DEFAULT_OPTS, intensity: 2 });
  check(soft.levels.bass > norm.levels.bass && norm.levels.bass > hard.levels.bass - 1e-9 && near(hard.levels.bass, 0), `intensity: contrast grows (${soft.levels.bass}, ${norm.levels.bass}, ${hard.levels.bass})`);
  check(soft.levels.drums > norm.levels.drums && norm.levels.drums > hard.levels.drums, "intensity: the drums of the break go down further");
  check(sceneFor("club", "drop", 0, 10, 4, stems, { ...DEFAULT_OPTS, intensity: 0 }).levels.drums === 1, "a stem at full level stays at full level");
  check(sceneFor("club", "verse", 0, 10, 4, stems, { ...DEFAULT_OPTS, voice: "cut" }).levels.vocals === 0, "voice cut");
  const washed = sceneFor("club", "verse", 0, 10, 4, stems, { ...DEFAULT_OPTS, voice: "wash" });
  check(washed.washStem === "vocals" && washed.wash >= 0.6, "voice wash");
  check(sceneFor("club", "intro", 0, 10, 4, stems, { ...DEFAULT_OPTS, voice: "wash" }).washStem === null, "no wash on the intro");
  check(sceneFor("club", "verse", 0, 10, 4, ["drums", "bass"], { ...DEFAULT_OPTS, voice: "wash" }).washStem === null, "no wash without a vocal stem");

  // added sounds: none by default off, fill where a stem is low, rich adds more
  const none = sceneFor("club", "break", 0, 10, 4, stems, { ...DEFAULT_OPTS, added: "none" });
  check(!none.add.beat && !none.add.bass && !none.add.synth && !none.add.harmony, "added none: nothing added");
  const fill = sceneFor("club", "break", 0, 10, 4, stems, DEFAULT_OPTS);
  check(fill.add.beat && fill.add.bass, "fill: the break has no bass and few drums, the machine and the bass line come in");
  check(!sceneFor("club", "drop", 0, 10, 4, stems, DEFAULT_OPTS).add.bass && !sceneFor("club", "drop", 0, 10, 4, stems, DEFAULT_OPTS).add.beat, "fill: a full drop adds no bass and no drums");
  const rich = sceneFor("club", "drop", 0, 10, 4, stems, { ...DEFAULT_OPTS, added: "rich" });
  check(rich.add.beat && rich.add.synth && rich.add.harmony && !rich.add.bass, "rich: the drop gets a drum layer, a synth and harmonies, never a second bass");
  check(!sceneFor("hiphop", "verse", 0, 10, 4, stems, { ...DEFAULT_OPTS, added: "rich" }).add.beat === true || sceneFor("hiphop", "verse", 0, 10, 4, stems, { ...DEFAULT_OPTS, added: "rich" }).kit === "tr808", "hip-hop swaps the kit instead of layering");
  check(!sceneFor("ambient", "break", 0, 10, 4, stems, { ...DEFAULT_OPTS, added: "rich" }).add.beat, "ambient never adds drums");
  check(["A", "B", "C", "D"].includes(fill.layer) && sceneFor("club", "drop", 0, 10, 4, stems).layer === "C" && sceneFor("club", "intro", 0, 10, 4, stems).layer === "A", "each role recalls its jam scene");

  // the analysis comes first: where it recommends a drop, the first drop is taken from there; "simple order" ignores it
  check(blockAt(blocks, 20)?.start === 16 && blockAt(blocks, 127.9)?.start === 112 && blockAt(blocks, 999)?.start === 112 && blockAt([], 5) === null && blockAt(blocks, Number.NaN) === null, "the block that holds a position, else the nearest");
  const firstDrop = (o: RemixOpts, pf?: { drop: number[]; break: number[]; build: number[]; verse: number[] }) => composeRemix(blocks, "club", stems, o, 120, pf).find((x) => x.role === "drop")!;
  const pref = { drop: [20], break: [], build: [], verse: [] };
  check(firstDrop(ext(2), pref).start === 16 && firstDrop(ext(2, { smart: true }), pref).start === 16, "the first drop comes from the recommended place (block at 16 s)");
  check(firstDrop(ext(2)).start !== 16 && firstDrop(ext(2, { smart: false }), pref).start !== 16, "without the analysis, or in simple order, the usual loudest block is used");
  check(JSON.stringify(composeRemix(blocks, "club", stems, ext(2), 120, pref)) === JSON.stringify(composeRemix(blocks, "club", stems, ext(2), 120, pref)), "deterministic with preferences");

  // the playlist clock
  const off = planOffsets(two);
  check(off.length === two.length + 1 && off[0] === 0 && near(off[off.length - 1], planDuration(two)), "offsets: n+1 values from 0 to the total");
  check(off.every((v, i) => i === 0 || v >= off[i - 1]), "offsets increase");
  check(near(planDuration(two), two.reduce((a, s) => a + (s.end - s.start), 0)), "duration is the sum of the scenes");
  check(planDuration([]) === 0 && planOffsets([]).length === 1, "an empty plan");
  const mid = two[3];
  check(near(elapsedAt(two, 3, mid.start + 1), off[3] + 1), "elapsed time inside a scene");
  check(near(elapsedAt(two, 3, mid.start - 50), off[3]) && near(elapsedAt(two, 3, mid.end + 50), off[4]), "elapsed time is clamped to the scene");
  check(elapsedAt(two, 99, 5) === 0 && elapsedAt(two, -1, 5) === 0, "a bad index gives 0");

  // locate: the scene that holds a song position, searching forward from the current one first
  const rep = [sceneFor("club", "verse", 0, 16, 8, stems), sceneFor("club", "drop", 16, 32, 8, stems), sceneFor("club", "break", 32, 48, 8, stems), sceneFor("club", "drop", 16, 32, 8, stems)];
  check(locateScene(rep, 20, 0) === 1 && locateScene(rep, 20, 2) === 3 && locateScene(rep, 20, 3) === 3, "a repeated slice is found from the current scene on");
  check(locateScene(rep, 20, 99) === 1 && locateScene(rep, 20, -2) === 1, "a bad start index searches from the first");
  check(locateScene(rep, 100, 0) === -1 && locateScene(rep, -1, 0) === -1 && locateScene([], 5, 0) === -1, "a position outside every scene");
  check(locateScene(rep, 48, 0) === -1 && locateScene(rep, 47.99, 0) === 2, "the end of a scene belongs to the next");

  // jumps: where the player must seek when a scene ends
  check(needsJump(rep, 0) === null && needsJump(rep, 1) === null, "contiguous scenes: no jump");
  check(needsJump(rep, 2) === 16, "the next scene starts elsewhere: seek there");
  check(needsJump(rep, 3) === null && needsJump(rep, -1) === null && needsJump([], 0) === null, "the last scene, a bad index, an empty plan: no jump");

  void (null as unknown as RecipeId); void styleOf;
  // a song whose last block is shorter (the fade-out): never a drop, a verse or a break made of it, and no scene shorter than four bars
  const tailMap: RemixMap = { hop, duration: 128 + 5 * 2, energy: spread([0.2, 0.5, 0.5, 0.9, 0.2, 0.9, 0.9, 0.5]).concat(new Array(10).fill(0.05)), drums: spread([0.2, 0.4, 0.4, 0.7, 0.2, 0.7, 0.7, 0.4]).concat(new Array(10).fill(0.02)), vocals: spread([0, 0.6, 0.6, 0.5, 0, 0.5, 0.5, 0]).concat(new Array(10).fill(0)) };
  const tailBlocks = blocksOf(tailMap, 120, 0);
  const tail = tailBlocks[tailBlocks.length - 1];
  check(tail.bars < 8, "the test song really ends on a short block");
  for (const len of [2, 3] as const) {
    const sc = composeRemix(tailBlocks, "club", stems, ext(len), 120);
    check(sc.every((s) => s.role === "outro" || s.start < tail.start - 1e-6 || s.start >= tail.end), `x${len}: only the outro takes the short last block`);
    check(sc.every((s) => s.bars >= 4), `x${len}: no scene under four bars (${sc.map((s) => s.bars).join(",")})`);
  }
  // a block that ends in the song's own hole (it stops before its drop): only a build may use it
  const holeE = spread([0.2, 0.5, 0.5, 0.9, 0.2, 0.9, 0.9, 0.2]); for (const j of [3 * per + per - 1, 3 * per + per - 2]) holeE[j] = 0.01; // the loud block 3 falls silent in its last second
  const holeBlocks = blocksOf({ ...map, energy: holeE }, 120, 0);
  check(holeBlocks[3].tail !== undefined && holeBlocks[3].tail < 0.4 && holeBlocks[5].tail !== undefined && holeBlocks[5].tail > 0.9, "tail ratio: small for a block that ends in a hole, about 1 for a steady one");
  const holeScenes = composeRemix(holeBlocks, "club", stems, ext(2), 120);
  check(holeScenes.filter((s) => s.role !== "build" && s.role !== "intro" && s.role !== "outro").every((s) => !(s.start >= holeBlocks[3].start - 1e-6 && s.start < holeBlocks[3].end - 1e-6)), "a block that ends in a hole is not used for a drop, a verse or a break");
  // a block that opens on a hole is only used as the drop right after a build
  const headE = spread([0.2, 0.5, 0.5, 0.9, 0.2, 0.9, 0.9, 0.2]); headE[5 * per] = 0.01; headE[5 * per + 1] = 0.01; // the loud block 5 opens on a stop
  const headBlocks = blocksOf({ ...map, energy: headE }, 120, 0).map((b, i) => ({ ...b, head: i === 5 ? 0.02 : 1 }));
  const headScenes = composeRemix(headBlocks, "club", stems, ext(3), 120);
  check(headScenes.every((s, i) => !(s.start >= headBlocks[5].start - 1e-6 && s.start < headBlocks[5].end - 1e-6) || s.role === "build" || (i > 0 && headScenes[i - 1].role === "build")), "a block that opens on a hole follows a build or is not used");
  return fails;
}
