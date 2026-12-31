// The sounds musicians rebuild and show in their videos, put on the keys: the video is separated into stems on this Mac like a song (whoever talks
// goes with the voice), its notes are read, and it is cut into moments, because a demonstration goes from one instrument to the next.
// Nothing of it is stored in the app itself; the stems stay in the cache of this Mac.
import { sha1Hex16 } from "./stemHash";
import { readSong } from "./vstFeed";
import { bankOf, cutsOf, openCut, type Sound, type SongRef } from "./vstCuts";
import { VIDEO_SOUNDS, type VideoSound } from "../vstVideoSounds";
import type { SongNotes } from "../vstSeq";

export interface Video { id: string; title: string; by: string; sec: number }
export interface Moment { from: number; to: number; notes: number }
// how these sounds are made, shown by musicians; the videos that sell a sound pack are left to their authors
export const VIDEOS: Video[] = [
  { id: "3TUMeJi83Ec", title: "Emulator II et Emax : les textures classiques", by: "RetroSound", sec: 253 },
  { id: "VJqJxUnI3LY", title: "Emulator II : le son DM", by: "RetroSound", sec: 179 },
  { id: "rcM8VbNTfbQ", title: "Emax : le son DM", by: "RetroSound", sec: 188 },
  { id: "bUAFFPRZrYw", title: "PPG Wave : le chœur de See You", by: "RetroSound", sec: 160 },
  { id: "VK0eZRVn7xU", title: "Stripped recréé sur Emax", by: "RetroSound", sec: 266 },
  { id: "yi4Q3WX_WA0", title: "But Not Tonight sur Emulator II", by: "RetroSound", sec: 252 },
  { id: "XCWh9ouADWI", title: "New Life : Jupiter, PPG et Moog", by: "RetroSound", sec: 177 },
  { id: "5_k4xupBgU4", title: "Les basses, une par une", by: "Alex Ball", sec: 653 },
  { id: "a2IK70aUpgA", title: "Les batteries, une par une", by: "Alex Ball", sec: 646 },
  { id: "GScjMk8sPtM", title: "Enjoy the Silence : chaque son", by: "Reverb", sec: 377 },
  { id: "aQ-LM-kUrs4", title: "Enjoy the Silence : tutoriel", by: "Andreas Herrmann", sec: 127 },
  { id: "SPhoxcQK34g", title: "Just Can't Get Enough recréé", by: "Luke Million", sec: 58 },
  { id: "Tke-J_RmoRU", title: "Un son d'Emax en détail", by: "Daniele Ippolito", sec: 218 },
  { id: "URWNfaGOprw", title: "Banque de sons Emax de 1986", by: "RetroSound", sec: 406 },
  { id: "a4v9tja17dM", title: "Synclavier : les timbres d'usine DM", by: "Synthofsynth", sec: 93 },
  { id: "awz2rot0M5s", title: "Everything Counts recréé", by: "Synthofsynth", sec: 257 },
  { id: "GVJhXybg2Tc", title: "Black Celebration recréé", by: "Synthofsynth", sec: 304 },
  { id: "XfDDRCn01E8", title: "Nothing recréé", by: "Synthofsynth", sec: 66 },
  { id: "Y_UpbHzbKBs", title: "Get the Balance Right : la basse", by: "Synthofsynth", sec: 46 },
  { id: "e0Py_8_TT7Y", title: "If You Want : la basse", by: "Synthofsynth", sec: 42 },
  { id: "b-VPhoTFyOw", title: "Enjoy the Silence : la basse recréée", by: "Synthofsynth", sec: 43 },
  { id: "HhFUb88syDc", title: "Leave in Silence : la basse sur ARP 2600", by: "Matt Culpin", sec: 60 },
  { id: "QEvSamqCRz0", title: "World in My Eyes sur un seul Pro-1", by: "The Raddii Zone", sec: 221 },
  { id: "mYMh9IoYi6I", title: "Halo : la basse", by: "Post Pop", sec: 208 },
  { id: "oSJnT9OR9Vw", title: "Behind the Wheel : la basse", by: "101SONIC", sec: 231 },
  { id: "ryqleIg70Go", title: "See You : la basse pas à pas", by: "Gonzalo Pérez F.", sec: 138 },
  { id: "9E_RkJx5yC0", title: "Enjoy the Silence : la basse sur ARP 2600", by: "Grant", sec: 103 },
  { id: "EPpHwctO2L4", title: "Enjoy the Silence : la basse sur Telemark", by: "rezfilter", sec: 178 },
  { id: "PaD8Rx03XRE", title: "Peace : la synthèse des sons", by: "Luigi Zaccheo", sec: 167 },
  { id: "vRp0hBAydzI", title: "Never Let Me Down Again : la batterie", by: "Controlled Voltage Sound Labs", sec: 450 },
  { id: "LoJHXc3RaC0", title: "Le disque Emax de la vente, partie 1", by: "Ozan Kacar", sec: 265 },
  { id: "QM0wlBKKG7w", title: "Stripped : les sons de la tournée 1993", by: "Ozan Kacar", sec: 302 },
  { id: "ahUOhqJfeIE", title: "Halo : les sons d'origine DM", by: "Vlad Konovalov", sec: 285 },
  { id: "Lxpbz_jK9GY", title: "Agent Orange : l'annonce, sons d'origine", by: "Vlad Konovalov", sec: 110 },
  { id: "CrvZmlxur6E", title: "In Your Room : les sons de la tournée 1993", by: "Van Garderen", sec: 36 },
  { id: "sph4piS2K54", title: "Master and Servant : essai du disque Zip DM", by: "Vito Cola", sec: 33 },
  { id: "vSCijNMnGzM", title: "Stripped : jeu sur les banques Emax DM", by: "Tomorrows Letters", sec: 70 },
  { id: "f31y1ZLrhR8", title: "Le disque Zip de l'Emax DM", by: "Analogue Solutions", sec: 56 },
  { id: "UlQK4DLPo88", title: "Halo : les banques de la tournée", by: "Joci Torma", sec: 105 },
  { id: "6P-E0Y6Yzqg", title: "A Question of Time, version 88, sons Emax DM", by: "BN-WS 73", sec: 265 },
  { id: "_PmCOSkeIWc", title: "People Are People, version 88, sons Emax DM", by: "Architekt", sec: 299 },
  { id: "m9E2UjzBi6w", title: "Emulator II : 25 banques à la manière DM", by: "JMPSynth", sec: 266 },
  { id: "Qz1YMhob-VM", title: "People Are People : la batterie sur Emulator II", by: "KyoshoVintageBuggys", sec: 32 },
  { id: "7TcRkK6cvAU", title: "Emax : les sons qui ont fait les années 80", by: "RetroSound", sec: 557 },
  { id: "yxDe2vYswO0", title: "A New Revolution : la basse, pas à pas", by: "Jon Audio", sec: 415 },
  { id: "NavQY4oxEm4", title: "Strangelove 101 : reprise sur Emax", by: "Alexis Angel", sec: 296 },
  { id: "Cm7SV0KwpGA", title: "Barrel of a Gun : recréation instrumentale", by: "Teddy Ferguson", sec: 334 },
  { id: "vhifAMrZTZ8", title: "Enjoy the Silence : la basse sur Pro-2, pas à pas", by: "Gonzalo Pérez F.", sec: 440 },
];
const LONG = 900, BYTES = 26e6, KNOWN = "djsynth.vstvideo.v1"; // fifteen minutes at most
export function readyVideos(): Set<string> { return new Set(Object.keys(known())); } // already separated on this Mac: their sounds play at once
export const videoId = (text: string): string | null => text.trim().match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([\w-]{11})(?![\w-])/)?.[1] ?? null;

// a new moment after a second and a half without a note, or after forty-five seconds
export function momentsOf(n: SongNotes | null): Moment[] {
  const at = [...(n?.bass ?? []), ...(n?.other ?? [])].map((x) => [x[0], x[1]]).concat((n?.drums ?? []).map((x) => [x[0], x[0] + 0.2])).sort((a, b) => a[0] - b[0]), out: Moment[] = [];
  let m: Moment | null = null;
  for (const [a, b] of at) { if (!m || (a - m.to > 1.5 && m.to - m.from > 5) || a - m.from > 45) out.push((m = { from: Math.max(0, a - 0.05), to: b, notes: 0 })); m.to = Math.max(m.to, b); m.notes++; }
  out.forEach((x, i) => { x.to = Math.min(x.to, out[i + 1]?.from ?? x.to); });
  return out.filter((x) => x.notes >= 6);
}
const known = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KNOWN) ?? "{}") ?? {}; } catch { return {}; } };
const found = async (hash: string) => (await fetch(`/api/stems/status?find=${hash}`).then((r) => r.json())).found?.[0] as { model: string; qs: string } | undefined;
export async function openVideo(v: Video, tell: (what: string) => void): Promise<{ song: SongRef; moments: Moment[] }> {
  const lost = () => new Error("Le son de cette vidéo n'a pas pu être lu."), long = () => new Error("Cette vidéo dépasse 15 minutes : choisis-en une plus courte."); if (v.sec > LONG) throw long();
  let hash = known()[v.id], have = hash ? await found(hash) : undefined;
  if (!have) {
    tell("Je lis la vidéo…"); const r = await fetch(`/api/youtube/stream?id=${v.id}`); if (!r.ok) throw lost(); const bytes = await r.arrayBuffer().catch(() => { throw lost(); }); if (bytes.byteLength > BYTES) throw long(); if (bytes.byteLength < 5e4) throw lost();
    hash = await sha1Hex16(bytes); have = await found(hash);
    if (!have) {
      tell("Je sépare ses instruments…"); let over = false; const id = setInterval(() => { void fetch(`/api/stems/progress?hash=${hash}&model=htdemucs&wav=1`).then((x) => x.json()).then((x: { progress: number | null }) => { if (!over && x.progress) tell(`Je sépare ses instruments : ${Math.round(x.progress)} %`); }).catch(() => {}); }, 1000);
      try { const x = await fetch("/api/stems/separate?model=htdemucs&wav=1&shifts=1", { method: "POST", body: bytes }); if (!x.ok) throw new Error((await x.json().catch(() => ({}))).error ?? "La séparation n'a pas marché."); } finally { over = true; clearInterval(id); }
      have = await found(hash); if (!have) throw new Error("La séparation n'a pas marché.");
    }
    try { localStorage.setItem(KNOWN, JSON.stringify({ ...known(), [v.id]: hash })); } catch { /* storage full: the video is only read again */ }
  }
  tell("Je lis ses notes…"); const song: SongRef = { id: v.id, name: v.by || v.title, hash, model: have.model, qs: have.qs }, notes = async () => (await fetch(`/api/stems/notes?read=1&hash=${hash}&model=${song.model}${song.qs}`).then((r) => r.json())).notes as SongNotes | null;
  let n = await notes(); if (!n && (await readSong(song))) n = await notes(); return { song, moments: momentsOf(n) };
}

// one sound of the list on the keys: the video is opened like any other, then only its moment is cut
export async function soundOfVideo(s: VideoSound, tell: (what: string) => void): Promise<Sound | null> {
  const v = VIDEOS.find((x) => x.id === s.v); if (!v) return null;
  const { song: whole } = await openVideo(v, tell), song: SongRef = { ...whole, span: [s.from, s.to] }, cuts = await cutsOf(song); let x: Sound | null;
  if (s.k === "hit") { const at = s.at ?? 0, c = cuts.filter((q) => q.kind === "hit").sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]; x = c ? await openCut(song, c) : null; } else x = await bankOf(song, s.k, cuts);
  return x && { ...x, name: s.name };
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstVideo: ${m}`); };
  const run = (from: number, n: number, gap = 1): [number, number, number, number][] => Array.from({ length: n }, (_, i) => [from + i * gap, from + i * gap + 0.8, 60, 0.7]), got = momentsOf({ other: [...run(2, 10), ...run(20, 8), ...run(40, 2)], bass: run(100, 60) });
  ok(got.map((m) => Math.round(m.from)).join() === "2,20,100,145" && got.every((m, i) => m.to > m.from && (!got[i + 1] || m.to <= got[i + 1].from)), `moments: ${JSON.stringify(got)}`);
  ok(!momentsOf(null).length, "no note, no moment"); ok(videoId("https://youtu.be/3TUMeJi83Ec?t=4") === "3TUMeJi83Ec" && videoId("https://www.youtube.com/watch?v=VJqJxUnI3LY") === "VJqJxUnI3LY" && videoId("depeche mode bass") === null, "links");
  ok(VIDEOS.every((v) => /^[\w-]{11}$/.test(v.id) && v.sec <= LONG) && new Set(VIDEOS.map((v) => v.id)).size === VIDEOS.length, "the list");
  ok(VIDEO_SOUNDS.length > 200 && new Set(VIDEO_SOUNDS.map((s) => s.id)).size === VIDEO_SOUNDS.length && new Set(VIDEO_SOUNDS.map((s) => s.name)).size === VIDEO_SOUNDS.length && VIDEO_SOUNDS.every((s) => s.from < s.to && s.to <= (VIDEOS.find((v) => v.id === s.v)?.sec ?? 0) + 1 && (s.k === "hit") === (s.at !== undefined)), "the sounds of the list");
}
