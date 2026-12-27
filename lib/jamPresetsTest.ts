// Fixed contract of the ready-made jams and of "Surprends-moi" (no audio here)
import { SEQ_PRESETS, SEQ_ROWS } from "./beatPresets";
import { drumKit } from "./drumKits";
import { JAMS, SURPRISE_FAMILIES, makeScenes, patternFor, surpriseJam, validateJam, type Jam } from "./jamPresets";

export function jamPresetsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const lcg = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // the seven ready-made jams
  check(JAMS.length === 7, `7 jams, got ${JAMS.length}`);
  check(new Set(JAMS.map((j) => j.id)).size === JAMS.length, "unique ids");
  const byId = (id: string): Jam | undefined => JAMS.find((j) => j.id === id);
  for (const j of JAMS) {
    const e = validateJam(j);
    check(e.length === 0, `${j.id}: ${e.join(" / ")}`);
    check(j.label.length > 2 && j.hint.length > 10, `${j.id}: label and hint`);
  }
  const want: [string, number, string][] = [["afrosunset", 122, "afrohouse"], ["acidwarehouse", 132, "techno"], ["dubcave", 76, "onedrop"], ["junglerinse", 170, "jungle"], ["nightdrive", 110, "disco"], ["boombapdust", 88, "dilla"], ["drillnight", 142, "drill"]];
  for (const [id, bpm, preset] of want) {
    const j = byId(id);
    check(!!j && j.bpm === bpm && j.beat.preset === preset, `${id}: ${bpm} BPM on ${preset}`);
  }
  check(byId("acidwarehouse")?.bass.character === "acid" && byId("acidwarehouse")?.bass.line === "acid", "Acid Warehouse: acid bass");
  check(byId("dubcave")?.bass.character === "808" && byId("dubcave")?.synth.mode === "comp", "Dub Cave: 808 and offbeat chords");
  check(byId("junglerinse")?.bass.character === "reese", "Jungle Rinse: reese bass");
  check(JAMS.every((j) => drumKit(j.beat.kit)), "every kit exists");

  // scenes: A intro, B groove, C drop, D break
  const j = byId("afrosunset")!;
  const pa = patternFor(j, "A"), pb = patternFor(j, "B"), pd = patternFor(j, "D");
  check(SEQ_ROWS.every((r) => pa[r].length === 16 && pb[r].length === 16), "patterns are 16 steps");
  check(pa.kick.some(Boolean) && !pa.clap.some(Boolean), "intro: kick and hats, no clap");
  check(JSON.stringify(SEQ_ROWS.map((r) => pb[r].map((v, i) => (v ? i : -1)).filter((i) => i >= 0))) === JSON.stringify(SEQ_ROWS.map((r) => SEQ_PRESETS[j.beat.preset][r])), "groove: the whole pattern");
  check(!pd.kick.some(Boolean) && (pd.hat.some(Boolean) || pd.open.some(Boolean) || pd.perc.some(Boolean)), "break: no kick, the light parts stay");
  check(j.scenes.A.bass === "off" && j.scenes.D.bass === "off", "intro and break: no bass line");
  check(j.scenes.B.bass !== "off" && j.scenes.C.harmony === true && j.scenes.B.harmony === false, "groove has a bass, the drop adds the voice harmony");
  const s = makeScenes({ bass: "root", synth: "off", harmony: false }, SEQ_PRESETS.house);
  check(s.C.synth !== "off" && s.B.synth === "off", "a drop never leaves the synth off");
  check(s.A.rows.includes("kick") && !s.D.rows.includes("kick"), "scene rows: kick in the intro, not in the break");

  // validation catches bad data
  check(validateJam({ ...j, bpm: 400 }).length > 0, "bpm out of range");
  check(validateJam({ ...j, beat: { ...j.beat, kit: "nope" } }).length > 0, "unknown kit");
  check(validateJam({ ...j, beat: { ...j.beat, swing: 0.9 } }).length > 0, "swing out of range");
  check(validateJam({ ...j, scenes: { ...j.scenes, B: { ...j.scenes.B, bass: "off" } } }).length > 0, "groove without bass line");
  check(validateJam({ ...j, bass: { ...j.bass, line: "acid", character: "funk" } }).length > 0, "acid line needs the acid character");

  // Surprends-moi
  check(SURPRISE_FAMILIES.length >= 6, `at least 6 families, got ${SURPRISE_FAMILIES.length}`);
  const rand = lcg(7);
  const presets = new Set<string>(), fams = new Set<string>();
  for (let k = 0; k < 300; k++) {
    const x = surpriseJam(rand);
    const e = validateJam(x);
    check(e.length === 0, `surprise ${k}: ${e.join(" / ")}`);
    check(x.synth.mode !== "replay" && x.synth.mode !== "off", `surprise ${k}: playable synth, got ${x.synth.mode}`);
    check(x.bass.line !== "follow" && x.bass.line !== "off", `surprise ${k}: a generated bass line`);
    const fam = SURPRISE_FAMILIES.find((f) => f.presets.includes(x.beat.preset));
    check(!!fam && x.bpm >= fam.bpm[0] && x.bpm <= fam.bpm[1], `surprise ${k}: ${x.bpm} BPM outside its family`);
    check(!!fam && fam.kits.includes(x.beat.kit) && fam.chars.includes(x.bass.character), `surprise ${k}: kit and bass from its own family`);
    presets.add(x.beat.preset); if (fam) fams.add(fam.name);
  }
  check(presets.size >= 12, `300 draws cover at least 12 patterns, got ${presets.size}`);
  check(fams.size === SURPRISE_FAMILIES.length, `every family comes up, got ${fams.size}`);
  check(JSON.stringify(surpriseJam(lcg(42))) === JSON.stringify(surpriseJam(lcg(42))), "same seed, same jam");
  check(validateJam(surpriseJam(() => 0)).length === 0 && validateJam(surpriseJam(() => 0.9999999)).length === 0, "the edges of the random range are valid");
  check(surpriseJam(lcg(1)).id === "surprise" && surpriseJam(lcg(1)).label.startsWith("Surprise"), "id and label");
  return fails;
}
