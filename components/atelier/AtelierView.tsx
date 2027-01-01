"use client";

import { Glyph } from "../Icons";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { HwKnob as Knob } from "../hw/HwKnob";
import { SourcePanel } from "./SourcePanel";
import { BankPanel } from "./BankPanel";
import { SessionStrip } from "./SessionStrip";
import { WaveEditor } from "./WaveEditor";
import { EditTools } from "./EditTools";
import { AtelierStems } from "./AtelierStems";
import { AvaStudio } from "../studio/AceStudio";
import { CellWorkshop } from "./CellWorkshop";
import { SavedCellsPanel } from "./SavedCellsPanel";
import { soundBank } from "@/lib/audio/soundBankRuntime";
import type { SoundMeta } from "@/lib/soundBank";
import { MiniKeys } from "./MiniKeys";
import { Previewer, SampleKeys } from "@/lib/atelier/players";
import { StemMixer } from "@/lib/atelier/stemMixer";
import { loadStemsByHash, separateStems } from "@/lib/atelier/separate";
import { FREE_MEMORY_EVENT } from "@/lib/memory";
import { addToBank } from "@/lib/atelier/bank";
import * as ed from "@/lib/atelier/edit";
import { downloadBlob } from "@/lib/atelier/download";
import { DJEngine, encodeWav } from "@/lib/audio/engine";
import { detectBPM } from "@/lib/audio/bpm";
import { detectKey } from "@/lib/audio/key";
import {
  DEFAULT_CTL,
  KIND_FR,
  STEM_FR,
  type Region,
  type SoundKind,
  type StemModel,
  type WorkSample,
} from "@/lib/atelier/types";

const COLOR = "var(--sk-led)";

function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export type AtelierMode = "cells" | "tracks" | "ace";
const ATELIER_MODE_KEY = "djsynth.atelier.mode.v1";

function readAtelierMode(fallback: AtelierMode): AtelierMode {
  try {
    const v = localStorage.getItem(ATELIER_MODE_KEY);
    if (v === "cells" || v === "tracks" || v === "ace") return v;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function AtelierView({
  engine,
  active,
  onLibrary,
  modeSignal,
  machine,
  onMachine,
  onModeChange,
}: {
  engine: DJEngine;
  active: boolean;
  onLibrary: () => void;
  machine?: ReactNode; // an instrument with its whole panel, over the studio
  onMachine?: (key: string | null) => void;
  modeSignal?: { mode: AtelierMode; seq: number } | null;
  onModeChange?: (mode: AtelierMode) => void;
}) {
  const [preview] = useState(() => new Previewer(engine.ctx, engine.masterIn));
  const [keys] = useState(() => new SampleKeys(engine.ctx, engine.masterIn));
  const [mixer] = useState(() => new StemMixer(engine.ctx, engine.masterIn));
  const [sounds, setSounds] = useState<WorkSample[]>([]);
  const [curId, setCurId] = useState<string | null>(null);
  const [sel, setSel] = useState<Region | null>(null);
  const [cursor, setCursor] = useState(0);
  const [loop, setLoop] = useState(false);
  const [listen, setListen] = useState<"mix" | "orig">("mix");
  const [playing, setPlaying] = useState<"none" | "orig" | "mix">("none");
  const [busy, setBusy] = useState("");
  const [sourceOpen, setSourceOpen] = useState(true);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [stemUndo, setStemUndo] = useState<Record<string, AudioBuffer>>({}); // one undo step per stem, key "soundId:index"
  const [bankVersion, setBankVersion] = useState(0);
  const [sens, setSens] = useState(0.5);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [sep, setSep] = useState<{ id: string; pct: number | null; phase: string } | null>(null);
  const [model, setModel] = useState<StemModel>("htdemucs");
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [mode, setModeState] = useState<AtelierMode>(() => modeSignal?.mode ?? readAtelierMode("ace"));
  const setMode = useCallback((next: AtelierMode) => {
    setModeState(next);
    onModeChange?.(next);
    try {
      localStorage.setItem(ATELIER_MODE_KEY, next);
    } catch {
      /* ignore */
    }
  }, [onModeChange]);
  const lastModeSeq = useRef(modeSignal?.seq ?? 0);
  useEffect(() => {
    if (!modeSignal || modeSignal.seq === lastModeSeq.current) return;
    lastModeSeq.current = modeSignal.seq;
    setMode(modeSignal.mode);
  }, [modeSignal, setMode]);
  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);
  const sepAbort = useRef<AbortController | null>(null);
  const curRef = useRef<WorkSample | null>(null);
  const noteTimer = useRef<NodeJS.Timeout | null>(null);

  const cur = sounds.find((s) => s.id === curId) ?? null;
  const curBpm = cur?.bpm;
  // RÉPÈTE / ARP / ÉCHO of the keyboard follow the tempo of the open sound
  useEffect(() => {
    if (curBpm) keys.setLive({ bpm: curBpm });
  }, [keys, curBpm]);
  const hasStems = !!cur?.stems?.length;
  const useMix = hasStems && listen === "mix";
  const marks = cur ? sounds.filter((s) => s.from === cur.name).map((s) => s.at ?? 0) : [];

  useEffect(() => {
    curRef.current = cur;
  });

  useEffect(() => {
    const h = () => {
      setSounds((prev) => prev.map((s) => (s.id === curRef.current?.id ? { ...s, undo: undefined } : { ...s, undo: undefined, stems: s.stemHash ? undefined : s.stems })));
      setStemUndo({});
      setNote("Mémoire libérée : historique d'annulation et stems inactifs relâchés");
    };
    window.addEventListener(FREE_MEMORY_EVENT, h);
    return () => window.removeEventListener(FREE_MEMORY_EVENT, h);
  }, []);

  const editStem = async (i: number, label: string, run: (buf: AudioBuffer) => Promise<AudioBuffer> | AudioBuffer) => {
    const s = curRef.current;
    if (!s?.stems?.[i]) return;
    const stem = s.stems[i];
    try {
      stopAll();
      setBusy(`${label}…`);
      const buf = await run(stem.buf);
      if (buf.length !== stem.buf.length) throw new Error("length"); // a stem must keep its length to stay in sync
      setStemUndo((u) => ({ ...u, [`${s.id}:${i}`]: stem.buf }));
      update(s.id, { stems: s.stems.map((x, k) => (k === i ? { ...x, buf } : x)), stemHash: undefined });
      setNote(`${label} appliqué`);
    } catch {
      setErr(`${label} impossible`);
    } finally {
      setBusy("");
    }
  };

  const undoStem = (i: number) => {
    const s = curRef.current;
    if (!s) return;
    const key = `${s.id}:${i}`;
    if (stemUndo[key] && s.stems) {
      update(s.id, { stems: s.stems.map((x, k) => (k === i ? { ...x, buf: stemUndo[key] } : x)), stemHash: undefined });
      setStemUndo((u) => {
        const rest = { ...u };
        delete rest[key];
        return rest;
      });
      setNote("Retour en arrière sur le stem");
    }
  };

  const canUndoStem = (i: number) => !!(cur && stemUndo[`${cur.id}:${i}`]);

  useEffect(() => {
    const interval = setInterval(() => {
      const p = mixer.playing ? "mix" : preview.playing ? "orig" : "none";
      setPlaying((x) => (x === p ? x : p));
    }, 200);
    return () => clearInterval(interval);
  }, [mixer, preview]);

  useEffect(() => {
    const c = curRef.current;
    mixer.load(c?.stems ?? [], c?.ctls ?? [], c?.bpm ?? 0);
  }, [mixer, cur?.stems, curId]);

  useEffect(() => {
    if (active) return;
    preview.stop();
    mixer.stop();
    keys.allOff();
  }, [active, preview, mixer, keys]);

  useEffect(() => {
    return () => {
      preview.stop();
      keys.allOff();
      mixer.dispose();
      sepAbort.current?.abort();
    };
  }, [preview, keys, mixer]);

  const playhead = useCallback(() => {
    return mixer.playing ? mixer.position() : preview.playing ? preview.position() : null;
  }, [mixer, preview]);

  const stopAll = () => {
    preview.stop();
    mixer.stop();
    setPlaying("none");
  };

  const addSound = (
    p: {
      name: string;
      buf: AudioBuffer;
      kind: SoundKind;
      from?: string;
      bpm?: number;
      key?: string;
      offset?: number;
      at?: number;
      info?: { label: string; value: string }[];
    },
    select = true
  ): WorkSample => {
    const bpm = p.buf.duration >= 4 ? p.bpm || detectBPM(p.buf) : p.bpm ?? 0;
    const key = p.buf.duration >= 4 ? detectKey(p.buf) : null;
    const offset = p.offset ?? (ed.onsets(p.buf, 0.5)[0] ?? 0);
    const sound: WorkSample = {
      id: newId(),
      name: p.name,
      buf: p.buf,
      kind: p.kind,
      from: p.from ?? "",
      bpm,
      key: p.key ?? (key ? `${key.camelot} · ${key.name}` : ""),
      offset,
      at: p.at,
      info: p.info,
    };
    setSounds((prev) => [...prev, sound]);
      if (select) {
        setSourceOpen(false);
      releaseOthers(sound.id);
      stopAll();
      setCurId(sound.id);
      setSel(null);
      setCursor(0);
    }
    return sound;
  };

  const update = (id: string, patch: Partial<WorkSample>) => {
    setSounds((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const openBytes = async (name: string, bytes: ArrayBuffer, info?: { label: string; value: string }[]) => {
    try {
      setBusy("Décodage…");
      const buf = await engine.ctx.decodeAudioData(bytes);
      addSound({ name, buf, kind: "track", info });
    } catch {
      setErr("Décodage impossible");
    } finally {
      setBusy("");
    }
  };

  const openBuffer = async (name: string, buf: AudioBuffer, bpm: number) => {
    addSound({ name, buf, kind: "track", bpm });
  };

  const openBank = (buf: AudioBuffer, item: { name: string; from: string; bpm: number; key: string }) => {
    addSound({ name: item.name, buf, kind: "bank", from: item.from, bpm: item.bpm, key: item.key });
  };

  const [cellStem, setCellStem] = useState<Record<string, string>>({});
  const [cellId, setCellId] = useState<Record<string, string>>({}); // work sound id -> the saved cell it was opened from

  const openCell = (buf: AudioBuffer, meta: SoundMeta) => {
  const s = addSound({
    name: meta.name,
    buf,
    kind: "sample",
    from: `Cellule · ${STEM_FR[meta.stem] ?? meta.stem}`,
    bpm: meta.bpm,
    info: [{ label: "Cellule", value: `${STEM_FR[meta.stem] ?? meta.stem} · ${meta.kind === "loop" ? meta.bars + " mes." : "coup"}` }]
  });
  setCellStem((m) => ({ ...m, [s.id]: meta.stem }));
  setCellId((m) => ({ ...m, [s.id]: meta.id }));
  setNote(`Cellule ouverte : ${meta.name}`);
  };

  const bufToCells = async (buf: AudioBuffer, name: string, stem: string, bpmIn: number, replaceId?: string) => {
  const bpm = bpmIn > 0 ? bpmIn : 120;
  const barSec = 240 / bpm;
  const kind = buf.duration >= barSec * 0.9 ? "loop" : "shot";
  const bars = Math.max(1, Math.round(buf.duration / barSec));
  const channels: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    channels.push(new Float32Array(buf.getChannelData(c)));
  }
  setBusy("Rangement…");
  try {
    const m = await soundBank(engine).save({
      name,
      kind,
      stem,
      bars,
      bpm,
      sampleRate: buf.sampleRate,
      channels
    });
    if (m) {
      if (replaceId) {
        const bank = soundBank(engine);
        const oldName = bank.metas.find((x) => x.id === replaceId)?.name;
        await bank.remove(replaceId);
        if (oldName) await bank.rename(m.id, oldName);
        setNote(`Cellule remplacée : ${oldName ?? m.name}`);
      } else {
        setNote(`Rangé dans les cellules : ${m.name} (Atelier > Cellules sauvées, Stem Sample Pad)`);
      }
      return m;
    } else {
      setErr("Rangement impossible");
      return null;
    }
  } catch {
    setErr("Rangement impossible");
    return null;
  } finally {
    setBusy("");
  }
  };
  const saveToCells = async (replace = false) => {
  if (!cur || busy) return;
  const curRef = cur;
  const nameLower = curRef.name.toLowerCase();
  let stem = cellStem[curRef.id];
  if (!stem) {
    if (nameLower.includes("batterie") || nameLower.includes("drum")) stem = "drums";
    else if (nameLower.includes("basse") || nameLower.includes("bass")) stem = "bass";
    else if (nameLower.includes("voix") || nameLower.includes("vocal")) stem = "vocals";
    else if (nameLower.includes("guitare") || nameLower.includes("guitar")) stem = "guitar";
    else if (nameLower.includes("piano")) stem = "piano";
    else stem = "other";
  }
  const m = await bufToCells(part(), partName(), stem, curRef.bpm, replace ? cellId[curRef.id] : undefined);
  if (replace && m) {
    setCellId((prev) => ({ ...prev, [curRef.id]: m.id }));
  }
  };

  const toZone = (buf: AudioBuffer, name: string) => {
    keys.addZone(buf, name);
    setNote(`Zone ajoutée : ${name}`);
  };

  const toKeys = (buf: AudioBuffer, name: string) => {
    keys.setSample(buf, name);
    setNote("Chargé dans le clavier");
  };

  // Sounds that are not open drop their undo copies and, when the server still
  // holds their stems (stemHash), their decoded stems: they reload on reopen.
  const releaseOthers = (keepId: string | null) => {
    setSounds((prev) => prev.map((s) => (s.id === keepId ? s : { ...s, undo: undefined, stems: s.stemHash ? undefined : s.stems })));
    setStemUndo((u) => Object.fromEntries(Object.entries(u).filter(([k]) => k.startsWith(`${keepId}:`))));
  };

  const reloadStems = async (s: WorkSample) => {
    if (!s.stemHash || !s.stemModel || !s.stemNames?.length) return;
    try {
      setBusy("Rechargement des stems…");
      const stems = await loadStemsByHash(engine.ctx, s.stemHash, s.stemModel, s.stemNames);
      update(s.id, { stems });
    } catch {
      setErr("Stems indisponibles : relance la séparation");
      update(s.id, { stemHash: undefined, stemNames: undefined, ctls: undefined });
    } finally {
      setBusy("");
    }
  };

    const select = (id: string) => {
      setSourceOpen(false);
    releaseOthers(id);
    stopAll();
    setCurId(id);
    setSel(null);
    setCursor(0);
    const cible = sounds.find((s) => s.id === id);
    if (cible && !cible.stems && cible.stemHash) {
      void reloadStems(cible);
    }
  };

  const remove = (id: string) => {
    if (curId === id) {
      stopAll();
      setCurId(null);
    }
    setSounds((prev) => prev.filter((s) => s.id !== id));
  };

  const clearAll = () => {
    stopAll();
    setSounds([]);
    setCurId(null);
  };

  const playChip = (s: WorkSample) => {
    mixer.stop();
    preview.play(s.buf);
    setPlaying("orig");
  };

  const play = (from = cursor) => {
    if (!cur) return;
    preview.stop();
    mixer.stop();
    if (useMix) {
      mixer.play(from, sel, loop);
      setPlaying("mix");
    } else {
      preview.play(cur.buf, sel ? sel.a : from, sel ? sel.b : cur.buf.duration, loop);
      setPlaying("orig");
    }
  };

  const playFrom = (from: number, region: Region | null, lp: boolean, only: number | null) => {
    preview.stop();
    mixer.play(from, region, lp, only);
    setPlaying("mix");
  };

  const seek = (t: number) => {
    setCursor(t);
    if (playing !== "none") play(t);
  };

  const apply = async (label: string, run: () => Promise<{ buf: AudioBuffer; sel?: Region | null; bpm?: number }>) => {
    if (!cur) return;
    try {
      stopAll();
      setBusy(`${label}…`);
      const res = await run();
      update(cur.id, {
        buf: res.buf,
        bpm: res.bpm ?? cur.bpm,
        undo: [{ buf: cur.buf, bpm: cur.bpm }, ...(cur.undo ?? [])].slice(0, 3),
        stems: undefined,
        ctls: undefined,
        stemModel: undefined,
      });
      if (res.sel !== undefined) setSel(res.sel);
      if (cur.stems) setNote("Le son a changé : sépare-le à nouveau pour retrouver ses stems.");
    } catch {
      setErr(`${label} impossible`);
    } finally {
      setBusy("");
    }
  };

  const undoLast = () => {
    if (!cur || !cur.undo?.length) return;
    const [last, ...rest] = cur.undo;
    update(cur.id, {
      buf: last.buf,
      bpm: last.bpm,
      undo: rest,
      stems: undefined,
      stemHash: undefined,
      stemNames: undefined,
      ctls: undefined,
      stemModel: undefined,
    });
  };

  const exportSound = async (fmt: "wav" | "mp3") => {
    if (!cur) return;
    try {
      const buf = sel ? ed.slice(cur.buf, sel) : cur.buf;
      if (fmt === "wav") {
        downloadBlob(encodeWav(buf, 24), `${cur.name}${sel ? "-selection" : ""}.wav`);
      } else {
        setBusy("Encodage MP3…");
        const res = await fetch("/api/audio/mp3", {
          method: "POST",
          body: encodeWav(buf, 16),
        });
        if (!res.ok) throw new Error("Export MP3 impossible");
        downloadBlob(await res.blob(), `${cur.name}${sel ? "-selection" : ""}.mp3`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Export impossible");
    } finally {
      setBusy("");
    }
  };

  const part = () => (sel ? ed.slice(cur!.buf, sel) : cur!.buf);
  const partName = () => `${cur!.name}${sel ? " (sélection)" : ""}`;

  const addSample = () => {
    if (!cur || !sel) return;
    const n = sounds.filter((s) => s.from === cur.name).length + 1;
    addSound(
      {
        name: `${cur.name} ${n}`,
        buf: ed.slice(cur.buf, sel),
        kind: "sample",
        from: cur.name,
        bpm: cur.bpm,
        key: cur.key,
        offset: 0,
        at: sel.a,
      },
      false
    );
    setNote("Sample ajouté à la session");
  };

  const sliceBars = (bars: number) => {
    if (!cur || cur.bpm <= 0) return;
    const regions = ed.barRegions(cur.buf.duration, cur.bpm, sel ? sel.a : cur.offset, bars).slice(0, 64);
    regions.forEach((r, i) => {
      addSound(
        {
          name: `${cur.name} ${i + 1}`,
          buf: ed.slice(cur.buf, r),
          kind: "sample",
          from: cur.name,
          bpm: cur.bpm,
          key: cur.key,
          offset: 0,
          at: r.a,
        },
        false
      );
    });
    setNote(`${regions.length} samples ajoutés à la session`);
  };

  const addOnsets = () => {
    if (!cur) return;
    const onsets = ed.onsets(cur.buf, sens);
    const regions: Region[] = [];
    for (let i = 0; i < onsets.length; i++) {
      regions.push({ a: onsets[i], b: i === onsets.length - 1 ? cur.buf.duration : onsets[i + 1] });
    }
    regions.filter(r => r.b - r.a >= 0.05 && r.b - r.a <= 64).slice(0, 64).forEach((r, i) => {
      addSound(
        {
          name: `${cur.name} ${i + 1}`,
          buf: ed.slice(cur.buf, r),
          kind: "sample",
          from: cur.name,
          bpm: cur.bpm,
          key: cur.key,
          offset: 0,
          at: r.a,
        },
        false
      );
    });
    setNote(`${regions.length} samples ajoutés à la session`);
  };

  const separate = async () => {
    if (sep || !cur) return;
    try {
      stopAll();
      // a selection is separated on its own: it becomes a new sound and only that part gets stems
      const target = sel
        ? addSound({ name: `${cur.name} · extrait`, buf: ed.slice(cur.buf, sel), kind: "sample", from: cur.name, bpm: cur.bpm, key: cur.key, offset: cur.offset, at: sel.a }, true)
        : cur;
      const id = target.id;
      const ac = new AbortController();
      sepAbort.current = ac;
      setSep({ id, pct: 0, phase: "Préparation" });
      const { hash, stems } = await separateStems(
        engine.ctx,
        target.buf,
        model,
        ac.signal,
        (pct) => setSep((s) => (s && s.id === id ? { ...s, pct } : s)),
        (phase) => setSep((s) => (s && s.id === id ? { ...s, phase } : s))
      );
      update(id, { stems, stemHash: hash, stemNames: stems.map((s) => s.name), stemModel: model, ctls: stems.map(() => DEFAULT_CTL) });
      setListen("mix");
      setNote(sel ? "Stems de la sélection prêts." : "Stems prêts : chaque piste se règle comme sur les platines.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setErr(e instanceof Error ? e.message : "Séparation impossible");
      }
    } finally {
      setSep(null);
      sepAbort.current = null;
    }
  };

  // RENFORCER: separate one stem again and keep only its own part — what bled in
  // from the other instruments is dropped. The other stems are left as they are;
  // ↶ (stem undo) brings the previous version back.
  const reinforceStem = async (i: number) => {
    const s = curRef.current;
    const stem = s?.stems?.[i];
    if (!s || !stem || sep) return;
    const name = stem.name;
    // guitar / piano only exist in the 6-stem model; the 4-stem one keeps "other" whole
    const m: StemModel = name === "guitar" || name === "piano" ? "htdemucs_6s" : "htdemucs";
    const ac = new AbortController();
    sepAbort.current = ac;
    try {
      stopAll();
      setSep({ id: s.id, pct: 0, phase: `Renforcement ${name}` });
      const { stems } = await separateStems(
        engine.ctx,
        stem.buf,
        m,
        ac.signal,
        (pct) => setSep((x) => (x && x.id === s.id ? { ...x, pct } : x)),
        (phase) => setSep((x) => (x && x.id === s.id ? { ...x, phase: `Renforcement ${name} · ${phase}` } : x))
      );
      const clean = stems.find((x) => x.name === name);
      if (!clean) throw new Error(`Le modèle ne rend pas de piste « ${name} »`);
      // same length and channels as before, so the stem stays in sync with the others
      const buf = engine.ctx.createBuffer(stem.buf.numberOfChannels, stem.buf.length, stem.buf.sampleRate);
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const src = clean.buf.getChannelData(Math.min(ch, clean.buf.numberOfChannels - 1));
        buf.copyToChannel(src.subarray(0, buf.length), ch);
      }
      const now = curRef.current;
      if (!now?.stems || now.id !== s.id) return;
      setStemUndo((u) => ({ ...u, [`${s.id}:${i}`]: stem.buf }));
      update(s.id, { stems: now.stems.map((x, k) => (k === i ? { ...x, buf } : x)), stemHash: undefined });
      setNote(`Stem ${name} renforcé — ↶ pour revenir`);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setErr(e instanceof Error ? e.message : "Renforcement impossible");
      }
    } finally {
      setSep(null);
      sepAbort.current = null;
    }
  };

  const cancelSep = () => {
    sepAbort.current?.abort();
  };

  const saveToBank = async () => {
    if (!cur || busy) return;
    try {
      setBusy("Sauvegarde…");
      await addToBank(encodeWav(part(), 24), {
        name: partName(),
        kind: cur.kind === "stem" ? "stem" : "sample",
        from: cur.from || cur.name,
        bpm: cur.bpm,
        key: cur.key,
        dur: part().duration,
        tags: "",
      });
      setSavedIds((prev) => new Set(prev).add(cur.id));
      setBankVersion((v) => v + 1);
      setNote("Sauvé dans la banque");
    } catch {
      setErr("Sauvegarde impossible");
    } finally {
      setBusy("");
    }
  };

  const loadToDeck = async (side: "A" | "B") => {
    if (!cur) return;
    try {
      const bytes = await encodeWav(part(), 16).arrayBuffer();
      await (side === "A" ? engine.deckA : engine.deckB).load(bytes, partName());
      setNote(`Chargé sur la platine ${side}`);
    } catch {
      setErr(`Chargement sur platine ${side} impossible`);
    }
  };

  const loadToSampler = () => {
    if (!cur) return;
    engine.superSampler.setSource(part(), partName());
    setNote("Chargé dans le Super Sampler");
  };

  const pauseDecks = () => {
    engine.deckA.pause();
    engine.deckB.pause();
  };

  useEffect(() => {
    if (note) {
      noteTimer.current = setTimeout(() => setNote(""), 3000);
      return () => clearTimeout(noteTimer.current!);
    }
  }, [note]);

  return (
    <div className={mode === "ace" ? "flex flex-col gap-2.5 pb-4" : "flex flex-col gap-3 pb-[260px]"}>
      {/* Unified AVA Music Studio workspace bar containing Studio Multipiste, Morceaux & Stems, and Cellules sauvées */}
      {mode !== "ace" && <div className="hw-panel flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-baseline gap-2">
            <h1 className="page-title text-white">AVA Studio</h1>
          </div>
          <div role="tablist" aria-label="Outils AVA Music Studio" className="prep-seg inline-flex">
            {([
              ["ace", "Studio"],
              ["tracks", "Morceaux et stems"],
              ["cells", "Cellules sauvées"],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mode === k}
                onClick={() => setMode(k)}
                className="px-3 text-xs font-bold"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {(engine.deckA.playing || engine.deckB.playing) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-warn">
            <span>Platine active en arrière-plan</span>
            <button type="button" className="hw-btn px-2 text-xs" onClick={pauseDecks}>Pause platines</button>
          </div>
        )}
      </div>}

      {mode === "ace" && <AvaStudio onView={setMode} engine={engine} active={active && mode === "ace"} machine={machine} onMachine={onMachine ?? (() => undefined)} onLibraryChange={onLibrary} onOpen={(name, buf, bpm) => { setMode("tracks"); void openBuffer(name, buf, bpm); }} />}
      {mode === "tracks" ? (<>
      <SourcePanel
        active={active}
        cur={cur}
        open={sourceOpen}
        onToggle={() => setSourceOpen((o) => !o)}
        engine={engine}
        color={COLOR}
        busy={!!busy || !!sep}
        onOpenBytes={openBytes}
        onOpenBuffer={openBuffer}
        cells={<SavedCellsPanel engine={engine} preview={preview} color={COLOR} onOpen={openCell} />}
        bank={
          <BankPanel
            engine={engine}
            version={bankVersion}
            onChanged={() => setBankVersion((v) => v + 1)}
            toKeys={toKeys}
            preview={preview}
            color={COLOR}
            onOpen={openBank}
          />
        }
      />

      {(busy || err || note) && (
        <div className="flex items-center gap-2">
          {busy && (
            <div className="flex-1 rounded bg-neutral-800 px-2 py-1 text-[11px]" style={{ color: COLOR }}>
              {busy}
            </div>
          )}
          {err && (
            <div className="flex-1 rounded bg-bad/20 px-2 py-1 text-[11px] text-bad">
              {err}
              <button className="hw-flat ml-2" onClick={() => setErr("")}>
                ×
              </button>
            </div>
          )}
          {note && <div className="flex-1 text-[11px] text-ok">{note}</div>}
        </div>
      )}

      <SessionStrip
        sounds={sounds}
        curId={curId}
        savedIds={savedIds}
        color={COLOR}
        onSelect={select}
        onRemove={remove}
        onPlay={playChip}
        onClear={clearAll}
      />

      {cur ? (
        <div className="hw-panel flex flex-col gap-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-[12px] font-bold" style={{ color: COLOR }}>
              2 · Son
            </div>
            <input
              type="text"
              value={cur.name}
              onChange={(e) => update(cur.id, { name: e.target.value })}
              className="prep-input px-2 text-[12px]"
              style={{ color: COLOR }}
            />
            <div className="hw-btn px-1.5">{KIND_FR[cur.kind]}</div>
            {cur.from && <div className="text-[10px] text-neutral-400">de {cur.from}</div>}
            <div className="text-[10px] text-neutral-400">
              {Math.floor(cur.buf.duration / 60)
                .toString()
                .padStart(2, "0")}
              :{Math.floor(cur.buf.duration % 60)
                .toString()
                .padStart(2, "0")}
              .{Math.floor((cur.buf.duration % 1) * 10)}
            </div>
            <div className="flex items-center gap-1">
              <div className="text-[10px] text-neutral-400">BPM</div>
              <input
                key={`${cur.id}-${cur.bpm}`}
                type="number"
                defaultValue={cur.bpm ? cur.bpm.toFixed(1) : ""}
                placeholder="?"
                min={40}
                max={240}
                step={0.1}
                className="prep-input px-2 text-[12px] w-16"
                onBlur={(e) => {
                  const v = parseFloat(e.currentTarget.value);
                  if (Number.isFinite(v) && v >= 40 && v <= 240) update(cur.id, { bpm: v });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
              />
            </div>
            {cur.key && <div className="text-[10px] text-neutral-400">{cur.key}</div>}
            {cur.info && (
              <button
                className="hw-btn px-2"
                onClick={() => setInfoOpen((x) => !x)}
              >
                INFOS {infoOpen ? "▴" : "▾"}
              </button>
            )}
            <div className="ml-auto text-[10px] text-neutral-400">
              {playhead() !== null
                ? `${Math.floor(playhead()! / 60)
                    .toString()
                    .padStart(2, "0")}:${Math.floor(playhead()! % 60)
                    .toString()
                    .padStart(2, "0")}.${Math.floor((playhead()! % 1) * 10)}`
                : `${Math.floor(cursor / 60)
                    .toString()
                    .padStart(2, "0")}:${Math.floor(cursor % 60)
                    .toString()
                    .padStart(2, "0")}.${Math.floor((cursor % 1) * 10)}`}
              {sel && (
                <span className="ml-1">
                  · {Math.floor((sel.b - sel.a) / 60)
                    .toString()
                    .padStart(2, "0")}:{Math.floor((sel.b - sel.a) % 60)
                    .toString()
                    .padStart(2, "0")}.{Math.floor(((sel.b - sel.a) % 1) * 10)}
                </span>
              )}
            </div>
          </div>

          {infoOpen && cur.info && (
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[10px]">
              {cur.info.map((item) => (
                <Fragment key={item.label}>
                  <div className="text-neutral-400">{item.label}</div>
                  <div className="break-all">{item.value}</div>
                </Fragment>
              ))}
            </div>
          )}

          <WaveEditor
            buf={cur.buf}
            sel={sel}
            onSel={setSel}
            onSeek={seek}
            playhead={playhead}
            grid={cur.bpm > 0 ? { bpm: cur.bpm, offset: cur.offset } : null}
            marks={marks}
            color={COLOR}
            height={140}
          />
          <div className="text-[10px] text-neutral-500">
            Clic : placer la lecture · glisser : sélectionner (les actions portent alors sur la sélection).
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              className={`hw-btn px-2 ${playing !== "none" ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: playing !== "none" ? COLOR : undefined }}
              onClick={() => (playing !== "none" ? stopAll() : play())}
            >
              {playing !== "none" ? <><Glyph k="stop" /> Stop</> : "Lire"}
            </button>
            <button
              className={`hw-btn px-2 ${loop ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: loop ? COLOR : undefined }}
              onClick={() => setLoop((x) => !x)}
            >
              Boucle
            </button>
            {hasStems && (
              <>
                <div className="text-[10px] text-neutral-400">Écoute</div>
                <button
                  className={`hw-btn px-2 ${listen === "mix" ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: listen === "mix" ? COLOR : undefined }}
                  onClick={() => {
                    stopAll();
                    setListen("mix");
                  }}
                >
                  Stems
                </button>
                <button
                  className={`hw-btn px-2 ${listen === "orig" ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: listen === "orig" ? COLOR : undefined }}
                  onClick={() => {
                    stopAll();
                    setListen("orig");
                  }}
                >
                  Original
                </button>
              </>
            )}
            {mixer.busy && <div className="text-[10px] text-neutral-400">Calcul…</div>}
          </div>

          <div className="hw-recess flex flex-wrap items-center gap-1.5 p-1.5">
            <button
              className="hw-btn px-2"
              onClick={addSample}
              disabled={!sel}
            >
              + Sample
            </button>
            {cur.bpm > 0 && (
              <>
                <div className="text-[10px] text-neutral-400">Découper</div>
                <button className="hw-btn px-2" onClick={() => sliceBars(1)}>
                  1
                </button>
                <button className="hw-btn px-2" onClick={() => sliceBars(2)}>
                  2
                </button>
                <button className="hw-btn px-2" onClick={() => sliceBars(4)}>
                  4
                </button>
                <button className="hw-btn px-2" onClick={() => sliceBars(8)}>
                  8
                </button>
                <div className="text-[10px] text-neutral-400">Mesures</div>
              </>
            )}
            <button className="hw-btn px-2" onClick={addOnsets}>
              Attaques
            </button>
            <Knob
              label="Sensibilité"
              value={sens}
              min={0}
              max={1}
              defaultValue={0.5}
              onChange={setSens}
              color={COLOR}
              size={32}
            />
            <span className="mx-1 h-6 w-px bg-white/10" />
            <button
              className={`hw-btn px-2 ${model === "htdemucs" ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: model === "htdemucs" ? COLOR : undefined }}
              onClick={() => setModel("htdemucs")}
              disabled={!!sep}
            >
              4 Pistes
            </button>
            <button
              className={`hw-btn px-2 ${model === "fission" ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: model === "fission" ? COLOR : undefined }}
              onClick={() => setModel("fission")}
              disabled={!!sep}
              title="Stem Fission de Meta : 4 pistes, à peu près la durée du morceau"
            >
              4 Fission
            </button>
            <button
              className={`hw-btn px-2 ${model === "htdemucs_6s" ? "hw-btn-on" : ""}`}
              style={{ ["--led" as string]: model === "htdemucs_6s" ? COLOR : undefined }}
              onClick={() => setModel("htdemucs_6s")}
              disabled={!!sep}
            >
              6 Pistes
            </button>
            {sep ? (
              <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold" style={{ color: COLOR }}>{sep.phase}</span>
                  <span className="text-neutral-400">{sep.pct == null ? "en file d'attente" : `${Math.round(sep.pct)} %`}</span>
                </div>
                <div className="hw-well h-1.5 overflow-hidden">
                  <div
                    className={`h-full ${sep.pct == null ? "animate-pulse" : ""}`}
                    style={{ width: sep.pct == null ? "100%" : `${sep.pct}%`, background: COLOR, opacity: sep.pct == null ? 0.35 : 1 }}
                  />
                </div>
                <button className="hw-btn self-start px-2" onClick={cancelSep}>Annuler</button>
              </div>
            ) : (
              <button
                className="hw-btn px-2"
                style={{ ["--led" as string]: COLOR }}
                onClick={separate}
                title="Sépare tout le son (ou fais d'abord un sample de la partie voulue). Un morceau entier prend une à trois minutes"
              >
                Séparer en stems
              </button>
            )}
            <span className="mx-1 h-6 w-px bg-white/10" />
            <button className="hw-btn px-2" onClick={() => toKeys(part(), partName())}>
              Clavier
            </button>
            <button className="hw-btn px-2" onClick={saveToBank} disabled={!!busy}>
              {savedIds.has(cur.id) ? "Sauvé" : "Sauver"}
            </button>
            <button className="hw-btn px-2" onClick={() => void saveToCells()} disabled={!!busy} title="Range ce son (ou la sélection) dans les cellules : il apparaît dans Cellules sauvées et se pose sur un pad du Stem Sample Pad">→ Cellules</button>
            {cur && cellId[cur.id] && (<button className="hw-btn px-2" onClick={() => void saveToCells(true)} disabled={!!busy} title="Remplace la cellule d'origine par cette version (son nom est gardé)">Remplacer la cellule</button>)}
            <button className="hw-btn px-2" onClick={() => loadToDeck("A")}>
              → A
            </button>
            <button className="hw-btn px-2" onClick={() => loadToDeck("B")}>
              → B
            </button>
            <button className="hw-btn px-2" onClick={loadToSampler}>
              → Sampler
            </button>
            <button className="hw-btn px-2" onClick={() => exportSound("wav")}>
              WAV
            </button>
            <button className="hw-btn px-2" onClick={() => exportSound("mp3")}>
              MP3
            </button>
            <span className="mx-1 h-6 w-px bg-white/10" />
            <button
              className="hw-btn px-2"
              onClick={() => setToolsOpen((x) => !x)}
            >
              OUTILS {toolsOpen ? "▴" : "▾"}
            </button>
          </div>

          {toolsOpen && (
            <EditTools
              buf={cur.buf}
              sel={sel}
              bpm={cur.bpm}
              color={COLOR}
              busy={!!busy}
              canUndo={(cur.undo?.length ?? 0) > 0}
              onApply={apply}
              onUndo={undoLast}
              onExport={exportSound}
            />
          )}

          {hasStems && (
            <AtelierStems
              sound={cur}
              keys={keys}
              mixer={mixer}
              color={COLOR}
              playhead={playhead}
              cursor={cursor}
              playing={playing === "mix"}
              loop={loop}
              sel={sel}
              onCtls={(ctls) => update(cur.id, { ctls })}
              onPlay={playFrom}
              onStop={stopAll}
              onSeek={seek}
              toKeys={toKeys}
              onToZone={toZone}
              onToCells={(buf, name, stem) => void bufToCells(buf, name, stem, cur.bpm)}
              onNewSound={(buf, name, kind) => {
                addSound(
                  { name, buf, kind, from: cur.name, bpm: cur.bpm, key: cur.key, offset: cur.offset },
                  false
                );
                setNote("Ajouté à la session");
              }}
              onSaved={() => setBankVersion((v) => v + 1)}
              onStemEdit={editStem}
              canUndoStem={canUndoStem}
              onUndoStem={undoStem}
              onReinforce={reinforceStem}
            />
          )}
        </div>
      ) : (
        <div className="hw-panel p-6 text-center text-[11px] text-neutral-400">
          Choisis un son dans les sources ci-dessus : une recherche YouTube, un morceau de la bibliothèque, un fichier,
          une platine ou la banque.
        </div>
      )}

      </>) : mode === "cells" && <CellWorkshop engine={engine} onKeys={(buf, name) => keys.setSample(buf, name)} />}
      <div hidden={mode === "ace"} className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3">
        <MiniKeys
          keys={keys}
          color={COLOR}
          active={active && mode !== "ace"}
          current={cur ? { name: partName(), load: () => toKeys(part(), partName()) } : null}
        />
      </div>
    </div>
  );
}
