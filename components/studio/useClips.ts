"use client";
// The blocks of the arrange window: which are chosen, what can be done with them, and the sound of their track made again after each change.
import { chordsOf, rechord, type Chord, type Span } from "@/lib/studioChords";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { askText } from "@/lib/ask";
import type { DrumKitId } from "@/lib/drumVoices";
import * as C from "@/lib/studioClips";
import type { Board, Clip, Lane, Note, Section } from "@/lib/studioClips";
import type { StudioMarker } from "@/lib/studioMaster";
import type { Layer } from "@/lib/studioVstRender";
import type { Act, Tool } from "./Arrange";
import { clipsOf, hold, nothing, peaksOf, playClips, settled, takes, type Beats } from "./clipSound";
import type { Track } from "./track";

interface Deps {
  engine: DJEngine; g: Beats; tracks: Track[]; latest: { current: Track[] }; beats: () => Beats; total: number; markers: StudioMarker[]; place: () => number; selected: string | null;
  put: (l: Track[]) => void; set: (l: Track[]) => void; swap: (id: string, buf: AudioBuffer, start: number) => void; keepPast: () => void; onMarkers: (l: StudioMarker[]) => void; say: (s: string) => void; select: (id: string) => void;
  read: (t: Track) => Promise<void>; // the notes of an instrument that follows the song
  open: (clip: Clip, t: Track) => void; cycle: (c: { a: number; b: number } | null) => void;
}
const NONE: ReadonlySet<string> = new Set(), EMPTY: Clip[] = [];
const desk: { board: Board | null } = { board: null }; // what was copied, even from another song

const keepBoard = (b: Board) => { desk.board = b; };
export function useClips(x: Deps) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(NONE), [tool, setTool] = useState<Tool>("pick"), [step, setStep] = useState(1), [opened, setOpened] = useState<string | null>(null), [, bump] = useState(0), [full, setFull] = useState(!!desk.board);
  const turns = useRef(new Map<string, number>()), live = useRef(x); useEffect(() => { live.current = x; });
  const { g } = x, list = (t: Track): Clip[] => clipsOf(t, live.current.beats()) ?? EMPTY, of = (t: Track): Clip[] => clipsOf(t, g) ?? EMPTY;
  const missing = x.tracks.filter((t) => clipsOf(t, g) === null);
  useEffect(() => { // the notes an instrument plays with the song are read once, to be drawn
    if (!missing.length) return; let gone = false;
    void (async () => { for (const t of missing) await live.current.read(t).catch(() => undefined); if (!gone) bump((n) => n + 1); })();
    return () => { gone = true; };
  }, [missing.map((t) => t.id + JSON.stringify(t.layer)).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = (): Lane[] => live.current.latest.current.map((t) => ({ id: t.id, clips: list(t) }));
  const where = (id: string) => { for (const t of live.current.latest.current) { const clip = list(t).find((c) => c.id === id); if (clip) return { t, clip }; } return null; };
  const fits = (from: number, to: number) => { const l = live.current.latest.current; return !!l[from] && !!l[to] && !l[to].locked && takes(l[from]) === takes(l[to]); };
  const holds = (c: Clip, row: number) => { const t = live.current.latest.current[row]; return !!t && !t.locked && (c.src ? takes(t) === "audio" : takes(t) !== "audio"); };

  const remake = async (id: string): Promise<void> => { // only the last change is played
    const d = live.current, t = d.latest.current.find((y) => y.id === id), mine = (turns.current.get(id) ?? 0) + 1; if (!t?.clips) return;
    turns.current.set(id, mine);
    try {
      const { buf, start } = await playClips(d.engine, t, d.beats()); if (turns.current.get(id) !== mine || !d.latest.current.some((y) => y.id === id)) return;
      live.current.set(d.latest.current.map((y) => (y.id === id ? { ...y, buf, start } : y))); live.current.swap(id, buf, start);
    } catch (e) { d.say(e instanceof Error && e.message ? e.message : "Ce bloc n'a pas pu être joué."); }
  };
  const write = (after: Lane[], past = true): void => { // the tracks that changed are shown at once and heard a moment later
    const d = live.current, now = d.latest.current, before = rows(), moved = now.filter((t, i) => { const a = after.find((l) => l.id === t.id)?.clips, b = before[i].clips; return a && (a.length !== b.length || a.some((c, k) => c !== b[k])); });
    if (!moved.length) return; if (past) d.keepPast();
    d.set(now.map((t) => { if (!moved.includes(t)) return t; const clips = after.find((l) => l.id === t.id)!.clips; clips.forEach((c) => c.src && hold(c.src)); return settled(t, clips); }));
    moved.forEach((t) => void remake(t.id));
  };
  const free = (ids: string[]) => ids.filter((id) => { const w = where(id); return w && !w.t.locked; });
  const each = (ids: string[], f: (c: Clip) => Clip | Clip[]) => write(C.change(rows(), free(ids), f));
  const end = () => { const d = live.current, b = d.beats(); return Math.max(4, Math.round((d.total - b.origin) / b.beat)); };
  const headAt = () => { const d = live.current, b = d.beats(); return (d.place() - b.origin) / b.beat; };
  const snapped = (b: number) => (step ? Math.round(b / step) * step : b);
  const chosen = (): string[] => { if (picked.size) return free([...picked]); const t = live.current.latest.current.find((y) => y.id === live.current.selected), h = headAt(); return t && !t.locked ? list(t).filter((c) => c.at <= h && c.at + c.len > h).map((c) => c.id) : []; };

  const copy = (ids = chosen()) => { const b = C.copy(rows(), ids); if (!b) return live.current.say("Choisis d'abord un bloc."); b.rows.forEach((r) => r.clip.src && hold(r.clip.src)); keepBoard(b); setFull(true); live.current.say(`${ids.length} bloc${ids.length > 1 ? "s" : ""} copié${ids.length > 1 ? "s" : ""}. Choisis une piste, place la tête de lecture, puis ⌘V.`); };
  const erase = (ids = chosen()) => { if (!ids.length) return; write(C.drop(rows(), free(ids))); setPicked(NONE); if (opened && ids.includes(opened)) setOpened(null); };
  const paste = (at = snapped(headAt()), track = live.current.selected) => {
    if (!desk.board) return live.current.say("Rien n'a encore été copié.");
    const row = Math.max(0, live.current.latest.current.findIndex((t) => t.id === track)), r = C.paste(rows(), desk.board, Math.max(0, at), row, holds);
    if (!r.ids.length) return live.current.say(desk.board.rows[0].clip.src ? "Ce bloc est un son : colle-le sur une piste audio." : "Ce bloc contient des notes : colle-le sur une piste d'instrument ou de batterie.");
    write(r.lanes); setPicked(new Set(r.ids));
  };
  const twin = (ids = chosen(), n = 1) => { const r = C.again(rows(), free(ids), n); if (!r.ids.length) return; write(r.lanes); setPicked(new Set(n === 1 ? r.ids : [...ids, ...r.ids])); };
  const stretch = (ids = chosen()) => { const to = end(); if (ids.length) { each(ids, (c) => (c.at + c.len < to - 0.01 ? C.loopTo(c, to) : c)); live.current.say("Le bloc tourne jusqu'à la fin du morceau."); } };
  const split = (at = headAt(), ids = chosen()) => { const l = free(ids).filter((id) => { const c = where(id)!.clip; return at > c.at + 0.01 && at < c.at + c.len - 0.01; }); if (!l.length) return live.current.say("Place la tête de lecture à l'intérieur d'un bloc."); each(l, (c) => C.cut(c, at)); };
  const glue = (ids = chosen()) => {
    const all = free(ids).map((id) => where(id)!), t = all[0]?.t; if (all.length < 2 || all.some((w) => w.t.id !== t.id)) return live.current.say("Choisis au moins deux blocs de la même piste.");
    const one = C.join(all.map((w) => w.clip)); if (!one) return live.current.say("Seuls les blocs de notes se collent ensemble.");
    write(rows().map((l) => (l.id === t.id ? { ...l, clips: [...l.clips.filter((c) => !ids.includes(c.id)), one].sort((a, b) => a.at - b.at) } : l))); setPicked(new Set([one.id]));
  };
  const add = (id: string, clip: Clip, past = true) => { write(rows().map((l) => (l.id === id ? { ...l, clips: [...l.clips, clip].sort((a, b) => a.at - b.at) } : l)), past); setPicked(new Set([clip.id])); };
  const blank = (id: string, beat: number) => {
    const t = live.current.latest.current.find((y) => y.id === id); if (!t || t.locked) return;
    if (takes(t) === "audio") return live.current.say("Dépose un fichier son sur cette piste, ou colle un bloc.");
    const at = Math.max(0, beat), next = Math.min(...list(t).filter((c) => c.at > at).map((c) => c.at), at + 8), clip: Clip = { id: C.newId(), at, len: next - at, turn: next - at, name: t.name, notes: [] };
    add(id, clip); setOpened(clip.id); live.current.select(id);
  };

  const { markers, total } = x, { beat, origin } = g;
  const sections = useMemo((): Section[] => { // the parts of the song: from one mark to the next
    const l = [...markers].sort((a, b) => a.at - b.at).map((m) => ({ id: m.id, label: m.label, at: Math.max(0, Math.round(((m.at - origin) / beat) * 4) / 4) })), to = (total - origin) / beat;
    if (l.length && l[0].at > 1) l.unshift({ id: "start", label: "Début", at: 0 });
    return l.map((s, i) => ({ ...s, len: Math.max(1, (l[i + 1]?.at ?? to) - s.at) }));
  }, [markers, total, beat, origin]);
  const section = async (i: number, what: "cycle" | "left" | "right" | "twin" | "drop" | "name") => {
    const s = sections[i], d = live.current, b = d.beats(), marks = (l: Section[]) => d.onMarkers(l.map((q) => ({ id: q.id === "start" ? C.newId() : q.id, at: b.origin + q.at * b.beat, label: q.label }))); if (!s) return;
    if (what === "cycle") return d.cycle({ a: b.origin + s.at * b.beat, b: b.origin + (s.at + s.len) * b.beat });
    if (what === "name") { const n = (await askText("Nom de cette partie", s.label))?.trim(); if (n) marks(sections.map((q, k) => (k === i ? { ...q, label: n.slice(0, 24) } : q))); return; }
    const r = what === "twin" ? C.twinSection(rows(), sections, i) : what === "drop" ? C.dropSection(rows(), sections, i) : C.moveSection(rows(), sections, i, i + (what === "left" ? -1 : 1));
    write(r.lanes); marks(r.sections);
  };

  const acts = (ids: string[], track: string, beat: number): Act[] => {
    if (!ids.length) { const t = x.tracks.find((y) => y.id === track), l = t ? of(t).map((c) => c.id) : []; return [
      { label: "Coller ici", keys: "⌘V", off: !full, run: () => paste(snapped(beat), track) }, { label: "Nouveau bloc ici", off: !t || takes(t) === "audio", run: () => blank(track, Math.floor(beat / 4) * 4) },
      { label: "Choisir tous les blocs de la piste", off: !l.length, run: () => setPicked(new Set(l)) }, { label: "Répéter toute la piste jusqu'à la fin", off: !l.length, run: () => { const w = l.map((id) => where(id)!.clip), from = Math.min(...w.map((c) => c.at)), long = Math.max(...w.map((c) => c.at + c.len)) - from; twin(l, Math.max(0, Math.min(200, Math.ceil((end() - from) / long) - 1))); } },
    ]; }
    const w = where(ids[0]), notes = ids.every((id) => where(id)?.clip.notes), mute = !!w?.clip.mute;
    return [
      ...(w?.clip.notes ? [{ label: "Voir et changer les notes", run: () => { setOpened(w.clip.id); x.select(w.t.id); } }] : []),
      { label: "Copier", keys: "⌘C", run: () => copy(ids) }, { label: "Couper", keys: "⌘X", run: () => { copy(ids); erase(ids); } }, { label: "Coller ici", keys: "⌘V", off: !full, run: () => paste(snapped(beat), track) },
      { label: "Doubler à la suite", keys: "⌘D", run: () => twin(ids) }, { label: "Répéter 4 fois", run: () => twin(ids, 3) }, { label: "Étendre jusqu'à la fin", keys: "E", run: () => stretch(ids) },
      { label: "Scinder ici", run: () => split(snapped(beat), ids) }, { label: "Coller ensemble", keys: "J", off: ids.length < 2, run: () => glue(ids) }, { label: "Rendre chaque tour indépendant", off: !ids.some((id) => { const c = where(id)?.clip; return c && c.len > c.turn + 0.01; }), run: () => each(ids, C.unroll) },
      { label: mute ? "Rallumer" : "Rendre muet", run: () => each(ids, (c) => ({ ...c, mute: !mute })) }, { label: w?.clip.in ? "Sans fondu" : "Fondu au début et à la fin", run: () => each(ids, (c) => (w?.clip.in ? { ...c, in: undefined, out: undefined } : { ...c, in: Math.min(2, c.len / 4), out: Math.min(4, c.len / 3) })) },
      { label: "Plus fort", run: () => each(ids, (c) => ({ ...c, gain: Math.min(4, (c.gain ?? 1) * 1.26) })) }, { label: "Moins fort", run: () => each(ids, (c) => ({ ...c, gain: (c.gain ?? 1) / 1.26 })) },
      ...(notes && w && takes(w.t) === "notes" ? [{ label: "Une octave plus haut", run: () => each(ids, (c) => ({ ...c, up: (c.up ?? 0) + 12 })) }, { label: "Une octave plus bas", run: () => each(ids, (c) => ({ ...c, up: (c.up ?? 0) - 12 })) }] : []),
      { label: "Nommer…", run: () => void askText("Nom du bloc", w?.clip.name ?? "").then((n) => { if (n?.trim()) each(ids, (c) => ({ ...c, name: n.trim().slice(0, 40) })); }) },
      { label: "Effacer", keys: "⌫", danger: true, run: () => erase(ids) },
    ];
  };
  const key = (e: KeyboardEvent): boolean => { // true: it was for the blocks
    const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey;
    if (cmd && !e.shiftKey && k === "c") copy(); else if (cmd && k === "x") { const l = chosen(); copy(l); erase(l); } else if (cmd && k === "v") paste(); else if (cmd && k === "d") twin();
    else if (cmd && k === "a") setPicked(new Set(rows().flatMap((l) => l.clips.map((c) => c.id))));
    else if (cmd || e.altKey) return false;
    else if ((k === "backspace" || k === "delete") && picked.size) erase(); else if (k === "t") split(); else if (k === "j") glue(); else if (k === "e") stretch();
    else if ((k === "arrowleft" || k === "arrowright") && picked.size) write(C.shift(rows(), free([...picked]), (k === "arrowleft" ? -1 : 1) * (step || 0.25), 0, fits));
    else return false;
    return true;
  };

  const show = opened ? x.tracks.map((t) => ({ t, clip: of(t).find((c) => c.id === opened) })).find((w) => w.clip) : undefined;
  return {
    clipsOf: of, peaksOf: (src: string) => peaksOf(src, g.beat), picked, setPicked: (s: Set<string>) => setPicked(s), tool, setTool, step, setStep, sections, section: (i: number, w: Parameters<typeof section>[1]) => void section(i, w), acts, key, remake, rows, full,
    patch: (to: ReadonlyMap<string, Clip>, past: boolean) => write(C.change(rows(), free([...to.keys()]), (c) => to.get(c.id) ?? c), past), pieces: (id: string, l: Clip[]) => { if (l.length) { each([id], () => l); setPicked(new Set(l.map((c) => c.id))); } }, lay: (l: Lane[]) => { write(l); setPicked(NONE); setOpened(null); },
    size: Math.max(64, Math.ceil(Math.max((x.total - g.origin) / g.beat, C.endOf(x.tracks.map((t) => ({ id: t.id, clips: t.clips ?? EMPTY })))) / 4) * 4 + 16),
    shift: (ids: string[], dBeat: number, dRow: number, twinned: boolean) => {
      if (!twinned) return write(C.shift(rows(), free(ids), dBeat, dRow, fits));
      const l = rows(), b = C.copy(l, ids); if (!b) return; const row = l.findIndex((q) => q.clips.some((c) => ids.includes(c.id))) + dRow, r = C.paste(l, b, Math.max(0, b.from + dBeat), row, holds); if (r.ids.length) { write(r.lanes); setPicked(new Set(r.ids)); }
    },
    head: (id: string, b: number) => each([id], (c) => C.head(c, b)), tail: (id: string, b: number) => each([id], (c) => C.tail(c, b)), loop: (id: string, b: number) => each([id], (c) => C.loopTo(c, b)), cutAt: (id: string, b: number) => split(b, [id]),
    chords: () => chordsOf(rows().filter((_, i) => takes(live.current.latest.current[i]) === "notes"), end()), rechord: (s: Span, to: Chord) => { const l = rows().filter((_, i) => { const t = live.current.latest.current[i]; return takes(t) === "notes" && !t.locked; }); write(rechord(l, s, to)); },
    erase, mute: (ids: string[]) => { const m = !!where(ids[0])?.clip.mute; each(ids, (c) => ({ ...c, mute: !m })); }, copy, paste, twin, stretch, split, glue, add, blank,
    opened: show?.clip?.notes ? { t: show.t, clip: show.clip } : null, open: (clip: Clip, t: Track) => { x.select(t.id); if (clip.notes) setOpened(clip.id); x.open(clip, t); }, close: () => setOpened(null), edit: setOpened,
    notes: (id: string, notes: Note[]) => each([id], (c) => ({ ...c, notes })), change: (id: string, p: Partial<Clip>) => each([id], (c) => ({ ...c, ...p })),
    voice: (id: string, p: { layer?: Layer; kit?: DrumKitId; name?: string }) => { // another instrument, or another kit, for the same notes
      const d = live.current; d.set(d.latest.current.map((t) => { if (t.id !== id) return t; const s = t.clips ? t : settled(t, list(t)); return { ...s, ...p, layer: p.layer ? { ...p.layer, from: "midi" as const, once: true as const, octave: 0, midi: [], file: undefined } : s.layer }; })); void remake(id);
    },
    kept: () => new Set((desk.board?.rows ?? []).flatMap((q) => (q.clip.src ? [q.clip.src] : []))),
    past: (l: Track[]): Track[] => { const none = nothing(x.engine.ctx); return l.map((t) => (t.clips ? { ...t, buf: none } : t)); }, // kept to come back: the notes, not the sound
    back: (l: Track[]): { list: Track[]; todo: string[] } => { // what sounded the same is not played again
      const now = live.current.latest.current, todo: string[] = [], out = l.map((t) => { if (!t.clips) return t; const c = now.find((y) => y.id === t.id); if (c && c.clips === t.clips && c.layer === t.layer && c.kit === t.kit) return { ...t, buf: c.buf, start: c.start }; todo.push(t.id); return t; });
      return { list: out, todo };
    },
  };
}
export type Clips = ReturnType<typeof useClips>;
