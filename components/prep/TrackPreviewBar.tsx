"use client";
// Interactive DJ audition player + clickable waveform scrubber + Hot Cues for Préparation Track Inspector.
import { useEffect, useMemo, useRef, useState } from "react";
import { idbGetBlob } from "@/lib/library";

export interface CueMark {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

const CUE_PRESETS: { label: string; color: string }[] = [
  { label: "Intro", color: "#38bdf8" },
  { label: "Drop", color: "#f97316" },
  { label: "Break", color: "#a78bfa" },
  { label: "Vocal", color: "#34d399" },
  { label: "Outro", color: "#ef4444" },
];

const fmtTime = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};

function ytIdFrom(url?: string, id?: string): string | null {
  if (url) {
    const m = /(?:v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/.exec(url);
    if (m) return m[1];
  }
  if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) return id;
  return null;
}

function makeBars(seed: string, count = 56): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (i * 2654435761), 1597334677) >>> 0;
    const env = Math.sin((i / (count - 1)) * Math.PI);
    const val = 0.18 + ((h % 1000) / 1000) * 0.65 * (0.45 + env * 0.65);
    out.push(Math.min(1, Math.max(0.14, val)));
  }
  return out;
}

export function TrackPreviewBar({
  trackId,
  source,
  url,
  durationSec,
  cues,
  onAddCue,
  onDeleteCue,
}: {
  trackId: string;
  source: string;
  url?: string;
  durationSec?: number;
  cues: CueMark[];
  onAddCue: (timeSec: number, label: string, color: string) => void;
  onDeleteCue: (id: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(durationSec ?? 0);
  const [cuePick, setCuePick] = useState(0);

  const bars = useMemo(() => makeBars(trackId), [trackId]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const ensureAudio = async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current && audioRef.current.src) return audioRef.current;
    setLoading(true);
    setErr("");
    try {
      let src = "";
      if (source === "local") {
        const blob = await idbGetBlob(trackId);
        if (!blob) {
          setErr("Fichier local introuvable dans le cache.");
          return null;
        }
        src = URL.createObjectURL(blob);
        blobUrlRef.current = src;
      } else if (source === "youtube") {
        const yid = ytIdFrom(url, trackId);
        if (!yid) {
          setErr("Identifiant YouTube introuvable.");
          return null;
        }
        src = `/api/youtube/stream?id=${encodeURIComponent(yid)}`;
      } else if (source === "deezer" && url) {
        src = `/api/deezer/stream?id=${encodeURIComponent(url)}`;
      } else if (source === "soundcloud" && url) {
        src = `/api/soundcloud/stream?url=${encodeURIComponent(url)}`;
      } else if (url) {
        src = url;
      } else {
        setErr("Source audio non pré-écoutable ici.");
        return null;
      }
      const el = (audioRef.current ??= new Audio());
      el.src = src;
      el.ontimeupdate = () => setPos(el.currentTime);
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration) && el.duration > 0) setDur(el.duration);
      };
      el.onended = () => setPlaying(false);
      el.onerror = () => {
        setPlaying(false);
        setErr("Flux audio indisponible pour la pré-écoute.");
      };
      return el;
    } finally {
      setLoading(false);
    }
  };

  const togglePlay = async () => {
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    const el = await ensureAudio();
    if (!el) return;
    try {
      await el.play();
      setPlaying(true);
    } catch {
      setErr("Lecture refusée par le navigateur.");
    }
  };

  const seekTo = async (sec: number, autoPlay = false) => {
    const total = dur || durationSec || 180;
    const clamped = Math.max(0, Math.min(total, sec));
    setPos(clamped);
    const el = await ensureAudio();
    if (!el) return;
    el.currentTime = clamped;
    if (autoPlay && el.paused) {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        /* ignore */
      }
    }
  };

  const totalDur = dur || durationSec || 180;
  const pct = totalDur > 0 ? Math.min(100, (pos / totalDur) * 100) : 0;
  const preset = CUE_PRESETS[cuePick] ?? CUE_PRESETS[0];

  return (
    <div className="mt-3 rounded-lg border border-line bg-black/40 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={playing ? "hw-go px-3 py-1 text-xs font-black" : "hw-btn px-3 py-1 text-xs font-bold"}
          disabled={loading}
          onClick={() => void togglePlay()}
        >
          {loading ? "Chargement…" : playing ? "Pause" : "Écouter"}
        </button>
        <button type="button" className="hw-btn px-2 py-1 font-mono text-[11px]" onClick={() => void seekTo(pos - 15)}>
          -15s
        </button>
        <button type="button" className="hw-btn px-2 py-1 font-mono text-[11px]" onClick={() => void seekTo(pos + 15)}>
          +15s
        </button>
        <span className="font-mono text-xs font-bold text-led">
          {fmtTime(pos)} <span className="text-neutral-500">/ {fmtTime(totalDur)}</span>
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <select
            className="prep-input h-7 px-1.5 text-[11px]"
            aria-label="Type de point Cue"
            value={cuePick}
            onChange={(e) => setCuePick(Number(e.target.value))}
          >
            {CUE_PRESETS.map((c, idx) => (
              <option key={c.label} value={idx}>{c.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="hw-btn px-2.5 py-1 text-[11px] font-bold"
            title="Poser un point Cue à la position courante"
            onClick={() => onAddCue(Number(pos.toFixed(1)), preset.label, preset.color)}
          >
            + Cue ({fmtTime(pos)})
          </button>
        </div>
      </div>

      {/* Clickable Waveform Scrubber with Cue Pins */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Position de lecture"
        aria-valuemin={0}
        aria-valuemax={Math.round(totalDur)}
        aria-valuenow={Math.round(pos)}
        className="relative mt-2 flex h-12 cursor-pointer items-end gap-[2px] rounded border border-white/10 bg-black/55 px-1.5 py-1.5"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          void seekTo(ratio * totalDur, true);
        }}
      >
        {bars.map((h, i) => {
          const barPct = ((i + 0.5) / bars.length) * 100;
          const active = barPct <= pct;
          return (
            <span
              key={i}
              className="flex-1 rounded-sm transition-colors"
              style={{
                height: `${Math.round(h * 100)}%`,
                background: active ? "var(--sk-led, #22d3ee)" : "rgba(255,255,255,0.22)",
              }}
            />
          );
        })}
        {cues.map((c) => {
          const left = totalDur > 0 ? Math.max(1, Math.min(99, (c.timeSec / totalDur) * 100)) : 0;
          return (
            <span
              key={c.id}
              title={`${c.label} (${fmtTime(c.timeSec)})`}
              className="pointer-events-none absolute bottom-0 top-0 w-[2px]"
              style={{ left: `${left}%`, background: c.color, boxShadow: `0 0 6px ${c.color}` }}
            />
          );
        })}
      </div>

      {cues.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="hw-cap mr-1">Hot Cues</span>
          {cues.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold"
              style={{ borderColor: c.color, background: `color-mix(in oklab, ${c.color} 18%, rgba(0,0,0,0.5))`, color: "#fff" }}
            >
              <button type="button" onClick={() => void seekTo(c.timeSec, true)} title={`Sauter à ${c.label}`}>
                {c.label} {fmtTime(c.timeSec)}
              </button>
              <button type="button" aria-label={`Supprimer Cue ${c.label}`} className="opacity-70 hover:opacity-100" onClick={() => onDeleteCue(c.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {err && <p className="mt-1.5 text-[11px] text-amber-300">{err}</p>}
    </div>
  );
}
