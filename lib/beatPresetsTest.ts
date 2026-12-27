// Fixed contract of the drum patterns: valid steps, no duplicate pattern, the grammar of each new genre
import { SEQ_LABELS, SEQ_NAMES, SEQ_PRESETS, SEQ_ROWS } from "./beatPresets";

export function beatPresetsTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const names = Object.keys(SEQ_PRESETS);
  check(SEQ_NAMES.length === 40 && names.length === 41, `40 patterns and the empty one: ${names.length}`);
  check(SEQ_NAMES.every((n) => SEQ_LABELS[n].length > 0) && SEQ_LABELS.clear.length > 0, "every pattern has a label");
  const seen = new Map<string, string>();
  for (const n of SEQ_NAMES) {
    const p = SEQ_PRESETS[n];
    check(SEQ_ROWS.every((r) => Array.isArray(p[r])), `${n}: every row is listed`);
    for (const r of SEQ_ROWS) {
      const a = p[r];
      check(a.every((i) => Number.isInteger(i) && i >= 0 && i < 16), `${n}.${r}: steps 0..15`);
      check(a.every((i, k) => k === 0 || i > a[k - 1]), `${n}.${r}: sorted, no repeated step`);
    }
    const hits = SEQ_ROWS.reduce((t, r) => t + p[r].length, 0);
    check(hits >= 4 && hits <= 60, `${n}: between 4 and 60 hits, got ${hits}`);
    check(p.kick.length > 0, `${n}: has a kick`);
    const key = JSON.stringify(SEQ_ROWS.map((r) => p[r]));
    check(!seen.has(key), `${n} is identical to ${seen.get(key)}`);
    seen.set(key, n);
  }
  check(SEQ_ROWS.every((r) => SEQ_PRESETS.clear[r].length === 0), "clear is empty");

  // the grammar of the new genres
  const P = SEQ_PRESETS;
  check([0, 4, 8, 12].every((i) => P.afrohouse.kick.includes(i)) && P.afrohouse.kick.length === 4, "afro house: four on the floor");
  check([0, 4, 8, 12].every((i) => P.trance.kick.includes(i)) && P.trance.open.join() === "2,6,10,14", "trance: four on the floor, open hat on the off-beats");
  check(P.amapiano.kick.length <= 2 && P.amapiano.hat.length === 16, "amapiano: rare kick, shaker on every sixteenth");
  check(P.drill.snare.join() === "8" && P.drill.kick.includes(0), "drill: snare on the third beat only (half time)");
  check(P.halftime.snare.join() === "8", "half-time: snare on the third beat");
  check(P.jersey.kick.join() === "0,3,6,8,11,14", "jersey club: bouncing 3-3-2 kick");
  check(P.jungle.snare.length >= 4 && P.jungle.snare.includes(4) && P.jungle.snare.includes(12), "jungle: backbeat with ghost snares");
  check(P.onedrop.kick.join() === "8" && P.onedrop.perc.includes(8), "one-drop: only the third beat carries the kick and the rim");
  check(!P.onedrop.kick.includes(0), "one-drop: nothing on the one");
  check(P.dilla.kick.some((i) => i % 4 !== 0) && P.dilla.snare.join() === "4,12", "Dilla: off-grid kicks, backbeat snare");
  check(P.moombahton.snare.join() === "3,7,11,15" && P.synthpop.hat.join() === "2,6,10,14" && P.rumba.perc.join() === "0,3,7,10,12", "the grammar of the added genres: dembow snare, synthpop off-beat hats, rumba clave");
  return fails;
}
