"use client";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { LOOK, cleanRack, moveTo, shown, type RackState } from "@/lib/moduleCatalog";

const KEY = "djsynth.rack.v2";
function load(): RackState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw) as { look?: number };
      if (old.look !== LOOK) localStorage.setItem(`${KEY}.avant`, raw); // the skins worn before the new look
      return cleanRack(old);
    }
    const old = JSON.parse(localStorage.getItem("djsynth.rackswap.v1") ?? "null") as Record<string, string> | null; // the places swapped in the first rack
    return cleanRack({ order: old ? Object.values(old) : [] });
  } catch { return cleanRack(null); }
}

// how the user arranged the rack: order, width, folded modules, one at a time, favourites
export function useRack() {
  const [rack, setRack] = useState<RackState>(load);
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null);
  const live = useRef<{ id: string; over: string | null } | null>(null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(rack)); } catch { /* storage blocked: kept for this session */ } }, [rack]);

  const put = useCallback((o: Partial<RackState> | ((s: RackState) => Partial<RackState>)) => setRack((s) => ({ ...s, ...(typeof o === "function" ? o(s) : o) })), []);
  const fold = useCallback((id: string, on: boolean) => put((s) => ({ folded: on ? [...s.folded.filter((k) => k !== id), id] : s.folded.filter((k) => k !== id) })), [put]);
  const star = useCallback((id: string) => put((s) => ({ favs: s.favs.includes(id) ? s.favs.filter((k) => k !== id) : [...s.favs, id] })), [put]);
  // brings a module on screen, wherever it is
  const goTo = useCallback((id: string) => {
    put((s) => ({ focus: id, folded: s.folded.filter((k) => k !== id) }));
    const look = (tries: number) => {
      const el = document.getElementById(`mod-${id}`);
      if (el?.offsetParent) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      else if (tries) setTimeout(() => look(tries - 1), 80); // its code may still be loading
    };
    setTimeout(() => look(20), 30);
  }, [put]);

  const grip = (id: string, open: (k: string) => boolean) => {
    const set = (v: { id: string; over: string | null } | null) => { live.current = v; setDrag(v); };
    return {
      onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); set({ id, over: null }); },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (!live.current) return;
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-rackmod]")?.dataset.rackmod ?? null, next = over === id ? null : over;
        if (next !== live.current.over) set({ id, over: next });
        if (e.clientY < 90) window.scrollBy(0, -18); else if (e.clientY > window.innerHeight - 80) window.scrollBy(0, 18);
      },
      onPointerUp: () => { const d = live.current; set(null); if (d?.over) { const over = d.over; put((s) => ({ order: moveTo(s.order, id, over) })); } },
      onPointerCancel: () => set(null),
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        const step = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        put((s) => { const v = shown(s, open), over = v[v.indexOf(id) + step]; return over ? { order: moveTo(s.order, id, over) } : {}; });
      },
      style: { touchAction: "none" as const },
    };
  };
  return { rack, put, fold, star, goTo, grip, drag };
}
export type RackControl = ReturnType<typeof useRack>;
