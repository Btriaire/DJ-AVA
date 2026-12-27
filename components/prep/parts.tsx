"use client";

// Presentational pieces of the Préparation view: covers, key / BPM chips, stem
// status, stat tiles, list mosaics and the set flow. No state, no storage.

import type { LibTrack } from "@/lib/library";
import { thumbSrc } from "@/lib/thumb";

// ---- Camelot keys: pure helpers live in lib/camelot.ts ------------------------
export { parseCamelot, keyColor, keyCompat, type Compat } from "@/lib/camelot";
import { keyColor, keyCompat } from "@/lib/camelot";

// ---- formatting ---------------------------------------------------------------

export function fmtDur(s?: number): string {
  if (!s || !isFinite(s)) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = Math.floor(s % 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

// ---- cover --------------------------------------------------------------------

// The track artwork, or a generated sleeve: key-coloured gradient, grooves and initials.
// fill = square that takes the full width of its container (grid cards)
export function Cover({ art, name, camelot, size = 40, rounded = 6, fill = false }: { art?: string; name: string; camelot?: string; size?: number; rounded?: number; fill?: boolean }) {
  const elevated = fill || size >= 60;
  const sleeveShadow = elevated ? "0 4px 12px oklch(0 0 0 / 0.28), inset 0 0 0 1px rgba(255,255,255,.12)" : "inset 0 0 0 1px rgba(255,255,255,.08)";
  const box = fill ? { width: "100%", aspectRatio: "1", borderRadius: rounded } : { width: size, height: size, borderRadius: rounded };
  if (art) {
     
    return <img src={thumbSrc(art, fill ? 260 : size)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="shrink-0 object-cover" style={{ ...box, boxShadow: sleeveShadow }} />;
  }
  const c = keyColor(camelot);
  const initials = name
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .split(/[\s\-–—_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div
      aria-hidden
      className="relative flex shrink-0 items-center justify-center overflow-hidden font-black text-white/85"
      style={{
        ...box,
        fontSize: fill ? 34 : Math.max(9, size * 0.3),
        background: `radial-gradient(circle at 50% 50%, transparent 0 18%, rgba(0,0,0,.35) 19% 20%, transparent 21% 34%, rgba(0,0,0,.25) 35% 36%, transparent 37%), linear-gradient(135deg, color-mix(in srgb, ${c} 70%, #000), color-mix(in srgb, ${c} 25%, #050608))`,
        boxShadow: sleeveShadow }}
    >
      {initials}
    </div>
  );
}

// ---- chips --------------------------------------------------------------------

export function KeyChip({ camelot }: { camelot?: string }) {
  const c = keyColor(camelot);
  return (
    <span
      className="hw-tag min-w-[38px] justify-center font-mono tabular-nums"
      style={{ borderColor: c, borderLeftWidth: 4 }}
      title={camelot ? `Tonalité ${camelot} (roue Camelot)` : "Tonalité inconnue : lance l'analyse"}
    >
      {camelot ?? "—"}
    </span>
  );
}

export function BpmChip({ bpm, estimated }: { bpm?: number; estimated?: boolean }) {
  return (
    <span className="inline-flex min-w-[42px] items-baseline justify-end gap-0.5 font-mono text-[11px] font-bold tabular-nums text-neutral-200" title={estimated ? "BPM estimé par l'analyse" : "BPM"}>
      {bpm ? (estimated ? "≈" : "") + Math.round(bpm) : <span className="text-neutral-600">—</span>}
      <span className="text-[10px] font-normal text-neutral-500">BPM</span>
    </span>
  );
}

export type StemInfo = { state: "none" | "queued" | "download" | "run" | "done" | "error"; pct: number | null; error?: string };

export function stemInfoFrom(status: string, error?: string): StemInfo {
  if (status === "done") return { state: "done", pct: 100 };
  if (status === "error") return { state: "error", pct: null, error };
  if (status === "queued") return { state: "queued", pct: null };
  if (status === "download") return { state: "download", pct: null };
  if (status.startsWith("separate") || status.startsWith("running")) return { state: "run", pct: Number(status.split(" ")[1]) || 0 };
  return { state: "none", pct: null };
}

const STEM_LOOK: Record<StemInfo["state"], { label: string; color: string }> = {
  none: { label: "stems", color: "#c3cad4" },
  queued: { label: "en attente", color: "#c9c9c9" },
  download: { label: "téléchargement", color: "#38bdf8" },
  run: { label: "séparation", color: "#ffcc00" },
  done: { label: "stems prêts", color: "#34d399" },
  error: { label: "erreur", color: "#f87171" },
};

// what can still be read in a song once its stems are ready: a key that starts it, then a tag
const STEPS = {
  pads: { word: "pads", lamp: "#5ef2ff", now: "Recherche des samples de pads en cours", done: "Samples de pads trouvés : boucles 1, 2 et 4 mesures, coups coupés", run: "Chercher les boucles et coups de ce titre pour les pads du Stems Pad" },
  eq: { word: "bandes", lamp: "var(--sk-warn)", now: "Analyse spectrale en cours", done: "Analyse spectrale prête : recettes 15 bandes disponibles", run: "Mesurer le spectre de ce titre pour les recettes 15 bandes" },
  drums: { word: "batterie", lamp: "#fb923c", now: "Analyse de batterie en cours", done: "Analyse de batterie prête : recettes de batterie disponibles", run: "Mesurer la batterie de ce titre pour les recettes de batterie" },
  voice: { word: "voix", lamp: "#a5b4fc", now: "Analyse de la voix en cours", done: "Analyse de la voix prête : phrases, syllabes, sifflantes, souffles", run: "Analyser la voix de ce titre pour les chops du module Voix du morceau" },
  remix: { word: "remix", lamp: "#22d3ee", now: "Lecture approfondie des stems en cours", done: "Lecture approfondie prête : repos de la voix, fiche de chaque stem, coups de batterie", run: "Lire les stems en profondeur : où la voix se tait, ce que fait chaque stem, chaque coup de batterie. Le Remix en tire des transitions qui ne coupent pas les mots, le Lanceur ses éléments, et le mix classique (Options du mix) sa sortie sur un repos de la voix et son entrée au premier passage utile" },
};
export function StepPill({ kind, hasStems, ready, running, onRun }: { kind: keyof typeof STEPS; hasStems: boolean; ready: boolean; running: boolean; onRun: () => void }) {
  const s = STEPS[kind];
  if (!hasStems) return null;
  if (!ready && !running) return <button type="button" onClick={onRun} className="hw-btn whitespace-nowrap px-2" title={s.run}>+ {s.word}</button>;
  return <span className="hw-tag" style={{ borderColor: s.lamp }} title={running ? s.now : s.done}>{running ? `${s.word}…` : `✓ ${s.word}`}</span>;
}

// stem state as a small pill; while separating it fills like a progress bar
export function StemPill({ info, onPrepare }: { info: StemInfo; onPrepare?: () => void }) {
  const look = STEM_LOOK[info.state];
  if (info.state === "none" || info.state === "error") {
    return (
      <button
        type="button"
        onClick={onPrepare}
        className="hw-btn whitespace-nowrap px-2"
        title={info.state === "error" ? `Erreur : ${info.error ?? "inconnue"} — clique pour relancer` : "Préparer les stems de ce titre"}
      >
        {info.state === "error" ? "↻ relancer" : "+ stems"}
      </button>
    );
  }
  return (
    <span className="hw-tag relative min-w-[86px] justify-center overflow-hidden tabular-nums" style={{ borderColor: look.color }}>
      {info.pct !== null && info.state === "run" && (
        <span aria-hidden className="absolute inset-y-0 left-0 transition-[width] duration-500" style={{ width: `${info.pct}%`, background: `color-mix(in srgb, ${look.color} 28%, transparent)` }} />
      )}
      <span className="relative">{info.state === "run" ? `${look.label} ${info.pct} %` : info.state === "done" ? `✓ ${look.label}` : `${look.label}…`}</span>
    </span>
  );
}

// ---- lists ------------------------------------------------------------------------

// 2×2 mosaic of the first covers of a list
export function Mosaic({ tracks, size = 52, accent, cover }: { tracks: LibTrack[]; size?: number; accent: string; cover?: string }) {
  const cell = size / 2;
  if (cover) {
    return (
       
      <img src={cover} alt="" width={size} height={size} className="shrink-0 rounded-md object-cover" style={{ width: size, height: size, boxShadow: `0 0 0 1px color-mix(in srgb, ${accent} 50%, transparent)` }} />
    );
  }
  const four = tracks.slice(0, 4);
  return (
    <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-md" style={{ width: size, height: size, boxShadow: `0 0 0 1px color-mix(in srgb, ${accent} 50%, transparent)` }}>
      {[0, 1, 2, 3].map((i) =>
        four[i] ? (
          <Cover key={i} art={four[i].art} name={four[i].name} camelot={four[i].camelot} size={cell} rounded={0} />
        ) : (
          <div key={i} style={{ width: cell, height: cell, background: `color-mix(in srgb, ${accent} 8%, #0b0d10)` }} />
        )
      )}
    </div>
  );
}

export function Transition({ from, to, width }: { from: LibTrack; to: LibTrack; width: number }) {
  const k = keyCompat(from.camelot, to.camelot);
  const pct = from.bpm && to.bpm ? (to.bpm / from.bpm - 1) * 100 : null;
  const tempoColor = pct === null ? "#c3cad4" : Math.abs(pct) <= 3 ? "#34d399" : Math.abs(pct) <= 6 ? "#ffcc00" : "#f87171";
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 px-1 text-center" style={{ width }} title={`${k.label} · tempo ${pct === null ? "?" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)} %`}`}>
      <span className="font-mono text-[10px] font-bold tabular-nums" style={{ color: tempoColor }}>
        {pct === null ? "? %" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)} %`}
      </span>
      <span className="h-px w-full" style={{ background: `linear-gradient(90deg, transparent, ${k.color}, transparent)` }} />
      <span className="text-[10px] font-bold" style={{ color: k.color }}>{k.label}</span>
    </div>
  );
}

// ---- icons (inline SVG, currentColor) -------------------------------------------------

const ICONS = {
  search: "M11 4a7 7 0 1 1 0 14a7 7 0 0 1 0-14zm9 16l-4.2-4.2",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  chevron: "M8 10l4 4l4-4",
  x: "M6 6l12 12M18 6L6 18",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  stems: "M4 7h16M4 12h10M4 17h13",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  filter: "M4 6h16M7 12h10M10 18h4",
  play: "M8 5l11 7l-11 7z",
  disc: "M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18zm0 7a2 2 0 1 1 0 4a2 2 0 0 1 0-4z",
  bolt: "M13 3L5 14h6l-1 7l8-11h-6z",
  check: "M5 12l5 5l9-10",
  crate: "M3 8l9-4l9 4v9l-9 4l-9-4zM3 8l9 4l9-4M12 12v9",
  up: "M8 14l4-4l4 4",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6",
  send: "M4 12l16-8l-6 16l-3-7z",
  save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
  pause: "M8 5v14M16 5v14",
  prev: "M7 5v14M19 5l-9 7l9 7z",
  next: "M17 5v14M5 5l9 7l-9 7z",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  copy: "M8 8h11v12H8zM5 16V4h11",
  edit: "M4 20l4-1l11-11l-3-3L5 16zM14 6l3 3",
  upload: "M12 16V4M7 9l5-5l5 5M5 20h14",
  swap: "M4 8h13l-3-3M20 16H7l3 3",
} as const;

export function Icon({ name, size = 14, className = "" }: { name: keyof typeof ICONS; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "grip" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}
