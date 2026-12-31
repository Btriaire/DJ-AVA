"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { tapeOf } from "@/lib/audio/midiTape";
import { askMidi, listMidi, midiUrl, keepMidi, type MidiEntry } from "@/lib/midiPrep";
import { noteName } from "@/lib/sampleFont";
import { useFrameLoop } from "../frameLoop";
import { HwButton } from "../hw/HwButton";
import type { VstInstance } from "@/lib/audio/vstCore";
import "./midiTab.css";

type Tape = ReturnType<typeof tapeOf>;
type Score = NonNullable<Tape["score"]>;
type Track = Score["tracks"][number];
type Kept = { song: string; file: string };

const ROLE_FR: Record<string, string> = {
  drums: "Batterie",
  bass: "Basse",
  chords: "Accords",
  melody: "Mélodie",
  guitar: "Guitare",
  piano: "Piano",
  voice: "Voix",
  seq: "Séquence",
};

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function mss(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function roleFr(role: string): string {
  return ROLE_FR[role] ?? role;
}

function rangeText(plays: Track["plays"]): string {
  if (plays.length === 0) return "aucune note";
  let lo = plays[0].m;
  let hi = lo;
  for (const p of plays) {
    if (p.m < lo) lo = p.m;
    if (p.m > hi) hi = p.m;
  }
  return lo === hi ? noteName(lo) : `${noteName(lo)} à ${noteName(hi)}`;
}

function pickEntryFile(files: string[]): string {
  return files.find((f) => /complet|tout|^morceau/i.test(f)) ?? files[0] ?? "";
}

function Roll({ score, track }: { score: Score; track: Track }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.max(1, c.clientWidth || 160);
    const h = Math.max(1, c.clientHeight || 28);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const plays = track.plays;
    if (plays.length === 0) return;

    let lo = plays[0].m;
    let hi = lo;
    let total = score.sec;
    for (const p of plays) {
      if (p.m < lo) lo = p.m;
      if (p.m > hi) hi = p.m;
      const end = p.at + p.d;
      if (end > total) total = end;
    }
    if (total <= 0) total = 1;
    hi += 1;
    lo -= 1;
    const span = Math.max(1, hi - lo);

    const color = getComputedStyle(c).color;
    if (color) ctx.fillStyle = color;

    const noteH = Math.max(1.5, Math.min(5, (h - 2) / span));
    for (const p of plays) {
      const x = (p.at / total) * w;
      const nw = Math.max(1, (p.d / total) * w);
      const y = ((hi - p.m) / span) * (h - noteH - 2) + 1;
      ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.min(1, p.v));
      ctx.fillRect(x, y, Math.min(nw, Math.max(0, w - x)), noteH);
    }
    ctx.globalAlpha = 1;
  }, [score, track]);

  return (
    <canvas
      ref={ref}
      className="mt-roll"
      aria-hidden="true"
      style={{ width: "100%", height: 28 }}
    />
  );
}

const taken = new WeakSet<File>();
export function MidiTab({
  v,
  redo,
  tell,
  dropped,
}: {
  v: VstInstance;
  redo: () => void;
  tell: (s: string) => void;
  dropped: { file: File; n: number } | null;
}) {
  const [entries, setEntries] = useState<MidiEntry[]>([]);
  const [search, setSearch] = useState("");
  const [kept, setKept] = useState<Kept | null>(null);
  const [activeSong, setActiveSong] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tape = tapeOf(v);
  const score = tape.score;

  async function refreshList(): Promise<void> {
    try {
      setEntries(await listMidi());
    } catch {
      /* liste indisponible */
    }
  }

  async function applyLoaded(name: string, buf: ArrayBuffer): Promise<boolean> {
    try {
      await tape.load(name, buf);
    } catch (e) {
      tell(`Ce fichier n'a pas pu être lu : ${msg(e)}`);
      return false;
    }
    const sc = tape.score;
    if (!sc) {
      tell(`Ce fichier n'a pas pu être lu : aucune partie jouable dans « ${name} ».`);
      return false;
    }
    const tr = sc.tracks.find((t) => t.id === tape.part) ?? sc.tracks[0];
    const part = tr ? tr.name : "La première partie";
    tell(`« ${name} » : ${sc.tracks.length} parties. ${part} joue sur cet instrument.`);
    if (!tape.playing) tape.toggle();
    redo();
    return true;
  }

  async function openFile(file: File, meta?: Kept): Promise<void> {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".mid") && !lower.endsWith(".midi")) {
      tell("Ce fichier n'est pas un fichier MIDI : choisis un .mid ou un .midi.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      tell("Ce fichier dépasse 5 Mo : il est trop lourd pour cet instrument.");
      return;
    }
    let buf: ArrayBuffer;
    try {
      buf = await file.arrayBuffer();
    } catch (e) {
      tell(`Ce fichier n'a pas pu être lu : ${msg(e)}`);
      return;
    }
    const ok = await applyLoaded(file.name, buf);
    if (!ok) return;

    if (meta) {
      setKept(meta);
      setActiveSong(meta.song);
      return;
    }

    setKept(null);
    setActiveSong(file.name);
    keepMidi(file.name, buf)
      .then((entry) => {
        const stored = pickEntryFile(entry.files) || file.name;
        setKept({ song: entry.song, file: stored });
        setActiveSong(entry.song);
        return refreshList();
      })
      .catch(() => {
        tell(`« ${file.name} » n'a pas pu être conservé dans « Mes fichiers ».`);
      });
  }

  async function openEntry(entry: MidiEntry): Promise<void> {
    const file = pickEntryFile(entry.files);
    if (!file) {
      tell("Ce morceau ne contient aucun fichier MIDI.");
      return;
    }
    try {
      const res = await fetch(midiUrl(entry.song, file));
      if (!res.ok) throw new Error(`réponse ${res.status}`);
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 5 * 1024 * 1024) {
        tell("Ce fichier dépasse 5 Mo : il est trop lourd pour cet instrument.");
        return;
      }
      const ok = await applyLoaded(file, buf);
      if (!ok) return;
      setKept({ song: entry.song, file });
      setActiveSong(entry.song);
    } catch (e) {
      tell(`Ce fichier n'a pas pu être lu : ${msg(e)}`);
    }
  }

  async function openFiles(files: File[]): Promise<void> {
    for (const file of files) await openFile(file);
  }

  function onPick(e: ChangeEvent<HTMLInputElement>): void {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length > 0) void openFiles(files);
  }

  function onDropFiles(e: DragEvent<HTMLButtonElement>): void {
    e.preventDefault();
    e.stopPropagation();
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) void openFiles(files);
  }

  function togglePlay(): void {
    tape.toggle();
    redo();
  }

  function toggleLoop(): void {
    tape.set({ loop: !tape.loop });
    redo();
  }

  function toggleOwn(): void {
    tape.set({ own: !tape.own });
    redo();
  }

  function shift(n: number): void {
    tape.set({ semis: Math.max(-24, Math.min(24, tape.semis + n)) });
    redo();
  }

  function chooseTrack(id: string): void {
    tape.choose(id);
    redo();
  }

  function seekPos(sec: number): void {
    tape.seek(Number.isFinite(sec) ? sec : 0);
    redo();
  }

  function askAll(): void {
    if (!kept) return;
    void askMidi(kept.song, kept.file);
  }

  function frame(): void {
    const el = posRef.current;
    const sc = tape.score;
    if (!el || !sc) return;
    const max = Math.max(0.01, sc.sec);
    const maxStr = String(max);
    if (el.max !== maxStr) el.max = maxStr;
    const p = Math.min(max, Math.max(0, tape.pos));
    const val = String(Math.round(p * 100) / 100);
    if (el.value !== val) el.value = val;
  }

  const opens = useRef(openFile);
  useEffect(() => { opens.current = openFile; });
  useEffect(() => { void listMidi().then(setEntries, () => undefined); }, []);
  useEffect(() => {
    if (!dropped || taken.has(dropped.file)) return; // opened once, even when the tab is left and opened again
    taken.add(dropped.file);
    void Promise.resolve().then(() => opens.current(dropped.file));
  }, [dropped]);

  useFrameLoop(rootRef, frame, 30);

  const q = search.trim().toLowerCase();
  const shown = q ? entries.filter((e) => e.song.toLowerCase().includes(q)) : entries;

  return (
    <div className="mt-root" ref={rootRef}>
      <div className="mt-shelf">
        <button
          type="button"
          className="mt-drop"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDropFiles}
        >
          <span>Ouvrir un fichier MIDI</span>
          <small>ou glisse-le ici</small>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".mid,.midi,audio/midi"
          multiple
          hidden
          onChange={onPick}
        />
        {entries.length > 8 && (
          <input
            className="mt-search"
            type="search"
            placeholder="Rechercher un morceau"
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
          />
        )}
        <div className="mt-list">
          <div className="mt-list-title">Mes fichiers</div>
          {shown.map((entry) => (
            <button
              key={entry.song}
              type="button"
              className="mt-file"
              aria-pressed={activeSong === entry.song}
              onClick={() => void openEntry(entry)}
            >
              {entry.song}
            </button>
          ))}
          {entries.length === 0 && (
            <p className="mt-none">Aucun fichier conservé pour l&apos;instant.</p>
          )}
          {entries.length > 0 && shown.length === 0 && (
            <p className="mt-none">Aucun morceau ne correspond.</p>
          )}
        </div>
      </div>

      <div className="mt-sheet">
        {score ? (
          <>
            <div className="mt-head">
              <h3 className="mt-title">{score.name}</h3>
              <p className="mt-info">
                {score.bpm} BPM · {mss(score.sec)} · {score.tracks.length} parties
              </p>
            </div>

            <div className="mt-ctl">
              <button type="button" className="hw-btn hw-go" onClick={togglePlay}>
                {tape.playing ? "Arrêter" : "Lecture"}
              </button>
              <HwButton
                label="En boucle"
                title="Répéter le morceau en boucle"
                on={tape.loop}
                onClick={toggleLoop}
              />
              <HwButton
                label="Tempo du fichier"
                title="Éteint : il suit le tempo de l'instrument ou de la platine"
                on={tape.own}
                onClick={toggleOwn}
              />
            </div>

            <div className="mt-transp" role="group" aria-label="Transposition">
              <HwButton
                label="− 12"
                title="Descendre de douze demi-tons"
                on={false}
                onClick={() => shift(-12)}
              />
              <HwButton
                label="−1"
                title="Descendre d'un demi-ton"
                on={false}
                onClick={() => shift(-1)}
              />
              <span className="mt-semis">
                {tape.semis > 0 ? `+${tape.semis}` : tape.semis} demi-tons
              </span>
              <HwButton
                label="+1"
                title="Monter d'un demi-ton"
                on={false}
                onClick={() => shift(1)}
              />
              <HwButton
                label="+12"
                title="Monter de douze demi-tons"
                on={false}
                onClick={() => shift(12)}
              />
            </div>

            <div className="mt-ctl">
              <HwButton
                label="Jouer toutes les parties"
                title="Ouvrir le morceau entier dans « Recréer un morceau »"
                on={false}
                disabled={!kept}
                onClick={askAll}
              />
            </div>

            <div className="mt-parts" role="radiogroup" aria-label="Parties du morceau">
              {score.tracks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="mt-part"
                  aria-pressed={tape.part === t.id}
                  onClick={() => chooseTrack(t.id)}
                >
                  <span className="mt-pname">{t.name}</span>
                  <span className="mt-prole">{roleFr(t.role)}</span>
                  <span className="mt-pmeta">
                    {t.plays.length} note{t.plays.length > 1 ? "s" : ""} · {rangeText(t.plays)}
                  </span>
                  <Roll score={score} track={t} />
                </button>
              ))}
            </div>

            <input
              ref={posRef}
              className="mt-pos"
              type="range"
              aria-label="Position"
              min={0}
              max={Math.max(0.01, score.sec)}
              step={0.01}
              defaultValue={0}
              onInput={(e) => seekPos(Number(e.currentTarget.value))}
            />
          </>
        ) : (
          <p className="mt-empty">
            Ouvre un fichier .mid venu d&apos;ailleurs : chaque partie peut jouer sur cet instrument,
            au tempo de ton morceau.
          </p>
        )}
      </div>
    </div>
  );
}
