// The playlists of other DJ software: rekordbox (exported XML), Traktor (NML) and Serato (crates), as lists of titles.
// How each file is laid out was learned from seyir (MIT) and from the files themselves; the code is ours.
import { camelotOf } from "./audio/key";
import { parseCamelot } from "./camelot";
import { parseList, type Wanted } from "./listImport";

export interface DjList { name: string; items: Wanted[] }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const code = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const plain = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => (e[0] === "#" ? code(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? all));
const attrs = (s: string) => Object.fromEntries([...s.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1].toLowerCase(), plain(m[2] ?? m[3])]));
function* tags(xml: string): Generator<{ name: string; close: boolean; self: boolean; a: Record<string, string> }> {
  for (const m of xml.matchAll(/<(\/?)([A-Za-z_][\w.]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) yield { name: m[2].toUpperCase(), close: m[1] === "/", self: m[4] === "/", a: attrs(m[3]) };
}
const num = (s: string | undefined) => { const n = Number(s); return s && Number.isFinite(n) && n > 0 ? n : undefined; };
const NOTES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// "8A", "Am", "F#m", "Bbmaj" -> Camelot
export function camelotFrom(key: string | undefined): string | undefined {
  const c = parseCamelot(key);
  if (c) return `${c.n}${c.l}`;
  const m = /^([A-G])\s*([#♯b♭]?)\s*(maj|min|m)?$/.exec((key ?? "").trim());
  return m ? camelotOf((NOTES[m[1]] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? 11 : 0)) % 12, m[3] === "m" || m[3] === "min" ? "minor" : "major") : undefined;
}
const cue = (w: Wanted, slot: number, sec: number) => { if (slot >= 0 && slot < 4 && sec >= 0 && Number.isFinite(sec)) { w.cues ??= [null, null, null, null]; w.cues[slot] = sec; } };

function read(xml: string): DjList[] {
  const traktor = /<NML\b/i.test(xml), songs = new Map<string, Wanted>(), lists: DjList[] = [], path: string[] = [];
  let song: Wanted | null = null, list: DjList | null = null, open = 0;
  for (const t of tags(xml)) {
    const { a } = t;
    if (t.name === "NODE") {
      if (t.close) { path.pop(); if (path.length < open) list = null; }
      else {
        const isList = traktor ? a.type === "PLAYLIST" : a.type === "1";
        if (isList) { list = { name: [...path, a.name].filter((n) => n && !/^(ROOT|\$ROOT)$/i.test(n)).join(" / ") || "Liste", items: [] }; lists.push(list); open = path.length + 1; }
        if (!t.self) path.push(a.name ?? ""); else if (isList) list = null;
      }
    } else if (t.close) { if (t.name === "ENTRY" || t.name === "TRACK") song = null; }
    else if (!traktor && t.name === "TRACK") {
      if (list) { const w = songs.get(a.key) ?? songs.get(`at ${a.key}`); if (w) list.items.push(w); continue; } // a playlist names its songs by number or by place
      if (!a.name) continue;
      const w: Wanted = { artist: a.artist ?? "", title: a.name, bpm: num(a.averagebpm), camelot: camelotFrom(a.tonality), seconds: num(a.totaltime) };
      if (a.trackid) songs.set(a.trackid, w);
      if (a.location) songs.set(`at ${a.location}`, w);
      song = t.self ? null : w;
    } else if (t.name === "POSITION_MARK" && song) { if (a.type === "0" || a.type === undefined) cue(song, Number(a.num ?? -1), Number(a.start)); }
    else if (traktor && t.name === "ENTRY" && !list) song = a.title ? { artist: a.artist ?? "", title: a.title } : null;
    else if (traktor && song && t.name === "LOCATION") songs.set(`${a.volume ?? ""}${a.dir ?? ""}${a.file ?? ""}`, song);
    else if (traktor && song && t.name === "TEMPO") song.bpm = num(a.bpm);
    else if (traktor && song && t.name === "INFO") song.seconds = num(a.playtime_float) ?? num(a.playtime);
    else if (traktor && song && t.name === "MUSICAL_KEY") { const k = Number(a.value); if (a.value && k >= 0 && k < 24) song.camelot = camelotOf(k % 12, k < 12 ? "major" : "minor"); }
    else if (traktor && song && t.name === "CUE_V2") { if (a.type !== "4") cue(song, Number(a.hotcue ?? -1), Number(a.start) / 1000); } // 4 = the beat grid
    else if (traktor && t.name === "PRIMARYKEY" && list) { const w = songs.get(a.key); if (w) list.items.push(w); }
  }
  const all = [...new Set(songs.values())];
  return [...lists.filter((l) => l.items.length), ...(all.length ? [{ name: "Toute la collection", items: all }] : [])];
}

function crate(bytes: Uint8Array): string[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out: string[] = [];
  const walk = (from: number, to: number) => {
    for (let i = from; i + 8 <= to;) {
      const tag = String.fromCharCode(...bytes.subarray(i, i + 4)), end = Math.min(to, i + 8 + v.getUint32(i + 4));
      if (tag === "otrk") walk(i + 8, end);
      else if (tag === "ptrk") out.push(new TextDecoder("utf-16be").decode(bytes.subarray(i + 8, end)));
      i = end;
    }
  };
  walk(0, bytes.length);
  return out;
}

// what a file holds: the lists of a DJ library, or the text of a plain one
export function readDjFile(bytes: Uint8Array, file: string): { lists: DjList[] } | { text: string } {
  const name = file.replace(/\.[^.]+$/, "").replace(/%%/g, " / ");
  if (/\.crate$/i.test(file) || String.fromCharCode(...bytes.subarray(0, 4)) === "vrsn") return { lists: [{ name, items: parseList(crate(bytes).join("\n"), Infinity) }] };
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8"; // rekordbox writes its text lists in UTF-16
  const text = new TextDecoder(wide).decode(bytes);
  return /<(NML|DJ_PLAYLISTS)\b/i.test(text.slice(0, 2000)) ? { lists: read(text) } : { text };
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`djLibraryFile: ${what}`); };
  const lists = (s: string, f: string) => { const r = readDjFile(new TextEncoder().encode(s), f); return "lists" in r ? r.lists : []; };
  const show = (l: DjList[]) => l.map((x) => `${x.name}: ${x.items.map((w) => `${w.artist} - ${w.title}`).join(", ")}`).join(" | ");
  const rb = lists(`<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="2"><TRACK TrackID="1" Name="Rock &amp; Roll &gt; all" Artist="A&#233;" TotalTime="200" AverageBpm="124.00" Tonality="F#m" Location="file://x/a.mp3"><TEMPO Inizio="0.1" Bpm="124"/><POSITION_MARK Name="" Type="0" Start="12.5" Num="1"/><POSITION_MARK Type="0" Start="3" Num="-1"/></TRACK><TRACK TrackID="2" Name="Two" Artist="B" Tonality="8A"/></COLLECTION>
<PLAYLISTS><NODE Type="0" Name="ROOT" Count="1"><NODE Name="Clubs" Type="0"><NODE Name="Warm" Type="1" KeyType="0"><TRACK Key="2"/><TRACK Key="1"/></NODE><NODE Name="Empty" Type="1"/></NODE></NODE></PLAYLISTS></DJ_PLAYLISTS>`, "c.xml");
  must(show(rb) === "Clubs / Warm: B - Two, Aé - Rock & Roll > all | Toute la collection: Aé - Rock & Roll > all, B - Two", `rekordbox: ${show(rb)}`);
  const w = rb[0].items[1];
  must(w.bpm === 124 && w.camelot === "11A" && w.seconds === 200 && JSON.stringify(w.cues) === "[null,12.5,null,null]" && rb[0].items[0].camelot === "8A", `rekordbox details: ${JSON.stringify(w)}`);
  const nml = lists(`<NML VERSION="19"><COLLECTION><ENTRY TITLE="Go" ARTIST="Moby"><LOCATION DIR="/:Music/:" FILE="go.mp3" VOLUME="Mac"/><INFO PLAYTIME="215"/><TEMPO BPM="120.5"/><MUSICAL_KEY VALUE="21"/><CUE_V2 TYPE="4" START="100" HOTCUE="0"/><CUE_V2 TYPE="0" START="8000.0" HOTCUE="2"/></ENTRY></COLLECTION><PLAYLISTS><NODE TYPE="FOLDER" NAME="$ROOT"><SUBNODES COUNT="1"><NODE TYPE="PLAYLIST" NAME="Set"><PLAYLIST ENTRIES="1"><ENTRY><PRIMARYKEY TYPE="TRACK" KEY="Mac/:Music/:go.mp3"/></ENTRY></PLAYLIST></NODE></SUBNODES></NODE></PLAYLISTS></NML>`, "c.nml");
  must(show(nml) === "Set: Moby - Go | Toute la collection: Moby - Go", `traktor: ${show(nml)}`);
  must(nml[0].items[0].bpm === 120.5 && nml[0].items[0].camelot === "8A" && nml[0].items[0].cues?.[2] === 8 && nml[0].items[0].cues[0] === null, "traktor details");
  const field = (tag: string, body: number[]) => [...tag].map((c) => c.charCodeAt(0)).concat([body.length >>> 24, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255], body);
  const wide = (s: string) => [...s].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255]);
  const sr = readDjFile(Uint8Array.from([...field("vrsn", wide("1.0")), ...field("otrk", field("ptrk", wide("Music/Été - Soleil.mp3")))]), "Nuit%%Fin.crate");
  must("lists" in sr && show(sr.lists) === "Nuit / Fin: Été - Soleil", "serato");
  const txt = readDjFile(Uint8Array.from([0xff, 0xfe, ...wide("#\tTrack Title\tArtist\n1\tGo\tMoby").flatMap((_, i, all) => (i % 2 ? [] : [all[i + 1], all[i]]))]), "l.txt");
  must("text" in txt && parseList(txt.text).map((x) => `${x.artist} - ${x.title}`).join() === "Moby - Go", "a rekordbox text list");
  must(camelotFrom("Am") === "8A" && camelotFrom("C") === "8B" && camelotFrom("Bbm") === "3A" && camelotFrom("?") === undefined, "keys");
}
