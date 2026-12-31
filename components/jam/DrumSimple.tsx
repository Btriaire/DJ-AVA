"use client";

import { useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  DRUM_CHANNELS,
  DRUM_KITS,
  DRUM_PATTERNS,
  drumVstOf,
  type DrumChannelIdx,
} from "@/lib/audio/vstDrumCore";
import { WORLD_BEATS, WORLD_STYLES, type WorldBeat } from "@/lib/worldBeats";
import { DM_BEAT_YEAR } from "@/lib/vstDepeche";
import { Kv } from "./vstFaceKit";
import "./drumSimple.css";

type Props = {
  m: ReturnType<typeof drumVstOf>;
  redo: () => void;
  names: string[];
  hit: (ch: DrumChannelIdx, el?: HTMLElement | null) => void;
  onKit: (id: string) => void;
};

type StyleOpt = { id: string; label: string };
type BeatItem = { id: string; label: string; world: boolean };

const WB: Record<string, WorldBeat> = WORLD_BEATS;
const STYLE_MACHINES = "__machines";
const STYLE_DM = "__dm";

function has(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function clamp(v: number, mn: number, mx: number): number {
  return Math.min(mx, Math.max(mn, v));
}

const WORLD_STYLE_OPTS: StyleOpt[] = WORLD_STYLES.map((s) => ({ id: s, label: s }));

function styleBeats(style: string): BeatItem[] {
  if (style === STYLE_DM) {
    return DRUM_PATTERNS.filter((p) => has(DM_BEAT_YEAR, p.id)).map((p) => ({
      id: p.id,
      label: p.label,
      world: false,
    }));
  }
  if (style === STYLE_MACHINES) {
    return DRUM_PATTERNS.filter((p) => !has(DM_BEAT_YEAR, p.id) && !has(WB, p.id)).map((p) => ({
      id: p.id,
      label: p.label,
      world: false,
    }));
  }
  return Object.entries(WB)
    .filter(([, b]) => b.style === style)
    .map(([id, b]) => ({ id, label: b.label, world: true }));
}

function styleOfPattern(pid: string | null | undefined): string {
  if (!pid) return STYLE_MACHINES;
  if (has(WB, pid)) return WB[pid].style;
  if (has(DM_BEAT_YEAR, pid)) return STYLE_DM;
  return STYLE_MACHINES;
}

const KITS_ALL = DRUM_KITS.filter((k) => !k.dm);
const KIT_MACHINES = KITS_ALL.filter((k) => !k.world);
const KIT_ACOUSTIC = KITS_ALL.filter((k) => !!k.world);
const KIT_ORDER = [...KIT_MACHINES, ...KIT_ACOUSTIC];

const STEPS = 16;

export function DrumSimple({ m, redo, names, hit, onKit }: Props) {
  const [pickStyle, setPickStyle] = useState<string | null>(null);
  const [sel, setSel] = useState<DrumChannelIdx>(
    (DRUM_CHANNELS[0]?.idx ?? 0) as DrumChannelIdx,
  );
  const paintRef = useRef<number | null>(null);

  const style = pickStyle ?? styleOfPattern(m.patternId);
  const beats = styleBeats(style);

  const kit = KITS_ALL.find((k) => k.id === m.kit) ?? DRUM_KITS.find((k) => k.id === m.kit);
  const chMeta = DRUM_CHANNELS.find((c) => c.idx === sel) ?? DRUM_CHANNELS[0];
  const voice = m.channels[sel];
  const mute = !!voice?.mute;
  const tune = voice?.tune ?? 0;
  const decay = voice?.decay ?? 1;
  const level = voice?.level ?? 1;
  const voiceName = names[sel] || chMeta?.name || "";

  const tuneN = clamp((tune + 12) / 24, 0, 1);
  const decayN = clamp((decay - 0.2) / 1.8, 0, 1);
  const levelN = clamp(level / 1.4, 0, 1);
  const swingN = clamp(m.swing / 0.65, 0, 1);
  const driveN = clamp(m.masterDrive, 0, 1);
  const volN = clamp(m.masterVolume / 1.3, 0, 1);

  const stepKit = (dir: number) => {
    const n = KIT_ORDER.length;
    if (!n) return;
    const i = KIT_ORDER.findIndex((k) => k.id === m.kit);
    const j = i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n;
    onKit(KIT_ORDER[j].id);
  };

  const chooseBeat = (b: BeatItem) => {
    if (b.world) m.playWorld(b.id);
    else m.loadPattern(b.id as never);
    if (!m.playing && !m.follow) m.togglePlay();
    redo();
  };

  const paint = (i: number, val: number) => {
    const line = m.grid[sel];
    if (!line) return;
    const cur = line[i]?.level ?? 0;
    if (cur === val) return;
    m.setStep(sel, i, { level: val as 0 | 1 | 2 | 3 });
    redo();
  };

  const valueFor = (i: number, strong: boolean): number => {
    if (strong) return 3;
    const cur = m.grid[sel]?.[i]?.level ?? 0;
    return cur === 0 ? 2 : 0;
  };

  const onStepPointerDown = (i: number, e: ReactPointerEvent<HTMLButtonElement>) => {
    const strong = e.shiftKey || e.ctrlKey || e.metaKey || e.button === 2;
    const val = valueFor(i, strong);
    paintRef.current = val;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // le pointeur n'est pas capturé
    }
    paint(i, val);
  };

  const onStepPointerEnter = (i: number, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.buttons !== 1) return;
    const val = paintRef.current;
    if (val === null) return;
    paint(i, val);
  };

  const onStepContext = (i: number, e: ReactMouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    paintRef.current = 3;
    paint(i, 3);
  };

  const onStepClick = (i: number, e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0) return;
    paint(i, valueFor(i, e.shiftKey));
  };

  const onPadDown = (ch: DrumChannelIdx, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    setSel(ch);
    hit(ch, e.currentTarget);
  };

  const onPadClick = (ch: DrumChannelIdx, e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0) return;
    setSel(ch);
    hit(ch, e.currentTarget);
  };

  const toggleMute = () => {
    m.setChannelParam(sel, { mute: !mute });
    redo();
  };

  const clearLine = () => {
    const line = m.grid[sel];
    if (!line) return;
    for (let i = 0; i < line.length; i++) {
      if ((line[i]?.level ?? 0) !== 0) m.setStep(sel, i, { level: 0 });
    }
    redo();
  };

  const setTune = (n: number) => {
    m.setChannelParam(sel, { tune: Math.round(clamp(-12 + n * 24, -12, 12) * 10) / 10 });
    redo();
  };
  const homeTune = () => {
    m.setChannelParam(sel, { tune: 0 });
    redo();
  };

  const setDecay = (n: number) => {
    m.setChannelParam(sel, { decay: Math.round(clamp(0.2 + n * 1.8, 0.2, 2) * 100) / 100 });
    redo();
  };
  const homeDecay = () => {
    m.setChannelParam(sel, { decay: 1 });
    redo();
  };

  const setLevel = (n: number) => {
    m.setChannelParam(sel, { level: Math.round(clamp(n * 1.4, 0, 1.4) * 100) / 100 });
    redo();
  };
  const homeLevel = () => {
    m.setChannelParam(sel, { level: 0.92 });
    redo();
  };

  const setSwing = (n: number) => {
    m.setSwing(Math.round(clamp(n * 0.65, 0, 0.65) * 1000) / 1000);
    redo();
  };
  const homeSwing = () => {
    m.setSwing(0.12);
    redo();
  };

  const setDrive = (n: number) => {
    m.setMasterDrive(Math.round(clamp(n, 0, 1) * 100) / 100);
    redo();
  };
  const homeDrive = () => {
    m.setMasterDrive(0.2);
    redo();
  };

  const setVolume = (n: number) => {
    m.setMasterVolume(Math.round(clamp(n * 1.3, 0, 1.3) * 100) / 100);
    redo();
  };
  const homeVolume = () => {
    m.setMasterVolume(0.9);
    redo();
  };

  const tuneSay = `${tune > 0 ? "+" : ""}${tune.toFixed(1)} dt`;
  const decaySay = `${Math.round(decay * 100)} %`;
  const levelSay = `${Math.round(levelN * 100)} %`;
  const swingSay = `${Math.round(swingN * 100)} %`;
  const driveSay = `${Math.round(driveN * 100)} %`;
  const volSay = `${Math.round(volN * 100)} %`;

  return (
    <div className="ds">
      <div className="ds-top">
        <button
          type="button"
          className="hw-btn"
          aria-label="Machine précédente"
          onClick={() => stepKit(-1)}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M15 5l-7 7 7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <div className="ds-lcd">
          <div className="ds-lcd-name">{kit?.label ?? m.kit}</div>
          <div className="ds-lcd-sub">
            {kit ? (
              <>
                <span className="ds-lcd-era">{kit.era}</span>
                {kit.hint ? <span className="ds-lcd-hint"> — {kit.hint}</span> : null}
              </>
            ) : (
              <span className="ds-lcd-hint">Machine personnalisée</span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="hw-btn"
          aria-label="Machine suivante"
          onClick={() => stepKit(1)}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <select
          className="prep-input"
          aria-label="Machine"
          value={m.kit}
          onChange={(e) => onKit(e.target.value)}
        >
          <optgroup label="Machines">
            {KIT_MACHINES.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Vraies batteries">
            {KIT_ACOUSTIC.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      <div className="ds-beats">
        <div className="ds-styles" role="group" aria-label="Style">
          <button
            type="button"
            className="hw-btn"
            aria-pressed={style === STYLE_MACHINES}
            onClick={() => setPickStyle(STYLE_MACHINES)}
          >
            Machines
          </button>
          {WORLD_STYLE_OPTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className="hw-btn"
              aria-pressed={style === s.id}
              onClick={() => setPickStyle(s.id)}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className="hw-btn"
            aria-pressed={style === STYLE_DM}
            onClick={() => setPickStyle(STYLE_DM)}
          >
            DM
          </button>
        </div>

        <div className="ds-list" role="group" aria-label="Rythme">
          {beats.length === 0 ? (
            <span className="ds-empty">Aucun rythme ici</span>
          ) : (
            beats.map((b) => (
              <button
                key={b.id}
                type="button"
                className="hw-btn"
                aria-pressed={b.id === m.patternId}
                onClick={() => chooseBeat(b)}
              >
                {b.label}
              </button>
            ))
          )}
        </div>
      </div>

      <div className="ds-pads">
        {DRUM_CHANNELS.map((c) => {
          const idx = c.idx;
          const on = idx === sel;
          const nm = names[idx] || c.name;
          const line = m.grid[idx];
          return (
            <button
              key={String(idx)}
              type="button"
              className="ds-pad"
              data-pad={idx}
              data-on={on || undefined}
              aria-pressed={on}
              aria-label={nm}
              style={{ "--c": c.color } as CSSProperties}
              onPointerDown={(e) => onPadDown(idx, e)}
              onClick={(e) => onPadClick(idx, e)}
            >
              <span className="ds-pad-name">{nm}</span>
              <span className="ds-pad-mini" aria-hidden="true">
                {Array.from({ length: STEPS }, (_, i) => (
                  <i key={i} data-l={line?.[i]?.level ?? 0} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="ds-steps">
        <div className="ds-steps-head">
          <span className="ds-steps-name">{voiceName}</span>
          <button
            type="button"
            className="hw-btn"
            aria-pressed={mute}
            onClick={toggleMute}
          >
            Couper
          </button>
          <button type="button" className="hw-btn" onClick={clearLine}>
            Vider cette ligne
          </button>
        </div>

        <div className="ds-step-row">
          {Array.from({ length: STEPS }, (_, i) => {
            const lv = m.grid[sel]?.[i]?.level ?? 0;
            const mot = lv === 3 ? "fort" : lv === 2 ? "normal" : "vide";
            return (
              <button
                key={i}
                type="button"
                className="ds-step"
                data-step={i}
                data-q={i >> 2}
                data-l={lv}
                aria-label={`Pas ${i + 1}, ${mot}`}
                onPointerDown={(e) => onStepPointerDown(i, e)}
                onPointerEnter={(e) => onStepPointerEnter(i, e)}
                onPointerUp={() => {
                  paintRef.current = null;
                }}
                onPointerCancel={() => {
                  paintRef.current = null;
                }}
                onContextMenu={(e) => onStepContext(i, e)}
                onClick={(e) => onStepClick(i, e)}
              />
            );
          })}
        </div>
      </div>

      <div className="ds-knobs vf" data-vst="drum">
        <Kv
          n={tuneN}
          set={setTune}
          home={homeTune}
          say={tuneSay}
          fr="hauteur"
          t="HAUTEUR"
          s="l"
        />
        <Kv
          n={decayN}
          set={setDecay}
          home={homeDecay}
          say={decaySay}
          fr="durée"
          t="DURÉE"
          s="l"
        />
        <Kv
          n={levelN}
          set={setLevel}
          home={homeLevel}
          say={levelSay}
          fr="niveau"
          t="NIVEAU"
          s="l"
        />
        <i />
        <Kv
          n={swingN}
          set={setSwing}
          home={homeSwing}
          say={swingSay}
          fr="balancement"
          t="BALANCEMENT"
          s="l"
        />
        <Kv
          n={driveN}
          set={setDrive}
          home={homeDrive}
          say={driveSay}
          fr="chaleur"
          t="CHALEUR"
          s="l"
        />
        <Kv
          n={volN}
          set={setVolume}
          home={homeVolume}
          say={volSay}
          fr="volume"
          t="VOLUME"
          s="l"
        />
      </div>

      <div className="ds-foot">
        <button
          type="button"
          className="hw-btn"
          onClick={() => {
            m.inventGroove();
            redo();
          }}
        >
          Inventer un rythme
        </button>
        <button
          type="button"
          className="hw-btn"
          onClick={() => {
            m.clearAll();
            redo();
          }}
        >
          Tout vider
        </button>
        <button
          type="button"
          className="hw-btn"
          disabled={!m.canUndo}
          onClick={() => {
            m.undo();
            redo();
          }}
        >
          Annuler
        </button>
      </div>
    </div>
  );
}
