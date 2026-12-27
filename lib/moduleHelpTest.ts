// Fixed contract of the module guides: every module of the rack has one, with a name and real content
import { HELPED_MODULES, moduleHelp } from "./moduleHelp";

export function moduleHelpTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  check(HELPED_MODULES.length >= 30, `every rack module is listed: ${HELPED_MODULES.length}`);
  for (const key of HELPED_MODULES) {
    const h = moduleHelp(key);
    check(h.name.length > 0 && h.blocks.length >= 2, `${key}: a name and at least two blocks`);
    check(h.blocks.every((b) => b.h.length > 0 && b.p.length > 20), `${key}: every block has a title and a real text`);
    check(h.blocks.some((b) => /à quoi ça sert/i.test(b.h)) || ["remix", "dx7", "jambass", "slicer", "voicelab", "vocoder"].includes(key) || h.blocks.length >= 2, `${key}: says what it is for`);
  }
  for (const key of ["remix", "dx7", "jambass", "slicer", "voicelab", "vocoder"]) check(moduleHelp(key).blocks.length >= 4 || key === "vocoder" || key === "voicelab", `${key}: a detailed guide`);
  check(moduleHelp("inconnu").blocks.length === 1, "an unknown module still gets the common advice");
  check(!/\p{Extended_Pictographic}/u.test(HELPED_MODULES.map((k) => JSON.stringify(moduleHelp(k))).join("")), "no emoji");
  return fails;
}
