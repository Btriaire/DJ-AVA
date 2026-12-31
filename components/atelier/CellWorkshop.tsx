"use client";

import { songOfCell } from "@/lib/audio/cellSound";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { soundBank } from "@/lib/audio/soundBankRuntime";
import type { SoundMeta } from "@/lib/soundBank";
import { encodeWav } from "@/lib/soundBank";
import { Previewer } from "@/lib/atelier/players";
import { WaveEditor } from "./WaveEditor";
import { HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwSeg } from "../hw/HwSeg";
import { CellMeters } from "./cell/CellMeters";
import { PlayPads } from "./cell/PlayPads";
import { RecipeSelector } from "./cell/RecipeSelector";
import { CellList } from "./cell/CellList";
import { onsets } from "@/lib/atelier/edit";
import { ToolRack } from "./cell/ToolRack";
import { blend, partsOf } from "@/lib/atelier/cellFx";
import { downloadBlob } from "@/lib/atelier/download";
import { STEM_COLOR, STEM_FR, type Region } from "@/lib/atelier/types";
import { CELL_TOOLS, CHAINS, defaults, runChain, type CellTool, type Chain, type ToolGroup } from "@/lib/atelier/cellOps";

const MAX_UNDO = 40;

// the tool result laid over the dry sound at the dosage (both the same length)
function mixed(dry: AudioBuffer, wet: AudioBuffer, amount: number): AudioBuffer {
  const ch = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  const out = blend(ch(dry), ch(wet), amount);
  const buf = new AudioBuffer({ numberOfChannels: out.length, length: dry.length, sampleRate: dry.sampleRate });
  out.forEach((c, i) => buf.getChannelData(i).set(c));
  return buf;
}

export function CellWorkshop({ engine, onKeys }: { engine: DJEngine; onKeys?: (buf: AudioBuffer, name: string) => void }) {
  const bank = soundBank(engine);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  // what the workshop plays goes through a monitor gain, metered left and right (the VU meters and the tubes)
  const [mon] = useState(() => {
    const g = engine.ctx.createGain();
    g.channelCount = 2;
    g.channelCountMode = "explicit"; // a mono cell feeds both meters
    const split = engine.ctx.createChannelSplitter(2);
    const aL = engine.ctx.createAnalyser();
    const aR = engine.ctx.createAnalyser();
    aL.fftSize = 1024;
    aR.fftSize = 1024;
    split.connect(aL, 0);
    split.connect(aR, 1);
    return { g, split, aL, aR, buf: new Float32Array(1024) };
  });
  // wired in the effect, so a remount (React strict mode, a hidden tab) never leaves the monitor unplugged
  useEffect(() => {
    mon.g.connect(engine.masterIn);
    mon.g.connect(mon.split);
    return () => { mon.g.disconnect(); };
  }, [mon, engine]);
  const [preview] = useState(() => new Previewer(engine.ctx, mon.g));

  const [search, setSearch] = useState("");
  const [stemFilter, setStemFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<"all" | "loop" | "shot">("all");

  const [openId, setOpenId] = useState<string | null>(null);
  const [meta, setMeta] = useState<SoundMeta | null>(null);
  const [orig, setOrig] = useState<AudioBuffer | null>(null);
  const [cur, setCur] = useState<AudioBuffer | null>(null);
  const [ab, setAb] = useState<"orig" | "cur">("cur");
  const [sel, setSel] = useState<Region | null>(null);
  const [saveName, setSaveName] = useState("");

  const [undoStack, setUndoStack] = useState<AudioBuffer[]>([]);
  const [redoStack, setRedoStack] = useState<AudioBuffer[]>([]);

  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const [group, setGroup] = useState<ToolGroup>("voix");
  const [activeTool, setActiveTool] = useState<CellTool | null>(null);
  const [params, setParams] = useState<Record<string, number>>({});
  const [previewing, setPreviewing] = useState(false);
  const [replaceArmed, setReplaceArmed] = useState(false);
  const wetRef = useRef(1); // the dosage, read by the tool render

  const replaceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bank.refresh().then(bump);
    return () => {
      preview.stop();
      if (replaceTimer.current) clearTimeout(replaceTimer.current);
    };
  }, [bank, preview, bump]);

  const stems = useMemo(() => {
    const s = new Set<string>();
    for (const m of bank.metas) s.add(m.stem);
    return Array.from(s).sort();
  }, [bank.metas]);

  const filtered = useMemo(() => {
    return bank.metas.filter((m) => {
      if (stemFilter !== "all" && m.stem !== stemFilter) return false;
      if (kindFilter !== "all" && m.kind !== kindFilter) return false;
      if (search && !m.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [bank.metas, stemFilter, kindFilter, search]);

  const isVoice = meta?.stem === "vocals";
  const stemColor = meta ? (STEM_COLOR[meta.stem] ?? "#38bdf8") : "#38bdf8";

  const groupOrder = useMemo<ToolGroup[]>(() => {
    const all: ToolGroup[] = ["voix", "decoupe", "dynamique", "temps", "hauteur", "couleur"];
    if (isVoice) return all;
    return ["decoupe", "dynamique", "temps", "hauteur", "couleur", "voix"];
  }, [isVoice]);

  const chains = useMemo(() => {
    const v = CHAINS.filter((c) => c.voice);
    const n = CHAINS.filter((c) => !c.voice);
    return isVoice ? [...v, ...n] : [...n, ...v];
  }, [isVoice]);

  const tools = useMemo(() => CELL_TOOLS.filter((t) => t.group === group), [group]);

  const openCell = useCallback(
    async (id: string) => {
      const m = bank.metas.find((x) => x.id === id);
      if (!m) return;
      const buf = await bank.load(id);
      if (!buf) return;
      setOpenId(id);
      setMeta(m);
      setOrig(buf);
      setCur(buf);
      setAb("cur");
      setSel(null);
      setSaveName(m.name + " retouche");
      setUndoStack([]);
      setRedoStack([]);
      setLoop(false);
      setPlaying(false);
      setBusy(false);
      setError(null);
      setStatus(null);
      setPreviewing(false);
      setReplaceArmed(false);
      const g = m.stem === "vocals" ? "voix" : "decoupe";
      setGroup(g);
      setActiveTool(null);
      preview.stop();
    },
    [bank, preview]
  );

  const pushUndo = useCallback((buf: AudioBuffer) => {
    setUndoStack((s) => {
      const n = [...s, buf];
      return n.length > MAX_UNDO ? n.slice(n.length - MAX_UNDO) : n;
    });
    setRedoStack([]);
  }, []);

  const undo = useCallback(() => {
    if (undoStack.length === 0 || !cur) return;
    setRedoStack([...redoStack, cur]);
    setCur(undoStack[undoStack.length - 1]);
    setUndoStack(undoStack.slice(0, -1));
    setAb("cur");
    setSel(null);
    setStatus("Annulé");
  }, [undoStack, redoStack, cur]);

  const redo = useCallback(() => {
    if (redoStack.length === 0 || !cur) return;
    setUndoStack([...undoStack, cur]);
    setCur(redoStack[redoStack.length - 1]);
    setRedoStack(redoStack.slice(0, -1));
    setAb("cur");
    setSel(null);
    setStatus("Rétabli");
  }, [undoStack, redoStack, cur]);

  const play = useCallback(
    (from: number, to: number, l: boolean) => {
      const buf = ab === "orig" ? orig : cur;
      if (!buf) return;
      preview.play(buf, from, to, l);
      setPlaying(true);
    },
    [ab, orig, cur, preview]
  );

  const stop = useCallback(() => {
    preview.stop();
    setPlaying(false);
    setPreviewing(false);
  }, [preview]);

  const onPlay = useCallback(() => {
    const buf = ab === "orig" ? orig : cur;
    if (!buf) return;
    if (playing) {
      stop();
      return;
    }
    if (sel) {
      play(sel.a, sel.b, loop);
    } else {
      play(0, buf.duration, loop);
    }
  }, [ab, orig, cur, playing, stop, sel, play, loop]);

  const onLoop = useCallback(() => {
    setLoop((l) => {
      const n = !l;
      const buf = ab === "orig" ? orig : cur;
      if (playing && buf) {
        const from = sel ? sel.a : 0;
        const to = sel ? sel.b : buf.duration;
        preview.play(buf, from, to, n);
      }
      return n;
    });
  }, [ab, orig, cur, playing, preview, sel]);

  const onAB = useCallback(() => {
    setAb((a) => (a === "orig" ? "cur" : "orig"));
    stop();
  }, [stop]);

  const selectAll = useCallback(() => {
    if (cur) setSel({ a: 0, b: cur.duration });
  }, [cur]);

  const clearSel = useCallback(() => setSel(null), []);

  const effectiveRegion = useCallback(
    (tool: CellTool): Region => {
      if (!cur) return { a: 0, b: 0 };
      if (tool.whole || !sel) return { a: 0, b: cur.duration };
      return sel;
    },
    [cur, sel]
  );

  const runTool = useCallback(
    async (tool: CellTool, p: Record<string, number>, validate: boolean) => {
      if (!cur || !meta) return;
      setBusy(true);
      setError(null);
      try {
        const r = effectiveRegion(tool);
        const raw = await tool.run(cur, r, p, { bpm: meta.bpm });
        const out = !tool.whole && wetRef.current < 1 && raw.length === cur.length ? mixed(cur, raw, wetRef.current) : raw;
        if (validate) {
          pushUndo(cur);
          setCur(out);
          setAb("cur");
          if (Math.abs(out.duration - cur.duration) > 0.001) setSel(null);
          setStatus("Appliqué");
        } else {
          preview.play(out, 0, out.duration, false);
          setPreviewing(true);
          setStatus("Aperçu");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur de rendu");
      } finally {
        setBusy(false);
      }
    },
    [cur, meta, effectiveRegion, pushUndo, preview]
  );

  const onPreview = useCallback(() => {
    if (!activeTool) return;
    if (previewing) {
      stop();
      return;
    }
    runTool(activeTool, params, false);
  }, [activeTool, previewing, stop, runTool, params]);

  const onApply = useCallback(() => {
    if (!activeTool) return;
    runTool(activeTool, params, true);
  }, [activeTool, runTool, params]);

  const onChain = useCallback(
    async (chain: Chain) => {
      if (!cur || !meta) return;
      setBusy(true);
      setError(null);
      try {
        const r = sel ?? { a: 0, b: cur.duration };
        const out = await runChain(cur, r, chain, { bpm: meta.bpm });
        pushUndo(cur);
        setCur(out);
        setAb("cur");
        if (Math.abs(out.duration - cur.duration) > 0.001) setSel(null);
        setStatus("Recette appliquée");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur de rendu");
      } finally {
        setBusy(false);
      }
    },
    [cur, meta, sel, pushUndo]
  );

  const getChannels = useCallback((buf: AudioBuffer): Float32Array[] => {
    const chs: Float32Array[] = [];
    for (let i = 0; i < buf.numberOfChannels; i++) {
      chs.push(new Float32Array(buf.getChannelData(i)));
    }
    return chs;
  }, []);

  const onSaveNew = useCallback(async () => {
    if (!cur || !meta) return;
    setBusy(true);
    setError(null);
    try {
      const bars =
        meta.kind === "loop" && orig
          ? Math.max(1, Math.round(meta.bars * (cur.duration / orig.duration)))
          : meta.bars;
      const m = await bank.save({
        name: saveName || meta.name + " retouche",
        kind: meta.kind,
        stem: meta.stem,
        song: songOfCell(meta) || undefined,
        bars,
        bpm: meta.bpm,
        sampleRate: cur.sampleRate,
        channels: getChannels(cur),
      });
      await bank.refresh();
      bump();
      if (m) {
        await openCell(m.id);
        setStatus("Cellule sauvegardée");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de sauvegarde");
    } finally {
      setBusy(false);
    }
  }, [cur, meta, orig, saveName, bank, bump, getChannels, openCell]);

  const onReplace = useCallback(async () => {
    if (!cur || !meta || !openId) return;
    if (!replaceArmed) {
      setReplaceArmed(true);
      if (replaceTimer.current) clearTimeout(replaceTimer.current);
      replaceTimer.current = setTimeout(() => setReplaceArmed(false), 4000);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bars =
        meta.kind === "loop" && orig
          ? Math.max(1, Math.round(meta.bars * (cur.duration / orig.duration)))
          : meta.bars;
      const m = await bank.save({
        name: saveName || meta.name,
        kind: meta.kind,
        stem: meta.stem,
        song: songOfCell(meta) || undefined,
        bars,
        bpm: meta.bpm,
        sampleRate: cur.sampleRate,
        channels: getChannels(cur),
      });
      if (!m) throw new Error("Sauvegarde impossible : l'original est gardé");
      await bank.remove(openId);
      if (m) await bank.rename(m.id, meta.name);
      await bank.refresh();
      bump();
      if (m) {
        await openCell(m.id);
      }
      setReplaceArmed(false);
      setStatus("Original remplacé");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de remplacement");
    } finally {
      setBusy(false);
    }
  }, [cur, meta, openId, replaceArmed, orig, saveName, bank, bump, getChannels, openCell]);

  const onArm = useCallback(async () => {
    if (!cur || !meta) return;
    setBusy(true);
    setError(null);
    try {
      let id = undoStack.length > 0 ? null : openId; // edited: save the edit first
      if (id === null) {
        const bars =
          meta.kind === "loop" && orig
            ? Math.max(1, Math.round(meta.bars * (cur.duration / orig.duration)))
            : meta.bars;
        const m = await bank.save({
          name: saveName || meta.name + " retouche",
          kind: meta.kind,
          stem: meta.stem,
          song: songOfCell(meta) || undefined,
          bars,
          bpm: meta.bpm,
          sampleRate: cur.sampleRate,
          channels: getChannels(cur),
        });
        await bank.refresh();
        bump();
        if (m) {
          id = m.id;
          await openCell(m.id);
        }
      }
      if (id) {
        bank.arm(id);
        setStatus("Cellule armée : clique un pad vide du Stem Sample Pad pour l'y poser");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }, [cur, meta, openId, orig, saveName, bank, bump, getChannels, openCell, undoStack.length]);

  const onExport = useCallback(() => {
    if (!cur) return;
    const chs = getChannels(cur);
    const ab = encodeWav(chs, cur.sampleRate);
    downloadBlob(new Blob([ab], { type: "audio/wav" }), (saveName || "cellule") + ".wav");
    setStatus("WAV exporté");
  }, [cur, getChannels, saveName]);

  const displayBuf = ab === "orig" ? orig : cur;
  const displayDur = displayBuf?.duration ?? 0;
  const selInfo = sel ? `${sel.a.toFixed(2)} → ${sel.b.toFixed(2)} s` : "—";

  const stemLabel = (s: string) => {
    const fr = STEM_FR[s];
    if (!fr) return s;
    return fr.charAt(0) + fr.slice(1).toLowerCase();
  };

  const kindLabel = (m: SoundMeta) => {
    if (m.kind === "loop") return `Boucle ${m.bars} mes.`;
    return `Coup ${m.seconds.toFixed(1)} s`;
  };

  const [monitor, setMonitor] = useState(1);
  useEffect(() => {
    mon.g.gain.setTargetAtTime(monitor, engine.ctx.currentTime, 0.02);
  }, [monitor, mon, engine.ctx]);

  const getLevels = useCallback((): [number, number] => {
    if (!mon.buf) return [0, 0];
    const l = new Float32Array(mon.buf.length);
    const r = new Float32Array(mon.buf.length);
    mon.aL.getFloatTimeDomainData(l);
    mon.aR.getFloatTimeDomainData(r);
    let sl = 0, sr = 0;
    for (let i = 0; i < l.length; i++) { sl += l[i] * l[i]; sr += r[i] * r[i]; }
    return [Math.sqrt(sl / l.length), Math.sqrt(sr / r.length)];
  }, [mon]);

  const [wet, setWet] = useState(1);

  // recipes: browse, listen, apply (no pad)
  const [recipeIdx, setRecipeIdx] = useState(0);
  const recipe = chains[Math.min(recipeIdx, chains.length - 1)] ?? null;
  const applyRecipe = useCallback(() => {
    if (!recipe) return;
    void onChain(recipe);
  }, [recipe, onChain]);
  const previewRecipe = useCallback(async () => {
    if (!recipe || !cur || !meta) return;
    if (previewing) { stop(); return; }
    setBusy(true);
    try {
      const out = await runChain(cur, sel ?? { a: 0, b: cur.duration }, recipe, { bpm: meta.bpm });
      preview.play(out, 0, out.duration, false);
      setPreviewing(true);
      setStatus(`Aperçu : ${recipe.label}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de rendu");
    } finally {
      setBusy(false);
    }
  }, [recipe, cur, meta, sel, previewing, stop, preview]);

  // play pads: the parts of the sound shown, cut at its note or syllable starts
  const slices = useMemo(() => (displayBuf ? partsOf(onsets(displayBuf, 0.5, 0.08), displayBuf.duration) : []), [displayBuf]);
  const [playingPad, setPlayingPad] = useState<number | null>(null);
  const padTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launchPad = useCallback((i: number) => {
    const part = slices[i];
    if (!part || !displayBuf) return;
    preview.play(displayBuf, part.a, part.b, false);
    setPlayingPad(i);
    if (padTimer.current) clearTimeout(padTimer.current);
    padTimer.current = setTimeout(() => setPlayingPad(null), (part.b - part.a) * 1000);
  }, [slices, displayBuf, preview]);
  const pickPad = useCallback((i: number) => { const part = slices[i]; if (part) setSel({ a: part.a, b: part.b }); }, [slices]);
  const [comparing, setComparing] = useState<"orig" | "cur" | null>(null);
  const compare = useCallback((which: "orig" | "cur", down: boolean) => {
    const buf = which === "orig" ? orig : cur;
    if (down && buf) {
      preview.play(buf, sel?.a ?? 0, sel ? Math.min(sel.b, buf.duration) : buf.duration, true);
      setComparing(which);
    } else {
      preview.stop();
      setComparing(null);
    }
  }, [orig, cur, sel, preview]);
  // the list: hold the round pad of a row to hear the cell
  const [auditioning, setAuditioning] = useState<string | null>(null);
  const audition = useCallback((id: string, down: boolean) => {
    if (!down) { preview.stop(); setAuditioning(null); return; }
    setAuditioning(id);
    void bank.load(id).then((b) => { if (b) preview.play(b, 0, b.duration, false); });
  }, [bank, preview]);
  useEffect(() => () => { if (padTimer.current) clearTimeout(padTimer.current); }, []);

  const [follow, setFollow] = useState(true);
  useEffect(() => {
    if (follow && onKeys && cur && meta) {
      onKeys(cur, meta.name);
    }
  }, [cur, follow, onKeys, meta]);

  const scope = activeTool?.whole ? "s'applique au son entier (la durée change)" : sel ? "s'applique à la sélection" : "s'applique au son entier";

  const keyRef = useRef({
    cur, onPlay, onApply, onPreview, onAB, undo, redo, stop,
    launchPad, tools, activeTool, setActiveTool, setParams, groupOrder, group, setGroup, onKeys
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshes the shortcut ref after every render on purpose, it calls nothing
  useEffect(() => {
    keyRef.current = {
      cur, onPlay, onApply, onPreview, onAB, undo, redo, stop,
      launchPad, tools, activeTool, setActiveTool, setParams, groupOrder, group, setGroup, onKeys
    };
  });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
      const s = keyRef.current;
      if (!s.cur) return;

      if (e.key === ' ') {
        e.preventDefault(); e.stopPropagation(); s.onPlay();
      } else if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation();
        if (e.shiftKey) s.onPreview(); else s.onApply();
      } else if ((e.key === 'b' || e.key === 'B') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation(); s.onAB();
      } else if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault(); e.stopPropagation();
        if (e.shiftKey) s.redo(); else s.undo();
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); s.stop();
      } else if (e.key >= '1' && e.key <= '8' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
        e.preventDefault(); e.stopPropagation();
        s.launchPad(parseInt(e.key, 10) - 1);
      } else if (e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation();
        if (s.tools.length > 0) {
          const i = s.tools.findIndex(t => t.id === s.activeTool?.id);
          const next = s.tools[(i + 1) % s.tools.length];
          s.setActiveTool(next);
          s.setParams(defaults(next));
        }
      } else if (e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation();
        if (s.tools.length > 0) {
          const i = s.tools.findIndex(t => t.id === s.activeTool?.id);
          const prev = s.tools[(i - 1 + s.tools.length) % s.tools.length];
          s.setActiveTool(prev);
          s.setParams(defaults(prev));
        }
      } else if (e.key === 'ArrowDown' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation();
        if (s.groupOrder.length > 0) {
          const i = s.groupOrder.findIndex(g => g === s.group);
          const next = s.groupOrder[(i + 1) % s.groupOrder.length];
          s.setGroup(next);
          s.setActiveTool(null);
        }
      } else if (e.key === 'ArrowUp' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation();
        if (s.groupOrder.length > 0) {
          const i = s.groupOrder.findIndex(g => g === s.group);
          const prev = s.groupOrder[(i - 1 + s.groupOrder.length) % s.groupOrder.length];
          s.setGroup(prev);
          s.setActiveTool(null);
        }
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
  useEffect(() => { wetRef.current = wet; }, [wet]);

return (
  <HwFrame label="Atelier de cellules">
    <HwTop title="Cellules">
      <HwLcd
       
        cols={28}
        label="Écran de l'atelier"
        lines={[
          meta ? meta.name.slice(0, 28) : "AUCUNE CELLULE",
          meta ? `${stemLabel(meta.stem).toUpperCase()} ${kindLabel(meta).toUpperCase()}`.slice(0, 28) : "OUVRE UNE CELLULE",
          (busy ? "CALCUL..." : (error ?? status ?? (activeTool ? activeTool.label.toUpperCase() : "PRET"))).slice(0, 28)
        ]}
      />
      <HwButton
        label="Suivre au clavier"
        on={follow}
        onClick={() => setFollow(!follow)}
        title="Le clavier du bas joue la cellule ouverte, et suit chaque retouche"
      />
      <HwButton
        label="Au clavier"
        onClick={() => cur && meta && onKeys?.(cur, meta.name)}
        disabled={!cur || !onKeys}
      />
    </HwTop>
    <div className="grid gap-2.5 lg:grid-cols-[15rem_1fr]">
      <HwGroup title="Cellules sauvées">
        <input
          type="search"
          aria-label="Rechercher une cellule"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="prep-input px-2 text-[12px] w-full"
        />
        <HwSeg
          label="Stem"
          options={[["all", "Tous"], ...stems.map(s => [s, stemLabel(s)] as const)]}
          value={stemFilter}
          onChange={setStemFilter}
          color={stemColor}
        />
        <HwSeg
          label="Type"
          options={[["all", "Tout"], ["loop", "Boucles"], ["shot", "Coups"]]}
          value={kindFilter}
          onChange={setKindFilter}
        />
        <CellList
          metas={filtered}
          openId={openId}
          auditioning={auditioning}
          colorOf={(st) => STEM_COLOR[st] ?? "#38bdf8"}
          kindLabel={(id) => { const m = filtered.find((x) => x.id === id); return m ? kindLabel(m) : ""; }}
          onOpen={(id) => void openCell(id)}
          onAudition={audition}
        />
      </HwGroup>
      <div className="flex flex-col gap-2.5 min-w-0">
        {!meta || !cur || !displayBuf ? (
          <HwGroup title="Atelier">
            <div className="text-[12px] text-soft">Ouvre une cellule à gauche. Une voix ouvre les outils voix en premier. Raccourcis : Espace lecture, 1 à 8 pads de jeu, Entrée appliquer l&apos;outil, B original / retouché, flèches outils et groupes, Cmd+Z annuler.</div>
          </HwGroup>
        ) : (
          <>
            <CellMeters getLevels={getLevels} monitor={monitor} onMonitor={setMonitor} color={stemColor} busy={busy} />
            <div className="rounded-md p-1.5" style={{ backgroundColor: "var(--sk-well)", border: "1px solid var(--sk-rim)", boxShadow: "inset 0 0 5px rgba(0,0,0,0.5)" }}>
              <WaveEditor
                buf={displayBuf}
                sel={sel}
                onSel={setSel}
                onSeek={() => {}}
                playhead={() => preview.position()}
                color={stemColor}
                height={150}
                label={ab === "orig" || !undoStack.length ? "Original" : `Retouché · ${undoStack.length} étape${undoStack.length > 1 ? "s" : ""}`}
                grid={meta.kind === "loop" && meta.bpm > 0 ? { bpm: meta.bpm, offset: 0 } : null}
              />
            </div>
            <HwGroup title="Transport" note={`${displayDur.toFixed(2)} s · sélection ${selInfo}`}>
              <HwButton label="Lire" on={playing} onClick={onPlay} title="Espace" color={stemColor} />
              <HwButton label="Boucle" on={loop} onClick={onLoop} color={stemColor} />
              <HwButton label="Stop" onClick={stop} title="Échap" color={stemColor} />
              <HwSeg
                label="Écoute"
                options={[["orig", "Original"], ["cur", "Retouché"]]}
                value={ab}
                onChange={(v) => { if (v !== ab) onAB(); }}
                color={stemColor}
              />
              <HwButton label="Tout" onClick={selectAll} color={stemColor} />
              <HwButton label="Désélect." onClick={clearSel} color={stemColor} />
              <HwButton label={`Annuler (${undoStack.length})`} onClick={undo} disabled={!undoStack.length} title="Cmd+Z" color={stemColor} />
              <HwButton label={`Rétablir (${redoStack.length})`} onClick={redo} disabled={!redoStack.length} color={stemColor} />
            </HwGroup>
            <PlayPads slices={slices} playing={playingPad} color={stemColor} onDown={launchPad} onPick={pickPad} onCompare={compare} comparing={comparing} />
            <RecipeSelector chains={chains} index={Math.min(recipeIdx, Math.max(0, chains.length - 1))} onIndex={setRecipeIdx} previewing={previewing} onPreview={() => void previewRecipe()} onApply={applyRecipe} busy={busy} color={stemColor} />
            <ToolRack
              order={groupOrder}
              group={group}
              onGroup={(g) => { setGroup(g); setActiveTool(null); }}
              tools={tools}
              tool={activeTool}
              onTool={(t) => { setActiveTool(t); setParams(defaults(t)); }}
              params={params}
              onParam={(k, v) => setParams((p) => ({ ...p, [k]: v }))}
              onDefaults={() => activeTool && setParams(defaults(activeTool))}
              wet={wet}
              onWet={setWet}
              previewing={previewing}
              onPreview={onPreview}
              onApply={onApply}
              busy={busy}
              color={stemColor}
              scope={scope}
              voice={isVoice}
            />
            <HwGroup title="Sauvegarde">
              <input
                aria-label="Nom de la cellule sauvée"
                maxLength={40}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                className="prep-input px-2 text-[12px] w-full"
              />
              <HwButton label="Sauver comme nouvelle" onClick={() => void onSaveNew()} disabled={busy} />
              <HwButton
                label={replaceArmed ? "Confirmer le remplacement" : "Remplacer l'original"}
                on={replaceArmed}
                onClick={() => void onReplace()}
                color="oklch(0.7 0.2 28)"
                disabled={busy}
              />
              <HwButton label="Vers le Stem Sample Pad" onClick={() => void onArm()} disabled={busy} />
              <HwButton label="Exporter WAV" onClick={onExport} disabled={busy} />
            </HwGroup>
            <div aria-live="polite" className="text-[11px]" style={{ color: error ? "oklch(0.78 0.16 25)" : "var(--sk-soft)" }}>
              {error ?? status}
            </div>
          </>
        )}
      </div>
    </div>
  </HwFrame>
);
}
