"use client";
// The logic of the sample view (SampleDesk.tsx): what is on screen, the retouches one after the other, and their way to the disk.
import { useEffect, useMemo, useRef, useState } from "react";
import type { VstInstance } from "@/lib/audio/vstCore";
import { stretchBuffer } from "@/lib/audio/stretch";
import { heardPitch, turn, type Sound } from "@/lib/audio/vstCuts";
import { MORPHS, morph, type Morph } from "@/lib/audio/vstMorph";
import { keepSound, type Recipe } from "@/lib/keptSounds";
import { copy } from "@/lib/sampleEdit";
import { OPS as EDITS, apply, slices, spansFor, toWave, toZone, withZones, zonesOf, type OpId } from "@/lib/sampleOps";
import { saveSample } from "@/lib/sampleStore";
import { encodeWav } from "@/lib/soundBank";

type Wave = ReturnType<typeof toWave>;
export type SampleOp = OpId | `m:${Morph}`;
export const OPS: readonly { id: string; label: string; say: string; ops: readonly (readonly [SampleOp, string, string])[] }[] = [...EDITS,
  { id: "effets", label: "Effets", say: "Transforme tout le son d'un coup.", ops: MORPHS.filter(([k]) => k !== "back").map(([k, t, fr]) => [`m:${k}`, t, fr] as const) }];
const NAMES = ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
export const noteFr = (m: number): string => { const n = Math.round(m); return `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 2}`; };

interface Past { base: Sound | null; list: Sound[]; at: number } // base: what was there before the first retouch, null = the oscillators
const NONE: Past = { base: null, list: [], at: -1 }, STEPS = 20, ROOM = 150e6;
const placeOf = (h: Past): Sound | null => (h.at < 0 ? h.base : h.list[h.at]);
const weight = (l: readonly (Sound | null)[]): number => { const seen = new Set<Float32Array>(); for (const s of l) if (s) for (const z of zonesOf(s)) seen.add(z.l).add(z.r); let n = 0; for (const x of seen) n += x.byteLength; return n; };
export function pushed(h: Past, before: Sound | null, s: Sound): Past { // another sound was chosen in between: the past starts again from it
  const live = h.list.length > 0 && placeOf(h) === before; const base = live ? h.base : before, list = [...(live ? h.list.slice(0, h.at + 1) : []), s];
  while (list.length > 1 && (list.length > STEPS || weight([base, ...list]) > ROOM)) list.shift(); // the oldest steps go, never the original
  return { base, list, at: list.length - 1 };
}
const bufferOf = (w: Wave): AudioBuffer => { const b = new AudioBuffer({ length: w.l.length, numberOfChannels: 2, sampleRate: w.rate }); b.getChannelData(0).set(w.l); b.getChannelData(1).set(w.r); return b; };

export function useSample(v: VstInstance, redo: () => void, tell: (s: string) => void, changed?: (r: Recipe | undefined) => void) {
  const [draft, setDraft] = useState<{ key: string; sound: Sound } | null>(null), [past, setPast] = useState<Past>(NONE), [work, setWork] = useState("");
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null), [at, setZone] = useState(0), [all, setAll] = useState(true), [hearing, setHearing] = useState(false), [clip, setClip] = useState<Wave | null>(null);
  const key = `${v.vst}|${v.presetId}|${JSON.stringify(v.params)}`, sound = v.sound, cur = sound ?? (draft?.key === key ? draft.sound : null), waiting = !cur;
  const live = useRef({ tell, changed }), busyNow = useRef(false), wait = useRef<{ s: Sound; id: ReturnType<typeof setTimeout> } | null>(null), start = useRef<{ t: number; from: number } | null>(null);
  useEffect(() => { live.current = { tell, changed }; });
  useEffect(() => { // no sample: the synthesizer plays three notes, and they are the sample
    if (!waiting) return; let gone = false;
    const id = setTimeout(() => { v.bounce([48, 60, 72]).then((s) => { if (!gone) setDraft({ key, sound: s }); }, () => { if (!gone) live.current.tell("Ce synthé n'a pas pu être enregistré."); }); }, 400);
    return () => { gone = true; clearTimeout(id); };
  }, [v, key, waiting]);

  const store = async (s: Sound, sure = false): Promise<Recipe | null> => { // sure: the view closes, the instrument may already serve another track
    try {
      const file = await saveSample(s); s.recipe = { ref: s.recipe?.ref ?? { id: "own", name: s.name, hash: "", model: "", qs: "" }, file, morphs: [] };
      if (sure || v.sound === s) live.current.changed?.(s.recipe); return s.recipe;
    } catch { live.current.tell("La place manque : cette retouche n'est pas enregistrée."); return null; }
  };
  const later = (s: Sound) => { if (wait.current) clearTimeout(wait.current.id); wait.current = { s, id: setTimeout(() => { wait.current = null; void store(s); }, 600) }; };
  const flush = useRef<() => void>(() => undefined);
  useEffect(() => { flush.current = () => { const w = wait.current; wait.current = null; if (w) { clearTimeout(w.id); void store(w.s, true); } v.hear(null); }; });
  useEffect(() => () => flush.current(), []);

  const hush = () => { v.hear(null); start.current = null; setHearing(false); };
  const put = (s: Sound) => { const before = v.sound; hush(); s.recipe = undefined; v.retouch(s); setPast((h) => pushed(h, before, s)); setSel(null); redo(); later(s); };
  const back = (h: Past) => { // an earlier state is put back as it was
    const s = placeOf(h); hush(); if (wait.current) { clearTimeout(wait.current.id); wait.current = null; }
    if (s) v.retouch(s); else v.setSound(null); setPast(h); setSel(null); redo();
    if (!s || s.recipe) live.current.changed?.(s?.recipe); else later(s);
  };
  const valid = past.list.length > 0 && placeOf(past) === sound, canUndo = valid && past.at >= 0, canRedo = valid && past.at < past.list.length - 1;

  const zs = cur ? zonesOf(cur) : [], zone = Math.min(at, Math.max(0, zs.length - 1)), z = zs[zone];
  const { wave, buf, loop } = useMemo(() => {
    const zone = cur && zonesOf(cur)[Math.min(at, cur.more?.length ?? 0)], w = zone && toWave(zone, cur.loop);
    return { wave: w ?? null, buf: w?.l.length ? bufferOf(w) : null, loop: w?.le ? { a: w.ls / w.rate, b: w.le / w.rate } : null };
  }, [cur, at]);
  const stretch = async (w: Wave, factor: number, semis: number): Promise<Wave> => {
    const b = await stretchBuffer(v.ctx, bufferOf(w), factor, () => false, semis); if (!b) return w; const k = b.length / w.l.length;
    return { l: b.getChannelData(0).slice(), r: b.getChannelData(b.numberOfChannels - 1).slice(), rate: b.sampleRate, ls: Math.round(w.ls * k), le: Math.min(b.length, Math.round(w.le * k)) };
  };
  const busily = async (job: () => Promise<void>) => { if (busyNow.current) return; busyNow.current = true; setWork("Je travaille…"); try { await job(); } catch (e) { tell(e instanceof Error ? e.message : "Cette retouche n'a pas marché."); } finally { busyNow.current = false; setWork(""); } };
  const spanOf = (w: Wave) => (sel ? { a: Math.round(sel.a * w.rate), b: Math.round(sel.b * w.rate) } : { a: 0, b: w.l.length });
  const run = (id: SampleOp) => busily(async () => {
    if (!cur || !z || !wave) return;
    if (id === "copy") { setClip(copy(wave, spanOf(wave))); tell("Passage copié : « Coller » le pose où tu veux, même sur un autre son."); return; }
    if (id === "paste" && !clip) throw new Error("Rien à coller : copie d'abord un passage.");
    if (id.startsWith("m:")) { const m = await morph(withZones(cur, zs), id.slice(2) as Morph, v.bpm()); put({ ...m, name: cur.name }); return; }
    if (id === "slice" || id === "slice8" || id === "slice16") { const s = slices(cur, z, spansFor(id, wave)), n = zonesOf(s).length; setZone(0); setAll(false); put(s); tell(`${n} morceaux, un par touche, à partir de ${noteFr(s.root)}.`); return; }
    const next = [...zs]; for (const i of all ? zs.keys() : [zone]) { const w = toWave(zs[i], cur.loop); next[i] = toZone(zs[i], await apply(id as OpId, w, spanOf(w), !sel, stretch, clip)); }
    put(withZones(cur, next));
  });
  const load = (file: File) => busily(async () => {
    if (file.size > 60e6) throw new Error("Ce fichier est trop lourd : 60 Mo au plus.");
    const b = await v.ctx.decodeAudioData(await file.arrayBuffer()).catch(() => { throw new Error("Ce fichier audio ne se lit pas."); }), n = Math.min(b.length, 60 * b.sampleRate), l = b.getChannelData(0).slice(0, n), r = b.numberOfChannels > 1 ? b.getChannelData(1).slice(0, n) : l.slice(), hold = turn(l, r, b.sampleRate);
    setZone(0); put({ l, r, rate: b.sampleRate, root: heardPitch(l, b.sampleRate) ?? 60, hold, loop: !!hold, name: file.name.replace(/\.\w{2,4}$/, "") });
    if (b.length > n) tell("Le fichier est long : ses 60 premières secondes sont gardées.");
  });
  const hear = () => {
    if (hearing || !buf) return hush(); const from = sel?.a ?? 0;
    v.hear(buf, from, (sel?.b ?? buf.duration) - from, () => { start.current = null; setHearing(false); }); start.current = { t: v.ctx.currentTime, from }; setHearing(true);
  };
  return {
    buf, name: cur?.name ?? "", own: !!sound, busy: work || (waiting ? "J'enregistre la note du synthé…" : ""), sel, setSel, marks: undefined as number[] | undefined, loop, clip: !!clip,
    root: z?.root ?? 60, setRoot: (m: number) => { if (!cur || !z) return; const d = Math.max(0, Math.min(127, m)) - z.root; put(withZones(cur, zs.map((x, i) => (all || i === zone ? { ...x, root: x.root + d } : x)))); },
    zones: zs.map((x) => noteFr(x.lo !== undefined && x.lo === x.hi ? x.lo : x.root)), zone, setZone: (i: number) => { hush(); setSel(null); setZone(i); }, all, setAll,
    canUndo, canRedo, undo: () => { if (canUndo) back({ ...past, at: past.at - 1 }); }, again: () => { if (canRedo) back({ ...past, at: past.at + 1 }); }, home: () => { if (canUndo) back({ ...past, at: -1 }); },
    hearing, hear, playhead: () => (start.current ? start.current.from + v.ctx.currentTime - start.current.t : null), run, load,
    save: () => { if (!wave) return; const a = document.createElement("a"), url = URL.createObjectURL(new Blob([encodeWav([wave.l, wave.r], wave.rate)], { type: "audio/wav" })); a.href = url; a.download = `${(cur?.name ?? "echantillon").replace(/[/:\\]/g, "-")}.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); },
    keep: (name: string) => busily(async () => { if (!cur) return; const r = cur.recipe ?? (await store(cur)); if (!r) return; keepSound(name, r); tell(`« ${name} » est gardé dans « Les miens ».`); }),
  };
}
