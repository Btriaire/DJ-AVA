// Reads the Remix auto plans without listening: runs them on every prepared song of .stems-cache that has a map, a tempo and a grid offset
// (the tempo and offset come from the name of its samples-<bpm>-<offset>.json file), and reports the plan statistics and the validator's remarks.
// npx tsx scripts/remix-bench.ts [songs-to-print]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { RECIPES, blocksOf, buildRemix, describePlan, validatePlan, type Scene } from "../lib/remixPlan";

const ROOT = join(process.cwd(), ".stems-cache");
const PRINT = Number(process.argv[2] ?? 2);
const stems = ["drums", "bass", "other", "vocals"];
interface Song { id: string; dir: string; bpm: number; offset: number }
const songs: Song[] = [];
const dirs = (p: string) => (existsSync(p) ? readdirSync(p).filter((n) => statSync(join(p, n)).isDirectory()) : []);
for (const id of dirs(ROOT)) {
  for (const model of dirs(join(ROOT, id))) {
    const dir = join(ROOT, id, model);
    if (!existsSync(join(dir, "map.json"))) continue;
    const m = readdirSync(dir).map((f) => /^samples-(\d+\.\d)-(-?\d+\.\d+)\.json$/.exec(f)).find(Boolean);
    if (m) { songs.push({ id, dir, bpm: Number(m[1]), offset: Number(m[2]) }); break; }
  }
}
console.log(`${songs.length} songs with a map, a tempo and a grid offset\n`);

const stat: Record<string, { plans: number; scenes: number; drops: number; builds: number; breaks: number; remarks: number; clean: number; longest: number }> = {};
const remarks = new Map<string, number>();
const shown: string[] = [];
for (const s of songs) {
  const map = JSON.parse(readFileSync(join(s.dir, "map.json"), "utf8"));
  for (const r of RECIPES) {
    const blocks = blocksOf({ hop: map.hop, duration: map.duration, energy: map.energy, drums: map.drums, vocals: map.vocals }, s.bpm, s.offset, r.barsPer);
    const scenes: Scene[] = buildRemix(blocks, r.id, stems);
    const rem = validatePlan(scenes, Math.max(16, r.barsPer * 1.5));
    const st = (stat[r.id] ??= { plans: 0, scenes: 0, drops: 0, builds: 0, breaks: 0, remarks: 0, clean: 0, longest: 0 });
    st.plans++; st.scenes += scenes.length; st.drops += scenes.filter((x) => x.role === "drop").length; st.builds += scenes.filter((x) => x.role === "build").length; st.breaks += scenes.filter((x) => x.role === "break").length;
    st.remarks += rem.length; if (rem.length === 0) st.clean++; st.longest = Math.max(st.longest, ...scenes.map((x) => x.bars));
    for (const m2 of rem) { const key = m2.replace(/\d+/g, "N"); remarks.set(`${r.id}: ${key}`, (remarks.get(`${r.id}: ${key}`) ?? 0) + 1); }
    if (r.id === "club" && shown.length < PRINT) shown.push(`${s.id}  ${s.bpm} BPM, grille ${s.offset} s, ${map.duration.toFixed(0)} s\n${describePlan(scenes)}${rem.length ? "\n  remarques : " + rem.join(" / ") : ""}`);
  }
}
console.log("recette   plans  scènes/plan  drops  montées  breaks  plus longue  plans sans remarque");
for (const r of RECIPES) { const t = stat[r.id]; console.log(`${r.id.padEnd(9)} ${String(t.plans).padEnd(6)} ${(t.scenes / t.plans).toFixed(1).padEnd(12)} ${(t.drops / t.plans).toFixed(1).padEnd(6)} ${(t.builds / t.plans).toFixed(1).padEnd(8)} ${(t.breaks / t.plans).toFixed(1).padEnd(7)} ${String(t.longest).padEnd(12)} ${t.clean}/${t.plans}`); }
console.log(`\nremarques du validateur (recette : texte, nombre de plans)`);
for (const [k, n] of [...remarks.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${n}  ${k}`);
if (remarks.size === 0) console.log("  aucune");
console.log("\n" + shown.join("\n\n"));
