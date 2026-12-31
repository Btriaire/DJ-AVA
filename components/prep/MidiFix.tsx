"use client";

import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as RKeyboardEvent, PointerEvent as RPointerEvent } from "react";
import { openDesk, type Desk } from "@/lib/midiDesk";
import { doubts, doubtBars, copyBars, shiftNotes, UNSURE, type FNote } from "@/lib/midiFix";
import { bestCut, gaps, inZone, isChild, parentOf, type Zone } from "@/lib/midiSplit";
import { MidiSplit } from "./MidiSplit";
import type { MidiEntry } from "@/lib/midiPrep";
import type { DJEngine } from "@/lib/audio/engine";
import { HwButton } from "../hw/HwButton";

// --- layout constants ---
const VB_W = 1000;
const VB_H = 320;
const MIN_RANGE = 18; // minimum semitones displayed
const MIN_D = 0.125; // shortest note length, in black notes
const SNAP_ON = 0.25; // magnet: quarter of a black note
const SNAP_OFF = 0.0625;
const MAX_UNDO = 60;

// --- palette (OKLCH, no purple) ---
const COL = {
  bg: "oklch(0.17 0.012 230)",
  black: "oklch(0.13 0.012 230)",
  line: "oklch(0.30 0.012 230)",
  bar: "oklch(0.55 0.012 230)",
  cyan: "oklch(0.82 0.12 195)",
  orange: "oklch(0.78 0.16 60)",
  picked: "oklch(0.9 0.17 115)",
  sel: "oklch(0.99 0 0)",
  text: "oklch(0.96 0 0)",
  dim: "oklch(0.75 0.01 230)",
  warn: "oklch(0.82 0.14 45)",
  panel: "oklch(0.19 0.012 230)",
  border: "oklch(0.33 0.012 230)",
  rail: "oklch(0.24 0.012 230)",
};

const DRUM_NAMES = [
  "Grosse caisse",
  "Caisse claire",
  "Clap",
  "Rim",
  "Charley",
  "Charley ouvert",
  "Tom",
  "Cymbale",
];

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK = new Set([1, 3, 6, 8, 10]);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function pitchName(m: number): string {
  const pc = ((m % 12) + 12) % 12;
  const oct = Math.floor(m / 12) - 1;
  return NOTE_NAMES[pc] + String(oct);
}

function sortNotes(list: FNote[]): FNote[] {
  return [...list].sort((a, b) => a.t - b.t || a.m - b.m);
}

type Gest = {
  kind: "move" | "resize";
  idx: number;
  x0: number;
  orig: FNote;
  pitch: number;
  pointerId: number;
  before: FNote[];
  pushed: boolean;
};

export function MidiFix({
  entry,
  engine,
  track,
  onClose,
  onSaved,
}: {
  entry: MidiEntry;
  engine: DJEngine;
  track: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [first] = useState(entry); // saving renews the entry of the shelf, the desk stays open
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [err, setErr] = useState("");
  const [desk, setDesk] = useState<Desk | null>(null);
  const [notes, setNotes] = useState<FNote[]>([]);
  const [drums, setDrums] = useState(false);
  const [undo, setUndo] = useState<FNote[][]>([]);
  const [selection, setSelection] = useState<number | null>(null);
  const [view, setView] = useState(0);
  const [span, setSpan] = useState<2 | 4 | 8>(4);
  const [aimant, setAimant] = useState(true);
  const [sens, setSens] = useState(0);
  const [saved, setSaved] = useState<FNote[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState(false);
  const [real, setReal] = useState(false);
  const [zone, setZone] = useState<Zone | null>(null); // the notes chosen to leave
  const [picking, setPicking] = useState(false);
  const [whole, setWhole] = useState(false);
  const [heard, setHeard] = useState<Awaited<ReturnType<Desk["heard"]>>>({ list: [], mates: [] });
  const zoneRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const [frozen, setFrozen] = useState<{ lo: number; hi: number } | null>(null);

  const deskRef = useRef<Desk | null>(null);
  const notesRef = useRef<FNote[]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const playheadRef = useRef<SVGLineElement | null>(null);
  const gestRef = useRef<Gest | null>(null);
  const lastRef = useRef({ d: 0.25, m: 60 });

  // --- open the desk, close it on unmount ---
  useEffect(() => {
    let alive = true;
    let opened: Desk | null = null;

    openDesk(first, engine).then(
      (d) => {
        if (!alive) {
          try {
            d.close();
          } catch {
            /* ignore */
          }
          return;
        }
        opened = d;
        deskRef.current = d;
        try {
          d.pick(track);
        } catch {
          /* the track list below still tells us what we have */
        }
        const t = d.tracks.find((x) => x.name === track) ?? d.tracks[0];
        const initial = t ? sortNotes(t.notes) : [];
        notesRef.current = initial;
        setDrums(Boolean(t?.drums));
        setNotes(initial);
        setSaved(initial);
        setReal(d.real());
        setDesk(d);
        setStatus("ready");
        void d.heard(track).then((h) => { if (alive) setHeard(h); }, () => {});
      },
      (e: unknown) => {
        if (!alive) return;
        const txt = e instanceof Error && e.message ? e.message : "La piste n'a pas pu être ouverte.";
        setErr(txt);
        setStatus("error");
      },
    );

    return () => {
      alive = false;
      const d = opened ?? deskRef.current;
      deskRef.current = null;
      if (d) {
        try {
          d.stop();
        } catch {
          /* ignore */
        }
        try {
          d.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [first, engine, track]);

  // --- keep the engine in sync with the edited notes ---
  useEffect(() => {
    if (desk) desk.show(notes);
  }, [desk, notes]);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  // --- playhead: rAF loop, line moved through a ref ---
  useEffect(() => {
    if (!desk) return;
    let raf = 0;
    let wasPlaying = false;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const isPlaying = desk.playing();
      if (isPlaying !== wasPlaying) {
        wasPlaying = isPlaying;
        setPlaying(isPlaying);
      }
      const line = playheadRef.current;
      if (!line) return;
      if (!isPlaying) {
        line.setAttribute("opacity", "0");
        return;
      }
      const beat = desk.beat();
      const x = clamp(((beat - view * 4) / (span * 4)) * VB_W, 0, VB_W);
      line.setAttribute("x1", String(x));
      line.setAttribute("x2", String(x));
      line.setAttribute("opacity", "1");
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [desk, view, span]);

  // --- restart playback when the passage changes while playing ---
  useEffect(() => {
    const d = deskRef.current;
    if (d && d.playing()) d.play(view, view + span);
  }, [view, span]);

  const bars = desk ? desk.bars : 0;
  const maxView = Math.max(0, bars - span);
  const grid = aimant ? SNAP_ON : SNAP_OFF;

  // --- pitch window of the current view ---
  const pitchRange = useMemo(() => {
    if (drums) return { lo: 0, hi: 7 };
    const a = view * 4;
    const b = (view + span) * 4;
    let lo = 127;
    let hi = 0;
    let any = false;
    for (const n of notes) {
      if (n.t >= a && n.t < b) {
        any = true;
        if (n.m < lo) lo = n.m;
        if (n.m > hi) hi = n.m;
      }
    }
    if (!any) {
      lo = 48;
      hi = 60;
    }
    lo -= 2;
    hi += 2;
    if (hi - lo < MIN_RANGE) {
      const mid = (lo + hi) / 2;
      lo = Math.round(mid - MIN_RANGE / 2);
      hi = lo + MIN_RANGE;
    }
    lo = Math.max(0, lo);
    hi = Math.min(127, hi);
    return { lo, hi };
  }, [notes, view, span, drums]);

  const range = frozen ?? pitchRange;
  const rows = Math.max(1, range.hi - range.lo + 1);
  const rowH = VB_H / rows;
  const NH = Math.max(6, Math.min(rowH - 2, 14));

  const yOf = (m: number) => (range.hi - m + 0.5) * rowH;
  const mAt = (y: number) => clamp(range.hi - Math.floor(y / rowH), range.lo, range.hi);
  const xAt = (t: number) => ((t - view * 4) / (span * 4)) * VB_W;
  const tAt = (x: number) => view * 4 + (x / VB_W) * span * 4;
  const snapTo = (t: number) => Math.round(t / grid) * grid;
  const clampT = (t: number, d: number) => clamp(t, 0, Math.max(0, bars * 4 - d));

  // --- doubts ---
  const scale = desk?.scale ?? null;
  const doubt = useMemo(
    () => (desk ? doubts(notes, { drums, scale }) : []),
    [desk, notes, drums, scale],
  );
  const badBars = useMemo(() => doubtBars(notes, doubt), [notes, doubt]);
  const badCount = useMemo(
    () => doubt.reduce((total, value) => total + (value >= UNSURE ? 1 : 0), 0),
    [doubt],
  );

  const picked = useMemo(() => inZone(notes, zone && whole ? { ...zone, a: 0, b: Infinity } : zone), [notes, zone, whole]);
  const holes = useMemo(() => gaps([...notes, ...heard.mates], heard.list, 0.35, 2), [notes, heard]); // the stem sounds, nothing is written

  // --- helpers ---
  const pushUndo = (prev: FNote[]) => {
    setUndo((u) => [...u.slice(-(MAX_UNDO - 1)), prev]);
  };

  const commit = (next: FNote[]) => {
    notesRef.current = next;
    setNotes(next);
  };

  const undoOnce = () => {
    if (!undo.length) {
      setMessage("Rien à annuler.");
      return;
    }
    const prev = undo[undo.length - 1];
    setUndo(undo.slice(0, -1));
    commit(prev);
    setSelection(null);
    setMessage("Dernière modification annulée.");
  };

  const hitAt = (x: number, y: number): number => {
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const nx = xAt(n.t);
      const nw = Math.max(2.5, xAt(n.t + n.d) - nx);
      const ny = yOf(n.m) - NH / 2;
      if (x >= nx - 2 && x <= nx + nw + 2 && y >= ny - 1 && y <= ny + NH + 1) return i;
    }
    return -1;
  };

  const eraseAt = (i: number) => {
    const cur = notesRef.current;
    if (!cur[i]) return;
    pushUndo(cur);
    commit(cur.filter((_, k) => k !== i));
    setSelection(null);
  };

  const startGesture = (kind: "move" | "resize", idx: number, x: number, pointerId: number, pushed: boolean, before: FNote[]) => {
    const cur = notesRef.current;
    const n = cur[idx];
    if (!n) return;
    gestRef.current = {
      kind,
      idx,
      x0: x,
      orig: { ...n },
      pitch: n.m,
      pointerId,
      before,
      pushed,
    };
    setFrozen(pitchRange); // freeze the pitch window while dragging
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      /* ignore */
    }
  };

  // --- pointer: add, move, resize, erase ---
  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || status !== "ready") return;
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * VB_W;
    const y = ((e.clientY - r.top) / r.height) * VB_H;
    svg.focus();

    if (picking && e.button === 0) {
      e.preventDefault();
      zoneRef.current = { x, y, id: e.pointerId };
      setFrozen(pitchRange);
      setZone({ a: tAt(x), b: tAt(x), lo: mAt(y), hi: mAt(y) });
      svg.setPointerCapture(e.pointerId);
      return;
    }

    const hit = hitAt(x, y);

    if (e.button === 2) {
      e.preventDefault();
      if (hit >= 0) eraseAt(hit);
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();

    if (hit >= 0) {
      const n = notes[hit];
      const nx = xAt(n.t);
      const nw = Math.max(2.5, xAt(n.t + n.d) - nx);
      const edge = clamp(nw * 0.3, 3, 9);
      const kind: "move" | "resize" = x > nx + nw - edge ? "resize" : "move";
      setSelection(hit);
      startGesture(kind, hit, x, e.pointerId, false, notes);
      return;
    }

    // empty area: create a note, then keep dragging it
    const d = lastRef.current.d;
    const m = mAt(y);
    const t = clampT(snapTo(tAt(x)), d);
    const fresh: FNote = { t, d, m, v: 0.8 };
    const next = sortNotes([...notes, fresh]);
    pushUndo(notes);
    commit(next);
    const idx = next.indexOf(fresh);
    setSelection(idx);
    lastRef.current = { d, m };
    deskRef.current?.ping(m);
    startGesture("move", idx, x, e.pointerId, true, notes);
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const z = zoneRef.current;
    if (z && z.id === e.pointerId && svgRef.current) {
      const box = svgRef.current.getBoundingClientRect();
      const x1 = clamp(((e.clientX - box.left) / box.width) * VB_W, 0, VB_W);
      const y1 = clamp(((e.clientY - box.top) / box.height) * VB_H, 0, VB_H - 1);
      setZone({ a: tAt(Math.min(z.x, x1)), b: tAt(Math.max(z.x, x1)), lo: mAt(Math.max(z.y, y1)), hi: mAt(Math.min(z.y, y1)) });
      return;
    }
    const g = gestRef.current;
    const svg = svgRef.current;
    if (!g || !svg || g.pointerId !== e.pointerId) return;
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * VB_W;
    const y = ((e.clientY - r.top) / r.height) * VB_H;
    const cur = notesRef.current;
    const arr = cur.slice();
    if (!arr[g.idx]) return;
    const dt = ((x - g.x0) / VB_W) * span * 4;

    if (g.kind === "move") {
      const t = clampT(snapTo(g.orig.t + dt), g.orig.d);
      const m = mAt(y);
      arr[g.idx] = { ...g.orig, t, m };
      if (m !== g.pitch) {
        g.pitch = m;
        lastRef.current = { d: g.orig.d, m };
        deskRef.current?.ping(m);
      }
    } else {
      const end = snapTo(g.orig.t + g.orig.d + dt);
      const d = Math.max(MIN_D, end - g.orig.t);
      arr[g.idx] = { ...g.orig, d };
      lastRef.current = { d, m: g.orig.m };
    }
    commit(arr);
  };

  const onPointerUp = (e: RPointerEvent<SVGSVGElement>) => {
    if (zoneRef.current) {
      zoneRef.current = null;
      setFrozen(null);
      return;
    }
    const g = gestRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestRef.current = null;
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setFrozen(null);

    const cur = notesRef.current;
    const moved = cur[g.idx];
    const changed =
      !!moved &&
      (moved.t !== g.orig.t || moved.m !== g.orig.m || moved.d !== g.orig.d);
    if (changed && !g.pushed) pushUndo(g.before);

    const sorted = sortNotes(cur);
    commit(sorted);
    setSelection(moved ? sorted.indexOf(moved) : null);
  };

  const onPointerCancel = (e: RPointerEvent<SVGSVGElement>) => {
    if (zoneRef.current) {
      zoneRef.current = null;
      setFrozen(null);
      return;
    }
    const g = gestRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestRef.current = null;
    setFrozen(null);
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // --- keyboard ---
  const stepSel = (dir: number) => {
    if (!notes.length) return;
    const i =
      selection === null
        ? dir > 0
          ? 0
          : notes.length - 1
        : clamp(selection + dir, 0, notes.length - 1);
    setSelection(i);
    const bar = Math.floor(notes[i].t / 4);
    if (bar < view) setView(clamp(bar, 0, maxView));
    else if (bar >= view + span) setView(clamp(bar - span + 1, 0, maxView));
  };

  const moveSel = (dt: number, dm: number) => {
    if (selection === null || !notes[selection]) return;
    const n = notes[selection];
    const moved: FNote = {
      ...n,
      t: clampT(n.t + dt * grid, n.d),
      m: clamp(n.m + dm, range.lo, range.hi),
    };
    const next = notes.slice();
    next[selection] = moved;
    pushUndo(notes);
    const sorted = sortNotes(next);
    commit(sorted);
    setSelection(sorted.indexOf(moved));
    if (dm !== 0) {
      lastRef.current = { d: moved.d, m: moved.m };
      deskRef.current?.ping(moved.m);
    }
  };

  const changeLen = (delta: number) => {
    if (selection === null || !notes[selection]) return;
    const n = notes[selection];
    const d = Math.max(MIN_D, n.d + delta);
    const next = notes.slice();
    next[selection] = { ...n, d };
    pushUndo(notes);
    commit(next);
    setSelection(selection);
    lastRef.current = { d, m: n.m };
  };

  const eraseSel = () => {
    if (selection === null) return;
    eraseAt(selection);
  };

  const addAtViewStart = () => {
    const m =
      selection !== null && notes[selection]
        ? notes[selection].m
        : clamp(lastRef.current.m, range.lo, range.hi);
    const d = lastRef.current.d;
    const fresh: FNote = { t: clampT(view * 4, d), d, m, v: 0.8 };
    const next = sortNotes([...notes, fresh]);
    pushUndo(notes);
    commit(next);
    setSelection(next.indexOf(fresh));
    lastRef.current = { d, m };
    deskRef.current?.ping(m);
  };

  const onKeyDown = (e: RKeyboardEvent<SVGSVGElement>) => {
    const k = e.key;
    const mod = e.metaKey || e.ctrlKey;

    if (mod && (k === "z" || k === "Z")) {
      e.preventDefault();
      e.stopPropagation();
      undoOnce();
      return;
    }

    const nav = k === "ArrowLeft" || k === "ArrowRight";
    const vert = k === "ArrowUp" || k === "ArrowDown";
    const grow = k === "+" || k === "=";
    const shrink = k === "-" || k === "_";
    const del = k === "Delete" || k === "Backspace";
    const enter = k === "Enter";
    if (!nav && !vert && !grow && !shrink && !del && !enter) return;

    e.preventDefault();
    e.stopPropagation();

    if (nav) {
      const dir = k === "ArrowLeft" ? -1 : 1;
      if (e.shiftKey) moveSel(dir, 0);
      else stepSel(dir);
      return;
    }
    if (vert) {
      if (e.shiftKey) moveSel(0, k === "ArrowUp" ? 1 : -1);
      return;
    }
    if (grow) {
      changeLen(grid);
      return;
    }
    if (shrink) {
      changeLen(-grid);
      return;
    }
    if (del) {
      eraseSel();
      return;
    }
    if (enter) addAtViewStart();
  };

  // --- navigation / playback ---
  const moveView = (dir: number) => {
    setView(clamp(view + dir * span, 0, maxView));
  };

  const changeSpan = (v: 2 | 4 | 8) => {
    setSpan(v);
    setView((cur) => clamp(cur, 0, Math.max(0, bars - v)));
  };

  const togglePlay = () => {
    const d = deskRef.current;
    if (!d) return;
    if (d.playing()) {
      d.stop();
      setPlaying(false);
    } else {
      d.play(view, view + span);
      setPlaying(true);
    }
  };

  const setRealMode = async (on: boolean) => {
    const d = deskRef.current;
    if (!d) return;
    setBusy(true);
    setMessage("Je charge le vrai stem...");
    try {
      await d.setReal(on);
      setMessage(on ? "Tu entends l'original." : "Tu entends le MIDI.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setReal(d.real());
      setBusy(false);
    }
  };

  const nextDoubt = () => {
    if (badBars.length > 0) {
      const from = view + span;
      const target = badBars.find((b) => b >= from) ?? badBars[0];
      if (target !== undefined) {
        setView(clamp(target, 0, maxView));
        const index = notes.findIndex(
          (n, i) =>
            (doubt[i] ?? 0) >= UNSURE && Math.floor(n.t / 4) === target,
        );
        if (index >= 0) setSelection(index);
      }
    }
    setMessage(`${badCount} note(s) douteuse(s) dans le morceau.`);
  };

  // --- passage tools ---
  const doReread = async () => {
    const d = deskRef.current;
    if (!d) return;
    setBusy(true);
    try {
      const a = view * 4;
      const b = (view + span) * 4;
      const before = notes.filter((n) => n.t >= a && n.t < b).length;
      const relues = await d.reread(view, view + span, sens);
      const kept = notes.filter((n) => !(n.t >= a && n.t < b));
      const next = sortNotes([...kept, ...relues]);
      pushUndo(notes);
      commit(next);
      setMessage(`Passage relu : ${relues.length} notes, ${before} avant.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const shiftOctave = (semi: number) => {
    const a = view * 4;
    const b = (view + span) * 4;
    const next = shiftNotes(notes, a, b, semi);
    pushUndo(notes);
    commit(next);
  };

  const eraseDoubtful = () => {
    const a = view * 4;
    const b = (view + span) * 4;
    const kept: FNote[] = [];
    let erased = 0;
    notes.forEach((n, i) => {
      const inPassage = n.t >= a && n.t < b;
      if (inPassage && (doubt[i] ?? 0) >= UNSURE) {
        erased += 1;
      } else {
        kept.push(n);
      }
    });
    if (erased === 0) {
      setMessage("Aucune note douteuse à effacer dans le passage.");
      return;
    }
    pushUndo(notes);
    commit(kept);
    setMessage(`${erased} note(s) effacée(s).`);
  };

  const doCopy = () => {
    if (busy) return;
    if (view - span < 0) {
      setMessage("Pas de passage précédent à recopier.");
      return;
    }
    const cur = notesRef.current;
    const next = copyBars(cur, view - span, view, span);
    pushUndo(cur);
    commit(sortNotes(next));
    setSelection(null);
    setMessage("Le passage précédent a été recopié.");
  };

  const nextHole = () => {
    if (!holes.length) {
      setMessage(heard.list.length ? "Aucun trou : partout où le stem joue, il y a des notes." : "Le niveau de ce stem n'est pas connu : prépare le morceau pour le voir.");
      return;
    }
    const h = holes.find(([a]) => a >= (view + span) * 4) ?? holes[0];
    setView(clamp(Math.floor(h[0] / 4), 0, maxView));
    setMessage(`Trou de la mesure ${Math.floor(h[0] / 4) + 1} : le stem joue, aucune note n'est écrite. Essaie « Plus de notes » puis « Relire ce passage ».`);
  };

  const propose = () => {
    const c = bestCut(notes);
    if (c === null) {
      setMessage("Pas de coupe nette entre aigus et graves dans cette piste : dessine plutôt un cadre.");
      return;
    }
    setWhole(true);
    setZone({ a: 0, b: Infinity, lo: c, hi: 127 });
    setMessage(`Les notes à partir de ${pitchName(c)} sont choisies. Vérifie, puis envoie-les.`);
  };

  const erasePicked = () => {
    pushUndo(notes);
    commit(notes.filter((n) => !picked.has(n)));
    setZone(null);
    setSelection(null);
    setMessage("Notes effacées.");
  };

  // out: the notes chosen go to a new part; otherwise this part goes back into its own
  const rewrite = async (out: boolean) => {
    const d = deskRef.current;
    if (!d || busy) return;
    setBusy(true);
    try {
      if (out) {
        const left = notes.filter((n) => !picked.has(n));
        const to = await d.split(track, left, [...picked]);
        commit(left);
        setSaved(left);
        setHeard(await d.heard(track));
        setUndo([]); // the notes gone are in the other part now
        setZone(null);
        setPicking(false);
        setSelection(null);
        setLeaving(false);
        setMessage(`C'est fait : « ${to} » est une piste à part, avec son fichier.`);
        onSaved();
      } else {
        await d.merge(track, notes);
        onSaved();
        onClose();
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "La séparation a échoué.");
    } finally {
      setBusy(false);
    }
  };

  const doSave = async () => {
    const d = deskRef.current;
    if (!d) return;
    setBusy(true);
    try {
      await d.save(track, notesRef.current);
      const snapshot = notesRef.current;
      setSaved(snapshot);
      setLeaving(false);
      setMessage("Corrections enregistrées : les fichiers MIDI sont à jour.");
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const requestClose = () => {
    const same =
      notes.length === saved.length &&
      notes.every((n, i) => {
        const s = saved[i];
        return (
          s !== undefined &&
          n.t === s.t &&
          n.d === s.d &&
          n.m === s.m &&
          n.v === s.v
        );
      });
    if (same || leaving) {
      onClose();
      return;
    }
    setLeaving(true);
    setMessage("Tes corrections ne sont pas enregistrées. Fermer quand même ?");
  };

  // --- render ---
  return createPortal( // on the page itself: a panel that slides would hold it
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3"
      style={{ background: "oklch(0.08 0.01 230 / 0.78)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Atelier de correction MIDI"
        className="flex max-h-full w-full max-w-5xl flex-col gap-3 overflow-auto rounded-xl border p-4 shadow-2xl"
        style={{ background: COL.panel, borderColor: COL.border, color: COL.text }}
      >
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Correction MIDI — {track}</h2>
          <HwButton label={leaving ? "Fermer sans enregistrer" : "Fermer"} on={leaving} onClick={status === "ready" ? requestClose : onClose} />
        </header>

        {status === "loading" && (
          <p className="py-12 text-center text-sm" style={{ color: COL.dim }}>
            Ouverture…
          </p>
        )}

        {status === "error" && (
          <p role="alert" className="py-10 text-center text-sm" style={{ color: COL.warn }}>
            {err || "Ouverture impossible."}
          </p>
        )}

        {status === "ready" && (
          <>
            {/* bar 1 : navigation, doubts, undo, magnet */}
            <div className="flex flex-wrap items-center gap-2">
              <HwButton
                label="Passage précédent"
                on={false}
                onClick={() => moveView(-1)}
                disabled={view <= 0 || busy}
              />
              <HwButton
                label="Passage suivant"
                on={false}
                onClick={() => moveView(1)}
                disabled={view >= maxView || busy}
              />
              {([2, 4, 8] as const).map((v) => (
                <HwButton
                  key={v}
                  label={`${v} mesures`}
                  on={span === v}
                  onClick={() => changeSpan(v)}
                  disabled={busy}
                />
              ))}
              <HwButton
                label={`Douteux suivant (${badCount})`}
                on={false}
                onClick={nextDoubt}
                disabled={busy}
                title="Aller au prochain passage contenant une note douteuse"
              />
              <HwButton
                label={`Trou suivant (${holes.length})`}
                on={false}
                onClick={nextHole}
                disabled={busy}
                title="Aller au prochain endroit où le stem joue sans aucune note écrite"
              />
              <HwButton
                label="Annuler"
                on={false}
                onClick={undoOnce}
                disabled={!undo.length || busy}
                title="Annuler la dernière modification"
              />
              <HwButton
                label="Aimant"
                on={aimant}
                onClick={() => setAimant((a) => !a)}
                title="Aligner les notes sur le quart de temps"
              />
            </div>

            {/* bar 2 : playback source */}
            <div className="flex flex-wrap items-center gap-2">
              <HwButton
                label={playing ? "Stop" : "Écouter"}
                color={playing ? "oklch(0.62 0.22 27)" : undefined}
                on={playing}
                onClick={togglePlay}
                title="Écouter le passage affiche"
              />
              <HwButton
                label="Original"
                on={real}
                onClick={() => void setRealMode(true)}
                disabled={busy}
                title="Écouter l'enregistrement d'origine"
              />
              <HwButton
                label="MIDI"
                on={!real}
                onClick={() => void setRealMode(false)}
                disabled={busy}
                title="Écouter les notes MIDI corrigées"
              />
            </div>

            {/* bar 3 : tools for the current passage */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: COL.dim }}>
                Ce passage
              </span>
              <span className="text-xs" style={{ color: COL.dim }}>
                Moins de notes
              </span>
              <input
                type="range"
                min={-2}
                max={2}
                step={1}
                value={sens}
                onChange={(e) => setSens(Number(e.target.value))}
                aria-label="Densité de la relecture"
                className="w-28"
                style={{ accentColor: COL.cyan }}
              />
              <span className="text-xs" style={{ color: COL.dim }}>
                Plus de notes
              </span>
              <HwButton
                label="Relire ce passage"
                on={false}
                onClick={() => void doReread()}
                disabled={busy}
                title="Relire ce passage depuis la source audio"
              />
              <HwButton
                label="Octave +"
                on={false}
                onClick={() => shiftOctave(12)}
                disabled={busy || drums}
                title={drums ? "Indisponible pour une piste de batterie" : "Monter d'une octave"}
              />
              <HwButton
                label="Octave -"
                on={false}
                onClick={() => shiftOctave(-12)}
                disabled={busy || drums}
                title={drums ? "Indisponible pour une piste de batterie" : "Descendre d'une octave"}
              />
              <HwButton
                label="Recopier le passage d'avant"
                on={false}
                onClick={doCopy}
                disabled={busy || view < span}
                title="Copier les notes du passage précédent dans celui-ci"
              />
              <HwButton
                label="Effacer les douteuses"
                on={false}
                onClick={eraseDoubtful}
                disabled={busy}
                title="Retirer du passage les notes en orange"
              />
            </div>

            <MidiSplit
              picking={picking}
              onPicking={setPicking}
              whole={whole}
              onWhole={setWhole}
              count={picked.size}
              total={notes.length}
              child={isChild(track)}
              parent={parentOf(track)}
              next={desk?.next(track) ?? ""}
              dirty={notes !== saved}
              busy={busy}
              onPropose={propose}
              onSend={() => void rewrite(true)}
              onErase={erasePicked}
              onClear={() => setZone(null)}
              onMerge={() => void rewrite(false)}
            />

            {/* piano roll */}
            <div className="flex select-none gap-2">
              <div className="w-24 shrink-0">
                <div className="mb-1 h-4" />
                <div className="relative" style={{ height: VB_H }}>
                  {Array.from({ length: rows }, (_, i) => {
                    const m = range.hi - i;
                    const dark = drums ? m % 2 === 1 : BLACK.has(((m % 12) + 12) % 12);
                    return (
                      <span
                        key={i}
                        className="absolute right-2 -translate-y-1/2 whitespace-nowrap font-mono text-[10px] leading-none"
                        style={{ top: (i + 0.5) * rowH, color: dark ? COL.dim : COL.text }}
                      >
                        {drums ? DRUM_NAMES[clamp(m, 0, 7)] : rowH >= 13 || m % 12 === 0 || (rowH >= 6 && m % 12 === 7) ? pitchName(m) : ""}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="relative mb-1 h-4">
                  {Array.from({ length: span }, (_, k) => {
                    const b = view + k;
                    if (b >= bars) return null;
                    return (
                      <span
                        key={k}
                        className="absolute top-0 font-mono text-[10px] leading-none"
                        style={{ left: `${(k / span) * 100}%`, color: COL.dim }}
                      >
                        {b + 1}
                      </span>
                    );
                  })}
                </div>

                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${VB_W} ${VB_H}`}
                  preserveAspectRatio="none"
                  className="block w-full rounded-md"
                  style={{ height: VB_H, touchAction: "none", cursor: "crosshair" }}
                  tabIndex={0}
                  role="application"
                  aria-label={`Piano roll MIDI, mesures ${view + 1} à ${Math.min(bars, view + span)}`}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerCancel}
                  onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={onKeyDown}
                >
                  <rect x={0} y={0} width={VB_W} height={VB_H} fill={COL.bg} />

                  {/* pitch lanes */}
                  {Array.from({ length: rows }, (_, i) => {
                    const m = range.hi - i;
                    const dark = drums ? m % 2 === 1 : BLACK.has(((m % 12) + 12) % 12);
                    return (
                      <rect
                        key={i}
                        x={0}
                        y={i * rowH}
                        width={VB_W}
                        height={rowH}
                        fill={dark ? COL.black : COL.bg}
                      />
                    );
                  })}

                  {/* horizontal pitch lines */}
                  {Array.from({ length: rows + 1 }, (_, i) => (
                    <line
                      key={i}
                      x1={0}
                      x2={VB_W}
                      y1={i * rowH}
                      y2={i * rowH}
                      stroke={COL.line}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                  {/* beat and bar grid */}
                  {Array.from({ length: span * 4 + 1 }, (_, k) => {
                    const x = (k / (span * 4)) * VB_W;
                    const isBar = k % 4 === 0;
                    return (
                      <line
                        key={k}
                        x1={x}
                        x2={x}
                        y1={0}
                        y2={VB_H}
                        stroke={isBar ? COL.bar : COL.line}
                        strokeWidth={isBar ? 1.5 : 0.75}
                        opacity={isBar ? 0.95 : 0.55}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                  {/* the stem sounds, nothing is written */}
                  {holes.map(([a, b]) => {
                    const x0 = clamp(xAt(a), 0, VB_W);
                    const x1 = clamp(xAt(b), 0, VB_W);
                    return x1 > x0 ? <rect key={`hole-${a}`} data-hole="" x={x0} y={0} width={x1 - x0} height={VB_H} fill={COL.orange} opacity={0.14} /> : null;
                  })}
                  {zone && (
                    <rect
                      x={clamp(xAt(whole ? 0 : zone.a), 0, VB_W)}
                      width={Math.max(0, clamp(xAt(whole ? bars * 4 : zone.b), 0, VB_W) - clamp(xAt(whole ? 0 : zone.a), 0, VB_W))}
                      y={clamp((range.hi - zone.hi) * rowH, 0, VB_H)}
                      height={Math.max(0, clamp((range.hi - zone.lo + 1) * rowH, 0, VB_H) - clamp((range.hi - zone.hi) * rowH, 0, VB_H))}
                      fill="none"
                      stroke={COL.sel}
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* notes */}
                  {notes.map((n, i) => {
                    const x = xAt(n.t);
                    const w = Math.max(2.5, xAt(n.t + n.d) - x);
                    if (x > VB_W || x + w < 0) return null;
                    const y = yOf(n.m) - NH / 2;
                    const bad = (doubt[i] ?? 0) >= UNSURE;
                    const sel = selection === i;
                    return (
                      <rect
                        key={`${i}-${n.t}-${n.m}`}
                        x={x}
                        y={y}
                        width={w}
                        height={NH}
                        rx={2}
                        fill={picked.has(n) ? COL.picked : bad ? COL.orange : COL.cyan}
                        stroke={sel ? COL.sel : "none"}
                        strokeWidth={sel ? 2 : 0}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                  {/* playhead, moved by rAF */}
                  <line
                    ref={playheadRef}
                    x1={0}
                    x2={0}
                    y1={0}
                    y2={VB_H}
                    stroke={COL.sel}
                    strokeWidth={2}
                    opacity={0}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p
                role="status"
                aria-live="polite"
                className="min-h-4 text-xs"
                style={{ color: COL.dim }}
              >
                {message}
              </p>
              <div className="flex gap-2">
                <button type="button" className="hw-go min-h-10 px-4 text-[13px]" disabled={busy} title="Réécrire les fichiers MIDI de ce morceau avec tes corrections" onClick={() => void doSave()}>
                  Enregistrer mes corrections
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
