export type Part = "bd" | "sd" | "cp" | "rim" | "hh" | "oh" | "lt" | "mt" | "ht" | "cr" | "rd" | "cb" | "sh" | "tb" | "perc" | "misc";
export const PART_NAME: Record<Part, string> = { bd: "Grosse caisse", sd: "Caisse claire", cp: "Clap", rim: "Rimshot", hh: "Charleston fermé", oh: "Charleston ouvert", lt: "Tom grave", mt: "Tom médium", ht: "Tom aigu", cr: "Cymbale crash", rd: "Cymbale ride", cb: "Cloche", sh: "Shaker", tb: "Tambourin", perc: "Percussion", misc: "Divers" };
export interface DrumBank { name: string; label: string; files: Partial<Record<Part, string[]>>; count: number }
type Files = Partial<Record<Part, string[]>>;
const PARTS: readonly Part[] = ["bd", "sd", "cp", "rim", "hh", "oh", "lt", "mt", "ht", "cr", "rd", "cb", "sh", "tb", "perc", "misc"];
const SUFFIX: readonly [string, Part][] = [["-sd2", "sd"], ["-bd", "bd"], ["-sd", "sd"], ["-cp", "cp"], ["-rim", "rim"], ["-hh", "hh"], ["-oh", "oh"], ["-lt", "lt"], ["-mt", "mt"], ["-ht", "ht"], ["-cr", "cr"], ["-rd", "rd"], ["-cb", "cb"], ["-sh", "sh"], ["-tb", "tb"], ["-perc", "perc"], ["-misc", "misc"], ["-fx", "misc"], ["-rev", "misc"]];
const P_KICK: (string | string[])[] = ["kick", "bassdrum", ["bass", "drum"], "bd", "kik"];
const P_RIM: (string | string[])[] = ["rim", "rimshot", "rs", "stick", "sidestick", "clave"];
const P_SNARE: (string | string[])[] = ["snare", "sd", "sn"];
const P_CLAP: (string | string[])[] = ["clap", "cp", "handclap"];
const P_OPEN: (string | string[])[] = [["open", "hat"], "openhat", "ohh", "oh", "hhopen", "hho"];
const P_CLOSED: (string | string[])[] = [["closed", "hat"], "closedhat", "hihat", ["hi", "hat"], "hat", "hh", "ch", "chh"];
const P_LT: (string | string[])[] = [["low", "tom"], "lowtom", "lt", ["tom", "lo"]];
const P_MT: (string | string[])[] = [["mid", "tom"], "midtom", "mt"];
const P_HT: (string | string[])[] = [["high", "tom"], ["hi", "tom"], "hightom", "hitom", "ht"];
const P_TOM: (string | string[])[] = ["tom"];
const P_CR: (string | string[])[] = ["crash", "cr", "cymbal", "cym", "cy"];
const P_RD: (string | string[])[] = ["ride", "rd"];
const P_CB: (string | string[])[] = ["cowbell", "cb", "agogo"];
const P_SH: (string | string[])[] = ["shaker", "maracas", "cabasa", "sh"];
const P_TB: (string | string[])[] = ["tambourine", "tamb", "tb"];
const P_PERC: (string | string[])[] = ["conga", "bongo", "timbale", "perc", "block", "triangle", "guiro", "whistle"];

function splitPath(p: string): string[] { return p.replace(/\\/g, "/").split("/").filter(s => s.length > 0 && s !== "."); }
function words(s: string): string[] { return s.toLowerCase().split(/[^a-z]+/).filter(Boolean); }
function containsSeq(ws: string[], seq: string[]): boolean { if (seq.length === 0) return false; for (let i = 0; i + seq.length <= ws.length; i++) { let ok = true; for (let j = 0; j < seq.length; j++) if (ws[i + j] !== seq[j]) { ok = false; break; } if (ok) return true; } return false; }
function hasAny(ws: string[], pats: (string | string[])[]): boolean { for (const p of pats) { if (typeof p === "string") { if (ws.includes(p)) return true; } else if (containsSeq(ws, p)) return true; } return false; }
function classifyWords(ws: string[]): Part | null { if (hasAny(ws, P_KICK)) return "bd"; if (hasAny(ws, P_RIM)) return "rim"; if (hasAny(ws, P_SNARE)) return "sd"; if (hasAny(ws, P_CLAP)) return "cp"; if (hasAny(ws, P_OPEN)) return "oh"; if (hasAny(ws, P_CLOSED)) return "hh"; if (hasAny(ws, P_LT)) return "lt"; if (hasAny(ws, P_MT)) return "mt"; if (hasAny(ws, P_HT)) return "ht"; if (hasAny(ws, P_TOM)) return "mt"; if (hasAny(ws, P_CR)) return "cr"; if (hasAny(ws, P_RD)) return "rd"; if (hasAny(ws, P_CB)) return "cb"; if (hasAny(ws, P_SH)) return "sh"; if (hasAny(ws, P_TB)) return "tb"; if (hasAny(ws, P_PERC)) return "perc"; return null; }

export function partOf(path: string): Part {
  const segs = splitPath(path);
  const file = segs.length ? segs[segs.length - 1] ?? path : path;
  const folder = segs.length > 1 ? segs[segs.length - 2] ?? "" : "";
  const fl = folder.toLowerCase();
  for (const [suf, part] of SUFFIX) if (fl.endsWith(suf)) return part;
  const cf = classifyWords(words(file));
  if (cf) return cf;
  if (folder) { const cg = classifyWords(words(folder)); if (cg) return cg; }
  return "misc";
}

function isAudio(p: string): boolean { return /\.(wav|aif|aiff|flac|ogg|mp3)$/i.test(p); }
function readableLabel(folder: string): string {
  if (folder === "LinnDrum") return folder;
  let s = folder.replace(/([a-z])([A-Z])/g, "$1 $2");
  s = s.replace(/([A-Za-z]{3,})(\d)/g, (m: string, w: string) => w === w.toUpperCase() ? m : w + " " + m.slice(w.length));
  return s;
}
const cmp = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

export function banksOf(paths: readonly string[]): DrumBank[] {
  const groups = new Map<string, { files: Files; label: string }>();
  for (const raw of paths) {
    if (!isAudio(raw)) continue;
    const segs = splitPath(raw.replace(/^Boites a rythmes\//, "")); // the folder of the machines itself is not a machine
    if (segs.length < 2) continue;
    const bank = segs[0] ?? "";
    const part = partOf(raw);
    let g = groups.get(bank);
    if (!g) { g = { files: {}, label: readableLabel(bank) }; groups.set(bank, g); }
    const arr = g.files[part] ?? (g.files[part] = []);
    arr.push(raw);
  }
  const out: DrumBank[] = [];
  for (const [name, g] of groups) {
    let count = 0, partCount = 0;
    for (const p of PARTS) { const arr = g.files[p]; if (arr && arr.length) { arr.sort(cmp); count += arr.length; partCount++; } }
    if (partCount < 2) continue;
    const files: Files = {};
    for (const p of PARTS) { const arr = g.files[p]; if (arr && arr.length) files[p] = arr; }
    out.push({ name, label: g.label, files, count });
  }
  out.sort((a, b) => a.label.localeCompare(b.label) || a.name.localeCompare(b.name));
  return out;
}

export const VOICE_PARTS: readonly (readonly Part[])[] = [
  ["bd"],
  ["sd", "rim", "cp"],
  ["cp", "sh", "tb", "sd"],
  ["rim", "cb", "perc", "sd"],
  ["hh", "sh", "rd"],
  ["oh", "rd", "cr", "hh"],
  ["mt", "lt", "ht", "perc", "cb", "bd"],
  ["cr", "rd", "oh", "cb", "misc"],
];

export function voicesOf(b: DrumBank): (string | null)[] {
  const used = new Set<string>();
  const out: (string | null)[] = [];
  for (let v = 0; v < VOICE_PARTS.length; v++) {
    let chosen: string | null = null;
    for (const p of VOICE_PARTS[v] ?? []) {
      const arr = b.files[p];
      if (arr && arr.length) {
        const free = arr.find(f => !used.has(f));
        chosen = free !== undefined ? free : arr[0] ?? null;
        break;
      }
    }
    if (chosen !== null) used.add(chosen);
    out.push(chosen);
  }
  return out;
}

export function after(b: DrumBank, voice: number, now: string | null, dir: 1 | -1): string | null {
  const parts = VOICE_PARTS[voice];
  if (!parts) return null;
  const list: string[] = [];
  for (const p of parts) { const arr = b.files[p]; if (arr) for (const f of arr) list.push(f); }
  if (list.length === 0) return null;
  if (now === null) return list[0] ?? null;
  const idx = list.indexOf(now);
  if (idx < 0) return list[0] ?? null;
  const n = list.length;
  return list[(idx + dir + n) % n] ?? null;
}

export const ACW: Set<string> = new Set(["EmuDrumulator", "KorgKR55", "BossDR55", "LinnDrum", "EmuSP12", "RolandTR808"]);

export function selfTest(): void {
  const fail = (m: string): never => { throw new Error("drumBanks: " + m); };
  const eq = (a: unknown, b: unknown, m: string): void => { if (a !== b) fail(`${m} (got ${String(a)}, want ${String(b)})`); };
  const deep = (a: unknown, b: unknown, m: string): void => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${m} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); };
  eq(PART_NAME.bd, "Grosse caisse", "PART_NAME");
  eq(partOf("KorgKR55/korgkr55-bd/Bassdrum.wav"), "bd", "suffix bd");
  eq(partOf("X/foo-sd2/a.wav"), "sd", "suffix sd2");
  eq(partOf("X/foo-fx/snare.wav"), "misc", "suffix fx");
  eq(partOf("My kit/Kick 01.wav"), "bd", "kick file");
  eq(partOf("Set/Closed Hat.wav"), "hh", "closed hat");
  eq(partOf("Set/Open Hat.wav"), "oh", "open hat");
  eq(partOf("Set/Rim Snare.wav"), "rim", "rim before snare");
  eq(partOf("Set/bdx.wav"), "misc", "short code not substring");
  eq(partOf("Set/tom lo.wav"), "lt", "tom lo");
  eq(partOf("Set/Cowbell.wav"), "cb", "cowbell");
  const paths = ["KorgKR55/korgkr55-bd/Bassdrum 10.wav", "KorgKR55/korgkr55-bd/Bassdrum 2.wav", "KorgKR55/korgkr55-sd/Snare.wav", "KorgKR55/notes.txt", "BossDR110/BossDR110-bd/Kick.wav", "BossDR110/BossDR110-sd/Snare.wav", "LinnDrum/LinnDrum-hh/Hat.wav", "LinnDrum/LinnDrum-bd/Kick.wav", "My kit/Kick 01.wav", "My kit/Closed Hat.wav", "Single/Kick.wav", "NoFolder.wav"];
  const bs = banksOf(paths);
  deep(bs.map(b => b.label), ["Boss DR110", "Korg KR55", "LinnDrum", "My kit"], "labels");
  eq(bs.length, 4, "bank count");
  const korg = bs.find(b => b.name === "KorgKR55");
  if (!korg) return fail("missing KorgKR55");
  eq(korg.label, "Korg KR55", "Korg label");
  eq(korg.count, 3, "Korg count");
  deep(korg.files.bd, ["KorgKR55/korgkr55-bd/Bassdrum 2.wav", "KorgKR55/korgkr55-bd/Bassdrum 10.wav"], "natural order");
  const lab = banksOf(["RolandCompurhythm78/a/Kick.wav", "RolandCompurhythm78/a/Snare.wav"]);
  eq(lab[0]?.label ?? "", "Roland Compurhythm 78", "label compurhythm");
  const vb: DrumBank = { name: "V", label: "V", files: { bd: ["k"], sd: ["s1"], hh: ["h1", "h2"], rd: ["r"] }, count: 4 };
  const vv = voicesOf(vb);
  eq(vv[0], "k", "voice0");
  eq(vv[1], "s1", "voice1");
  eq(vv[2], "s1", "voice2 fallback");
  eq(vv[4], "h1", "voice4");
  eq(vv[5], "r", "voice5");
  eq(vv[6], "k", "voice6 fallback");
  eq(after(vb, 4, "h1", 1), "h2", "after next same part");
  eq(after(vb, 4, "h2", 1), "r", "after next part");
  eq(after(vb, 4, "r", 1), "h1", "after wrap");
  eq(after(vb, 4, "h1", -1), "r", "after prev wrap");
  eq(after(vb, 4, null, 1), "h1", "after unknown");
  eq(after(vb, 4, "zzz", -1), "h1", "after unknown prev first");
  if (!ACW.has("LinnDrum") || ACW.size !== 6) fail("ACW");
}
