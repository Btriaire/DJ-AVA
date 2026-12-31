"use client";

import { useMemo, useState } from "react";
import type { CSSProperties, DragEvent } from "react";
import { VST_GATE } from "@/lib/vstGate";
import type { VstKind } from "@/lib/vstPresets";

export interface WallItem {
  vst: VstKind;
  label: string;
  hint: string;
  hue: number;
}

export interface InstrumentWallProps {
  families: { name: string; list: WallItem[] }[];
  recent: VstKind[];
  query: string;
  onOpen: (v: VstKind) => void;
}

interface Section {
  key: string;
  caption?: string;
  items: WallItem[];
}

const DRAG_MIME = "text/x-ava-vst";

// Lowercase and strip accents for search.
const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

function KeyboardGlyph() {
  return (
    <svg viewBox="0 0 48 28" width="48" height="28" aria-hidden="true" focusable="false">
      <rect x="2" y="3" width="44" height="22" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <g fill="currentColor">
        <rect x="6" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="12.2" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="18.4" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="24.6" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="30.8" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="37" y="6.2" width="5" height="4" rx="0.9" />
        <rect x="6" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="12.2" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="18.4" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="24.6" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="30.8" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="37" y="11.6" width="5" height="4" rx="0.9" />
        <rect x="15" y="17" width="18" height="4" rx="0.9" />
      </g>
    </svg>
  );
}

function PlusGlyph() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M6 1.5v9M1.5 6h9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function WallCard({ item, onOpen }: { item: WallItem; onOpen: (v: VstKind) => void }) {
  const [broken, setBroken] = useState(false);

  const handleDrag = (e: DragEvent<HTMLButtonElement>) => {
    e.dataTransfer.setData(DRAG_MIME, String(item.vst));
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <button
      type="button"
      className="iw-card"
      style={{ "--h": item.hue } as CSSProperties}
      title={item.hint}
      draggable
      onDragStart={handleDrag}
      onClick={() => onOpen(item.vst)}
    >
      <span className="iw-thumb">
        {broken ? (
          <span className="iw-fallback" aria-hidden="true">
            <KeyboardGlyph />
          </span>
        ) : (
          <img
            src={`/module-thumbs/${VST_GATE[item.vst]}.jpg`}
            alt=""
            loading="lazy"
            decoding="async"
            width={220}
            height={220}
            draggable={false}
            onError={() => setBroken(true)}
          />
        )}
        <span className="iw-plus" aria-hidden="true">
          <PlusGlyph />
        </span>
      </span>
      <span className="iw-band" aria-hidden="true" />
      <span className="iw-name">{item.label}</span>
    </button>
  );
}

export default function InstrumentWall({ families, recent, query, onOpen }: InstrumentWallProps) {
  const [pick, setPick] = useState<string>("all");

  const q = fold(query);
  const searching = q.length > 0;

  // One entry per instrument inside each family.
  const groups = useMemo(() => {
    return families.map((f) => {
      const seen = new Set<VstKind>();
      const list = f.list.filter((it) => {
        if (seen.has(it.vst)) return false;
        seen.add(it.vst);
        return true;
      });
      return { name: f.name, list };
    });
  }, [families]);

  // First definition of each instrument, used to resolve recents.
  const lookup = useMemo(() => {
    const map = new Map<VstKind, WallItem>();
    for (const g of groups) for (const it of g.list) if (!map.has(it.vst)) map.set(it.vst, it);
    return map;
  }, [groups]);

  const recentItems = useMemo(() => {
    const seen = new Set<VstKind>();
    const out: WallItem[] = [];
    for (const v of recent) {
      if (seen.has(v)) continue;
      seen.add(v);
      const it = lookup.get(v);
      if (it) out.push(it);
    }
    return out;
  }, [recent, lookup]);

  // Global search on label, hint and family name.
  const hits = useMemo(() => {
    if (!searching) return [];
    const seen = new Set<VstKind>();
    const out: WallItem[] = [];
    for (const g of groups) {
      const fam = fold(g.name);
      for (const it of g.list) {
        if (seen.has(it.vst)) continue;
        const hay = `${fold(it.label)} ${fold(it.hint)} ${fam}`;
        if (hay.includes(q)) {
          seen.add(it.vst);
          out.push(it);
        }
      }
    }
    return out;
  }, [searching, q, groups]);

  // Guard against stale family selection; search ignores the chip.
  const activePick = useMemo(() => {
    if (searching) return "all";
    if (pick === "recent") return recentItems.length > 0 ? "recent" : "all";
    if (pick.startsWith("f:")) {
      const name = pick.slice(2);
      return groups.some((g) => g.name === name) ? pick : "all";
    }
    return "all";
  }, [searching, pick, recentItems.length, groups]);

  const sections = useMemo<Section[]>(() => {
    if (searching) return hits.length > 0 ? [{ key: "search", items: hits }] : [];
    if (activePick === "recent") {
      return recentItems.length > 0 ? [{ key: "recent", items: recentItems }] : [];
    }
    if (activePick === "all") {
      return groups
        .filter((g) => g.list.length > 0)
        .map((g) => ({ key: g.name, caption: g.name, items: g.list }));
    }
    const name = activePick.slice(2);
    const g = groups.find((x) => x.name === name);
    return g && g.list.length > 0 ? [{ key: g.name, items: g.list }] : [];
  }, [searching, hits, activePick, recentItems, groups]);

  const chips = useMemo(() => {
    const out: { key: string; label: string }[] = [];
    if (recentItems.length > 0) out.push({ key: "recent", label: "Récents" });
    out.push({ key: "all", label: "Tout" });
    for (const g of groups) out.push({ key: `f:${g.name}`, label: g.name });
    return out;
  }, [recentItems.length, groups]);

  return (
    <div className="iw-root">
      <div className="iw-chips" role="group" aria-label="Familles">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            className="iw-chip"
            aria-pressed={!searching && activePick === c.key}
            onClick={() => setPick(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>
      {sections.length === 0 ? (
        <p className="iw-none">Rien ne correspond.</p>
      ) : (
        sections.map((s) => (
          <section key={s.key} className="iw-sec">
            {s.caption ? <h3 className="iw-cap">{s.caption}</h3> : null}
            <div className="iw-grid">
              {s.items.map((it) => (
                <WallCard key={it.vst} item={it} onOpen={onOpen} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
