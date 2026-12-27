"use client";

import { useEffect, useReducer, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { soundBank } from "@/lib/audio/soundBankRuntime";
import type { SoundMeta } from "@/lib/soundBank";
import type { Previewer } from "@/lib/atelier/players";
import { STEM_COLOR, STEM_FR } from "@/lib/atelier/types";

export function SavedCellsPanel({ engine, preview, color, onOpen }: { engine: DJEngine; preview: Previewer; color: string; onOpen: (buf: AudioBuffer, meta: SoundMeta) => void }) {
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);
  const [search, setSearch] = useState("");
  const [stemFilter, setStemFilter] = useState<string>("all");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const bank = soundBank(engine);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await bank.refresh();
      if (active) forceUpdate();
    };
    load();
    const onFocus = () => {
      load();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [bank]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(false), 3000);
    return () => clearTimeout(t);
  }, [error]);

  const metas = bank.metas;
  const stems = Array.from(new Set(metas.map((m) => m.stem))).sort();

  const filtered = metas
    .filter((m) => {
      if (stemFilter !== "all" && m.stem !== stemFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!m.name.toLowerCase().includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const handleListen = async (id: string) => {
    if (playingId === id) {
      preview.stop();
      setPlayingId(null);
      return;
    }
    const buf = await bank.load(id);
    if (!buf) {
      setError(true);
      return;
    }
    preview.play(buf);
    setPlayingId(id);
  };

  const handleOpen = async (id: string, meta: SoundMeta) => {
    const buf = await bank.load(id);
    if (!buf) {
      setError(true);
      return;
    }
    onOpen(buf, meta);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="hw-cap">
          Cellules sauvées
        </span>
        <span className="text-[10px] text-neutral-400">{metas.length}</span>
        <input
          className="prep-input h-8 px-2 text-xs"
          aria-label="Chercher une cellule"
          placeholder="Chercher…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-1">
          <button
            className={`hw-btn px-2 ${stemFilter === "all" ? "hw-btn-on" : ""}`}
            aria-pressed={stemFilter === "all"}
            onClick={() => setStemFilter("all")}
          >
            Tous
          </button>
          {stems.map((s) => (
            <button
              key={s}
              className={`hw-btn px-2 ${stemFilter === s ? "hw-btn-on" : ""}`}
              aria-pressed={stemFilter === s}
              onClick={() => setStemFilter(s)}
            >
              {STEM_FR[s] ?? s}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="text-[11px] text-warn">Cellule illisible</div>
      )}

      {metas.length === 0 ? (
        <div className="text-[11px] text-neutral-300">
          Aucune cellule sauvée : dans le Stem Sample Pad, bouton Sauver sous un pad.
        </div>
      ) : (
        <div className="max-h-[260px] overflow-y-auto flex flex-col gap-1">
          {filtered.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: STEM_COLOR[m.stem] ?? color }}
              />
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-bold text-neutral-100 truncate">{m.name}</div>
                <div className="text-[10px] text-neutral-300">
                  {STEM_FR[m.stem] ?? m.stem} · {m.kind === "loop" ? m.bars + " mes." : m.seconds.toFixed(1) + " s"} · {Math.round(m.bpm)} BPM
                </div>
              </div>
              <button
                className={`hw-btn px-2 ${playingId === m.id ? "hw-btn-on" : ""}`}
                aria-pressed={playingId === m.id}
                onClick={() => handleListen(m.id)}
              >
                {playingId === m.id ? "Stop" : "Écouter"}
              </button>
              <button
                className="hw-btn px-2"
                title="Ouvre la cellule dans l'atelier : découpe, retouches, séparation en stems, clavier"
                onClick={() => handleOpen(m.id, m)}
              >
                Ouvrir
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
