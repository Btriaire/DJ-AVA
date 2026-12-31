export interface MidiPart { name: string; channel: number; program: number; drums: boolean; notes: { t: number; d: number; m: number; v: number; c?: number }[] } // c: how sure the reading was, kept in the release velocity
export interface MidiSong { bpm: number; beats: number; key: string | null; meter: number; tempos: { t: number; bpm: number }[]; parts: MidiPart[] }
export type PartRole = "drums"|"bass"|"chords"|"melody"|"pad"|"voice"|"arp"
const PPQ = 480, MAX_NOTES = 200000; // ticks per quarter, note cap
const BAD = "Ce fichier n'est pas un fichier MIDI lisible.";
const SMPTE = "Ce fichier MIDI compte en images par seconde : il ne peut pas être lu.";
const bad = (): never => { throw new Error(BAD); };
const txt = (b: Uint8Array, s: number, n: number): string => { const x = b.slice(s, s + n); let r: string; try { r = new TextDecoder("utf-8", { fatal: true }).decode(x); } catch { r = new TextDecoder("latin1").decode(x); } return r.replace(/[\x00-\x1f\x7f]/g, ""); }; // older software writes names in latin1
const bytesOf = (x: string): number[] => [...new TextEncoder().encode([...x].slice(0, 40).join(""))];
type Raw = MidiPart["notes"][number];
type Open = { m: number; st: number; v: number; pe: number | null; c?: number };
const done = (o: Open, at: number): Raw => ({ t: o.st, d: Math.max(0, at - o.st), m: o.m, v: o.v, ...(o.c && { c: o.c }) });
type Chan = { prog: number; notes: Raw[] };
type Trk = { name: string; chans: Map<number, Chan> };
export function readMidi(data: ArrayBuffer): MidiSong {
  const b = new Uint8Array(data), dv = new DataView(data);
  if (b.length < 14 || txt(b, 0, 4) !== "MThd") bad();
  const hl = dv.getUint32(4); if (hl < 6 || 8 + hl > b.length) bad();
  const fmt = dv.getUint16(8), nt = dv.getUint16(10), div = dv.getUint16(12);
  if (div & 0x8000) throw new Error(SMPTE); if (!div || fmt > 1 || nt === 0) bad();
  let pos = 8 + hl, maxTick = 0, total = 0, meter = 4, key: string | null = null;
  const tempos: { tick: number; bpm: number }[] = [], tracks: Trk[] = [];
  for (let ti = 0; ti < nt; ti++) {
    if (pos + 8 > b.length || txt(b, pos, 4) !== "MTrk") bad();
    const len = dv.getUint32(pos + 4), ts = pos + 8, te = ts + len; if (te > b.length) bad(); pos = te;
    let p = ts, tick = 0, run = 0, name = "";
    const chans = new Map<number, Chan>(), progs = new Set<number>(), opens = new Map<number, Open[]>(), ped = new Map<number, boolean>();
    const vlen = (): number => { let x = 0; for (let i = 0; i < 4; i++) { if (p >= te) bad(); const c = b[p++]; x = (x << 7) | (c & 127); if (!(c & 128)) return x; } return bad(); };
    const cc = (ch: number): Chan => { let c = chans.get(ch); if (!c) { c = { prog: -1, notes: [] }; chans.set(ch, c); } return c; };
    const off = (ch: number, m: number, at: number, c?: number): void => { const a = opens.get(ch); if (!a) return; for (let i = a.length - 1; i >= 0; i--) { const o = a[i]; if (o.m === m && o.pe === null) { if (c) o.c = c; if (ped.get(ch)) o.pe = at; else { a.splice(i, 1); cc(ch).notes.push(done(o, at)); } return; } } };
    const rel = (ch: number, at: number): void => { const a = opens.get(ch); if (!a) return; const c = cc(ch); for (let i = a.length - 1; i >= 0; i--) { const o = a[i]; if (o.pe !== null) { a.splice(i, 1); c.notes.push(done(o, at)); } } };
    while (p < te) {
      let dlt = 0; for (let i = 0; i < 4; i++) { if (p >= te) bad(); const c = b[p++]; dlt = (dlt << 7) | (c & 127); if (!(c & 128)) break; if (i === 3) bad(); }
      tick += dlt; if (!Number.isSafeInteger(tick) || p >= te) bad();
      let st = b[p]; if (st & 128) { p++; run = st < 0xF0 ? st : 0; } else { if (!run) bad(); st = run; }
      if (st === 0xFF) {
        if (p >= te) bad(); const ty = b[p++], ln = vlen(), q = p; if (q + ln > te) bad(); p = q + ln;
        if (ty === 0x51) { if (ln !== 3) bad(); const us = (b[q] << 16) | (b[q + 1] << 8) | b[q + 2]; if (us > 0) tempos.push({ tick, bpm: 60000000 / us }); }
        else if (ty === 0x58) { if (ln < 1 || b[q] === 0) bad(); meter = b[q]; }
        else if (ty === 0x59) { if (ln < 2) bad(); if (key === null) { const sf = b[q] > 127 ? b[q] - 256 : b[q], idx = Math.max(0, Math.min(14, sf + 7)); key = ((idx % 12) + 1) + (b[q + 1] === 1 ? "A" : "B"); } }
        else if (ty === 0x03) name = txt(b, q, ln); else if (ty === 0x2F) p = te;
      } else if (st === 0xF0 || st === 0xF7) { const ln = vlen(); if (p + ln > te) bad(); p += ln; }
      else if (st >= 0xF0) bad();
      else {
        const hi = st & 0xF0, ch = st & 15, nd = (hi === 0xC0 || hi === 0xD0) ? 1 : 2; if (p + nd > te) bad();
        const d1 = b[p], d2 = nd === 2 ? b[p + 1] : 0; if ((d1 & 128) || (nd === 2 && (d2 & 128))) bad(); p += nd;
        if (hi === 0x80 || hi === 0x90) { if (hi === 0x90 && d2 > 0) { if (++total > MAX_NOTES) bad(); let a = opens.get(ch); if (!a) { a = []; opens.set(ch, a); } a.push({ m: d1 & 127, st: tick, v: d2 / 127, pe: null }); } else off(ch, d1 & 127, tick, hi === 0x80 ? d2 / 127 : 0); }
        else if (hi === 0xB0 && d1 === 64) { const down = d2 >= 64; ped.set(ch, down); if (!down) rel(ch, tick); }
        else if (hi === 0xC0 && !progs.has(ch)) { progs.add(ch); cc(ch).prog = d1; }
      }
    }
    for (const [ch, a] of opens) { const c = cc(ch); for (const o of a) c.notes.push({ t: o.st, d: Math.max(0, tick - o.st), m: o.m, v: o.v }); }
    maxTick = Math.max(maxTick, tick); tracks.push({ name, chans });
  }
  const mk = (name: string, ch: number, prog: number, ns: Raw[]): MidiPart => ({ name, channel: ch, program: prog >= 0 ? prog : 0, drums: ch === 9, notes: ns.map(n => ({ t: n.t / div, d: n.d / div, m: n.m, v: n.v, ...(n.c && { c: n.c }) })).sort((a, b) => a.t - b.t) }); const parts: MidiPart[] = [];
  if (fmt === 0) {
    const mm = new Map<number, { name: string; prog: number; notes: Raw[] }>();
    for (const tr of tracks) for (const [ch, c] of tr.chans) { if (!c.notes.length) continue; let e = mm.get(ch); if (!e) { e = { name: tr.name, prog: c.prog, notes: [] }; mm.set(ch, e); } else { if (e.prog < 0) e.prog = c.prog; if (!e.name) e.name = tr.name; } for (const n of c.notes) e.notes.push(n); }
    for (const [ch, e] of mm) parts.push(mk(e.name || ("Channel " + (ch + 1)), ch, e.prog, e.notes));
  } else tracks.forEach((tr, i) => { for (const [ch, c] of tr.chans) if (c.notes.length) parts.push(mk(tr.name || ("Track " + (i + 1)), ch, c.prog, c.notes)); });
  tempos.sort((a, b) => a.tick - b.tick); if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, bpm: 120 });
  const tm: { tick: number; bpm: number }[] = [];
  for (const x of tempos) { if (tm.length && tm[tm.length - 1].tick === x.tick) tm[tm.length - 1].bpm = x.bpm; else tm.push(x); }
  // the tempo of most of the song: half of its length is slower, half is faster
  const long = tm.map((x, i) => ({ bpm: x.bpm, dur: Math.max(0, (tm[i + 1]?.tick ?? maxTick) - x.tick) })).sort((a, b) => a.bpm - b.bpm), half = long.reduce((a, x) => a + x.dur, 0) / 2;
  let run = 0; const bpm = (long.find((x) => (run += x.dur) >= half) ?? long[0]).bpm;
  return { bpm, beats: maxTick / div, key, meter, tempos: tm.map(x => ({ t: x.tick / div, bpm: x.bpm })), parts };
}
export function writeMidi(s: Pick<MidiSong, "bpm" | "parts"> & { marks?: readonly { t: number; text: string }[]; tempos?: MidiSong["tempos"] }): Uint8Array {
  const vl = (n: number): number[] => { n = Math.max(0, Math.min(0x0FFFFFFF, Math.floor(n) || 0)); const r = [n & 127]; while ((n >>= 7) > 0) r.unshift((n & 127) | 128); return r; };
  const trk = (name: string | null, ch: number, prog: number, notes: MidiPart["notes"] | null): number[] => {
    const ev: { t: number; k: number; m: number; v: number }[] = [];
    if (notes) for (const n of notes) { if (n.d <= 0) continue; const a = Math.max(0, Math.round(n.t * PPQ)), b = a + Math.max(1, Math.round(n.d * PPQ)); ev.push({ t: a, k: 1, m: n.m & 127, v: Math.max(1, Math.min(127, Math.round(n.v * 127) || 1)) }, { t: b, k: 0, m: n.m & 127, v: Math.max(0, Math.min(127, Math.round((n.c ?? 0) * 127))) }); }
    ev.sort((x, y) => x.t - y.t || x.k - y.k);
    let last = 0; const d: number[] = [], put = (x: number): void => { d.push(...vl(x - last)); last = x; };
    if (name !== null) { const nb = bytesOf(name); put(0); d.push(0xFF, 0x03, nb.length, ...nb); }
    if (notes) { put(0); d.push(0xC0 | (ch & 15), prog & 127); }
    for (const e of ev) { put(e.t); d.push((e.k ? 0x90 : 0x80) | (ch & 15), e.m, e.v); }
    put(ev.length ? ev[ev.length - 1].t : 0); d.push(0xFF, 0x2F, 0x00); return d;
  };
  // the ruler: every tempo, and the names of the chords as markers
  const tempoTrack = (): number[] => {
    const speed = (bpm: number): number[] => { const us = Math.max(1, Math.round(60000000 / (bpm > 0 && Number.isFinite(bpm) ? bpm : 120))); return [0xFF, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255]; };
    const text = (x: string): number[] => { const b = bytesOf(x); return [0xFF, 0x06, b.length, ...b]; };
    const ev = [...(s.tempos?.length ? s.tempos : [{ t: 0, bpm: s.bpm }]).map((x) => ({ t: x.t, b: speed(x.bpm) })), ...(s.marks ?? []).map((m) => ({ t: m.t, b: text(m.text) }))].sort((x, y) => x.t - y.t);
    let last = 0; return [...ev.flatMap((e) => { const at = Math.max(last, Math.round(e.t * PPQ)), out = [...vl(at - last), ...e.b]; last = at; return out; }), 0, 0xFF, 0x2F, 0x00];
  };
  const chunks: number[][] = [tempoTrack()];
  for (const p of s.parts) chunks.push(trk(p.name, p.drums ? 9 : p.channel, p.program, p.notes));
  const ntr = 1 + s.parts.length, out: number[] = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, (ntr >> 8) & 255, ntr & 255, (PPQ >> 8) & 255, PPQ & 255];
  for (const c of chunks) { const n = c.length; out.push(77, 84, 114, 107, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255); for (const x of c) out.push(x); }
  return new Uint8Array(out);
}
export function rolesOf(s: MidiSong): PartRole[] {
  return s.parts.map((p): PartRole => {
    if (p.drums) return "drums";
    const nm = p.name.toLowerCase(), ns = [...p.notes].sort((a, b) => a.t - b.t);
    let med = 0, poly = 0, dur = 0, npb = 0, reg = false;
    if (ns.length) {
      let st = Infinity, en = -Infinity, sum = 0; for (const x of ns) { st = Math.min(st, x.t); en = Math.max(en, x.t + x.d); sum += x.d; }
      const span = Math.max(1e-6, en - st), ps = ns.map(x => x.m).sort((a, b) => a - b), g: number[] = [];
      poly = sum / span; dur = sum / ns.length; npb = ns.length / span; med = (ps[(ps.length - 1) >> 1] + ps[ps.length >> 1]) / 2;
      for (let i = 1; i < ns.length; i++) { const d = ns[i].t - ns[i - 1].t; if (d > 0) g.push(d); } if (g.length) { const mean = g.reduce((a, b) => a + b, 0) / g.length; let v = 0; for (const d of g) v += (d - mean) ** 2; reg = Math.sqrt(v / g.length) / mean < 0.25; }
    }
    if (/bass|basse|sub/.test(nm) || (p.program >= 32 && p.program <= 39)) return "bass";
    if (/vox|voice|vocal|chant/.test(nm) || (p.program >= 52 && p.program <= 54)) return "voice";
    if (/pad|nappe/.test(nm) || ((p.program >= 48 && p.program <= 55) || (p.program >= 88 && p.program <= 95))) return "pad";
    if (((p.program >= 0 && p.program <= 7) || (p.program >= 16 && p.program <= 31)) && poly >= 2) return "chords";
    if (ns.length) { if (med < 48 && poly < 1.25) return "bass"; if (poly >= 2.2 && dur > 2) return "pad"; if (poly >= 2) return "chords"; if (poly < 1.25 && npb > 3 && reg) return "arp"; }
    return "melody";
  });
}
export function selfTest(): string {
  const s = { bpm: 120, parts: [
    { name: "Lead", channel: 0, program: 80, drums: false, notes: [{ t: 0, d: 1, m: 60, v: 0.8 }, { t: 1, d: 0.5, m: 64, v: 0.7 }] },
    { name: "Chords", channel: 1, program: 0, drums: false, notes: [{ t: 0, d: 4, m: 48, v: 0.6 }, { t: 0, d: 4, m: 52, v: 0.6 }] },
    { name: "Drums", channel: 9, program: 0, drums: true, notes: [{ t: 0, d: 0.25, m: 36, v: 0.9 }, { t: 0.5, d: 0.25, m: 38, v: 0.8 }] } ] };
  const r = readMidi(writeMidi(s).buffer as ArrayBuffer);
  const back = readMidi(writeMidi({ bpm: 120, tempos: [{ t: 0, bpm: 90 }, { t: 4, bpm: 120 }], parts: [{ name: "Mélodie", channel: 0, program: 0, drums: false, notes: [{ t: 0, d: 40, m: 60, v: 0.8 }] }] }).slice().buffer);
  if (back.parts[0].name !== "Mélodie" || Math.abs(back.bpm - 120) > 0.01) throw new Error("selfTest accents and main tempo: " + back.parts[0].name + " " + back.bpm);
  if (r.parts.length !== 3 || Math.abs(r.bpm - s.bpm) > 0.01) throw new Error("selfTest parts");
  for (let i = 0; i < 3; i++) { const a = s.parts[i], b = r.parts[i]; if (b.name !== a.name || b.drums !== a.drums || b.notes.length !== a.notes.length) throw new Error("selfTest part"); for (let j = 0; j < a.notes.length; j++) { const x = a.notes[j], y = b.notes[j]; if (Math.abs(x.t - y.t) > 1 / PPQ + 1e-9 || Math.abs(x.d - y.d) > 1 / PPQ + 1e-9 || x.m !== y.m) throw new Error("selfTest note"); } }
  const c = readMidi(writeMidi({ bpm: 120, parts: [{ name: "a", channel: 0, program: 0, drums: false, notes: [{ t: 0, d: 1, m: 60, v: 0.8, c: 0.5 }, { t: 1, d: 1, m: 60, v: 0.8 }] }] }).slice().buffer).parts[0].notes;
  if (Math.abs((c[0].c ?? 0) - 0.5) > 0.005 || c[1].c !== undefined) throw new Error("selfTest how sure a note is comes back");
  const f0 = [77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 1, 224, 77, 84, 114, 107, 0, 0, 0, 16, 0, 192, 5, 0, 144, 60, 100, 131, 96, 60, 0, 131, 96, 255, 47, 0];
  const a0 = readMidi(new Uint8Array(f0).buffer as ArrayBuffer);
  if (a0.parts.length !== 1 || a0.parts[0].notes.length !== 1 || Math.abs(a0.parts[0].notes[0].d - 1) > 1e-9 || a0.parts[0].program !== 5) throw new Error("selfTest fmt0");
  const bads: ArrayBuffer[] = [new Uint8Array([77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 1, 224, 77, 84, 114, 107, 0, 0, 0, 10, 0, 144, 60]).buffer as ArrayBuffer, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).buffer as ArrayBuffer];
  for (const x of bads) { let threw = false; try { readMidi(x); } catch { threw = true; } if (!threw) throw new Error("selfTest bad"); }
  return "midiFile ok";
}
