// Fixed contract of the instrument readers, on small files written here
import { joinPath, parseDecent, parseHydrogen, parseSfz, parseSoundFont, soundInfo } from "./instrumentParse";
import { lighten, noteOf, parseWebSfz, pickAll, regionRate } from "./websfz";

export function instrumentParseTest(): void {
  const is = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`instruments: ${m}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`); };
  is([noteOf("C4"), noteOf("f#3"), noteOf("Bb-1"), noteOf("61"), noteOf("x")], [60, 54, 10, 61, undefined], "note names");
  is(parseWebSfz({ meta: {}, global: {}, groups: [{ regions: [{ sample: "a", lokey: "C1", hikey: "Ab1", pitch_keycenter: "F1" }] }] }).regions.map((r) => [r.lokey, r.hikey, r.center]), [[24, 32, 29]], "a bank that names its notes (Rhodes)");
  is(joinPath("a/b", "..\\..\\..\\etc/x.wav"), "etc/x.wav", "a path never leaves the folder");

  const sfz = parseSfz(`// piano
#define $REL 0.5
<control> default_path=Samples\\ note_offset=0
<global> ampeg_release=$REL sw_default=24
<group> lovel=1 hivel=64 /* soft */
<region> sample=My Piano C4 soft.wav key=c4 loop_mode=loop_continuous loop_start=10 loop_end=99
<group> lovel=65
#include "loud.sfzh"
<region> sample=staccato.wav key=60 sw_last=25
<region> sample=damper.wav key=60 trigger=release
<region> sample=*sine key=60`, "Piano/Grand.sfz", (p) => (p === "Piano/loud.sfzh" ? "<region> sample=loud.flac lokey=58 hikey=62 pitch_keycenter=60 seq_length=2 seq_position=2 pan=-50 tune=20" : null));
  is(sfz.regions.map((r) => [r.sample, r.lokey, r.hikey, r.lovel, r.hivel, r.release]), [["Piano/Samples/My Piano C4 soft.wav", 60, 60, 1, 64, 0.5], ["Piano/Samples/loud.flac", 58, 62, 65, 127, 0.5]], "sfz scopes, spaces, include, key switch, release samples");
  is([sfz.regions[0].loop, sfz.regions[1].pan, sfz.regions[1].seqPosition, sfz.regions[1].tune], [[10, 100], -0.5, 2, 20], "sfz loop, pan, take, tune");

  const ds = parseDecent(`<?xml version="1.0"?><DecentSampler><groups volume="-6dB" release="1.5"><group volume="0.5" seqMode="round_robin" tags="hat" silencedByTags="hat"><!-- <sample path="no.wav"/> -->
    <sample path="S/a &amp; b.wav" rootNote="C3" loNote="40" hiNote="50" seqPosition="1" loopEnabled="true"/><sample path="S/c.wav" rootNote="48" seqPosition="2" tuning="0.5"/></group><group enabled="0"><sample path="off.wav" rootNote="1"/></group></groups></DecentSampler>`, "Kit/x.dspreset");
  is(ds.regions.map((r) => [r.sample, r.center, r.lokey, Math.round(r.volume), r.seqLength, r.seqPosition, r.release, r.tune, r.wrap ?? null, r.group === r.offBy]), [["Kit/S/a & b.wav", 48, 40, -12, 2, 1, 1.5, 0, true, true], ["Kit/S/c.wav", 48, 0, -12, 2, 2, 1.5, 50, null, true]], "decentsampler");

  const h2 = parseHydrogen(`<drumkit_info xmlns="x"><name>Kit</name><instrumentList><instrument><name>Kick</name><volume>0.5</volume><muteGroup>-1</muteGroup><instrumentComponent><gain>1</gain><layer><filename>k1.wav</filename><min>0</min><max>0.5</max></layer><layer><filename>k2.wav</filename><min>0.5</min><max>1</max></layer></instrumentComponent></instrument><instrument><name>Hat</name><muteGroup>2</muteGroup><layer><filename>h.flac</filename><min>0</min><max>1</max></layer></instrument></instrumentList></drumkit_info>`, "K/drumkit.xml");
  is(h2.regions.map((r) => [r.sample, r.lokey, r.lovel, r.hivel, r.offBy ?? null, r.label]), [["K/k1.wav", 36, 0, 64, null, "Kick"], ["K/k2.wav", 36, 64, 127, null, "Kick"], ["K/h.flac", 37, 0, 127, 3, "Hat"]], "hydrogen layers, notes, mute group");

  // a SoundFont of one preset: two halves of a stereo piano, the preset lowers the whole by a semitone
  const name = (s: string) => Buffer.from(s.padEnd(20, "\0"), "latin1"), u16 = (...v: number[]) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x & 0xffff, i * 2)); return b; }, u32 = (...v: number[]) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  const ck = (id: string, ...p: Buffer[]) => { const d = Buffer.concat(p); return Buffer.concat([Buffer.from(id), u32(d.length), d]); }, sh = (n: string, a: number, z: number) => [name(n), u32(a, z, a + 10, Math.max(0, z - 10), 44100), Buffer.from([60, 5]), u16(0, 1)];
  const sf = parseSoundFont(Buffer.concat([
    ck("phdr", name("Piano"), u16(3, 0, 0), u32(0, 0, 0), name("EOP"), u16(0, 0, 1), u32(0, 0, 0)), ck("pbag", u16(0, 0, 2, 0)), ck("pgen", u16(51, -1, 41, 0, 0, 0)),
    ck("inst", name("I"), u16(0), name("EOI"), u16(3)), ck("ibag", u16(0, 0, 2, 0, 5, 0, 7, 0)), ck("igen", u16(38, 0, 54, 1, 43, 0x4830, 17, -500, 53, 0, 17, 500, 53, 1)), ck("shdr", ...sh("L", 0, 1000), ...sh("R", 1046, 2046), ...sh("EOS", 0, 0)),
  ]));
  is(sf.presets, [{ name: "Piano", program: 3, bank: 0 }], "soundfont presets");
  is(sf.preset(0, "p.sf2").regions.map((r) => [r.sample, r.lokey, r.hikey, r.pan, r.tune, r.release, r.loop]), [["p.sf2#0", 48, 72, -1, -95, 1, [10, 990]], ["p.sf2#1", 0, 127, 1, -95, 1, [10, 990]]], "soundfont zones: common values, own values, preset offset");

  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(2, 2); fmt.writeUInt32LE(48000, 4); fmt.writeUInt16LE(6, 12);
  const smpl = Buffer.alloc(60); smpl.writeUInt32LE(1, 28); smpl.writeUInt32LE(5, 44); smpl.writeUInt32LE(500, 48);
  const body = Buffer.concat([Buffer.from("WAVE"), ck("fmt ", fmt), ck("smpl", smpl), ck("data", Buffer.alloc(600))]);
  const wav = Buffer.concat([Buffer.from("RIFF"), u32(body.length), body]);
  is(soundInfo((p, n) => wav.subarray(p, p + n), wav.length), { rate: 48000, bytes: 800, loop: [5, 501] }, "wav: rate, weight in memory, drawn loop");

  // 3 keys, 4 layers, 2 takes, 1 MB each
  const base = sfz.regions[1], big = [48, 60, 72].flatMap((c) => [31, 63, 95, 127].flatMap((h) => [1, 2].map((t) => ({ ...base, sample: `${c}-${h}-${t}`, center: c, lokey: c - 6, hikey: c + 5, lovel: h - 31, hivel: h, seqLength: 2, seqPosition: t }))));
  const l = lighten(big, () => 1, 7);
  is([l.light, l.bytes, new Set(l.regions.map((r) => r.hivel)).has(127), lighten(big, () => 1, 24).light], [true, 6, true, false], "lightened under the budget, the loudest layer kept; untouched when it fits");
  is([pickAll(l.regions, 60, 40, 0, 0, true).length, pickAll(l.regions, 20, 40, 0, 0, true)[0].center, pickAll(big, 20, 40, 0, 0).length, pickAll(big, 60, 40, 1, 0)[0].sample], [1, 48, 0, "60-63-2"], "nearest on a light bank, silence outside a full one, takes in turn");
  const zig = Array.from({ length: 32 }, (_, i) => ({ ...base, sample: `${i}`, center: 30 + i, lokey: 30 + i, hikey: 31 + i, lovel: i % 2 ? 64 : 0, hivel: i % 2 ? 127 : 63, seqLength: 1, seqPosition: 1 })), z = lighten(zig, () => 1, 16).regions;
  is([z.length, z.filter((r) => r.hivel === 63).length], [16, 8], "layers sampled on different keys are thinned one by one, none is lost");
  is([regionRate({ ...base, tune: 0, track: 0 }, 72), regionRate({ ...base, tune: 0 }, 72)], [1, 2], "a drum keeps its pitch");
}
