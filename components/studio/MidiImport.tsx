"use client";
// A MIDI file, with all its parts, brought into the studio: each part gets a track and the instrument chosen for it.
import { playSound } from "@/lib/lightSound";
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { gmDrum, idealFor, type MRole } from "@/lib/audio/songMachine";
import { DRUM_KITS, type DrumKitId } from "@/lib/drumVoices";
import { readMidi, rolesOf } from "@/lib/midiFile";
import { newId, type Note } from "@/lib/studioClips";
import { familyOf, FAMILIES } from "@/lib/vstSounds";
import { ALL_VSTS, presetsFor, VST_META, VST_PRESETS, type VstPreset } from "@/lib/vstPresets";
import { playClips } from "./clipSound";
import MidiDialog, { type MidiRow } from "./MidiDialog";
import type { Track } from "./track";

export interface MidiFile { name: string; bpm: number; key: string | null; beats: number; rows: MidiRow[]; notes: Record<string, Note[]> }
const HUES: Record<string, number> = { drums: 35, bass: 140, chords: 205, melody: 85, guitar: 60, piano: 195, voice: 20, seq: 170 };
const VSTS = ALL_VSTS.map((vst) => ({ vst, label: VST_META[vst].title.replace(/ ·.*$/, ""), family: FAMILIES.find(([f]) => f === familyOf(presetsFor(vst)[0].category))?.[1] ?? "Synthés" })).sort((a, b) => a.family.localeCompare(b.family));
// the real instrument the file asks for (General MIDI), when the app has it recorded
const GM: [number, number, string][] = [[24, 24, "gtr-nylon"], [25, 25, "gtr-dread-21"], [26, 26, "gtr-es335-13"], [27, 28, "gtr-strat-0"], [29, 29, "gtr-strat-2"], [30, 31, "gtr-lespaul-7"], [32, 32, "gtr-upright-39"], [33, 33, "gtr-pbass-31"], [34, 34, "gtr-pbass-33"], [35, 37, "gtr-jbass-34"], [40, 40, "str-violins-sus"], [41, 41, "str-violas-sus"], [42, 42, "str-celli-sus"], [43, 43, "str-bass-sus"], [44, 44, "str-orch-trem"], [45, 45, "str-orch-pizz"], [48, 51, "str-orch-sus"]];
export function playerOf(program: number, name: string, drums = false): VstPreset | null {
  if (drums) return null; const id = GM.find(([a, b]) => program >= a && program <= b)?.[2] ?? (/violin|violon(?!c)/i.test(name) ? "str-violins-sus" : /cello|violoncelle/i.test(name) ? "str-celli-sus" : /strings|cordes/i.test(name) ? "str-orch-sus" : "");
  return (id && VST_PRESETS.find((s) => s.id.startsWith(id))) || null;
}
// a part that names no instrument: an everyday sound, never one of the DM collection
const USUAL: Partial<Record<MRole, [VstPreset["vst"], RegExp]>> = { bass: ["gtrbass", /./], chords: ["juno", /pad|nappe/i], melody: ["moog", /lead/i], seq: ["sh101", /./], voice: ["vp330", /./] };
const usual = (role: MRole): VstPreset => { const u = USUAL[role], l = u ? presetsFor(u[0]).filter((s) => !/^DM\b/.test(s.name)) : []; return l.find((s) => u![1].test(`${s.category} ${s.name}`)) ?? l[0] ?? idealFor(role, 0); };
export function openMidi(name: string, data: ArrayBuffer): MidiFile { // where the notes are written, whatever the tempo of the song they go in
  const song = readMidi(data), roles = rolesOf(song), notes: Record<string, Note[]> = {}, rows: MidiRow[] = [];
  song.parts.forEach((p, i) => {
    if (!p.notes.length) return;
    const raw = roles[i], role: MRole = p.drums ? "drums" : /guitar/i.test(p.name) || (p.program >= 24 && p.program <= 31) ? "guitar" : /piano/i.test(p.name) ? "piano" : raw === "arp" ? "seq" : raw === "pad" ? "chords" : raw;
    const id = `p${i}`, l = p.notes.map((n) => ({ at: n.t, len: Math.max(0.05, n.d), midi: p.drums ? gmDrum(n.m) : n.m, vel: Math.max(0.05, Math.min(1, n.v)) })).sort((a, b) => a.at - b.at), ideal = playerOf(p.program, p.name, p.drums) ?? usual(role), every = Math.max(1, Math.ceil(l.length / 200));
    notes[id] = l;
    rows.push({ id, name: p.name.trim().slice(0, 40) || (p.drums ? "Batterie" : `Partie ${i + 1}`), drums: p.drums, count: l.length, low: Math.min(...l.map((n) => n.midi)), high: Math.max(...l.map((n) => n.midi)), from: Math.floor(l[0].at / 4) + 1, to: Math.ceil(Math.max(...l.map((n) => n.at + n.len)) / 4 - 0.01), vst: ideal.vst, preset: ideal.id, kit: "909", use: true, preview: l.filter((_, k) => k % every === 0).map(({ at, len, midi }) => ({ at, len, midi })) });
  });
  if (!rows.length) throw new Error("Ce fichier MIDI ne contient aucune note.");
  return { name, bpm: song.bpm, key: song.key, beats: Math.max(song.beats, ...Object.values(notes).flat().map((n) => n.at + n.len)), rows, notes };
}
export const trackOf = (f: MidiFile, r: MidiRow, at: number, none: AudioBuffer): Track => { // one block from its first bar to its last
  const from = (r.from - 1) * 4, len = Math.max(4, (r.to - r.from + 1) * 4), low = f.notes[r.id].map((n) => ({ ...n, at: n.at - from }));
  return { id: `made-${newId()}`, name: r.name, hue: HUES[r.drums ? "drums" : (["bass", "guitar", "piano"].find((k) => r.name.toLowerCase().includes(k)) ?? (r.high < 55 ? "bass" : "chords"))], buf: none, start: 0, gain: r.drums ? 0.85 : 0.6, mute: false, solo: false, redo: false, stem: false, free: true, kind: r.drums ? "drums" : "vst",
    ...(r.drums ? { kit: r.kit as DrumKitId } : { layer: { vst: r.vst, preset: r.preset, from: "midi" as const, play: "note" as const, pattern: "house" as const, octave: 0, midi: [], once: true as const } }),
    clips: [{ id: newId(), at: at + from, len, turn: len, name: r.name, notes: low }] };
};
export function MidiImport({ engine, file, songBpm, onGo, onClose }: { engine: DJEngine; file: MidiFile; songBpm: number | null; onGo: (f: MidiFile, o: { at: "start" | "head"; tempo: "file" | "song" }) => void; onClose: () => void }) {
  const [rows, setRows] = useState(file.rows), [playing, setPlaying] = useState<string | null>(null), node = useRef<AudioBufferSourceNode[]>([]), asked = useRef(0);
  const hush = () => { asked.current++; for (const s of node.current) { try { s.stop(); } catch { /* over */ } s.disconnect(); } node.current = []; };
  useEffect(() => hush, []);
  const hear = async (r: MidiRow | null) => { // its first eight bars, with its instrument
    hush(); if (!r) return setPlaying(null); const mine = asked.current; setPlaying(r.id);
    const beat = 60 / file.bpm, t = trackOf(file, r, 0, engine.ctx.createBuffer(2, 1, engine.ctx.sampleRate)), clip = t.clips![0]; t.clips = [{ ...clip, at: 0, len: Math.min(32, clip.len), turn: Math.min(32, clip.len) }];
    try { const { buf } = await playClips(engine, t, { beat, origin: 0 }); if (asked.current !== mine) return; void engine.ctx.resume(); const l = playSound(engine.ctx, buf, engine.masterIn, engine.ctx.currentTime + 0.03, 0, buf.duration), last = l.reduce((x, y) => (y.end > x.end ? y : x), l[0]); node.current = l.map((x) => x.src); if (last) last.src.onended = () => { if (asked.current === mine) setPlaying(null); }; else setPlaying(null); } catch { if (asked.current === mine) setPlaying(null); }
  };
  return <MidiDialog file={file.name} bpm={Math.round(file.bpm * 10) / 10} songBpm={songBpm} beats={file.beats} rows={rows} vsts={VSTS} presetsOf={presetsFor} kits={DRUM_KITS.map(({ id, label }) => ({ id, label }))} at="start" playing={playing} onRows={setRows} onHear={(r) => void hear(r)} onGo={(o) => { hush(); onGo({ ...file, rows: rows.filter((r) => r.use) }, o); }} onClose={() => { hush(); onClose(); }} />;
}
