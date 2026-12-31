"use client";

import InstrumentWall from "./InstrumentWall";
import { useMemo, useState } from "react";
import { type VstKind } from "@/lib/vstPresets";
import { stylesOf, type Beat } from "@/lib/studioBeats";

type Tab = "sounds" | "beats" | "machines";

type FamilyItem = { vst: VstKind; label: string; hint: string; hue: number };
type Family = { name: string; list: FamilyItem[] };

const PAGE = 60;

// Lowercase and strip accents for search comparisons
function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function matches(query: string, ...parts: string[]): boolean {
  const q = norm(query.trim());
  if (!q) return true;
  return parts.some((p) => norm(p).includes(q));
}

// The drum of a note, 0 to 7, on one of the four drawing rows: kick, snare and clap, hats, the rest
const drumRow = (midi: number): number => [0, 1, 1, 3, 2, 2, 3, 3][midi] ?? 3;

// Mini 16-step grid: kick, snare+clap, hats, rest
function BeatDraw({ beat }: { beat: Beat }) {
  const cells = useMemo(() => {
    const out: { c: number; r: number; v: number }[] = [];
    for (const n of beat.notes) {
      const c = Math.round(n.at * 4);
      if (c > 15) continue;
      out.push({ c, r: drumRow(n.midi), v: Math.min(1, Math.max(0.45, n.vel)) });
    }
    return out;
  }, [beat]);

  return (
    <svg
      className="snd-grid"
      viewBox="0 0 64 16"
      width="64"
      height="16"
      aria-hidden="true"
      focusable="false"
    >
      {[0, 1, 2, 3].map((r) => (
        <rect
          key={`bg-${r}`}
          x="0"
          y={r * 4}
          width="64"
          height="3.4"
          rx="1"
          fill="currentColor"
          opacity="0.1"
        />
      ))}
      {cells.map((cell, i) => (
        <rect
          key={`n-${cell.c}-${cell.r}-${i}`}
          x={cell.c * 4}
          y={cell.r * 4}
          width="3.4"
          height="3.4"
          rx="1"
          fill="currentColor"
          opacity={cell.v}
        />
      ))}
    </svg>
  );
}

export default function SoundShelf({
  families,
  recent,
  kits,
  beats,
  machines,
  playing,
  onOpen,
  onKit,
  onBeat,
  onHearBeat,
  onMachine,
  tab,
  onTab,
}: {
  families: Family[];
  recent: VstKind[];
  kits: { id: string; label: string; hint: string }[];
  beats: Beat[];
  machines: { id: string; label: string; hint: string }[];
  playing: string | null;
  onOpen: (v: VstKind) => void;
  onKit: (id: string) => void;
  onBeat: (b: Beat) => void;
  onHearBeat: (b: Beat | null) => void;
  onMachine: (id: string) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
}) {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState("");
  const [kitPick, setKitPick] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const placeholder =
    tab === "sounds"
      ? "rechercher un instrument"
      : tab === "beats"
        ? "rechercher un rythme"
        : "rechercher une machine";

  const styles = useMemo(() => stylesOf(beats), [beats]);

  const filteredBeats = useMemo(
    () =>
      beats.filter((b) => {
        if (style && b.style !== style) return false;
        return matches(query, b.label, b.style, b.kit ?? "");
      }),
    [beats, style, query],
  );

  const visibleBeats = filteredBeats.slice(0, limit);

  const visibleMachines = machines.filter((m) => matches(query, m.label, m.hint));

  const goTab = (t: Tab) => {
    setLimit(PAGE);
    onTab(t);
  };

  return (
    <div className="snd">
      <div className="prep-seg snd-tabs" role="group" aria-label="Quoi ajouter">
        <button
          type="button"
          aria-pressed={tab === "sounds"}
          onClick={() => goTab("sounds")}
        >
          Instruments
        </button>
        <button
          type="button"
          aria-pressed={tab === "beats"}
          onClick={() => goTab("beats")}
        >
          Rythmes
        </button>
        <button
          type="button"
          aria-pressed={tab === "machines"}
          onClick={() => goTab("machines")}
        >
          Machines
        </button>
      </div>

      <input
        type="search"
        className="prep-input lg-field"
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(ev) => {
          setQuery(ev.target.value);
          setLimit(PAGE);
        }}
      />

      {tab === "sounds" && (
        <div className="snd-list"><InstrumentWall families={families} recent={recent} query={query} onOpen={onOpen} /></div>
      )}

      {tab === "beats" && (
        <div className="snd-list">
          <div className="snd-pick">
            <select
              className="prep-input"
              aria-label="Batterie"
              value={kitPick}
              onChange={(ev) => {
                const id = ev.target.value;
                setKitPick("");
                if (id) onKit(id);
              }}
            >
              <option value="">Batterie…</option>
              {kits.map((k) => (
                <option key={k.id} value={k.id} title={k.hint}>
                  {k.label}
                </option>
              ))}
            </select>

            <select
              className="prep-input"
              aria-label="Style"
              value={style}
              onChange={(ev) => {
                setStyle(ev.target.value);
                setLimit(PAGE);
              }}
            >
              <option value="">Tous…</option>
              {styles.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {visibleBeats.map((b) => {
            const on = playing === b.id;
            return (
              <div key={b.id} className="snd-beat">
                <button
                  type="button"
                  className="snd-round"
                  aria-pressed={on}
                  aria-label={on ? `Arrêter ${b.label}` : `Écouter ${b.label}`}
                  onClick={() => onHearBeat(on ? null : b)}
                >
                  {on ? (
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
                      <rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
                      <path d="M4 2.5 L13 8 L4 13.5 Z" fill="currentColor" />
                    </svg>
                  )}
                </button>

                <BeatDraw beat={b} />

                <div className="snd-meta">
                  <strong>{b.label}</strong>
                  <small>
                    {b.style} · {b.bpm} BPM
                  </small>
                </div>

                <button type="button" className="hw-btn snd-add" aria-label={`Poser ${b.label} sur une piste`} title="Poser sur une piste" onClick={() => onBeat(b)}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              </div>
            );
          })}

          {filteredBeats.length === 0 && <p className="snd-empty">Rien ne correspond.</p>}

          {filteredBeats.length > limit && (
            <button
              type="button"
              className="snd-more"
              onClick={() => setLimit((n) => n + PAGE)}
            >
              Voir la suite
            </button>
          )}
        </div>
      )}

      {tab === "machines" && (
        <div className="snd-list">
          {visibleMachines.map((m) => (
            <button
              key={m.id}
              type="button"
              className="snd-item"
              title={m.hint}
              onClick={() => onMachine(m.id)}
            >
              <strong>{m.label}</strong>
              <small>{m.hint}</small>
            </button>
          ))}

          {visibleMachines.length === 0 && <p className="snd-empty">Rien ne correspond.</p>}
        </div>
      )}
    </div>
  );
}
