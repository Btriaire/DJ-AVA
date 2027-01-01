"use client";

import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from "react";
import { VST_GATE } from "@/lib/vstGate";
import { KIND_TAG, kindOfTrack, type Track } from "./track";

interface Props {
  t: Track;
  sound: string;
  level: () => number;
  onTrack: (p: Partial<Track>) => void;
  onName: () => void;
  onInstrument: () => void;
  onPan: (pan: number) => void;
  onMenu: (e: RMouseEvent) => void;
}

type Kind = ReturnType<typeof kindOfTrack>;

const SVG = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function Icon({ kind }: { kind: Kind }) {
  if (kind === "audio") {
    return (
      <svg {...SVG}>
        <path d="M1.5 8h1M4 4.5v7M6.5 2.5v11M9 5v6M11.5 3.5v9M14 8h.5" />
      </svg>
    );
  }
  if (kind === "stem") {
    return (
      <svg {...SVG} fill="currentColor" stroke="none">
        <rect x="2" y="1.5" width="12" height="2" rx="1" />
        <rect x="2" y="5" width="12" height="2" rx="1" />
        <rect x="2" y="8.5" width="12" height="2" rx="1" />
        <rect x="2" y="12" width="12" height="2" rx="1" />
      </svg>
    );
  }
  if (kind === "vst") {
    return (
      <svg {...SVG}>
        <rect x="1.5" y="3" width="13" height="10" rx="1" />
        <path d="M4.75 3v10M8 3v10M11.25 3v10" />
        <path d="M4.75 3v4M8 3v4M11.25 3v4" strokeWidth={2.6} />
      </svg>
    );
  }
  if (kind === "drums") {
    return (
      <svg {...SVG}>
        <ellipse cx="8" cy="4.5" rx="5" ry="2" />
        <path d="M3 4.5v6c0 1.1 2.24 2 5 2s5-.9 5-2v-6" />
        <path d="M5 2l1.5 2M11 2L9.5 4" />
      </svg>
    );
  }
  return (
    <svg {...SVG}>
      <rect x="6" y="1.5" width="4" height="7.5" rx="2" />
      <path d="M3.5 7.5a4.5 4.5 0 009 0M8 12v2.5M5.5 14.5h5" />
    </svg>
  );
}

export function TrackHead({ t, sound, level, onTrack, onName, onInstrument, onPan, onMenu }: Props) {
  const kind = kindOfTrack(t);
  const meter = useRef<HTMLElement | null>(null);
  const levelRef = useRef(level);

  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  useEffect(() => {
    let raf = 0;
    let v = 0;
    let last = 0;
    const tick = () => {
      v = Math.max(levelRef.current(), v * 0.9);
      const seen = Math.min(1, Math.max(0, v));
      if (Math.abs(seen - last) > 0.005) {
        last = seen;
        const el = meter.current;
        if (el) el.style.transform = `scaleX(${seen})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stop = (e: RPointerEvent) => {
    e.stopPropagation();
  };
  const canOpen = Boolean(t.layer || t.kit), photo = t.layer ? `/module-thumbs/${VST_GATE[t.layer.vst]}.jpg` : t.kit ? "/module-thumbs/vstdrum.jpg" : "", [broken, setBroken] = useState(""); // the front panel of what plays the track

  return (
    <div
      className="th"
      style={{ width: 268, height: 56, display: "flex", alignItems: "center", gap: 8, boxSizing: "border-box" }}
    >
      {canOpen ? (
        <button type="button" className="th-icon" title={`Ouvrir l'instrument${sound ? ` : ${sound}` : ""}`} aria-label={`Ouvrir l'instrument : ${t.name}`} onPointerDown={stop} onClick={onInstrument}>
          {photo && broken !== photo ? <img src={photo} alt="" width={48} height={48} draggable={false} onError={() => setBroken(photo)} /> : <Icon kind={kind} />}
        </button>
      ) : (
        <span className="th-icon"><Icon kind={kind} /></span>
      )}
      <div style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <div className="th-line" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span className="th-col" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <strong className="th-name" title={t.layer ? "Clique pour voir l'instrument en grand, double-clique pour renommer" : "Double-clique pour renommer"} onDoubleClick={onName}>
            {t.name}
            {t.locked && (
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <title>Piste verrouillée</title>
                <rect x="3.5" y="7" width="9" height="7" rx="1.5" />
                <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
              </svg>
            )}
          </strong>
          <small>{sound || KIND_TAG[kind]}</small>
        </span>
        <button
          type="button"
          className="th-menu"
          aria-label="Menu de la piste"
          onPointerDown={stop}
          onClick={onMenu}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </button>
      </div>

      <div className="th-line" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button
          type="button"
          className="hw-btn th-ms"
          aria-pressed={t.mute}
          aria-label={`Couper ${t.name}`}
          onPointerDown={stop}
          onClick={() => onTrack({ mute: !t.mute })}
        >
          M
        </button>
        <button
          type="button"
          className="hw-btn th-ms"
          aria-pressed={t.solo}
          aria-label={`Écouter ${t.name} seule`}
          data-solo={t.solo ? "" : undefined}
          onPointerDown={stop}
          onClick={() => onTrack({ solo: !t.solo })}
        >
          S
        </button>
        <input
          type="range"
          className="th-vol"
          min={0}
          max={1.5}
          step={0.01}
          value={t.gain}
          aria-label={`Volume de ${t.name}`}
          onPointerDown={stop}
          onChange={(e) => onTrack({ gain: Number(e.target.value) })}
          onDoubleClick={() => onTrack({ gain: 1 })}
        />
        <input
          type="range"
          className="th-pan"
          min={-1}
          max={1}
          step={0.05}
          value={t.strip?.pan ?? 0}
          aria-label={`Panoramique de ${t.name}`}
          onPointerDown={stop}
          onChange={(e) => onPan(Number(e.target.value))}
          onDoubleClick={() => onPan(0)}
        />
        <i className="th-meter">
          <i ref={meter} style={{ transformOrigin: "left", transform: "scaleX(0)" }} />
        </i>
      </div>
      </div>
    </div>
  );
}
