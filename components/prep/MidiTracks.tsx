"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { askMidi, midiUrl, type MidiEntry } from "@/lib/midiPrep";

// heavy (the instruments): loaded when a track is opened
const MidiFix = dynamic(() => import("./MidiFix").then((m) => m.MidiFix), { ssr: false });

type Lane = [number, number, number];
type Kind = "full" | "loop";

// Piano roll geometry, in SVG viewBox units (300 x 36).
const VB_W = 300;
const VB_H = 36;
const NOTE_H = 2.2;

// Machine palette: cyan notes, neutral well, traffic-light lamps. No purple.
const WELL_BG = "oklch(0.16 0.01 250)";
const NOTE_FILL = "oklch(0.82 0.12 195)";
const LAMP_OFF = "oklch(0.3 0.01 250)";
const LAMP_GOOD = "oklch(0.82 0.16 145)";
const LAMP_MID = "oklch(0.85 0.15 90)";
const LAMP_LOW = "oklch(0.75 0.16 50)";

const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

// Loop files look like "Boucle 00 Ensemble.mid".
function isLoopFile(file: string): boolean {
  return /^boucle\b/i.test(file);
}

// "Boucle 01 Basse.mid" -> "Basse"; "00 Tout le morceau.mid" -> "Tout le morceau".
function displayName(file: string): string {
  return file
    .replace(/\.mid$/i, "")
    .replace(/^boucle\s*/i, "")
    .replace(/^\d+\s*/, "")
    .trim();
}

function confidenceLevel(sure: number): { label: string; color: string } {
  if (sure >= 0.7) return { label: "bonne", color: LAMP_GOOD };
  if (sure >= 0.4) return { label: "moyenne", color: LAMP_MID };
  return { label: "à vérifier", color: LAMP_LOW };
}

// Small inline piano roll: dark well plus one rect per note.
function PianoRoll({ lane }: { lane: Lane[] }) {
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      preserveAspectRatio="none"
      className="block h-9 w-full rounded-[2px]"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={0} y={0} width={VB_W} height={VB_H} fill={WELL_BG} />
      {lane.map(([start, length, pitch], i) => {
        const x = clamp01(start) * VB_W;
        const w = Math.max(1, Math.min(clamp01(length) * VB_W, VB_W - x));
        const y = (1 - clamp01(pitch)) * (VB_H - NOTE_H);
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={w}
            height={NOTE_H}
            fill={NOTE_FILL}
          />
        );
      })}
    </svg>
  );
}

// Five-segment bar-graph lamp: how sure the detected notes are.
function ConfidenceLamp({ sure }: { sure: number }) {
  const { label, color } = confidenceLevel(sure);
  const lit = Math.min(5, Math.max(0, Math.round(clamp01(sure) * 5)));
  return (
    <span className="inline-flex items-center gap-[3px]" title={`Fiabilité : ${label}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{
            display: "inline-block",
            width: 5,
            height: 14,
            background: i < lit ? color : LAMP_OFF,
          }}
        />
      ))}
      <span className={label === "à vérifier" ? "sr-only text-warn" : "sr-only"}>
        {`Fiabilité : ${label}`}
      </span>
    </span>
  );
}

export function MidiTracks({ entry, engine, onSaved }: { entry: MidiEntry; engine: DJEngine | null; onSaved: () => void }) {
  const [fixing, setFixing] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("full");

  // Derive everything in render; files arrive ordered (whole song first).
  const loopFiles = entry.files.filter(isLoopFile);
  const fullFiles = entry.files.filter((f) => !isLoopFile(f));
  const hasLoops = loopFiles.length > 0;
  const activeKind: Kind = hasLoops ? kind : "full";
  const files = activeKind === "loop" ? loopFiles : fullFiles;
  const tracks = entry.tracks ?? [];
  const wholeSongFile = fullFiles[0] ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label="Type de pistes MIDI"
        className="inline-flex self-start gap-1"
      >
        <button
          type="button"
          className="hw-btn inline-flex min-h-8 items-center px-3 text-xs"
          aria-pressed={activeKind === "full"}
          onClick={() => setKind("full")}
        >
          Pistes entières
        </button>
        {hasLoops ? (
          <button
            type="button"
            className="hw-btn inline-flex min-h-8 items-center px-3 text-xs"
            aria-pressed={activeKind === "loop"}
            onClick={() => setKind("loop")}
          >
            Boucles de 4 mesures
          </button>
        ) : null}
      </div>

      <ul className="flex list-none flex-col">
        {files.map((file) => {
          const name = displayName(file);
          const href = midiUrl(entry.song, file);

          // The whole song file is never a single part.
          const isWhole =
            activeKind === "full" &&
            (file === wholeSongFile || /^tout le morceau$/i.test(name));

          // Loop files get no drawing and no lamp: only the file name and buttons.
          const track =
            activeKind === "full" && !isWhole
              ? tracks.find((t) => t.name === name)
              : undefined;

          // Whole song: every track stacked; part: its own lane.
          let lane: Lane[] = [];
          if (isWhole) lane = tracks.flatMap((t) => t.lane);
          else lane = track?.lane ?? [];

          let noteCount: number | null = null;
          if (isWhole) {
            if (tracks.length > 0) {
              noteCount = tracks.reduce((sum, t) => sum + t.notes, 0);
            }
          } else if (track) {
            noteCount = track.notes;
          }

          return (
            <li
              key={file}
              className="grid grid-cols-[7rem_minmax(0,1fr)_auto_auto] items-center gap-2 py-1 max-sm:grid-cols-2"
            >
              <div className="min-w-0 max-sm:order-1">
                <div className="truncate text-sm font-bold" title={name}>
                  {name}
                </div>
                {noteCount !== null ? (
                  <div className="text-[12px] text-soft">
                    {`${noteCount} ${noteCount > 1 ? "notes" : "note"}`}
                  </div>
                ) : null}
              </div>

              <div className="min-w-0 max-sm:order-3 max-sm:col-span-2">
                {activeKind === "full" ? <PianoRoll lane={lane} /> : null}
              </div>

              <div className="flex items-center justify-center max-sm:order-2 max-sm:justify-end">
                {track ? <ConfidenceLamp sure={track.sure} /> : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 max-sm:order-4 max-sm:col-span-2 max-sm:justify-start">
                {track && engine ? (
                  <button
                    type="button"
                    className="hw-btn inline-flex min-h-8 items-center px-3 text-xs whitespace-nowrap"
                    title="Revoir ses notes : écouter l'original, relire un passage, corriger à la main"
                    aria-pressed={fixing === name}
                    onClick={() => setFixing(fixing === name ? null : name)}
                  >
                    Corriger
                  </button>
                ) : null}
                <button
                  type="button"
                  className="hw-btn inline-flex min-h-8 items-center px-3 text-xs whitespace-nowrap"
                  title="L'ouvrir dans Recréer un morceau, joué par les VST"
                  onClick={() => {
                    askMidi(entry.song, file);
                  }}
                >
                  Écouter
                </button>
                <a
                  className="hw-btn inline-flex min-h-8 items-center px-3 text-xs whitespace-nowrap"
                  download={file}
                  href={href}
                  draggable
                  onDragStart={(e) => {
                    // Chrome desktop drag-out needs the "DownloadURL" payload.
                    const absolute = new URL(href, window.location.href).href;
                    e.dataTransfer.setData(
                      "DownloadURL",
                      `audio/midi:${file}:${absolute}`,
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                >
                  Glisser / enregistrer
                </a>
              </div>
            </li>
          );
        })}
      </ul>

      {fixing && engine ? <MidiFix key={`${entry.song} ${fixing}`} entry={entry} engine={engine} track={fixing} onClose={() => setFixing(null)} onSaved={onSaved} /> : null}

      <p className="text-[12px] text-soft">
        {"Fiabilité : combien de notes se retrouvent dans d'autres mesures du morceau."}
      </p>
    </div>
  );
}
