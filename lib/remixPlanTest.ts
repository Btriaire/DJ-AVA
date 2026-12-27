// Fixed contract of Remix auto: 8-bar blocks on the grid, their role (intro, verse, build, drop, break, outro), the four recipes and the scenes (no audio here)
import { RECIPES, ROLE_LABELS, blocksOf, buildRemix, describePlan, gapActive, isJump, levelsFor, recordLimitMessage, remixFileName, sceneAt, sweepAt, validatePlan, type RecipeId, type RemixMap, type Role, type Scene } from "./remixPlan";

export function remixPlanTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

  // a song of 8 blocks of 16 s (8 bars at 120 bpm): intro, two quiet blocks, a loud one, a break, two loud ones, an outro
  const hop = 0.5, per = 32;
  const spread = (v: number[]) => v.flatMap((x) => new Array(per).fill(x));
  const energyL = [0.2, 0.5, 0.5, 0.9, 0.2, 0.9, 0.9, 0.2];
  const map: RemixMap = {
    hop, duration: 128,
    energy: spread(energyL),
    drums: spread(energyL.map((x) => x * 0.8)),
    vocals: spread([0, 0.6, 0.6, 0.5, 0, 0.5, 0.5, 0]),
  };
  const roles = (b: { role: Role }[]) => b.map((x) => x.role).join();

  // blocks on the grid
  const blocks = blocksOf(map, 120, 0);
  check(blocks.length === 8, `8 blocks, got ${blocks.length}`);
  check(blocks.every((b) => b.bars === 8), `8 bars each: ${blocks.map((b) => b.bars).join()}`);
  check(near(blocks[0].start, 0) && near(blocks[7].end, 128), "from 0 to the end");
  check(blocks.every((b, i) => i === 0 || near(b.start, blocks[i - 1].end)), "contiguous blocks");
  check(near(blocks[3].energy, 0.9) && near(blocks[3].drums, 0.72) && near(blocks[1].vocals, 0.6), "block means");
  check(roles(blocks) === "intro,verse,build,drop,break,drop,drop,outro", `roles: ${roles(blocks)}`);

  // the grid offset moves the edges; only the first block is cut short or long
  const shifted = blocksOf(map, 120, 1);
  check(shifted.length === 8 && near(shifted[1].start, 17) && near(shifted[2].start - shifted[1].start, 16), `offset 1 s: second block at ${shifted[1]?.start}`);
  check(near(shifted[7].end, 128), "offset: ends at the duration");
  // a short tail joins the last block
  const longer: RemixMap = { ...map, duration: 130, energy: [...map.energy, ...new Array(4).fill(0.2)], drums: [...map.drums, ...new Array(4).fill(0.16)], vocals: [...map.vocals, ...new Array(4).fill(0)] };
  const tail = blocksOf(longer, 120, 0);
  check(tail.length === 8 && near(tail[7].end, 130), `a 2 s tail joins the last block: ${tail.length} blocks, end ${tail[tail.length - 1]?.end}`);
  // unknown tempo, empty map, flat energy
  check(blocksOf(map, 0, 0).length > 0, "unknown tempo: 2 s bars, no crash");
  check(blocksOf({ hop: 0.5, duration: 0, energy: [], drums: [], vocals: [] }, 120, 0).length === 0, "empty map: no block");
  const flat = blocksOf({ hop, duration: 128, energy: spread(new Array(8).fill(0.5)), drums: spread(new Array(8).fill(0.4)), vocals: spread(new Array(8).fill(0.3)) }, 120, 0);
  check(roles(flat) === "intro,verse,verse,break,verse,verse,verse,outro", `flat energy: a break every third block, ending on a verse: ${roles(flat)}`);
  // a long plateau of loud blocks gets a structure: drop, drop, break, build, ... ending on a drop
  const plateau = (n: number) => { const lv = [0.2, ...new Array(n).fill(0.9), 0.2]; return { hop, duration: lv.length * 16, energy: spread(lv), drums: spread(lv.map((x) => x * 0.8)), vocals: spread(lv.map((x) => (x > 0.5 ? 0.5 : 0))) } as RemixMap; };
  check(roles(blocksOf(plateau(10), 120, 0)) === "intro,drop,drop,break,build,drop,drop,break,build,drop,drop,outro", `10 drops: ${roles(blocksOf(plateau(10), 120, 0))}`);
  check(roles(blocksOf(plateau(8), 120, 0)) === "intro,drop,drop,break,build,drop,drop,build,drop,outro", `8 drops end on a drop, the break before it becomes a build: ${roles(blocksOf(plateau(8), 120, 0))}`);
  check(roles(blocksOf(plateau(3), 120, 0)) === "intro,drop,drop,drop,outro", `3 drops stay as they are: ${roles(blocksOf(plateau(3), 120, 0))}`);
  check(roles(blocksOf(plateau(4), 120, 0)) === "intro,drop,drop,break,drop,outro" || roles(blocksOf(plateau(4), 120, 0)) === "intro,drop,drop,build,drop,outro", `4 drops: ${roles(blocksOf(plateau(4), 120, 0))}`);
  // a long quiet stretch is not one break: two blocks of break, then it plays as a verse, and the block before the return is a build
  const quiet = [0.2, 0.9, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.9, 0.2];
  const qm: RemixMap = { hop, duration: quiet.length * 16, energy: spread(quiet), drums: spread(quiet.map((x) => x * 0.8)), vocals: spread(quiet.map((x) => (x > 0.5 ? 0.5 : 0.2))) };
  check(roles(blocksOf(qm, 120, 0)) === "intro,drop,break,break,verse,verse,verse,build,drop,outro", `a long quiet stretch: ${roles(blocksOf(qm, 120, 0))}`);
  // a very long quiet stretch keeps some variety: after its two breaks it cycles verse, verse, break and returns on a build
  const quiet12 = [0.2, 0.9, ...new Array(12).fill(0.2), 0.9, 0.2];
  const q12: RemixMap = { hop, duration: quiet12.length * 16, energy: spread(quiet12), drums: spread(quiet12.map((x) => x * 0.8)), vocals: spread(quiet12.map((x) => (x > 0.5 ? 0.5 : 0.2))) };
  check(roles(blocksOf(q12, 120, 0)) === "intro,drop,break,break,verse,verse,break,verse,verse,break,verse,verse,break,build,drop,outro", `a very long quiet stretch: ${roles(blocksOf(q12, 120, 0))}`);
  // one very loud outlier does not turn the rest of the song into breaks (the scale uses the 10th and 90th percentiles)
  const outl = [0.2, ...new Array(10).fill(0.5), 0.2]; outl[6] = 3;
  const om: RemixMap = { hop, duration: outl.length * 16, energy: spread(outl), drums: spread(outl.map((x) => (x > 0.3 ? 0.4 : 0.1))), vocals: spread(outl.map((x) => (x > 0.3 ? 0.5 : 0))) };
  check(roles(blocksOf(om, 120, 0)) === roles(blocksOf(plateau(10), 120, 0)), `an outlier: ${roles(blocksOf(om, 120, 0))}`);
  const two = blocksOf({ hop, duration: 32, energy: spread([0.2, 0.9]), drums: spread([0.1, 0.8]), vocals: spread([0, 0.5]) }, 120, 0);
  check(two.length === 2 && roles(two) === "break,drop", `two blocks have no intro or outro: ${roles(two)}`);

  // recipes
  check(RECIPES.length === 10 && new Set(RECIPES.map((r) => r.id)).size === 10, "ten styles");
  check(RECIPES.every((r) => r.label.length > 0 && r.hint.length > 0), "label and hint");
  const allRoles: Role[] = ["intro", "verse", "build", "drop", "break", "outro"];
  check(allRoles.every((r) => ROLE_LABELS[r].length > 0), "a label for every role");
  const names6 = ["drums", "bass", "other", "vocals", "guitar", "piano"];
  for (const rc of RECIPES) {
    for (const role of allRoles) {
      const lv = levelsFor(rc.id, role, names6);
      check(names6.every((n) => lv[n] >= 0 && lv[n] <= 1), `${rc.id}/${role}: levels in 0..1`);
    }
  }
  const club = levelsFor("club", "intro", ["drums", "bass", "other", "vocals"]);
  check(club.drums === 1 && club.bass === 0.7 && club.other === 0 && club.vocals === 0, `club intro: ${JSON.stringify(club)}`);
  check(Object.values(levelsFor("club", "drop", ["drums", "bass", "other", "vocals"])).every((v) => v === 1), "club drop: everything at 1");
  const six = levelsFor("club", "intro", names6);
  check(six.guitar === six.other && six.piano === six.other, "guitar and piano follow the other stem");
  check(Object.keys(levelsFor("club", "drop", ["drums", "bass"])).join() === "drums,bass", "only the stems the song has");

  // scenes
  const stems4 = ["drums", "bass", "other", "vocals"];
  const scenes = buildRemix(blocks, "club", stems4);
  check(scenes.map((s) => s.role).join() === "intro,verse,build,drop,break,drop,outro", `club scenes: ${scenes.map((s) => s.role).join()}`);
  check(near(scenes[5].start, 80) && near(scenes[5].end, 112) && scenes[5].bars === 16, `two drops merge: ${scenes[5]?.start}-${scenes[5]?.end}, ${scenes[5]?.bars} bars`);
  check(scenes.every((s, i) => i === 0 || near(s.start, scenes[i - 1].end)) && near(scenes[0].start, 0) && near(scenes[6].end, 128), "scenes cover the song");
  check(scenes.every((s) => s.on && s.label === ROLE_LABELS[s.role]), "scenes on, labelled");
  check(scenes.every((s) => s.kit === null && s.choir === false), "club: no kit, no choir");
  const dub = buildRemix(blocks, "dub", stems4);
  check(dub.some((s) => s.wash > 0 && s.washStem === "vocals"), "dub: reverb on the voice");
  const hip = buildRemix(blocks, "hiphop", stems4);
  check(hip.filter((s) => s.role === "verse" || s.role === "drop").every((s) => s.kit === "tr808"), "hip-hop: 808 on verses and drops");
  check(hip.filter((s) => s.role === "break").every((s) => s.kit === null), "hip-hop: no kit on the break");
  const amb = buildRemix(blocks, "ambient", stems4);
  check(amb.filter((s) => s.role === "drop").every((s) => s.choir), "ambient: choir on the drops");
  const poor = buildRemix(blocks, "ambient", ["drums"]);
  check(poor.every((s) => s.washStem === null && s.wash === 0), "no reverb on a stem the song does not have");
  check(JSON.stringify(buildRemix(blocks, "dub", stems4)) === JSON.stringify(dub), "deterministic");
  const ids: RecipeId[] = RECIPES.map((r) => r.id);
  check(ids.every((id) => buildRemix(blocks, id, stems4).length > 0), "every recipe builds");
  check(buildRemix([], "club", stems4).length === 0, "no block, no scene");

  // which scene plays at t
  check(sceneAt(scenes, 0) === 0 && sceneAt(scenes, 15.99) === 0 && sceneAt(scenes, 16) === 1, "scene boundaries");
  check(sceneAt(scenes, 100) === 5 && sceneAt(scenes, 127.9) === 6, "scene at 100 s and at the end");
  check(sceneAt(scenes, 128) === -1 && sceneAt(scenes, -1) === -1 && sceneAt([], 5) === -1, "outside the song: -1");

  // recipe settings: the block size, and the one-beat gap before a drop (Club only: a drum-machine kit would keep sounding in the gap)
  const rc = (id: RecipeId) => RECIPES.find((r) => r.id === id)!;
  check(["club", "house", "techno", "trance", "dnb"].every((id) => rc(id as RecipeId).gap) && ["dub", "hiphop", "trap", "lofi", "ambient"].every((id) => !rc(id as RecipeId).gap), "the dance styles cut a beat before a drop, the others do not");
  check(rc("club").barsPer === 8 && rc("dub").barsPer === 8 && rc("hiphop").barsPer === 8 && rc("ambient").barsPer === 16, "Ambient works on 16-bar blocks");
  check(blocksOf(map, 120, 0, 16).length === 4 && blocksOf(map, 120, 0, 16).every((b) => b.bars === 16), "16-bar blocks");
  check(scenes.filter((s) => s.role === "drop").every((s) => s.gapBefore), "club: a gap before every drop");
  check(scenes.filter((s) => s.role !== "drop").every((s) => !s.gapBefore), "a gap only before drops");
  check([...dub, ...hip, ...amb].every((s) => !s.gapBefore), "no gap in dub, hip-hop and ambient");
  const alone = buildRemix([blocks[3]], "club", stems4);
  check(alone.length === 1 && alone[0].role === "drop" && !alone[0].gapBefore, "the first scene never has a gap");

  // the rise: a high-pass on the other stem during builds (Club and Hip-hop)
  check(scenes.filter((s) => s.role === "build").every((s) => s.sweep !== null && s.sweep.stem === "other" && s.sweep.to === 0.75), "club: a high-pass rise on other during builds");
  check(scenes.filter((s) => s.role !== "build").every((s) => s.sweep === null), "no rise outside builds");
  check(hip.filter((s) => s.role === "build").every((s) => s.sweep !== null && s.sweep.stem === "other"), "hip-hop rises too");
  check([...dub, ...amb].every((s) => s.sweep === null), "dub and ambient do not sweep");
  check(buildRemix(blocks, "club", ["drums", "bass"]).every((s) => s.sweep === null), "no rise on a stem the song does not have");
  const bld = scenes[2]; // the build, 32 s to 48 s
  check(sweepAt(bld, 32) === 0 && near(sweepAt(bld, 40), 0.75 * 0.25) && near(sweepAt(bld, 47.99), 0.75, 0.01), `rise curve (slow, then fast): ${sweepAt(bld, 40)}`);
  check(sweepAt(bld, 48) === 0 && sweepAt(bld, 10) === 0 && sweepAt(scenes[0], 5) === 0, "no rise outside its scene or without one");

  // the gap: the last beat before a drop
  check(gapActive(scenes, 2, 47.4, 0.5) === false && gapActive(scenes, 2, 47.6, 0.5) === true && gapActive(scenes, 2, 47.99, 0.5) === true && gapActive(scenes, 2, 48, 0.5) === false, "the gap is the last beat of the scene before a drop");
  check(gapActive(scenes, 1, 31.7, 0.5) === false && gapActive(scenes, 6, 127.7, 0.5) === false && gapActive(scenes, -1, 1, 0.5) === false, "no gap before a build, after the last scene, or before the first");
  const off3 = scenes.map((x, i) => (i === 3 ? { ...x, on: false } : x));
  check(gapActive(off3, 2, 47.7, 0.5) === false, "no gap before a scene the user switched off");

  // a jump (seek) is a position that does not follow the clock
  check(!isJump(10, 10.1, 0.1, 1) && isJump(10, 30, 0.1, 1) && isJump(50, 10, 0.1, 1), "jump detection");
  check(!isJump(10, 10.12, 0.1, 1.2) && !isJump(10, 9.9, 0.1, 1), "a pitch change or a small step is not a jump");
  check(!isJump(Number.NaN, 5, 0.1, 1), "no previous position: not a jump");

  // NaN and short arrays never reach a block
  const dirty: RemixMap = { ...map, energy: map.energy.map((v, i) => (i === 40 ? Number.NaN : v)), drums: map.drums.slice(0, 200), vocals: map.vocals.map((v, i) => (i % 7 === 0 ? Number.NaN : v)) };
  const db = blocksOf(dirty, 120, 0);
  check(db.length === 8 && db.every((b) => Number.isFinite(b.energy) && Number.isFinite(b.drums) && Number.isFinite(b.vocals)), "NaN and short arrays never reach a block mean");
  check(db.every((b) => allRoles.includes(b.role)), "every block keeps a role");

  // the validator: readable problems a DJ would hear
  const sc = (role: Role, start: number, bars: number): Scene => ({ start, end: start + bars * 2, bars, role, label: ROLE_LABELS[role], levels: {}, wash: 0, washStem: null, kit: null, choir: false, on: true, gapBefore: false, sweep: null, hold: null, add: { beat: false, bass: false, synth: false, harmony: false }, layer: "A", shapes: {}, cycles: {}, tails: {}, trans: { style: "auto", beats: 0 } });
  check(validatePlan(scenes).length === 0, `a good plan has no remark: ${validatePlan(scenes).join(" / ")}`);
  check(validatePlan([]).length === 0, "an empty plan has no remark");
  check(ids.every((id) => validatePlan(buildRemix(blocks, id, stems4)).length === 0), "every recipe writes a valid plan");
  check(validatePlan([sc("intro", 0, 8), sc("build", 16, 8), sc("break", 32, 8), sc("drop", 48, 8), sc("outro", 64, 8)]).some((m) => /montée/i.test(m)), "a build with no drop behind it");
  check(validatePlan([sc("intro", 0, 8), sc("break", 16, 8), sc("break", 32, 8), sc("drop", 48, 8), sc("outro", 64, 8)]).some((m) => /deux breaks/i.test(m)), "two breaks in a row");
  check(validatePlan([sc("intro", 0, 8), sc("drop", 16, 2), sc("break", 20, 8), sc("drop", 36, 8), sc("outro", 52, 8)]).some((m) => /courte/i.test(m)), "a scene under 4 bars");
  check(validatePlan([sc("intro", 0, 8), sc("verse", 16, 8), sc("outro", 32, 8)]).some((m) => /aucun drop/i.test(m)), "no drop at all");
  check(validatePlan([sc("intro", 0, 24), sc("drop", 48, 8), sc("outro", 64, 8)]).some((m) => /intro/i.test(m)), "an intro over 16 bars");
  check(validatePlan([sc("intro", 0, 8), sc("drop", 16, 8), sc("outro", 32, 24)]).some((m) => /outro/i.test(m)), "an outro over 16 bars");
  check(validatePlan([sc("intro", 0, 4), sc("drop", 8, 8), sc("outro", 24, 8)]).some((m) => /premier drop/i.test(m)), "the first drop after fewer than 8 bars");

  // the intro and outro limit follows the block size (an Ambient outro is a 16-bar block, up to 24 with its tail)
  const longOutro = [sc("intro", 0, 8), sc("drop", 16, 8), sc("outro", 32, 24)];
  check(validatePlan(longOutro).some((m) => /outro/i.test(m)) && validatePlan(longOutro, 24).length === 0, "validatePlan takes the intro and outro limit");

  // the Club break keeps a muffled drum pulse (a low-pass on the drums at a low level) instead of silence
  const clubBreaks = scenes.filter((s) => s.role === "break");
  check(clubBreaks.length > 0 && clubBreaks.every((s) => s.hold !== null && s.hold.stem === "drums" && s.hold.x === -0.7 && s.levels.drums === 0.35), "club: a muffled drum pulse in breaks");
  check(scenes.filter((s) => s.role !== "break").every((s) => s.hold === null) && [...dub, ...hip, ...amb].every((s) => s.hold === null), "no muffled hold anywhere else");
  check(buildRemix(blocks, "club", ["bass", "other", "vocals"]).every((s) => s.hold === null), "no hold on a stem the song does not have");

  // the file of a recorded remix, and the limit of the recorder (10 minutes of PCM)
  check(remixFileName("Eurythmics - Sweet Dreams (Are Made Of This).mp3", "club") === "remix-club-eurythmics-sweet-dreams-are-made-of-this.wav", `file name: ${remixFileName("Eurythmics - Sweet Dreams (Are Made Of This).mp3", "club")}`);
  check(remixFileName("Mylène Farmer — Désenchantée", "hiphop") === "remix-hiphop-mylene-farmer-desenchantee.wav", `accents removed: ${remixFileName("Mylène Farmer — Désenchantée", "hiphop")}`);
  check(remixFileName("", "dub") === "remix-dub.wav" && remixFileName("***", "dub") === "remix-dub.wav", "an empty name");
  check(remixFileName("a".repeat(200), "club").length <= 80 && !remixFileName("ab ".repeat(40), "club").includes("--") && !/-\.wav$/.test(remixFileName("ab ".repeat(40), "club")), "bounded, no double or trailing dash");
  check(recordLimitMessage(214) === null && recordLimitMessage(600) === null, "a song under 10 minutes can be recorded");
  check(/10 min/.test(recordLimitMessage(601) ?? "") && recordLimitMessage(0) !== null && recordLimitMessage(Number.NaN) !== null, "too long or unknown length: a message");

  // the plan as a table, to read it without listening
  const table = describePlan(scenes);
  const rows = table.split("\n");
  check(rows.length === scenes.length + 1, `a header and one line per scene: ${rows.length}`);
  check(rows[1].includes("Intro") && rows[6].includes("Drop") && rows[6].includes("16"), `table row of the long drop: ${rows[6]}`);
  check(/^1  Intro\s+8\s+0\.0s\s+1\.0\s+0\.7\s+0\.0\s+0\.0\s/.test(rows[1]), `row format (seconds right after the number): ${JSON.stringify(rows[1])}`);
  check(!table.endsWith("\n"), "no trailing newline");
  check(rows[5].includes("sourdine") && !rows[4].includes("sourdine"), "the muffled hold is named");
  check(rows[3].includes("filtre") && rows[4].includes("trou") && !rows[1].includes("trou"), "the rise and the gap are named");
  return fails;
}
