// The free sampler formats read into the regions DJSynth already plays (websfz.ts): SFZ, DecentSampler, Hydrogen and SoundFont 2.
// Rules ported from KONTRA (https://github.com/DerpcatMusic/KONTRA, Apache-2.0, Copyright 2026 DerpcatMusic and contributors), rewritten in TypeScript.
// Its Kontakt reader is left out on purpose: the KONTRA authors hold no right to redistribute it.
import { noteOf, type SfzRegion } from "./websfz";

export interface Parsed { name: string; regions: SfzRegion[] }
type Ops = Record<string, string>;
const num = (v: string | undefined): number | undefined => { const n = v === undefined || v.trim() === "" ? NaN : Number(v.trim()); return Number.isFinite(n) ? n : undefined; };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const db = (gain: number) => (gain > 1e-5 ? 20 * Math.log10(gain) : -100);
const region = (o: Partial<SfzRegion> & { sample: string }): SfzRegion => ({ lokey: 0, hikey: 127, lovel: 0, hivel: 127, center: 60, volume: 0, tune: 0, seqLength: 1, seqPosition: 1, release: null, offset: 0, path: "", ...o });
// "/" separators, "." and ".." resolved; never above the folder it starts from
export function joinPath(dir: string, rel: string): string {
  const out: string[] = [];
  for (const p of `${dir}/${rel}`.replace(/\\/g, "/").split("/")) if (p === "..") out.pop(); else if (p && p !== ".") out.push(p);
  return out.join("/");
}

// ---- SFZ: comments out, #define and #include expanded, opcodes inherited global > master > group > region
export function parseSfz(text: string, file: string, include: (path: string) => string | null): Parsed {
  const dir = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "", defines: [string, string][] = [];
  let out = "", files = 0;
  const expand = (t: string, depth: number) => {
    for (const line of t.replace(/\/\*[\s\S]*?(\*\/|$)/g, "").replace(/\/\/.*$/gm, "").split(/\r\n|\r|\n/)) {
      const def = /^\s*#define\s+(\$\S+)\s+(.*)$/.exec(line), inc = /^\s*#include\s+"?([^"]+)"?/.exec(line);
      if (def) { defines.push([def[1], def[2].trim()]); defines.sort((a, b) => b[0].length - a[0].length); }
      else if (inc) { const sub = depth < 8 && files++ < 256 ? include(joinPath(dir, inc[1].trim())) : null; if (sub !== null) expand(sub, depth + 1); }
      else out += defines.reduce((s, [k, v]) => s.split(k).join(v), line) + "\n";
    }
  };
  expand(text, 0);
  const LEVELS = ["global", "master", "group", "region"], scopes: Ops[] = [{}, {}, {}, {}], control: Ops = {}, all: Ops[] = [];
  for (const chunk of out.split("<").slice(1)) {
    const end = chunk.indexOf(">"), name = chunk.slice(0, end).trim(), body = chunk.slice(end + 1), ops: Ops = {};
    // a value runs to the next "name=", so a file name may hold spaces
    for (const m of body.matchAll(/(?:^|\s)([A-Za-z0-9_]+)=([\s\S]*?)(?=\s+[A-Za-z0-9_]+=|\s*$)/g)) ops[m[1]] = m[2].trim();
    if (name === "control") { Object.assign(control, ops); continue; }
    const level = LEVELS.indexOf(name);
    if (level < 0) continue;
    for (let i = level; i < 4; i++) scopes[i] = {};
    scopes[level] = ops;
    if (level === 3) all.push(Object.assign({}, ...scopes));
  }
  const shift = (num(control.note_offset) ?? 0) + 12 * (num(control.octave_offset) ?? 0);
  // key switches: only the articulation the file starts with is played
  const sw = noteOf(all.find((o) => o.sw_default !== undefined)?.sw_default) ?? Math.min(...all.map((o) => noteOf(o.sw_last)).filter((n) => n !== undefined));
  const regions: SfzRegion[] = [];
  for (const o of all) {
    if (!o.sample || o.sample.startsWith("*") || (o.trigger && o.trigger !== "attack" && o.trigger !== "first")) continue;
    if (o.sw_last !== undefined && noteOf(o.sw_last) !== sw) continue;
    if (Object.keys(o).some((k) => /^(on_)?locc\d+$/.test(k) && (num(o[k]) ?? 0) > 0)) continue; // waits for a pedal or a controller
    const key = noteOf(o.key), lokey = noteOf(o.lokey) ?? key ?? 0, hikey = noteOf(o.hikey) ?? key ?? 127;
    if (hikey < 0 || lokey > hikey) continue;
    const track = num(o.pitch_keytrack), n = (k: string, d = 0) => num(o[k]) ?? d, start = num(o.loop_start ?? o.loopstart), stop = num(o.loop_end ?? o.loopend), mode = o.loop_mode ?? o.loopmode;
    regions.push(region({
      sample: joinPath(dir, `${o.default_path ?? control.default_path ?? ""}${o.sample}`), lokey: lokey + shift, hikey: hikey + shift, lovel: n("lovel"), hivel: n("hivel", 127),
      center: (noteOf(o.pitch_keycenter) ?? key ?? 60) + shift, volume: n("volume") + n("group_volume") + n("master_volume") + n("global_volume") + (num(o.amplitude) === undefined ? 0 : db(n("amplitude") / 100)),
      tune: n("tune", n("pitch")) + 100 * n("transpose"), seqLength: n("seq_length", 1), seqPosition: n("seq_position", 1), offset: n("offset"),
      attack: num(o.ampeg_attack), decay: num(o.ampeg_decay), sustain: num(o.ampeg_sustain) === undefined ? undefined : clamp(n("ampeg_sustain") / 100, 0, 1), release: num(o.ampeg_release) ?? null,
      cutoff: num(o.cutoff) !== undefined && /^lpf|^$/.test(o.fil_type ?? "") ? n("cutoff") : undefined, pan: clamp(n("pan") / 100, -1, 1) || undefined, track: track === undefined ? undefined : track / 100,
      rand: num(o.lorand) !== undefined || num(o.hirand) !== undefined ? [n("lorand"), n("hirand", 1)] : undefined, oneShot: mode === "one_shot" || undefined,
      loop: mode === "no_loop" || mode === "one_shot" ? null : start !== undefined && stop !== undefined && stop > start && mode ? [start, stop + 1] : undefined,
      group: num(o.group), offBy: num(o.off_by ?? o.offby),
    }));
  }
  return { name: file.split("/").pop()!.replace(/\.sfz$/i, ""), regions };
}

// ---- a small XML reader: enough for presets and kits, no entity expansion beyond the five of XML
interface Tag { tag: string; attr: Ops; kids: Tag[]; text: string }
const plain = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[e.toLowerCase()] ?? String.fromCodePoint(clamp(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)), 0, 0x10ffff)));
export function parseXml(s: string): Tag {
  const root: Tag = { tag: "", attr: {}, kids: [], text: "" }, stack = [root];
  for (const m of s.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, "").matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { top.text += plain(m[5]); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const t: Tag = { tag: m[2], attr: {}, kids: [], text: "" };
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) t.attr[a[1]] = plain(a[2] ?? a[3]);
    top.kids.push(t);
    if (!m[4]) stack.push(t);
  }
  return root;
}
const all = (t: Tag, tag: string): Tag[] => t.kids.flatMap((k) => (k.tag === tag ? [k] : all(k, tag)));
const child = (t: Tag, tag: string): string | undefined => t.kids.find((k) => k.tag === tag)?.text.trim();

// ---- DecentSampler: <groups> > <group> > <sample>, each level inherits; volumes multiply, tunings add
const gainDb = (v: string | undefined) => { const m = /^\s*(-?[\d.]+)\s*dB\s*$/i.exec(v ?? ""); return m ? Number(m[1]) : num(v) === undefined ? 0 : db(num(v)!); };
export function parseDecent(xml: string, file: string): Parsed {
  const dir = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "", regions: SfzRegion[] = [], tags = new Map<string, number>();
  const tagNo = (v: string | undefined) => { const t = v?.split(",")[0].trim(); if (!t) return undefined; if (!tags.has(t)) tags.set(t, tags.size + 1); return tags.get(t); };
  for (const groups of all(parseXml(xml), "groups")) for (const g of groups.kids) {
    if (g.tag !== "group" || /^(0|false)$/.test(g.attr.enabled ?? "")) continue;
    const samples = g.kids.filter((k) => k.tag === "sample"), longest = Math.max(1, ...samples.map((s) => num(s.attr.seqPosition) ?? 1)), groupsLong = Math.max(1, ...groups.kids.map((k) => num(k.attr.seqPosition) ?? 1));
    for (const s of samples) {
      const o = { ...groups.attr, ...g.attr, ...s.attr }, n = (k: string, d = 0) => num(o[k]) ?? d;
      if (!s.attr.path || (o.trigger && o.trigger !== "attack" && o.trigger !== "first")) continue;
      const root = noteOf(o.rootNote) ?? 60, start = num(o.loopStart), stop = num(o.loopEnd), looped = /^(1|true)$/.test(o.loopEnabled ?? "");
      const seq = o.seqMode && o.seqMode !== "always", length = seq ? num(o.seqLength) ?? (s.attr.seqPosition ? longest : groupsLong) : 1;
      regions.push(region({
        sample: joinPath(dir, s.attr.path), lokey: noteOf(o.loNote) ?? 0, hikey: noteOf(o.hiNote) ?? 127, lovel: n("loVel"), hivel: n("hiVel", 127), center: root,
        volume: gainDb(groups.attr.volume) + gainDb(g.attr.volume) + gainDb(s.attr.volume), tune: 100 * ((num(groups.attr.globalTuning) ?? num(groups.attr.tuning) ?? 0) + (num(g.attr.groupTuning) ?? num(g.attr.tuning) ?? 0) + (num(s.attr.tuning) ?? 0)),
        seqLength: length, seqPosition: seq ? n("seqPosition", 1) : 1, offset: n("start"), attack: num(o.attack), decay: num(o.decay), sustain: num(o.sustain), release: num(o.release) ?? null,
        pan: clamp(n("pan") / 100, -1, 1) || undefined, track: num(o.pitchKeyTrack), loop: !looped ? null : start !== undefined && stop !== undefined && stop > start ? [start, stop] : undefined, wrap: looped || undefined,
        group: tagNo(o.tags), offBy: tagNo(o.silencedByTags),
      }));
    }
  }
  return { name: file.split("/").pop()!.replace(/\.dspreset$/i, ""), regions };
}

// ---- Hydrogen: one note per instrument (36 and up), velocity layers, mute groups; a hit always rings to its end
export function parseHydrogen(xml: string, file: string): Parsed {
  const dir = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "", kit = parseXml(xml).kids.find((k) => k.tag === "drumkit_info"), regions: SfzRegion[] = [];
  if (!kit) return { name: "", regions };
  const list = kit.kids.find((k) => k.tag === "instrumentList")?.kids.filter((k) => k.tag === "instrument") ?? [];
  const outs = list.map((i) => num(child(i, "midiOutNote"))), same = new Set(outs).size < list.length; // every pad on the same output note: the order of the kit is the only map
  list.forEach((inst, pos) => {
    const n = (t: Tag, k: string, d: number) => num(child(t, k)) ?? d, note = clamp(same ? 36 + pos : outs[pos] ?? 36 + pos, 0, 127), mute = n(inst, "muteGroup", -1);
    if (child(inst, "isMuted") === "true") return;
    const level = db(Math.max(0, n(inst, "volume", 1)) * Math.max(0, n(inst, "gain", 1))), l = num(child(inst, "pan_L")), r = num(child(inst, "pan_R")), pan = num(child(inst, "pan")) ?? (l !== undefined && r !== undefined ? clamp(r - l, -1, 1) : 0);
    const parts = inst.kids.filter((k) => k.tag === "instrumentComponent"), old = child(inst, "filename");
    for (const part of parts.length ? parts : [inst]) {
      const layers = part.kids.filter((k) => k.tag === "layer" && child(k, "filename"));
      const put = (name: string, lo: number, hi: number, gain: number, pitch: number) => regions.push(region({
        sample: joinPath(dir, name), lokey: note, hikey: note, center: note, lovel: Math.round(clamp(lo, 0, 1) * 127), hivel: Math.round(clamp(hi, 0, 1) * 127), tune: 100 * pitch, pan: clamp(pan, -1, 1) || undefined, oneShot: true, loop: null, label: child(inst, "name"),
        volume: level + db(gain) + (part === inst ? 0 : db(n(part, "gain", 1))), group: mute >= 0 ? mute + 1 : undefined, offBy: mute >= 0 ? mute + 1 : undefined,
      }));
      for (const y of layers) put(child(y, "filename")!, n(y, "min", 0), n(y, "max", 1), n(y, "gain", 1), n(y, "pitch", 0));
      if (!layers.length && old) put(old, 0, 1, 1, 0);
    }
  });
  return { name: child(kit, "name") || dir.split("/").pop() || "Batterie", regions };
}

// ---- SoundFont 2: `pdta` holds the presets; the sound itself stays on disk
export interface SfSample { name: string; start: number; end: number; loop: [number, number]; rate: number; root: number; fine: number; kind: number }
export interface SoundFont { presets: { name: string; program: number; bank: number }[]; samples: SfSample[]; preset(i: number, file: string): Parsed }
const GEN = { start: 0, end: 1, loopStart: 2, loopEnd: 3, startCoarse: 4, cutoff: 8, endCoarse: 12, pan: 17, attack: 34, hold: 35, decay: 36, sustain: 37, release: 38, instrument: 41, keys: 43, vels: 44, loopStartCoarse: 45, attenuation: 48, loopEndCoarse: 50, coarse: 51, fine: 52, sample: 53, modes: 54, scale: 56, choke: 57, root: 58 };
const SF_DEFAULT: Record<number, number> = { [GEN.cutoff]: 13500, [GEN.attack]: -12000, [GEN.hold]: -12000, [GEN.decay]: -12000, [GEN.release]: -12000, [GEN.scale]: 100, [GEN.root]: -1 };
const FILE_ONLY = new Set([0, 1, 2, 3, 4, 12, 45, 50, 54, 57, 58]); // a preset may not move these
export function parseSoundFont(pdta: Buffer): SoundFont {
  const chunk: Record<string, Buffer> = {};
  for (let p = 0; p + 8 <= pdta.length; ) { const size = pdta.readUInt32LE(p + 4); chunk[pdta.toString("latin1", p, p + 4)] = pdta.subarray(p + 8, p + 8 + size); p += 8 + size + (size & 1); }
  const rows = <T>(id: string, size: number, read: (b: Buffer) => T): T[] => Array.from({ length: Math.floor((chunk[id]?.length ?? 0) / size) }, (_, i) => read(chunk[id].subarray(i * size, (i + 1) * size)));
  const label = (b: Buffer) => b.toString("latin1", 0, 20).split("\0")[0].trim(), bag = (b: Buffer) => b.readUInt16LE(0);
  const heads = rows("phdr", 38, (b) => ({ name: label(b), program: b.readUInt16LE(20), bank: b.readUInt16LE(22), bag: b.readUInt16LE(24) }));
  const insts = rows("inst", 22, (b) => ({ name: label(b), bag: b.readUInt16LE(20) })), gen = (b: Buffer): [number, number] => [b.readUInt16LE(0), b.readUInt16LE(2)];
  const pbag = rows("pbag", 4, bag), ibag = rows("ibag", 4, bag), pgen = rows("pgen", 4, gen), igen = rows("igen", 4, gen);
  const samples = rows("shdr", 46, (b) => { const start = b.readUInt32LE(20); return { name: label(b), start, end: b.readUInt32LE(24), loop: [b.readUInt32LE(28) - start, b.readUInt32LE(32) - start] as [number, number], rate: b.readUInt32LE(36), root: b.readUInt8(40), fine: b.readInt8(41), kind: b.readUInt16LE(44) }; }).slice(0, -1);
  type Gens = Map<number, number>;
  // the zones of a preset or an instrument; the first one, when it names nothing, gives its values to the others
  const zones = (from: number, to: number, bags: number[], gens: [number, number][], last: number): Gens[] => {
    let common: Gens = new Map();
    const out: Gens[] = [];
    for (let z = from; z < to && z + 1 < bags.length; z++) {
      const g: Gens = new Map(gens.slice(bags[z], bags[z + 1]));
      if (g.has(last)) out.push(new Map([...common, ...g])); else if (z === from) common = g;
    }
    return out;
  };
  const signed = (v: number) => (v << 16) >> 16, secs = (tc: number) => (tc <= -12000 ? 0 : 2 ** (clamp(tc, -12000, 8000) / 1200));
  return {
    presets: heads.slice(0, -1).map(({ name, program, bank }) => ({ name, program, bank })), samples,
    preset(i, file) {
      const regions: SfzRegion[] = [], h = heads[i];
      if (!h || !heads[i + 1]) return { name: "", regions };
      for (const p of zones(h.bag, heads[i + 1].bag, pbag, pgen, GEN.instrument)) {
        const inst = p.get(GEN.instrument)!;
        if (!insts[inst + 1]) continue;
        for (const z of zones(insts[inst].bag, insts[inst + 1].bag, ibag, igen, GEN.sample)) {
          if (regions.length > 20000) break;
          const id = z.get(GEN.sample)!, s = samples[id];
          if (!s || s.end <= s.start || s.rate < 400 || s.kind & 0x8000) continue; // a ROM sample is not in the file
          const v = (g: number) => (z.has(g) ? signed(z.get(g)!) : SF_DEFAULT[g] ?? 0) + (p.has(g) && !FILE_ONLY.has(g) ? signed(p.get(g)!) : 0);
          const range = (g: number) => { const a = z.get(g) ?? 0x7f00, b = p.get(g) ?? 0x7f00; return [Math.max(a & 255, b & 255), Math.min(a >> 8, b >> 8)]; };
          const [lokey, hikey] = range(GEN.keys), [lovel, hivel] = range(GEN.vels);
          if (lokey > hikey || lovel > hivel) continue;
          const loop: [number, number] = [s.loop[0] + v(GEN.loopStart) + 32768 * v(GEN.loopStartCoarse), Math.min(s.end - s.start, s.loop[1] + v(GEN.loopEnd) + 32768 * v(GEN.loopEndCoarse))], root = v(GEN.root), pitched = v(GEN.scale), cb = v(GEN.sustain);
          regions.push(region({
            sample: `${file}#${id}`, lokey, hikey, lovel, hivel, center: root >= 0 && root <= 127 ? root : s.root <= 127 ? s.root : 60, tune: 100 * v(GEN.coarse) + v(GEN.fine) + s.fine, track: pitched === 100 ? undefined : pitched / 100,
            volume: -clamp(v(GEN.attenuation), 0, 1440) * 0.04, // the players banks are voiced on apply 0.4 of the written value
            offset: Math.max(0, v(GEN.start) + 32768 * v(GEN.startCoarse)), rate: s.rate, attack: secs(v(GEN.attack)), decay: secs(v(GEN.decay)) || undefined, sustain: cb >= 1000 ? 0 : 10 ** (-Math.max(0, cb) / 200), release: Math.max(0.02, secs(v(GEN.release))),
            cutoff: v(GEN.cutoff) >= 13500 ? undefined : 8.1758 * 2 ** (clamp(v(GEN.cutoff), 1500, 13500) / 1200), pan: clamp(v(GEN.pan) / 500, -1, 1) || undefined,
            loop: v(GEN.modes) & 1 && loop[0] >= 0 && loop[1] > loop[0] + 1 ? loop : null, group: v(GEN.choke) || undefined, offBy: v(GEN.choke) || undefined,
          }));
        }
      }
      return { name: h.name, regions };
    },
  };
}

// ---- what a sound file says of itself without being decoded: its rate, its weight once in memory, and the loop its author drew
export interface SoundInfo { rate?: number; bytes: number; loop?: [number, number] }
export function soundInfo(read: (at: number, n: number) => Buffer, size: number): SoundInfo {
  const head = read(0, 48), magic = head.toString("latin1", 0, 4);
  if (magic === "fLaC" && head.length >= 26) { const v = head.readUIntBE(18, 3); return { rate: v >> 4, bytes: (((head[20] >> 1) & 7) + 1) * 4 * ((head[21] & 15) * 2 ** 32 + head.readUInt32BE(22)) }; }
  if (magic === "OggS") return { rate: head.toString("latin1", 29, 35) === "vorbis" ? head.readUInt32LE(40) : undefined, bytes: size * 20 };
  if (magic !== "RIFF") return { bytes: size * (magic === "FORM" ? 2 : 20) }; // ponytail: AIFF gives no rate, its loops are read at the rate of the sound card; read COMM if one is heard out of place
  let rate = 0, frame = 0, channels = 0, bytes = 0, loop: [number, number] | undefined;
  for (let p = 12, n = 0; p + 8 <= size && n < 64; n++) {
    const h = read(p, 8 + 60), id = h.toString("latin1", 0, 4), len = h.readUInt32LE(4);
    if (id === "fmt " && h.length >= 24) { channels = h.readUInt16LE(10); rate = h.readUInt32LE(12); frame = h.readUInt16LE(20); }
    if (id === "data" && frame) bytes = (Math.min(len, size - p - 8) / frame) * channels * 4;
    if (id === "smpl" && h.length >= 60 && h.readUInt32LE(36) > 0) loop = [h.readUInt32LE(52), h.readUInt32LE(56) + 1];
    p += 8 + len + (len & 1);
  }
  return { rate: rate || undefined, bytes, loop: loop && loop[1] > loop[0] + 1 ? loop : undefined };
}
