"use client";

import {
  useRef,
  type KeyboardEvent as RKeyboardEvent,
  type PointerEvent as RPointerEvent,
} from "react";
import { KNOBS, type Layout, type MidiKeys, type Touch, type Zone } from "@/lib/audio/midiKeys";
import { HwDial } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./midiKeysDesk.css";

const SLOTS = Array.from({ length: KNOBS }, (_, i) => i);
export interface TargetGroup {
  group: string;
  items: readonly (readonly [value: string, label: string])[];
}

export interface MidiKeysDeskProps {
  m: MidiKeys;
  connected: boolean;
  supported: boolean;
  devices: readonly string[];
  connect: () => void;
  targets: readonly TargetGroup[];
  nameAt: (to: string, note: number) => string;
  knobs: readonly { name: string; value: number; text: string }[];
  turn: (slot: number, n: number) => void;
}

const NOTE_MIN = 21;
const NOTE_MAX = 108;
const NOTE_COUNT = NOTE_MAX - NOTE_MIN + 1;
const PAD_FIRST = 36;
const PAD_COUNT = 8;
const BLACK_RATIO = 0.62;
const OCT_MIN = -3;
const OCT_MAX = 3;

const PAD_NOTES: readonly number[] = Array.from({ length: PAD_COUNT }, (_, i) => PAD_FIRST + i);

const NOTE_NAMES: readonly string[] = [
  "Do",
  "Do#",
  "Re",
  "Re#",
  "Mi",
  "Fa",
  "Fa#",
  "Sol",
  "Sol#",
  "La",
  "La#",
  "Si",
];

const WHITE_PCS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

const ALL_NOTES: readonly number[] = Array.from({ length: NOTE_COUNT }, (_, i) => NOTE_MIN + i);
const WHITE_NOTES: readonly number[] = ALL_NOTES.filter((n) => WHITE_PCS.includes(n % 12));
const WHITE_W = 100 / WHITE_NOTES.length;
const BLACK_W = WHITE_W * BLACK_RATIO;

interface BlackKey {
  note: number;
  left: number;
}

const BLACK_KEYS: readonly BlackKey[] = ALL_NOTES
  .filter((n) => !WHITE_PCS.includes(n % 12))
  .map((note) => {
    const before = WHITE_NOTES.filter((w) => w < note).length;
    return { note, left: before * WHITE_W - BLACK_W / 2 };
  });

const LAYOUTS: readonly (readonly [Layout, string])[] = [
  ["one", "Une zone"],
  ["two", "Deux zones"],
  ["three", "Trois zones"],
];

const TOUCHES: readonly (readonly [Touch, string])[] = [
  ["soft", "Léger"],
  ["normal", "Normal"],
  ["hard", "Ferme"],
  ["fixed", "Toujours pareil"],
];

function noteName(n: number): string {
  const pc = ((n % 12) + 12) % 12;
  return `${NOTE_NAMES[pc]} ${Math.floor(n / 12) - 1}`;
}

function targetLabel(targets: readonly TargetGroup[], to: string): string {
  for (const group of targets) {
    for (const [value, label] of group.items) {
      if (value === to) return label;
    }
  }
  return to;
}

function zoneIndexAt(zones: readonly Zone[], note: number): number {
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i];
    if (note >= z.lo && note <= z.hi) return i;
  }
  return -1;
}

function signedOctave(oct: number): string {
  return oct > 0 ? `+${oct}` : String(oct);
}

export function MidiKeysDesk({
  m,
  connected,
  supported,
  devices,
  connect,
  targets,
  nameAt,
  knobs,
  turn,
}: MidiKeysDeskProps) {
  const pointers = useRef<Map<number, number>>(new Map());
  const padPressed = useRef<Set<number>>(new Set());
  const stripRef = useRef<HTMLDivElement>(null);

  function noteFromPoint(x: number, y: number): number | null {
    const el = document.elementFromPoint(x, y);
    if (el === null) return null;
    const keyEl = el.closest("[data-note]");
    if (keyEl === null) return null;
    const raw = keyEl.getAttribute("data-note");
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  function playNote(note: number): void {
    m.receive([0x90, note, 100]);
  }

  function stopNote(note: number): void {
    m.receive([0x80, note, 0]);
  }

  function onKeysDown(e: RPointerEvent<HTMLDivElement>): void {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const note = noteFromPoint(e.clientX, e.clientY);
    if (note === null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const previous = pointers.current.get(e.pointerId);
    if (previous !== undefined) stopNote(previous);
    pointers.current.set(e.pointerId, note);
    playNote(note);
  }

  function onKeysMove(e: RPointerEvent<HTMLDivElement>): void {
    const current = pointers.current.get(e.pointerId);
    if (current === undefined) return;
    const note = noteFromPoint(e.clientX, e.clientY);
    if (note === current) return;
    stopNote(current);
    pointers.current.delete(e.pointerId);
    if (note !== null) {
      pointers.current.set(e.pointerId, note);
      playNote(note);
    }
  }

  function onKeysEnd(e: RPointerEvent<HTMLDivElement>): void {
    const current = pointers.current.get(e.pointerId);
    if (current !== undefined) {
      stopNote(current);
      pointers.current.delete(e.pointerId);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function noteFromClientX(clientX: number): number | null {
    const strip = stripRef.current;
    if (strip === null) return null;
    const rect = strip.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = (clientX - rect.left) / rect.width;
    const clamped = Math.min(1, Math.max(0, ratio));
    return NOTE_MIN + Math.round(clamped * (NOTE_COUNT - 1));
  }

  function applySplit(index: number, note: number): void {
    const left = m.zones[index];
    const right = m.zones[index + 1];
    if (left === undefined || right === undefined) return;
    const min = left.lo;
    const max = right.hi - 1;
    const value = Math.min(max, Math.max(min, note));
    if (value === left.hi) return;
    m.setSplit(index, value);
  }

  function onHandleDown(e: RPointerEvent<HTMLDivElement>, index: number): void {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const note = noteFromClientX(e.clientX);
    if (note !== null) applySplit(index, note);
  }

  function onHandleMove(e: RPointerEvent<HTMLDivElement>, index: number): void {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const note = noteFromClientX(e.clientX);
    if (note !== null) applySplit(index, note);
  }

  function onHandleEnd(e: RPointerEvent<HTMLDivElement>): void {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function onHandleKey(e: RKeyboardEvent<HTMLDivElement>, index: number): void {
    const left = m.zones[index];
    if (left === undefined) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      applySplit(index, left.hi - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      applySplit(index, left.hi + 1);
    }
  }

  function padDown(e: RPointerEvent<HTMLButtonElement>, note: number): void {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (padPressed.current.has(note)) return;
    padPressed.current.add(note);
    m.receive([0x99, note, 110]);
  }

  function padUp(e: RPointerEvent<HTMLButtonElement>, note: number): void {
    if (padPressed.current.has(note)) {
      padPressed.current.delete(note);
      m.receive([0x89, note, 0]);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function keyInfo(note: number): { zone: number; label: string; lit: boolean } {
    const zi = zoneIndexAt(m.zones, note);
    const z = zi >= 0 ? m.zones[zi] : null;
    return {
      zone: zi,
      label: z === null ? "" : nameAt(z.to, note + 12 * z.oct),
      lit: m.down.has(note),
    };
  }

  const layout: Layout = m.zones.length <= 1 ? "one" : m.zones.length === 2 ? "two" : "three";

  const status = !supported
    ? "Ce navigateur ne lit pas le MIDI."
    : devices.length > 1
      ? `Claviers connectés : ${devices.join(", ")}`
      : devices.length === 1
        ? `Clavier connecté : ${devices[0]}`
        : connected
          ? "Aucun appareil vu : branche-le, il apparaitra ici."
          : "Branche ton clavier MIDI, puis clique Connecter.";

  const lastNoteText =
    m.last === null
      ? ""
      : `${noteName(m.last.note)} · ${Math.round(m.last.vel * 100)} %`;

  const lastKnobText =
    m.lastKnob === null
      ? ""
      : `${m.lastKnob.name} ${Math.round(m.lastKnob.n * 100)} % · CC ${m.lastKnob.cc}`;

  return (
    <div className="mk-desk">
      <div className="mk-bar">
        <div className="mk-lcd">
          <div className="mk-lcd-main">
            <span>{status}</span>
            {m.pedal ? <span className="mk-tag">Pédale</span> : null}
          </div>
          <div className="mk-lcd-sub">
            {lastNoteText !== "" ? <span>{lastNoteText}</span> : null}
            {lastKnobText !== "" ? <span>{lastKnobText}</span> : null}
            {lastNoteText === "" && lastKnobText === "" ? (
              <span>Rien reçu pour le moment.</span>
            ) : null}
          </div>
        </div>
        <div className="mk-bar-actions">
          <HwButton
            label={connected ? "Connecté" : "Connecter"}
            on={connected}
            onClick={connect}
            disabled={!supported}
            title={supported ? "Se connecter au clavier MIDI" : "Ce navigateur ne lit pas le MIDI"}
          />
          <button
            type="button"
            className="hw-btn vx-stop"
            onClick={() => m.panic()}
            title="Tout arrêter : coupe les notes bloquées"
          >
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" focusable="false">
              <rect x="1" y="1" width="10" height="10" rx="1.5" fill="currentColor" />
            </svg>
            <span>Stop</span>
          </button>
        </div>
      </div>

      <div className="mk-row mk-options">
        <div className="mk-group">
          <span className="mk-group-label">Découpe du clavier</span>
          <div className="mk-buttons">
            {LAYOUTS.map(([value, label]) => (
              <HwButton
                key={value}
                label={label}
                on={layout === value}
                onClick={() => m.setLayout(value)}
                title={`Découper le clavier en ${label.toLowerCase()}`}
              />
            ))}
          </div>
        </div>
        <div className="mk-group">
          <span className="mk-group-label">Toucher</span>
          <div className="mk-buttons">
            {TOUCHES.map(([value, label]) => (
              <HwButton
                key={value}
                label={label}
                on={m.touch === value}
                onClick={() => m.setTouch(value)}
                title={`Sensibilité : ${label}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mk-instrument">
        <div className="mk-strip" ref={stripRef}>
          {m.zones.map((z, i) => {
            const lo = Math.max(z.lo, NOTE_MIN), hi = Math.min(z.hi, NOTE_MAX);
            const left = ((lo - NOTE_MIN) / NOTE_COUNT) * 100;
            const width = ((hi - lo + 1) / NOTE_COUNT) * 100;
            return (
              <div
                key={`band-${i}`}
                className="mk-band"
                data-zone={String(i)}
                style={{ left: `${left}%`, width: `${width}%` }}
              >
                <span className="mk-band-name">{targetLabel(targets, z.to)}</span>
              </div>
            );
          })}
          {m.zones.slice(0, -1).map((z, i) => {
            const next = m.zones[i + 1];
            const left = ((z.hi + 1 - NOTE_MIN) / NOTE_COUNT) * 100;
            return (
              <div
                key={`handle-${i}`}
                className="mk-handle"
                style={{ left: `${left}%` }}
                role="slider"
                tabIndex={0}
                aria-label={`Limite entre la zone ${i + 1} et la zone ${i + 2}`}
                aria-valuemin={z.lo}
                aria-valuemax={next.hi - 1}
                aria-valuenow={z.hi}
                aria-valuetext={`${noteName(z.hi)} et ${noteName(z.hi + 1)}`}
                onPointerDown={(e) => onHandleDown(e, i)}
                onPointerMove={(e) => onHandleMove(e, i)}
                onPointerUp={onHandleEnd}
                onPointerCancel={onHandleEnd}
                onKeyDown={(e) => onHandleKey(e, i)}
              >
                <span className="mk-handle-grip" aria-hidden="true" />
              </div>
            );
          })}
        </div>

        <div
          className="mk-keys"
          onPointerDown={onKeysDown}
          onPointerMove={onKeysMove}
          onPointerUp={onKeysEnd}
          onPointerCancel={onKeysEnd}
          onPointerLeave={onKeysEnd}
        >
          <div className="mk-whites">
            {WHITE_NOTES.map((note) => {
              const info = keyInfo(note);
              return (
                <div
                  key={note}
                  data-note={note}
                  data-zone={String(info.zone)}
                  className={info.lit ? "mk-key mk-white on" : "mk-key mk-white"}
                >
                  {info.label === "" ? null : <span className="mk-name">{info.label}</span>}
                </div>
              );
            })}
          </div>
          {BLACK_KEYS.map((k) => {
            const info = keyInfo(k.note);
            return (
              <div
                key={k.note}
                data-note={k.note}
                data-zone={String(info.zone)}
                className={info.lit ? "mk-key mk-black on" : "mk-key mk-black"}
                style={{ left: `${k.left}%`, width: `${BLACK_W}%` }}
              >
                {info.label === "" ? null : <span className="mk-name">{info.label}</span>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mk-zones">
        {m.zones.map((z, i) => (
          <div key={`zone-${i}`} className="mk-card" data-zone={String(i)}>
            <h3>
              <span className="mk-dot" aria-hidden="true" />
              Zone {i + 1} · {noteName(z.lo)} à {noteName(z.hi)}
            </h3>
            <label className="mk-field">
              <span>Cible</span>
              <select value={z.to} onChange={(e) => m.setZone(i, { to: e.target.value })}>
                {targets.map((g) => (
                  <optgroup key={g.group} label={g.group}>
                    {g.items.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="mk-row mk-oct">
              <HwButton
                label="Octave −"
                onClick={() => m.setZone(i, { oct: z.oct - 1 })}
                disabled={z.oct <= OCT_MIN}
                title="Descendre d'une octave"
              />
              <span className="mk-oct-val">{signedOctave(z.oct)}</span>
              <HwButton
                label="Octave +"
                onClick={() => m.setZone(i, { oct: z.oct + 1 })}
                disabled={z.oct >= OCT_MAX}
                title="Monter d'une octave"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mk-card">
        <h3>Pads</h3>
        <label className="mk-field">
          <span>Cible</span>
          <select value={m.pads} onChange={(e) => m.setPads(e.target.value)}>
            {targets.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.items.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="mk-pads">
          {PAD_NOTES.map((note, index) => {
            const label = nameAt(m.pads, note);
            const lit = m.down.has(note);
            return (
              <button
                key={note}
                type="button"
                className={lit ? "mk-pad on" : "mk-pad"}
                onPointerDown={(e) => padDown(e, note)}
                onPointerUp={(e) => padUp(e, note)}
                onPointerCancel={(e) => padUp(e, note)}
                onPointerLeave={(e) => padUp(e, note)}
                title={label === "" ? `Pad ${index + 1}` : `Pad ${index + 1} : ${label}`}
              >
                <span className="mk-pad-num">{index + 1}</span>
                {label === "" ? null : <span className="mk-pad-label">{label}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mk-card">
        <h3>Potards</h3>
        <p className="mk-note">Tourne un potard : il se range tout seul. Apprendre sert à choisir.</p>
        <div className="mk-knobs">
          {SLOTS.map((slot) => {
            const k = knobs[slot];
            if (k === undefined) return null;
            const value = Math.min(1, Math.max(0, k.value));
            const cc = m.knobCc(slot);
            const learning = m.learning === slot;
            return (
              <div key={slot} className={learning ? "mk-knob-item learning" : "mk-knob-item"}>
                <HwDial label={k.name} value={value} fmt={() => k.text} onChange={(n) => turn(slot, n)} />
                <div className={cc === null ? "mk-knob-cc" : "mk-knob-cc learned"}>
                  {cc === null ? "pas encore appris" : `CC ${cc}`}
                </div>
                <HwButton
                  label={learning ? "Bouge-le" : "Apprendre"}
                  on={learning}
                  onClick={() => m.learn(learning ? null : slot)}
                  title={learning ? "Bouge le potard maintenant" : "Apprendre ce potard"}
                />
              </div>
            );
          })}
        </div>
        <div className="mk-row">
          <HwButton
            label="Oublier les potards"
            onClick={() => m.forgetKnobs()}
            title="Effacer tous les potards appris"
          />
        </div>
      </div>

      <p className="mk-help">
        Sans clavier branché, clique les touches : tout se joue à la souris. Glisse pour enchaîner
        les notes et tire les poignées pour déplacer les limites.
      </p>
    </div>
  );
}
