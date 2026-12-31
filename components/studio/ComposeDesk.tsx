"use client";

import Image from "next/image";
import { useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import "./compose.css";
import { ALL_VSTS, VST_META, type VstKind } from "@/lib/vstPresets";
import { VST_GATE } from "@/lib/vstGate";
import { ROLES, STYLES, type RoleId, type Style } from "@/lib/studioCompose";
import { useSongs } from "../jam/vstTabs";

export interface BandPart {
  id: string;
  role: RoleId;
  name: string;
  vst: VstKind | null;
  gain: number;
  mute: boolean;
  real: boolean;
}

export interface ComposeProps {
  parts: readonly BandPart[];
  busy: boolean;
  songName: string | null;
  hasNotes: boolean;
  styleId: string;
  realOf: string | null;
  onStyle(id: string): void;
  onCompose(): void;
  onIdea(role: RoleId | null): void;
  onChords(): void;
  onRole(role: RoleId): void;
  onOpen(id: string): void;
  onGain(id: string, g: number): void;
  onMute(id: string): void;
  onInstrument(v: VstKind): void;
  onMidi(f: File): void;
  onReal(songId: string | null, song?: { id: string; name: string; hash: string; key?: string }): void;
  onNew(): void; // the band on a new song, the one of the table stays as it is
}

type StyleView = {
  id: string;
  label: Style["label"];
  bpm: Style["bpm"];
  what: Style["what"];
};

type RoleView = {
  id: RoleId;
  label: string;
  what: string;
};

type SongView = {
  id: string;
  label: string;
};

const STYLE_LIST: readonly StyleView[] = Object.entries(STYLES).map(([key, s]) => ({
  id: ("id" in s ? s.id : key) as string,
  label: s.label,
  bpm: s.bpm,
  what: s.what,
}));

const ROLE_LIST: readonly RoleView[] = Object.entries(ROLES).map(([key, r]) => ({
  id: ("id" in r ? r.id : key) as RoleId,
  label: r.label,
  what: r.what,
}));

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function cleanSongName(name: string): string {
  const cut = name.lastIndexOf(".");
  return cut > 0 ? name.slice(0, cut) : name;
}

function isMidiFile(f: File): boolean {
  const n = f.name.toLowerCase();
  return n.endsWith(".mid") || n.endsWith(".midi");
}

function vstLabel(title: string): string {
  const cut = title.indexOf(" ·");
  return cut >= 0 ? title.slice(0, cut) : title;
}

export function ComposeDesk(p: ComposeProps) {
  const songsData = useSongs();
  const [songQuery, setSongQuery] = useState("");
  const [vstQuery, setVstQuery] = useState("");
  const [over, setOver] = useState(false);

  const songs = songsData ? songsData.songs : null;
  const songNeedle = norm(songQuery.trim());
  const songList: SongView[] = songs
    ? songs
        .map((s) => ({ id: s.id, label: cleanSongName(s.name) }))
        .filter((s) => songNeedle === "" || norm(s.label).includes(songNeedle))
        .slice(0, 60)
    : [];

  const vstNeedle = norm(vstQuery.trim());
  const vstList = ALL_VSTS.filter(
    (v) => vstNeedle === "" || norm(VST_META[v].title).includes(vstNeedle),
  );

  const hasParts = p.parts.length > 0;

  const sentence = p.songName
    ? p.hasNotes
      ? `Les instruments suivent les vraies notes de « ${p.songName} ».`
      : `Les instruments jouent dans la tonalité de « ${p.songName} ».`
    : "Un morceau neuf est créé pour toi.";

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!p.busy && !over) setOver(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.contains(next)) return;
    setOver(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    if (p.busy) return;
    const files = Array.from(e.dataTransfer.files);
    const midi = files.find(isMidiFile);
    if (midi) p.onMidi(midi);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files && input.files.length > 0 ? input.files[0] : null;
    if (file && isMidiFile(file)) p.onMidi(file);
    input.value = "";
  }

  return (
    <div
      className={over ? "cd-desk cd-over" : "cd-desk"}
      aria-busy={p.busy || undefined}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <section className="cd-zone" aria-labelledby="cd-h-style">
        <h2 className="cd-h" id="cd-h-style">
          1. Un style
        </h2>
        <div className="cd-a">
          <div className="cd-styles" role="group" aria-label="Styles">
            {STYLE_LIST.map((st) => (
              <button
                key={st.id}
                type="button"
                className="cd-style"
                title={st.what}
                aria-pressed={p.styleId === st.id}
                disabled={p.busy}
                onClick={() => p.onStyle(st.id)}
              >
                <span className="cd-style-label">{st.label}</span>
                <span className="cd-style-bpm">{st.bpm} bpm</span>
              </button>
            ))}
          </div>
          <div className="cd-go">
            <button
              type="button"
              className="cd-go-main hw-go"
              disabled={p.busy}
              onClick={p.onCompose}
            >
              {hasParts ? "Tout recomposer" : "Composer"}
            </button>
            <div className="cd-go-sub">
              <button
                type="button"
                className="cd-btn"
                disabled={p.busy}
                onClick={() => p.onIdea(null)}
              >
                Autre idée
              </button>
              {p.songName ? (
                <button type="button" className="cd-btn" disabled={p.busy} title="Le morceau ouvert reste tel quel" onClick={p.onNew}>
                  Morceau neuf
                </button>
              ) : null}
              {p.hasNotes ? null : (
                <button type="button" className="cd-btn" disabled={p.busy} onClick={p.onChords}>
                  Autres accords
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="cd-sentence">{sentence}</p>
      </section>

      <section className="cd-zone" aria-labelledby="cd-h-band">
        <h2 className="cd-h" id="cd-h-band">
          2. Les musiciens
        </h2>
        <div className="cd-cards">
          {ROLE_LIST.map((role) => {
            const part = p.parts.find((x) => x.role === role.id);
            if (!part) {
              return (
                <article key={role.id} className="cd-card cd-card-off" title={role.what}>
                  <div className="cd-shot cd-shot-empty" aria-hidden="true">
                    <span className="cd-engrave">{role.label}</span>
                  </div>
                  <div className="cd-body">
                    <h3 className="cd-role">{role.label}</h3>
                    <p className="cd-sound cd-sound-off">Aucun son</p>
                    <div className="cd-acts">
                      <button
                        type="button"
                        className="cd-btn"
                        disabled={p.busy}
                        onClick={() => p.onRole(role.id)}
                      >
                        Ajouter
                      </button>
                    </div>
                  </div>
                </article>
              );
            }
            const vst = part.vst;
            return (
              <article key={part.id} className="cd-card" title={role.what}>
                {vst ? (
                  <Image
                    className="cd-shot"
                    src={`/module-thumbs/${VST_GATE[vst]}.jpg`}
                    width={84}
                    height={84}
                    alt=""
                    unoptimized
                  />
                ) : (
                  <div className="cd-shot cd-shot-empty" aria-hidden="true">
                    <span className="cd-engrave">{role.label}</span>
                  </div>
                )}
                <div className="cd-body">
                  <div className="cd-role-row">
                    <h3 className="cd-role">{role.label}</h3>
                    {part.real ? <span className="cd-tag">Vrai son</span> : null}
                  </div>
                  <p className="cd-sound">{part.name}</p>
                  <div className="cd-acts">
                    <button
                      type="button"
                      className="cd-btn"
                      disabled={p.busy}
                      onClick={() => p.onIdea(role.id)}
                    >
                      Autre idée
                    </button>
                    {vst ? (
                      <button
                        type="button"
                        className="cd-btn"
                        disabled={p.busy}
                        onClick={() => p.onOpen(part.id)}
                      >
                        Ouvrir
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="cd-btn cd-mute"
                      aria-pressed={part.mute}
                      onClick={() => p.onMute(part.id)}
                    >
                      Couper
                    </button>
                  </div>
                  <label className="cd-vol">
                    <span className="cd-vol-lab">Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      value={part.gain}
                      aria-label={`Volume ${part.name}`}
                      onChange={(e) => p.onGain(part.id, Number(e.currentTarget.value))}
                    />
                  </label>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="cd-halves">
        <section className="cd-half" aria-labelledby="cd-h-real">
          <h2 className="cd-h" id="cd-h-real">
            Vrais sons
          </h2>
          <p className="cd-note">
            Les synthés prennent les notes découpées dans un de tes morceaux.
          </p>
          <input
            type="search"
            className="cd-search"
            placeholder="Chercher un morceau"
            aria-label="Chercher un morceau"
            value={songQuery}
            disabled={p.busy}
            onChange={(e) => setSongQuery(e.currentTarget.value)}
          />
          <div className="cd-songs" role="group" aria-label="Morceaux">
            {songs === null ? (
              <p className="cd-hint">Lecture des morceaux…</p>
            ) : songList.length === 0 ? (
              <p className="cd-hint">Aucun morceau ne correspond.</p>
            ) : (
              songList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="cd-song"
                  aria-pressed={p.realOf === s.id}
                  disabled={p.busy}
                  onClick={() => p.onReal(s.id, songs.find((x) => x.id === s.id))}
                >
                  {s.label}
                </button>
              ))
            )}
          </div>
          <button
            type="button"
            className="cd-btn"
            disabled={p.busy || p.realOf === null}
            onClick={() => p.onReal(null)}
          >
            Revenir aux synthés
          </button>
        </section>

        <section className="cd-half" aria-labelledby="cd-h-vst">
          <h2 className="cd-h" id="cd-h-vst">
            Ouvrir un instrument
          </h2>
          <input
            type="search"
            className="cd-search"
            placeholder="Chercher un instrument"
            aria-label="Chercher un instrument"
            value={vstQuery}
            disabled={p.busy}
            onChange={(e) => setVstQuery(e.currentTarget.value)}
          />
          <div className="cd-vsts" role="group" aria-label="Instruments">
            {vstList.map((v) => {
              const title = VST_META[v].title;
              return (
                <button
                  key={v}
                  type="button"
                  className="cd-vst"
                  title={title}
                  disabled={p.busy}
                  onClick={() => p.onInstrument(v)}
                >
                  <Image
                    className="cd-vst-img"
                    src={`/module-thumbs/${VST_GATE[v]}.jpg`}
                    width={84}
                    height={84}
                    alt=""
                    unoptimized
                  />
                  <span className="cd-vst-lab">{vstLabel(title)}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <section className="cd-zone cd-midi" aria-labelledby="cd-h-midi">
        <h2 className="cd-h" id="cd-h-midi">
          Fichier MIDI
        </h2>
        <label className={p.busy ? "cd-file cd-file-off" : "cd-file"}>
          <span>Importer un fichier MIDI</span>
          <input
            type="file"
            className="cd-file-input"
            accept=".mid,.midi"
            disabled={p.busy}
            onChange={handleFileChange}
          />
        </label>
        <p className="cd-note">Chaque partie du fichier reçoit son instrument.</p>
      </section>
    </div>
  );
}
