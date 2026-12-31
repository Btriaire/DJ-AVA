// npx tsx scripts/tone-table.ts : the timbre of every sound that can play a part, at four pitches -> lib/toneTable.ts (SHARD=0/4 OUT=file: a quarter of them)
import { writeFileSync } from "node:fs";
import { encode, PITCHES, SIZE, toneOf } from "../lib/tone";
import { patchFor } from "../lib/vstModels";
import { VST_PRESETS } from "../lib/vstPresets";
import { play, SR } from "./check-vst";
const NOT = /^(FX|Perc|Rythm|Hit|Gong|Riff|Arp|Swell|Drone|Texture)$/; // these do not play notes, or play them alone
const [k, of] = (process.env.SHARD ?? "0/1").split("/").map(Number), table: Record<string, string> = {};
VST_PRESETS.filter((p) => !NOT.test(p.category)).forEach((p, i) => {
  if (i % of !== k) return;
  const v = PITCHES.map((m) => { const o = play(patchFor(p.vst, p.params, p.id), [{ k: "on", at: 0, m, v: 0.8, d: 0.42 }], 0.5); return toneOf(o.l.map((x, j) => (x + o.r[j]) / 2), SR, m); });
  if (v.every((x) => x)) table[p.id] = v.map((x) => encode(x!)).join("");
});
if (Object.values(table).some((s) => s.length !== SIZE * PITCHES.length)) throw new Error("tone-table: a row is not whole");
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(table));
else writeFileSync("lib/toneTable.ts", `// Written by scripts/tone-table.ts: the timbre of each sound (lib/tone.ts)\nexport const TONES: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(Object.entries(table).sort(([a], [b]) => (a < b ? -1 : 1))))};\n`);
console.log(Object.keys(table).length, "sounds");
