"use client";
import { useRef, type CSSProperties } from "react";
import { HfBox, HfKey, segments, useFrames } from "./parts";

export interface Song { id: string; title: string; artist: string; art?: string }
export interface PlayerState { setName: string; songs: Song[]; index: number; next: number; playing: boolean; running: boolean; loading: boolean; repeat: boolean; random: boolean; sleep: number; remain: boolean }
export interface PlayerActs { play(): void; pause(): void; stop(): void; prev(): void; next(): void; goto(i: number): void; seek(ratio: number): void; nudge(sec: number): void; toggleRepeat(): void; toggleRandom(): void; cycleSleep(): void; toggleRemain(): void; eject(): void; clock(): { pos: number; dur: number } }

export function mmss(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "--:--";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

const OKLCH = [
  "oklch(0.45 0.12 25)",
  "oklch(0.42 0.10 150)",
  "oklch(0.45 0.12 255)",
  "oklch(0.40 0.08 200)",
  "oklch(0.46 0.13 60)",
  "oklch(0.42 0.09 110)",
];

export function colorFor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return OKLCH[sum % 6];
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4 2l10 6-10 6z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="3" y="2" width="4" height="12" />
      <rect x="9" y="2" width="4" height="12" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="3" y="3" width="10" height="10" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M12 2L4 8l8 6z" />
      <rect x="2" y="2" width="2" height="12" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4 2l8 6-8 6z" />
      <rect x="12" y="2" width="2" height="12" />
    </svg>
  );
}

function Back10Icon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 2a6 6 0 1 1-6 6" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M2 6l2-2v4z" />
    </svg>
  );
}

function Fwd10Icon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 2a6 6 0 1 0 6 6" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M14 6l-2-2v4z" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4 6h8a2 2 0 0 1 2 2v2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 10l2 2-2 2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 6H4a2 2 0 0 0-2 2v2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M4 10l-2 2 2 2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function RandomIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M2 4h3l6 8h3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 2l3 2-3 2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M2 12h3l2-2.67" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 10l3 2-3 2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function RemainIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 4v4l3 2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function SleepIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M13 9A5 5 0 1 1 7 3a4 4 0 0 0 6 6z" />
    </svg>
  );
}

function EjectIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 2l6 6H2z" />
      <rect x="2" y="10" width="12" height="3" />
    </svg>
  );
}

export function DiscPlayer({ s, a, open }: { s: PlayerState; a: PlayerActs; open: boolean }) {
  const timeRef = useRef<SVGSVGElement>(null);
  const seekRef = useRef<HTMLInputElement>(null);
  const draggingRef = useRef(false);
  const lastTickRef = useRef(0);
  const song = s.songs[s.index];
  const artUrl = song?.art ? `url(${song.art})` : undefined;
  const artStyle = artUrl ? ({ "--art": artUrl } as CSSProperties) : undefined;

  useFrames((now) => {
    if (now - lastTickRef.current < 200) return;
    lastTickRef.current = now;
    const { pos, dur } = a.clock();
    const el = timeRef.current;
    const text = !s.running ? "--:--" : s.remain ? `-${mmss(Math.max(0, dur - pos))}` : mmss(pos), shown = text.padStart(6);
    if (el && el.dataset.text !== text) { el.dataset.text = text; el.lastElementChild!.setAttribute("d", segments(shown)); }
    const seek = seekRef.current;
    if (seek && !draggingRef.current) {
      seek.value = dur > 0 ? String(Math.round((pos / dur) * 1000)) : "0";
    }
  }, 30);

  const n = s.songs.length;
  const gridStart = n <= 20 ? 1 : Math.max(1, s.index - 9);
  const gridEnd = n <= 20 ? n : Math.min(n, gridStart + 19);
  const grid: number[] = [];
  for (let i = gridStart; i <= gridEnd; i++) grid.push(i);

  const srText = s.running && song
    ? `Titre ${s.index + 1} sur ${n} : ${song.title}`
    : s.setName || "Choisis un set";

  const noSongs = n === 0;

  return (
    <HfBox model="SL-P900" name="Lecteur de disques compacts" className="hf-cd">
      <div className="hf-drawer" data-open={open}>
        <div className="hf-tray">
          <div className="hf-disc" data-spin={s.playing} style={artStyle}>
            <i />
          </div>
        </div>
        <div className="hf-flap">
          <b>Compact disc</b>
        </div>
      </div>
      <div className="hf-vfd" data-on={s.running}>
        <p className="sr-only" aria-live="polite">{srText}</p>
        <div className="hf-vfd-top">
          <span data-on={s.playing}>Lecture</span>
          <span data-on={s.running && !s.playing}>Pause</span>
          <span data-on={s.repeat}>Répétition</span>
          <span data-on={s.random}>Aléatoire</span>
          <span data-on={s.sleep > 0}>{s.sleep ? `Veille ${s.sleep} min` : "Veille"}</span>
          <span data-on={s.remain}>Reste</span>
        </div>
        <div className="hf-vfd-big">
          <span className="hf-seg">
            <small>Titre</small>
            <svg viewBox="0 0 52 42" aria-hidden="true"><path d={segments("88")} /><path d={segments(s.running && song ? String(s.index + 1).padStart(2, "0") : "--")} /></svg>
          </span>
          <span className="hf-seg hf-time">
            <small>{s.remain ? "Reste" : "Temps"}</small>
            <svg ref={timeRef} viewBox="0 0 156 42" aria-hidden="true"><path d={segments("-88:88")} /><path d={segments(" --:--")} /></svg>
          </span>
        </div>
        <div className="hf-grid">
          {grid.map((num) => {
            const idx = num - 1;
            const tr = s.songs[idx];
            return (
              <button
                key={num}
                type="button"
                onClick={() => a.goto(idx)}
                aria-label={`Titre ${num} : ${tr?.title ?? ""}`}
                data-on={idx >= s.index}
                data-now={idx === s.index}
              >
                {num}
              </button>
            );
          })}
        </div>
        <div className="hf-roll">
          <span>{s.running && song ? `${song.title} — ${song.artist}` : (s.setName || "Choisis un set")}</span>
        </div>
        <input
          ref={seekRef}
          type="range"
          className="hf-seek"
          min={0}
          max={1000}
          aria-label="Position dans le titre"
          onPointerDown={() => { draggingRef.current = true; }}
          onPointerUp={(e) => { draggingRef.current = false; a.seek(Number(e.currentTarget.value) / 1000); }}
          onPointerCancel={() => { draggingRef.current = false; }}
          step={5}
          onChange={(e) => { if (!draggingRef.current) a.seek(Number(e.currentTarget.value) / 1000); }} // the keyboard
        />
      </div>
      <div className="hf-cd-keys">
        <HfKey label={s.playing ? "Pause" : "Lecture"} on={s.playing} onClick={() => (s.playing ? a.pause() : a.play())} wide disabled={noSongs}>
          {s.playing ? <PauseIcon /> : <PlayIcon />}
        </HfKey>
        <HfKey label="Stop" onClick={() => a.stop()} disabled={noSongs}>
          <StopIcon />
        </HfKey>
        <HfKey label="Précédent" onClick={() => a.prev()} disabled={noSongs}>
          <PrevIcon />
        </HfKey>
        <HfKey label="Suivant" onClick={() => a.next()} disabled={noSongs}>
          <NextIcon />
        </HfKey>
        <HfKey label="Recul 10 s" onClick={() => a.nudge(-10)} disabled={noSongs}>
          <Back10Icon />
        </HfKey>
        <HfKey label="Avance 10 s" onClick={() => a.nudge(10)} disabled={noSongs}>
          <Fwd10Icon />
        </HfKey>
        <HfKey label="Répétition" on={s.repeat} onClick={() => a.toggleRepeat()} disabled={noSongs}>
          <RepeatIcon />
        </HfKey>
        <HfKey label="Aléatoire" on={s.random} onClick={() => a.toggleRandom()} disabled={noSongs}>
          <RandomIcon />
        </HfKey>
        <HfKey label="Reste" on={s.remain} onClick={() => a.toggleRemain()} disabled={noSongs}>
          <RemainIcon />
        </HfKey>
        <HfKey label="Veille" on={s.sleep > 0} lamp="ambre" onClick={() => a.cycleSleep()} disabled={noSongs}>
          <SleepIcon />
        </HfKey>
        <HfKey label="Éjecter" onClick={() => a.eject()}>
          <EjectIcon />
        </HfKey>
      </div>
    </HfBox>
  );
}

export function Cassette({ s, a, side }: { s: PlayerState; a: PlayerActs; side: "A" | "B" }) {
  const idx = s.running ? (side === "A" ? s.index : s.next) : side === "A" ? 0 : 1; // stopped: the first two songs are ready
  const song = idx >= 0 ? s.songs[idx] : undefined;
  const playing = side === "A" && s.playing;
  const reelLRef = useRef<HTMLSpanElement>(null);
  const reelRRef = useRef<HTMLSpanElement>(null);
  const windLRef = useRef<SVGCircleElement>(null);
  const windRRef = useRef<SVGCircleElement>(null);
  const angleRef = useRef([0, 0]);
  const lastRef = useRef(0);

  useFrames((now) => {
    if (lastRef.current === 0) lastRef.current = now;
    const dt = now - lastRef.current;
    lastRef.current = now;
    if (playing) {
      const { pos, dur } = a.clock();
      const ratio = dur > 0 ? Math.min(1, Math.max(0, pos / dur)) : 0;
      const rL = 28 - 16 * ratio;
      const rR = 12 + 16 * ratio;
      const [l, r] = (angleRef.current = [95 / rL, 95 / rR].map((v, i) => (angleRef.current[i] + v * (dt / 100)) % 360)); // the same tape on both: the thin reel turns faster
      if (reelLRef.current) reelLRef.current.style.transform = `rotate(${l}deg)`;
      if (reelRRef.current) reelRRef.current.style.transform = `rotate(${r}deg)`;
      if (windLRef.current) windLRef.current.setAttribute("r", String(rL));
      if (windRRef.current) windRRef.current.setAttribute("r", String(rR));
    }
  }, 30);

  if (!song) {
    return (
      <figure className="hf-door" data-play={false}>
        <figcaption>Deck {side} · vide</figcaption>
      </figure>
    );
  }

  const c = colorFor(song.id);

  return (
    <figure className="hf-door" data-play={playing}>
      <div className="hf-tape" style={{ "--c": c } as CSSProperties}>
        <div className="hf-label">
          <b>{song.title}</b>
          <span>{song.artist}</span>
        </div>
        <div className="hf-window">
          <i className="hf-reel" ref={reelLRef} />
          <i className="hf-reel" ref={reelRRef} />
          <svg className="hf-wind" viewBox="0 0 200 60" aria-hidden="true">
            <circle ref={windLRef} cx="50" cy="30" r="28" fill="currentColor" />
            <circle ref={windRRef} cx="150" cy="30" r="12" fill="currentColor" />
          </svg>
        </div>
        <em>C-90 · Type II</em>
      </div>
      <figcaption>Deck {side} · {side === "B" ? "à suivre" : !s.running ? "prêt" : s.playing ? "en lecture" : "en pause"}</figcaption>
    </figure>
  );
}

export function CassetteDeck({ s, a }: { s: PlayerState; a: PlayerActs }) {
  const countRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef(0);

  useFrames((now) => {
    if (lastRef.current === 0) lastRef.current = now;
    if (now - lastRef.current < 200) return;
    lastRef.current = now;
    const { pos } = a.clock();
    const el = countRef.current;
    if (el) {
      const sec = Math.floor(pos) % 1000;
      el.textContent = String(sec).padStart(3, "0");
    }
  }, 30);

  return (
    <HfBox model="RS-T80" name="Double platine cassette" className="hf-k7">
      <Cassette s={s} a={a} side="A" />
      <div className="hf-k7-mid">
        <div className="hf-count" ref={countRef}>000</div>
        <HfKey label="Titre suivant" wide onClick={() => a.next()}>
          <NextIcon />
        </HfKey>
      </div>
      <Cassette s={s} a={a} side="B" />
    </HfBox>
  );
}
