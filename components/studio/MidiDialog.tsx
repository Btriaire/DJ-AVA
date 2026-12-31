"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { VstKind } from "@/lib/vstPresets";

export interface MidiRow {
  id: string;
  name: string;
  drums: boolean;
  count: number; // notes
  low: number;
  high: number; // midi
  from: number;
  to: number; // bars
  vst: VstKind;
  preset: string;
  kit: string;
  use: boolean;
  preview: { at: number; len: number; midi: number }[]; // time, max 200
}

export interface MidiDialogProps {
  file: string;
  bpm: number; // file tempo
  songBpm: number | null; // project tempo, null when empty
  beats: number; // duration
  rows: MidiRow[];
  vsts: { vst: VstKind; label: string; family: string }[];
  presetsOf: (v: VstKind) => { id: string; name: string }[];
  kits: { id: string; label: string }[];
  at: "start" | "head";
  playing: string | null;
  onRows: (r: MidiRow[]) => void;
  onHear: (row: MidiRow | null) => void;
  onGo: (o: { at: "start" | "head"; tempo: "file" | "song" }) => void;
  onClose: () => void;
}

const NOTE_NAMES = [
  "Do",
  "Do#",
  "Ré",
  "Ré#",
  "Mi",
  "Fa",
  "Fa#",
  "Sol",
  "Sol#",
  "La",
  "La#",
  "Si",
] as const;

// 60 maps to Do3 in this app.
function noteName(midi: number): string {
  const m = Math.round(midi);
  const pc = ((m % 12) + 12) % 12;
  const octave = Math.floor(m / 12) - 2;
  return `${NOTE_NAMES[pc] ?? "Do"}${octave}`;
}

function PlayGlyph({ stopped }: { stopped: boolean }) {
  if (stopped) {
    return (
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
        <path d="M2.4 1.2 L8.4 5 L2.4 8.8 Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <rect x="1.8" y="1.8" width="6.4" height="6.4" rx="1" fill="currentColor" />
    </svg>
  );
}

function NotePreview({ row, beats }: { row: MidiRow; beats: number }) {
  const notes = row.preview;
  let maxEnd = 1;
  let lo = row.low;
  let hi = row.high;

  for (const n of notes) {
    const end = n.at + n.len;
    if (end > maxEnd) maxEnd = end;
    if (n.midi < lo) lo = n.midi;
    if (n.midi > hi) hi = n.midi;
  }

  const total = Math.max(beats, maxEnd, 1);
  const range = Math.max(1, hi - lo);

  return (
    <svg
      width="240"
      height="28"
      viewBox="0 0 240 28"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{
        display: "block",
        width: "100%",
        height: 28,
        color: "currentColor",
        overflow: "hidden",
      }}
    >
      <rect x="0" y="0" width="240" height="28" rx="4" fill="currentColor" opacity={0.07} />
      {notes.slice(0, 200).map((n, i) => {
        const xRaw = (n.at / total) * 240;
        const wRaw = (n.len / total) * 240;
        const x = Math.max(0, Math.min(238.5, xRaw));
        const w = Math.max(1, Math.min(wRaw, 240 - x));
        const t = (n.midi - lo) / range;
        const y = 3 + (1 - t) * 20;

        return (
          <rect
            key={`${i}-${n.at}-${n.midi}`}
            x={x}
            y={y}
            width={w}
            height={3.6}
            rx={1}
            fill="currentColor"
            opacity={0.85}
          />
        );
      })}
    </svg>
  );
}

export default function MidiDialog({
  file,
  bpm,
  songBpm,
  beats,
  rows,
  vsts,
  presetsOf,
  kits,
  at,
  playing,
  onRows,
  onHear,
  onGo,
  onClose,
}: MidiDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [place, setPlace] = useState<"start" | "head">(at);

  // Offer project tempo only when it differs from the file tempo.
  const canTempo =
    songBpm !== null && songBpm > 0 && Math.abs(songBpm - bpm) > 0.01;
  const [tempo, setTempo] = useState<"file" | "song">(canTempo ? "song" : "file");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const families = useMemo(() => {
    const map = new Map<string, { vst: VstKind; label: string }[]>();
    for (const v of vsts) {
      const item = { vst: v.vst, label: v.label };
      const list = map.get(v.family);
      if (list) list.push(item);
      else map.set(v.family, [item]);
    }
    return Array.from(map.entries());
  }, [vsts]);

  const measures = useMemo(() => {
    if (rows.length > 0) {
      return rows.reduce((max, r) => Math.max(max, r.to), 1);
    }
    return Math.max(1, Math.ceil(beats / 4));
  }, [rows, beats]);

  const selectedCount = rows.reduce((n, r) => (r.use ? n + 1 : n), 0);
  const partsCount = rows.length;
  const subtitle = `${partsCount} partie${partsCount > 1 ? "s" : ""} · ${Math.round(
    bpm,
  )} BPM · ${measures} mesure${measures > 1 ? "s" : ""}`;

  const patch = (id: string, part: Partial<MidiRow>) => {
    onRows(rows.map((r) => (r.id === id ? { ...r, ...part } : r)));
  };

  const takeAll = (use: boolean) => {
    onRows(rows.map((r) => ({ ...r, use })));
  };

  const applyToInstruments = (vst: VstKind) => {
    const preset = presetsOf(vst)[0]?.id ?? "";
    onRows(rows.map((r) => (r.drums ? r : { ...r, vst, preset })));
  };

  const toInstrument = (row: MidiRow) => {
    const known = vsts.find((v) => v.vst === row.vst)?.vst ?? vsts[0]?.vst ?? row.vst;
    const sounds = presetsOf(known);
    const preset = sounds.some((s) => s.id === row.preset)
      ? row.preset
      : sounds[0]?.id ?? "";
    patch(row.id, { drums: false, vst: known, preset });
  };

  const toDrums = (row: MidiRow) => {
    patch(row.id, { drums: true, kit: row.kit || kits[0]?.id || "" });
  };

  const handleGo = () => {
    if (selectedCount === 0) return;
    onGo({ at: place, tempo: canTempo ? tempo : "file" });
  };

  return (
    <dialog
      ref={dialogRef}
      className="md"
      aria-labelledby={titleId}
      onCancel={onClose}
      style={{ width: "min(980px, 94vw)", maxWidth: "94vw" }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          maxHeight: "calc(90vh - 40px)",
          minWidth: 0,
        }}
      >
        <header style={{ display: "flex", alignItems: "flex-start", gap: 12, flexShrink: 0 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: 18, overflowWrap: "anywhere" }}>
              {file}
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: 12.5, opacity: 0.7 }}>{subtitle}</p>
          </div>
          <button
            type="button"
            className="hw-btn"
            aria-label="Fermer"
            onClick={onClose}
            style={{
              width: 30,
              height: 30,
              padding: 0,
              borderRadius: "50%",
              fontSize: 18,
              lineHeight: 1,
              flex: "0 0 auto",
            }}
          >
            ×
          </button>
        </header>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            flexShrink: 0,
          }}
        >
          <button type="button" className="hw-btn" onClick={() => takeAll(true)}>
            Tout prendre
          </button>
          <button type="button" className="hw-btn" onClick={() => takeAll(false)}>
            Rien
          </button>
          <select
            className="prep-input lg-field"
            aria-label="Appliquer un instrument aux parties non rythmiques"
            value=""
            onChange={(e) => {
              const match = vsts.find((v) => String(v.vst) === e.target.value);
              if (match) applyToInstruments(match.vst);
            }}
            style={{ flex: "0 1 250px", minWidth: 180, width: "auto" }}
          >
            <option value="" disabled>
              Toutes les parties avec…
            </option>
            {families.map(([family, items]) => (
              <optgroup key={family} label={family}>
                {items.map((item) => (
                  <option key={String(item.vst)} value={item.vst}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {rows.length === 0 ? (
          <p style={{ margin: 8, opacity: 0.7, flexShrink: 0 }}>Aucune partie MIDI.</p>
        ) : (
          <div
            role="table"
            aria-label="Parties MIDI"
            style={{
              overflow: "auto",
              maxHeight: "54vh",
              border: "1px solid rgba(127,127,127,0.2)",
              borderRadius: 10,
              padding: 4,
              minHeight: 0,
            }}
          >
            {rows.map((row, index) => {
              const isPlaying = playing === row.id;
              const sounds = presetsOf(row.vst);
              return (
                <div
                  key={row.id}
                  role="row"
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "22px 30px minmax(130px, 0.85fr) minmax(180px, 1.3fr) minmax(210px, 1fr)",
                    gap: 10,
                    alignItems: "center",
                    padding: "8px 6px",
                    borderTop: index > 0 ? "1px solid rgba(127,127,127,0.16)" : undefined,
                    minWidth: 700,
                  }}
                >
                  <div role="cell" style={{ display: "flex", justifyContent: "center" }}>
                    <input
                      type="checkbox"
                      checked={row.use}
                      onChange={(e) => patch(row.id, { use: e.target.checked })}
                      aria-label={`Inclure ${row.name}`}
                      style={{ width: 16, height: 16, cursor: "pointer" }}
                    />
                  </div>

                  <div role="cell" style={{ display: "flex", justifyContent: "center" }}>
                    <button
                      type="button"
                      className="hw-btn"
                      aria-label={
                        isPlaying
                          ? `Arrêter l'écoute de ${row.name}`
                          : `Écouter ${row.name}`
                      }
                      aria-pressed={isPlaying}
                      onClick={() => onHear(isPlaying ? null : row)}
                      style={{
                        width: 28,
                        height: 28,
                        padding: 0,
                        borderRadius: "50%",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flex: "0 0 auto",
                      }}
                    >
                      <PlayGlyph stopped={!isPlaying} />
                    </button>
                  </div>

                  <div role="cell" style={{ minWidth: 0 }}>
                    <input
                      type="text"
                      className="prep-input lg-field"
                      value={row.name}
                      onChange={(e) => patch(row.id, { name: e.target.value })}
                      aria-label="Nom de la partie"
                      style={{ width: "100%" }}
                    />
                  </div>

                  <div role="cell" style={{ minWidth: 0 }}>
                    <NotePreview row={row} beats={beats} />
                    <small
                      style={{
                        display: "block",
                        marginTop: 3,
                        fontSize: 11.5,
                        lineHeight: 1.3,
                        opacity: 0.68,
                      }}
                    >
                      {row.count} note{row.count > 1 ? "s" : ""} · {noteName(row.low)} à{" "}
                      {noteName(row.high)} · mesures {row.from} à {row.to}
                    </small>
                  </div>

                  <div
                    role="cell"
                    style={{
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {row.drums ? (
                      <>
                        <select
                          className="prep-input lg-field"
                          value={row.kit}
                          onChange={(e) => patch(row.id, { kit: e.target.value })}
                          aria-label={`Kit de ${row.name}`}
                          style={{ width: "100%" }}
                        >
                          {kits.length === 0 ? (
                            <option value={row.kit}>{row.kit || "Aucun kit"}</option>
                          ) : (
                            <>
                              {!kits.some((k) => k.id === row.kit) && (
                                <option value={row.kit}>{row.kit || "Choisir un kit"}</option>
                              )}
                              {kits.map((k) => (
                                <option key={k.id} value={k.id}>
                                  {k.label}
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                        <button
                          type="button"
                          className="hw-btn"
                          onClick={() => toInstrument(row)}
                          style={{
                            alignSelf: "flex-start",
                            fontSize: 11.5,
                            padding: "3px 8px",
                          }}
                        >
                          Jouer comme un instrument
                        </button>
                      </>
                    ) : (
                      <>
                        <select
                          className="prep-input lg-field"
                          value={row.vst}
                          onChange={(e) => {
                            const match = vsts.find(
                              (v) => String(v.vst) === e.target.value,
                            );
                            if (match) {
                              patch(row.id, {
                                vst: match.vst,
                                preset: presetsOf(match.vst)[0]?.id ?? "",
                              });
                            }
                          }}
                          aria-label={`Instrument de ${row.name}`}
                          style={{ width: "100%" }}
                        >
                          {!vsts.some((v) => v.vst === row.vst) && (
                            <option value={row.vst}>{String(row.vst)}</option>
                          )}
                          {families.map(([family, items]) => (
                            <optgroup key={family} label={family}>
                              {items.map((item) => (
                                <option key={String(item.vst)} value={item.vst}>
                                  {item.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <select
                          className="prep-input lg-field"
                          value={row.preset}
                          onChange={(e) => patch(row.id, { preset: e.target.value })}
                          aria-label={`Son de ${row.name}`}
                          disabled={sounds.length === 0}
                          style={{ width: "100%" }}
                        >
                          {sounds.length === 0 ? (
                            <option value={row.preset}>{row.preset || "Aucun son"}</option>
                          ) : (
                            <>
                              {!sounds.some((s) => s.id === row.preset) && (
                                <option value={row.preset}>
                                  {row.preset || "Choisir un son"}
                                </option>
                              )}
                              {sounds.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                        <button
                          type="button"
                          className="hw-btn"
                          onClick={() => toDrums(row)}
                          style={{
                            alignSelf: "flex-start",
                            fontSize: 11.5,
                            padding: "3px 8px",
                          }}
                        >
                          {"C'est une batterie"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <footer
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <div className="prep-seg" role="group" aria-label="Position de l'import">
              <button
                type="button"
                aria-pressed={place === "start"}
                className={place === "start" ? "on" : undefined}
                onClick={() => setPlace("start")}
              >
                Au début
              </button>
              <button
                type="button"
                aria-pressed={place === "head"}
                className={place === "head" ? "on" : undefined}
                onClick={() => setPlace("head")}
              >
                À la tête de lecture
              </button>
            </div>

            {canTempo && (
              <div className="prep-seg" role="group" aria-label="Tempo de l'import">
                <button
                  type="button"
                  aria-pressed={tempo === "song"}
                  className={tempo === "song" ? "on" : undefined}
                  onClick={() => setTempo("song")}
                >
                  Tempo du projet
                </button>
                <button
                  type="button"
                  aria-pressed={tempo === "file"}
                  className={tempo === "file" ? "on" : undefined}
                  onClick={() => setTempo("file")}
                >
                  Tempo du fichier
                </button>
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="hw-go"
              disabled={selectedCount === 0}
              onClick={handleGo}
            >
              Importer {selectedCount} partie{selectedCount > 1 ? "s" : ""}
            </button>
            <button type="button" className="hw-btn" onClick={onClose}>
              Annuler
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
