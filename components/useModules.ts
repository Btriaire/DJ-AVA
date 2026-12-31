"use client";
import { useEffect, useState } from "react";
import { setModulesOpen } from "@/lib/audio/moduleGate";
import { loadTemplates, newTemplate, saveTemplates, type DisplayTemplate, type TemplateView } from "@/lib/displayTemplates";
import { MODULES, OPEN_AT_FIRST, RACK, cleanRack, moduleDef, type RackState } from "@/lib/moduleCatalog";
import { useRack } from "./useRack";

type Open = Record<string, boolean>;
type Closed = { A: boolean; B: boolean };
export type View = "console" | "radio" | "platine" | "hifi" | "playlist" | "preparation" | "atelier" | "explorer";
const KEY = "djsynth.modules.v1";
const full = (o: Open): Open => Object.fromEntries(MODULES.map((m) => [m.key, m.place !== "studio" && (o[m.key] ?? OPEN_AT_FIRST.includes(m.key))])); // the instruments of the studio start closed

function load(): Open {
  try {
    const raw = localStorage.getItem(KEY), saved = full(raw ? JSON.parse(raw) : {});
    // the Global section becomes the four stem modules once; the old instruments stay in the Modules picker
    if (localStorage.getItem("djsynth.stemjam.v1") !== "1") {
      localStorage.setItem("djsynth.stemjam.v1", "1");
      for (const k of ["djkbd", "dance", "supersampler", "drums", "djsynth", "slicer", "harmony", "synth", "sampler", "soundfx", "dx7", "solar42"]) saved[k] = false;
      for (const k of ["jambass", "jamvox", "jamsynth", "jambeat"]) saved[k] = true;
      return saved;
    }
    if (localStorage.getItem("djsynth.djfx.v1") !== "1") { localStorage.setItem("djsynth.djfx.v1", "1"); saved.fxpad = true; } // the DJ FX panel shows once even in old layouts
    return saved;
  } catch { return full({}); }
}

// which modules are open, how they are arranged, and the layouts to go back to
export function useModules({ view, setView, onStudio, deckClosed, setDeckClosed }: { view: View; setView: (v: View) => void; onStudio: (key: string) => void; deckClosed: Closed; setDeckClosed: (c: Closed) => void }) {
  const [modules, setModules] = useState<Open>(load), rack = useRack();
  const [mine, setMine] = useState<DisplayTemplate[]>(loadTemplates);
  const [before, setBefore] = useState<{ modules: Open; rack: RackState; deckClosed: Closed } | null>(null); // what the last layout replaced
  useEffect(() => { setModulesOpen(modules); try { localStorage.setItem(KEY, JSON.stringify(modules)); } catch { /* storage blocked: kept for this session */ } }, [modules]); // a closed module generates nothing
  const keepMine = (list: DisplayTemplate[]) => { setMine(list); saveTemplates(list); };
  const remember = () => setBefore({ modules, rack: rack.rack, deckClosed });
  return {
    modules, rack, mine, canUndo: !!before,
    toggle: (id: string) => {
      if (!modules[id]) rack.put((r) => ({ focus: id, folded: r.folded.filter((k) => k !== id) })); // a module just opened is never hidden
      setModules({ ...modules, [id]: !modules[id] });
    },
    go: (id: string) => { if (moduleDef(id)?.place === "studio") return onStudio(id); setView("console"); rack.goTo(id); },
    apply: (open: readonly string[]) => {
      const first = open.filter((k) => RACK.includes(k));
      remember();
      setModules(Object.fromEntries(MODULES.map(({ key }) => [key, key === "stemprep" && open.length ? modules.stemprep : open.includes(key)])));
      rack.put((r) => ({ order: ["stemprep", ...first, ...r.order.filter((k) => k !== "stemprep" && !first.includes(k))], folded: [], focus: first[0] ?? "" }));
    },
    save: (name: string) => keepMine([newTemplate(name.trim() || `Disposition ${mine.length + 1}`, modules, (view === "radio" || view === "preparation" || view === "explorer" ? "console" : view) as TemplateView, deckClosed, rack.rack), ...mine]),
    load: (t: DisplayTemplate) => {
      remember();
      setModules(full(t.modules));
      if (t.rack) { const r = cleanRack(t.rack); rack.put({ order: r.order, folded: r.folded, wide: r.wide, single: r.single, focus: r.focus }); } // the favourites stay
      setView(t.view === "studio" ? "console" : t.view); // "Écoute" no longer exists: old templates open the console
      setDeckClosed(t.deckClosed);
    },
    remove: (id: string) => keepMine(mine.filter((t) => t.id !== id)),
    undo: () => {
      if (!before) return;
      const { order, folded, wide, single, focus } = before.rack;
      setModules(before.modules); rack.put({ order, folded, wide, single, focus }); setDeckClosed(before.deckClosed); setBefore(null);
    },
  };
}
export type ModuleLayout = ReturnType<typeof useModules>;
