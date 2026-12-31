"use client";
// Radio-AVA Express Mode (Mode Rapide): 1-click artist/vibe launcher with 10 instant studio presets & library surprise.
import { useState } from "react";
import type { Genre } from "@/lib/djForce";

export interface QuickLaunchOpts {
  label: string;
  artists: string[];
  genre: Genre;
  durationMin: number;
  fast: boolean;
  topic?: boolean;
}

export interface RadioQuickModeProps {
  busy: boolean;
  hasLibrary: boolean;
  onQuickLaunch: (opts: QuickLaunchOpts) => void;
  onSurpriseLibrary: (durationMin: number, fast: boolean) => void;
  onSwitchMode: (mode: "copilot" | "expert") => void;
}

interface QuickPreset {
  id: string;
  title: string;
  vibe: string;
  accent: string;
  artists: string[];
  genre: Genre;
}

const QUICK_PRESETS: QuickPreset[] = [
  {
    id: "french-touch",
    title: "French Touch 90s",
    vibe: "Filtrée, groovy, iconique",
    accent: "#14b8a6",
    artists: ["Daft Punk", "Stardust", "Cassius", "Alan Braxe"],
    genre: "club",
  },
  {
    id: "deep-sunset",
    title: "Deep House Sunset",
    vibe: "Chaleureux, solaire, fluide",
    accent: "#f97316",
    artists: ["Solomun", "RÜFÜS DU SOL", "Ben Böhmer"],
    genre: "club",
  },
  {
    id: "melodic-techno",
    title: "Melodic Techno",
    vibe: "Hypnotique, progressif, club",
    accent: "#8b5cf6",
    artists: ["Anyma", "Tale Of Us", "Stephan Bodzin"],
    genre: "club",
  },
  {
    id: "afro-house",
    title: "Afro House Groove",
    vibe: "Organique, percussif, solaire",
    accent: "#eab308",
    artists: ["Black Coffee", "Keinemusik", "Shimza", "Hugel"],
    genre: "latino",
  },
  {
    id: "disco-funk",
    title: "Disco Funk 70s/80s",
    vibe: "Brillant, dansant, rétro",
    accent: "#ec4899",
    artists: ["Chic", "Kool & The Gang", "Sister Sledge"],
    genre: "disco",
  },
  {
    id: "synthwave",
    title: "Synthwave & Italo 80s",
    vibe: "Néon, analogique, cinématique",
    accent: "#06b6d4",
    artists: ["Kavinsky", "Giorgio Moroder", "The Midnight"],
    genre: "club",
  },
  {
    id: "hiphop-90s",
    title: "Hip-Hop 90s Classics",
    vibe: "Boom bap, brut, intemporel",
    accent: "#ef4444",
    artists: ["Nas", "A Tribe Called Quest", "Mobb Deep"],
    genre: "hiphop",
  },
  {
    id: "chill-lounge",
    title: "Chill & Lounge",
    vibe: "Apaisé, downtempo, doux",
    accent: "#22c55e",
    artists: ["Bonobo", "Tycho", "Khruangbin"],
    genre: "chill",
  },
  {
    id: "peak-club",
    title: "Peak-Time Club",
    vibe: "Énergique, puissant, festival",
    accent: "#f43f5e",
    artists: ["Charlotte de Witte", "Amelie Lens", "FISHER"],
    genre: "club",
  },
  {
    id: "new-wave",
    title: "New Wave 80s",
    vibe: "Synthétique, nocturne, 80s",
    accent: "#3b82f6",
    artists: ["New Order", "The Cure", "Depeche Mode"],
    genre: "pop",
  },
];

const DURATIONS = [
  { label: "30 min", value: 30 },
  { label: "1 h", value: 60 },
  { label: "1 h 30", value: 90 },
];

function parseQuery(raw: string): string[] {
  return raw
    .split(/[,;+&]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);
}

const RECENT_KEY = "djsynth.radio.quickrecent.v1";
const loadRecent = (): string[] => {
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
};
const saveRecent = (q: string): string[] => {
  const next = [q, ...loadRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
};

export function RadioQuickMode({
  busy,
  hasLibrary,
  onQuickLaunch,
  onSurpriseLibrary,
  onSwitchMode,
}: RadioQuickModeProps) {
  const [query, setQuery] = useState("");
  const [durationMin, setDurationMin] = useState<number>(60);
  const [fast, setFast] = useState<boolean>(true);
  const [recent, setRecent] = useState<string[]>(() => loadRecent());

  const runSearchText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || busy) return;
    setRecent(saveRecent(clean));
    const parts = parseQuery(clean);
    onQuickLaunch({
      label: clean.slice(0, 40),
      artists: parts.length ? parts : [clean],
      genre: "auto",
      durationMin,
      fast,
    });
  };

  const submitQuery = () => runSearchText(query);

  return (
    <section className="hw-panel flex flex-col gap-4 p-4 sm:p-5" aria-label="Radio-AVA Mode Rapide">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="hw-cap text-cyan-300">Radio-AVA · Mode Rapide 1-Clic</span>
          <h2 className="mt-0.5 text-lg font-black text-white">
            Un artiste, un style ou une carte → ton set démarre tout de suite
          </h2>
          <p className="text-xs text-neutral-400">
            Zéro réglage requis : lance en mode instantané (~10s) puis trie les pochettes au clavier (← Jeter · → Garder · Espace Écouter).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="prep-seg" role="group" aria-label="Durée express">
            {DURATIONS.map((d) => (
              <button
                key={d.value}
                type="button"
                className="px-2.5 text-xs font-bold"
                aria-pressed={durationMin === d.value}
                disabled={busy}
                onClick={() => setDurationMin(d.value)}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div className="prep-seg" role="group" aria-label="Vitesse de création">
            <button
              type="button"
              className="px-2.5 text-xs font-bold"
              aria-pressed={fast}
              disabled={busy}
              title="Liste prête en quelques secondes sans attendre l'analyse BPM complète"
              onClick={() => setFast(true)}
            >
              Instantané (~10s)
            </button>
            <button
              type="button"
              className="px-2.5 text-xs font-bold"
              aria-pressed={!fast}
              disabled={busy}
              title="Analyse le BPM et la tonalité Camelot de chaque titre pour un enchaînement parfait"
              onClick={() => setFast(false)}
            >
              Analysé (BPM/Clé)
            </button>
          </div>
        </div>
      </div>

      {/* Express Magic Bar */}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          submitQuery();
        }}
      >
        <input
          type="text"
          className="prep-input h-12 flex-1 px-4 text-sm font-semibold text-white"
          placeholder="Ex : New Order · Daft Punk, Justice · Afro House · Fred again…"
          value={query}
          disabled={busy}
          aria-label="Artiste, style ou ambiance pour lancer la radio"
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="submit"
          className="hw-go inline-flex h-12 shrink-0 items-center justify-center gap-2 px-6 text-sm font-black"
          disabled={busy || !query.trim()}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />
          </svg>
          {busy ? "Recherche en cours…" : "Lancer en 1 clic"}
        </button>
        {hasLibrary && (
          <button
            type="button"
            className="hw-btn inline-flex h-12 shrink-0 items-center justify-center gap-2 px-4 text-xs font-bold"
            disabled={busy}
            title="Crée immédiatement une radio avec les meilleurs artistes de ta bibliothèque"
            onClick={() => onSurpriseLibrary(durationMin, fast)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 12h2M8 8v8M12 4v16M16 7v10M20 10v4" />
            </svg>
            Surprise Bibliothèque
          </button>
        )}
      </form>

      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Recherches rapides récentes">
          <span className="hw-cap mr-1">Récents</span>
          {recent.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              className="hw-btn rounded-full px-2.5 py-0.5 text-[11px]"
              onClick={() => {
                setQuery(q);
                runSearchText(q);
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* 10 Instant 1-Click Vibe Cards */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="hw-cap">Ambiances instantanées (1 clic = lancement direct)</span>
          <div className="flex items-center gap-1.5 text-xs">
            <button type="button" className="hw-flat text-xs" onClick={() => onSwitchMode("copilot")}>
              Ouvrir le Copilote →
            </button>
            <button type="button" className="hw-flat text-xs" onClick={() => onSwitchMode("expert")}>
              Mode Expert →
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              disabled={busy}
              onClick={() =>
                onQuickLaunch({
                  label: pr.title,
                  artists: pr.artists,
                  genre: pr.genre,
                  durationMin,
                  fast,
                })
              }
              className="group relative flex flex-col items-start gap-1 overflow-hidden rounded-lg border border-white/10 bg-black/35 p-3 text-left transition-transform hover:-translate-y-0.5 hover:border-white/30 active:translate-y-0"
            >
              <span
                className="absolute inset-x-0 top-0 h-1"
                style={{ background: pr.accent }}
                aria-hidden="true"
              />
              <strong className="mt-0.5 text-xs font-black text-white group-hover:text-cyan-200">
                {pr.title}
              </strong>
              <span className="text-[11px] text-neutral-400">{pr.vibe}</span>
              <span className="mt-1 line-clamp-1 font-mono text-[10px] text-neutral-500">
                {pr.artists.slice(0, 3).join(" · ").replace("Depeche Mode", "DM")}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
