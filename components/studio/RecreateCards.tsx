"use client";

import type { CSSProperties, ReactNode } from "react";
import { SPOTS, type Blend } from "@/lib/styleMap";
import { StyleMap } from "./StyleMap";

export interface PlayerCard {
  id: string;
  name: string;
  hint: string;
}

export type NearLevel = "subtle" | "balanced" | "strong";
export type ScopeMode = "passage" | "whole";

export interface RecreateCardsProps {
  players: readonly PlayerCard[];
  at: { x: number; y: number };
  lit: readonly Blend[];
  own: string;
  onMove: (x: number, y: number) => void;
  onOwn: (s: string) => void;
  tracks: readonly { id: string; name: string; hue: number; thumb?: string }[];
  chosen: readonly string[];
  onAll: () => void;
  onTrack: (id: string) => void;
  near: NearLevel;
  onNear: (n: NearLevel) => void;
  scope: ScopeMode | null;
  onScope: (s: ScopeMode) => void;
  summary: string;
  wait: string;
  problem: string | null;
  disabled: boolean;
  onGo: () => void;
  onVary: () => void;
  onNext: () => void;
  nextOff: boolean;
}

type HueStyle = CSSProperties & { "--h": number };

// Hues avoid orange (40-90) and violet (280-320)
const HUE: Record<string, number> = {
  "pop-rock": 15,
  strings: 350,
  piano: 120,
  folk: 95,
  synthpop: 200,
  "dark-electro": 255,
  house: 330,
  techno: 240,
  "jazz-trio": 160,
  "trip-hop": 180,
  "film-score": 215,
  "calm": 140,
};

const NEAR: readonly { id: NearLevel; label: string }[] = [
  { id: "subtle", label: "Fidèle" },
  { id: "balanced", label: "Équilibré" },
  { id: "strong", label: "Libre" },
];

function Art({ id }: { id: string }) {
  return (
    <svg
      className="rc-art"
      viewBox="0 0 96 64"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      {artBody(id)}
    </svg>
  );
}

function artBody(id: string): ReactNode {
  switch (id) {
    case "pop-rock":
      return (
        <>
          <rect x="58" y="20" width="30" height="34" rx="4" fill="currentColor" opacity="0.5" />
          <circle cx="73" cy="38" r="9" fill="var(--sk-well)" />
          <circle cx="73" cy="38" r="4" fill="currentColor" opacity="0.5" />
          <rect x="62" y="24" width="22" height="3" rx="1.5" fill="currentColor" />
          <path
            d="M17 44c-7 1-12-3-12-9 0-6 6-10 12-8 4 1 6 4 6 8 0 3 3 4 6 2l26-15 4 6-28 17c-3 3-8 5-14 5z"
            fill="currentColor"
          />
          <circle cx="58" cy="14" r="4.5" fill="currentColor" />
        </>
      );
    case "strings":
      return (
        <>
          <path d="M38 58L84 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
          <rect x="42" y="10" width="4" height="15" fill="currentColor" />
          <circle cx="44" cy="8" r="4" fill="currentColor" />
          <path
            d="M44 21c-7 0-11 4-11 9 0 4 3 7 7 8-4 1-8 4-8 8 0 6 5 11 12 11s12-5 12-11c0-4-4-7-8-8 4-1 7-4 7-8 0-5-4-9-11-9z"
            fill="currentColor"
          />
          <rect x="37" y="36" width="2.5" height="10" rx="1.25" fill="var(--sk-well)" />
          <rect x="48.5" y="36" width="2.5" height="10" rx="1.25" fill="var(--sk-well)" />
          <rect x="43" y="50" width="2" height="7" fill="var(--sk-well)" />
        </>
      );
    case "piano":
      return (
        <>
          <path d="M26 18h22c18 0 34 6 34 14s-16 14-34 14H26z" fill="currentColor" opacity="0.5" />
          <path d="M34 22h14c14 0 26 5 28 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <rect x="10" y="16" width="15" height="32" rx="2" fill="currentColor" />
          <rect x="10" y="21" width="7" height="3" fill="var(--sk-well)" />
          <rect x="10" y="29" width="7" height="3" fill="var(--sk-well)" />
          <rect x="10" y="37" width="7" height="3" fill="var(--sk-well)" />
          <rect x="10" y="45" width="7" height="3" fill="var(--sk-well)" />
        </>
      );
    case "folk":
      return (
        <>
          <path d="M36 33L74 10l4 6-36 24z" fill="currentColor" opacity="0.5" />
          <circle cx="80" cy="9" r="5" fill="currentColor" opacity="0.5" />
          <circle cx="28" cy="41" r="16" fill="currentColor" />
          <circle cx="28" cy="41" r="6" fill="var(--sk-well)" />
          <rect x="19" y="48" width="18" height="3" rx="1.5" fill="var(--sk-well)" />
        </>
      );
    case "synthpop":
      return (
        <>
          <rect x="8" y="16" width="80" height="32" rx="5" fill="currentColor" opacity="0.5" />
          <rect x="13" y="21" width="22" height="9" rx="2" fill="var(--sk-well)" />
          <circle cx="44" cy="25" r="3" fill="currentColor" />
          <circle cx="54" cy="25" r="3" fill="currentColor" />
          <circle cx="64" cy="25" r="3" fill="currentColor" />
          <circle cx="74" cy="25" r="3" fill="currentColor" />
          <rect x="12" y="36" width="72" height="9" rx="2" fill="currentColor" />
          <rect x="19" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="28" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="37" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="46" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="55" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="64" y="36" width="2" height="9" fill="var(--sk-well)" />
          <rect x="73" y="36" width="2" height="9" fill="var(--sk-well)" />
        </>
      );
    case "dark-electro":
      return (
        <>
          <rect x="8" y="12" width="80" height="40" rx="4" fill="currentColor" opacity="0.5" />
          <circle cx="20" cy="24" r="2.5" fill="var(--sk-well)" />
          <circle cx="34" cy="24" r="2.5" fill="var(--sk-well)" />
          <circle cx="48" cy="24" r="2.5" fill="var(--sk-well)" />
          <circle cx="62" cy="24" r="2.5" fill="var(--sk-well)" />
          <circle cx="76" cy="24" r="2.5" fill="var(--sk-well)" />
          <circle cx="20" cy="40" r="2.5" fill="var(--sk-well)" />
          <circle cx="34" cy="40" r="2.5" fill="var(--sk-well)" />
          <circle cx="48" cy="40" r="2.5" fill="var(--sk-well)" />
          <circle cx="62" cy="40" r="2.5" fill="var(--sk-well)" />
          <circle cx="76" cy="40" r="2.5" fill="var(--sk-well)" />
          <path d="M20 24C28 8 44 44 48 40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M34 40C44 56 58 20 62 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path d="M48 24C58 36 68 12 76 40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "house":
      return (
        <>
          <rect x="47" y="2" width="2" height="12" fill="currentColor" />
          <circle cx="48" cy="34" r="20" fill="currentColor" opacity="0.5" />
          <path
            d="M30 30h36M28 36h40M31 42h34M40 16c-5 12-5 24 0 36M56 16c5 12 5 24 0 36M48 14v40"
            stroke="var(--sk-well)"
            strokeWidth="1.5"
            fill="none"
          />
          <circle cx="41" cy="25" r="3.5" fill="currentColor" />
          <circle cx="56" cy="43" r="2.5" fill="currentColor" />
        </>
      );
    case "techno":
      return (
        <>
          <rect x="54" y="10" width="34" height="46" rx="5" fill="currentColor" opacity="0.5" />
          <circle cx="71" cy="32" r="11" fill="var(--sk-well)" />
          <circle cx="71" cy="32" r="5" fill="currentColor" />
          <circle cx="71" cy="17" r="2.5" fill="currentColor" />
          <circle cx="18" cy="42" r="14" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.5" />
          <circle cx="18" cy="42" r="8" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.5" />
          <circle cx="18" cy="42" r="3" fill="currentColor" />
        </>
      );
    case "jazz-trio":
      return (
        <>
          <rect x="47.5" y="6" width="5" height="16" fill="currentColor" opacity="0.5" />
          <circle cx="50" cy="5" r="4" fill="currentColor" />
          <path
            d="M50 22c-8 0-13 5-13 11 0 4 3 7 6 9-3 2-7 5-7 9 0 5 6 9 14 9s14-4 14-9c0-4-4-7-7-9 3-2 6-5 6-9 0-6-5-11-13-11z"
            fill="currentColor"
          />
          <path d="M48.5 8v44M51.5 8v44" stroke="var(--sk-well)" strokeWidth="1.2" />
          <path
            d="M42 38c-2 3-2 7 0 10M58 38c2 3 2 7 0 10"
            fill="none"
            stroke="var(--sk-well)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case "trip-hop":
      return (
        <>
          <rect x="8" y="14" width="80" height="38" rx="4" fill="currentColor" opacity="0.5" />
          <circle cx="38" cy="33" r="16" fill="var(--sk-well)" />
          <circle cx="38" cy="33" r="13" fill="currentColor" />
          <circle cx="38" cy="33" r="9.5" fill="none" stroke="var(--sk-well)" strokeWidth="1" />
          <circle cx="38" cy="33" r="6.5" fill="none" stroke="var(--sk-well)" strokeWidth="1" />
          <circle cx="38" cy="33" r="3.5" fill="var(--sk-well)" />
          <circle cx="78" cy="22" r="4" fill="currentColor" />
          <path d="M78 22L56 38" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "film-score":
      return (
        <>
          <rect x="12" y="26" width="42" height="28" rx="3" fill="currentColor" opacity="0.5" />
          <path d="M12 24l42-8 2 8-42 8z" fill="currentColor" />
          <path d="M20 22l4-1 1 6-4 1zM30 20l4-1 1 6-4 1zM40 18l4-1 1 6-4 1z" fill="var(--sk-well)" />
          <path d="M20 36h5v4h-5zM31 34h5v4h-5z" fill="var(--sk-well)" />
          <path d="M64 30c4 4 4 12 0 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path
            d="M72 25c7 7 7 19 0 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.75"
          />
          <path
            d="M80 20c11 11 11 29 0 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.5"
          />
        </>
      );
    case "calm":
      return (
        <>
          <circle cx="74" cy="14" r="7" fill="currentColor" />
          <path d="M48 56L70 28l16 18 6 10z" fill="currentColor" opacity="0.5" />
          <path d="M6 56L32 24l16 20 6-6 14 18z" fill="currentColor" />
          <circle cx="18" cy="14" r="1.5" fill="currentColor" opacity="0.5" />
          <circle cx="44" cy="10" r="1.5" fill="currentColor" opacity="0.5" />
          <circle cx="90" cy="34" r="1.5" fill="currentColor" opacity="0.5" />
        </>
      );
    default:
      return null;
  }
}

function Wave({ kind }: { kind: NearLevel }) {
  const base = "M3 12C9 4 15 20 21 12S33 4 39 12S51 20 53 12";
  const opposite = "M3 12C9 20 15 4 21 12S33 20 39 12S51 4 53 12";
  return (
    <svg className="rc-wv" viewBox="0 0 56 24" aria-hidden="true" focusable="false">
      <path d={base} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      {kind === "subtle" ? (
        <path
          d={base}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.5"
          transform="translate(0 2.5)"
        />
      ) : null}
      {kind === "balanced" ? (
        <path
          d={base}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.5"
          transform="translate(3.5 1.5)"
        />
      ) : null}
      {kind === "strong" ? (
        <path
          d={opposite}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.5"
        />
      ) : null}
    </svg>
  );
}

export function RecreateCards(props: RecreateCardsProps) {
  const {
    players,
    at,
    lit,
    own,
    onMove,
    onOwn,
    tracks,
    chosen,
    onAll,
    onTrack,
    near,
    onNear,
    scope,
    onScope,
    summary,
    wait,
    problem,
    disabled,
    onGo,
    onVary,
    onNext,
    nextOff,
  } = props;

  const allTracks = chosen.length === 0;

  return (
    <div className="rc">
      <section className="rc-sec">
        <h3>Qui joue ? Glisse le point</h3>
        <StyleMap spots={SPOTS} names={Object.fromEntries(players.map((p) => [p.id, p.name]))} hues={HUE} icon={(id) => <Art id={id} />} x={at.x} y={at.y} lit={own.trim() ? [] : lit} onMove={onMove} />
        <input
          className="prep-input rc-own"
          placeholder="Ou dis-le avec tes mots…"
          aria-label="Décris le style"
          value={own}
          onChange={(e) => onOwn(e.target.value)}
        />
      </section>

      <section className="rc-sec">
        <h3>Avec quelles pistes ?</h3>
        <div className="rc-tracks" role="group" aria-label="Pistes">
          <button
            type="button"
            className="rc-pill rc-pill-all"
            aria-pressed={allTracks}
            onClick={onAll}
          >
            Tout
          </button>
          {tracks.map((t) => {
            const on = chosen.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className="rc-pill"
                aria-pressed={on}
                style={{ "--h": t.hue } as HueStyle}
                onClick={() => onTrack(t.id)}
              >
                {t.thumb ? (
                  <img className="rc-thumb" src={t.thumb} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="rc-dot" aria-hidden="true" />
                )}
                <span className="rc-pill-txt">{t.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rc-sec">
        <h3>Jusqu&apos;où changer ?</h3>
        <div className="rc-near" role="group" aria-label="Écart">
          {NEAR.map((n) => (
            <button
              key={n.id}
              type="button"
              className="rc-near-btn"
              aria-pressed={near === n.id}
              onClick={() => onNear(n.id)}
            >
              <Wave kind={n.id} />
              <span>{n.label}</span>
            </button>
          ))}
        </div>
      </section>

      {scope !== null ? (
        <div className="rc-scope" role="group" aria-label="Portée">
          <button
            type="button"
            className="rc-scope-btn"
            aria-pressed={scope === "passage"}
            onClick={() => onScope("passage")}
          >
            Le passage
          </button>
          <button
            type="button"
            className="rc-scope-btn"
            aria-pressed={scope === "whole"}
            onClick={() => onScope("whole")}
          >
            Tout le morceau
          </button>
        </div>
      ) : null}

      <div className="rc-bar">
        <button
          type="button"
          className="rc-go hw-go"
          disabled={disabled}
          onClick={onGo}
        >
          <span className="rc-go-title">Recréer</span>
          <span className="rc-go-sub">{summary}</span>
        </button>
        <div className="rc-foot">
          <p className={problem ? "rc-note rc-note-bad" : "rc-note"} role="status">
            {problem ?? wait}
          </p>
          <div className="rc-links">
            <button type="button" className="rc-link" disabled={disabled} onClick={onVary}>
              Une variation
            </button>
            <button
              type="button"
              className="rc-link"
              disabled={disabled || nextOff}
              onClick={onNext}
            >
              Imaginer la suite
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
