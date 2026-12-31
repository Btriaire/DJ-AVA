"use client";
// Interactive DJ audition player + clickable waveform scrubber + markers for Préparation Track Inspector.
import { useEffect, useMemo, useRef, useState } from "react";
import { STEM_COLOR, STEM_FR } from "@/lib/atelier/types";
import { CUE_LABELS, onGrid, type Cues } from "@/lib/deckCues";
import { idbGetBlob } from "@/lib/library";
import type { RemixPrepData } from "@/lib/stemPrepRemix";

export interface CueMark {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}
// free notes along the song; the four markers of the decks are apart
const NOTES: { label: string; color: string }[] = [
  { label: "Voix", color: "#34d399" },
  { label: "Montée", color: "#f97316" },
  { label: "À couper", color: "#f87171" },
  { label: "Note", color: "#c4b5fd" },
];
const CUE_COLOR = ["#38bdf8", "#f97316", "#c4b5fd", "#f87171"];
const MOVES = [[-4, "− 1 mesure"], [-1, "− 1 temps"], [1, "+ 1 temps"], [4, "+ 1 mesure"]] as const;
const LANES = ["vocals", "other", "guitar", "piano", "bass", "drums"];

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
  for (const x of [url, id]) if (x && /^[A-Za-z0-9_-]{11}$/.test(x)) return x; // the library keeps the bare id as the url
  return null;
}

// the level of a stem, bar by bar, as a filled shape (its real level, from the reading of the stems)
function lanePath(strip: number[]): string {
  const y = (db: number) => (100 - Math.max(0, Math.min(1, (db + 36) / 40)) * 96).toFixed(1);
  return `M0 100 ${strip.map((db, i) => `L${i} ${y(db)} L${i + 1} ${y(db)}`).join(" ")} L${strip.length} 100Z`;
}

export function TrackPreviewBar({
  trackId,
  source,
  url,
  durationSec,
  notes,
  onAddNote,
  onDeleteNote,
  deckCues,
  onDeckCue,
  prep,
  stemUrl,
}: {
  trackId: string;
  source: string;
  url?: string;
  durationSec?: number;
  notes: CueMark[];
  onAddNote: (timeSec: number, label: string, color: string) => void;
  onDeleteNote: (id: string) => void;
  deckCues: Cues; // the four markers this song has on the decks
  onDeckCue: (slot: number, timeSec: number | null) => void;
  prep: RemixPrepData | null;
  stemUrl: ((stem: string) => string) | null; // its stems can be heard one by one
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(durationSec ?? 0);
  const [cuePick, setCuePick] = useState(0);
  const [heard, setHeard] = useState(""); // the stem that is heard alone, "" for the song
  const [slot, setSlot] = useState<number | null>(null); // the marker being moved
  const songUrl = useRef("");

  const lanes = useMemo(() => (prep ? LANES.filter((n) => prep.strips[n]?.length).map((n) => ({ n, d: lanePath(prep.strips[n]), bars: prep.strips[n].length })) : []), [prep]);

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

  // where the song itself is read, "" (with the reason on screen) when it cannot be
  const songSrc = async (): Promise<string> => {
    if (songUrl.current) return songUrl.current;
    const yid = source === "youtube" ? ytIdFrom(url, trackId) : null, blob = source === "local" ? await idbGetBlob(trackId) : null;
    if (blob) blobUrlRef.current = URL.createObjectURL(blob);
    const src = source === "local" ? blobUrlRef.current ?? "" : source === "youtube" ? (yid ? `/api/youtube/stream?id=${encodeURIComponent(yid)}` : "")
      : !url ? "" : source === "deezer" ? `/api/deezer/stream?id=${encodeURIComponent(url)}` : source === "soundcloud" ? `/api/soundcloud/stream?url=${encodeURIComponent(url)}` : url;
    if (!src) setErr(source === "local" ? "Fichier local introuvable dans le cache." : source === "youtube" ? "Identifiant YouTube introuvable." : "Source audio non pré-écoutable ici.");
    return (songUrl.current = src);
  };
  const ensureAudio = async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current?.src) return audioRef.current;
    setLoading(true);
    setErr("");
    try {
      const src = heard && stemUrl ? stemUrl(heard) : await songSrc();
      if (!src) return null;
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

  // the same place of the song, one stem alone or everything
  const hear = async (stem: string) => {
    setHeard(stem);
    setErr("");
    const el = audioRef.current;
    if (!el?.src) return;
    const at = el.currentTime, on = !el.paused, src = stem && stemUrl ? stemUrl(stem) : await songSrc();
    if (!src) { el.pause(); setPlaying(false); return; }
    el.src = src;
    el.currentTime = at;
    if (on) await el.play().catch(() => { setPlaying(false); setErr("Cette piste ne s'ouvre pas."); });
  };
  const grid = prep && prep.bpm > 0 ? prep : null;
  const place = (i: number, t: number) => { onDeckCue(i, Math.max(0, Math.min(totalDur - 0.1, t))); setSlot(i); };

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

  const move = (i: number, beats: number) => { const at = onGrid(deckCues[i]!, grid!, 1, beats); place(i, at); void seekTo(at, true); };
  const totalDur = dur || durationSec || 180;
  const pct = totalDur > 0 ? Math.min(100, (pos / totalDur) * 100) : 0;
  const preset = NOTES[cuePick] ?? NOTES[0];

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
            aria-label="Type de note"
            value={cuePick}
            onChange={(e) => setCuePick(Number(e.target.value))}
          >
            {NOTES.map((c, idx) => (
              <option key={c.label} value={idx}>{c.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="hw-btn px-2.5 py-1 text-[11px] font-bold"
            title="Poser une note à la position courante"
            onClick={() => onAddNote(Number(pos.toFixed(1)), preset.label, preset.color)}
          >
            + Note ({fmtTime(pos)})
          </button>
        </div>
      </div>

      {stemUrl && lanes.length > 0 && (
        <div className="prep-seg mt-2 flex-wrap" role="group" aria-label="Ce qu'on écoute">
          {["", ...lanes.map((l) => l.n)].map((n) => <button key={n || "all"} type="button" aria-pressed={heard === n} className="px-2.5" onClick={() => void hear(n)}>{n ? STEM_FR[n] ?? n : "Morceau"}</button>)}
        </div>
      )}
      {/* the song as it is: each stem's level bar by bar; a click plays from there */}
      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="grid text-[11px] text-soft" style={{ gridTemplateRows: `repeat(${lanes.length || 1}, 22px)` }} aria-hidden>
          {lanes.map((l) => <span key={l.n} className="flex items-center">{STEM_FR[l.n] ?? l.n}</span>)}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Position de lecture"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalDur)}
          aria-valuenow={Math.round(pos)}
          aria-valuetext={fmtTime(pos)}
          className="hw-screen relative cursor-pointer overflow-hidden"
          onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key]; if (d) { e.preventDefault(); void seekTo(pos + d); } }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            void seekTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * totalDur, true);
          }}
        >
          {lanes.length === 0 && <p className="px-2 text-[11px] leading-[22px] text-soft">Prépare ce titre pour voir où jouent la voix, la basse et la batterie.</p>}
          {lanes.map((l) => (
            <svg key={l.n} viewBox={`0 0 ${l.bars} 100`} preserveAspectRatio="none" aria-hidden className="block h-[22px] border-b border-white/5"
              style={{ marginLeft: `${(prep!.offset / totalDur) * 100}%`, width: `${((l.bars * 240) / prep!.bpm / totalDur) * 100}%`, opacity: heard && heard !== l.n ? 0.3 : 1 }}>
              <path d={l.d} fill={STEM_COLOR[l.n] ?? "var(--sk-led)"} />
            </svg>
          ))}
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 border-r-2 border-white bg-white/10" style={{ width: `${pct}%` }} />
          {[...deckCues.flatMap((t, i) => (t === null ? [] : [{ id: `d${i}`, t, name: `${i + 1}`, title: CUE_LABELS[i], c: CUE_COLOR[i] }])), ...notes.map((c) => ({ id: c.id, t: c.timeSec, name: "", title: c.label, c: c.color }))].map((m) => (
            <span key={m.id} title={`${m.title} (${fmtTime(m.t)})`} className="pointer-events-none absolute inset-y-0 border-l-2" style={{ left: `${Math.min(99, (m.t / totalDur) * 100)}%`, borderColor: m.c }}>
              {m.name && <b className="block px-1 text-[10px] leading-[14px] text-black" style={{ background: m.c }}>{m.name}</b>}
            </span>
          ))}
        </div>
      </div>

      {/* the same four markers as on the decks, the same gesture: free, it is set here; set, it plays from there */}
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="Repères des platines">
        {CUE_LABELS.map((name, i) => {
          const t = deckCues[i];
          return (
            <div key={name} className="flex gap-1">
              <button type="button" className="hw-btn flex min-w-0 flex-1 items-center gap-2 px-2.5" style={t === null ? undefined : { borderColor: CUE_COLOR[i] }} title={t === null ? `Poser « ${name} » à ${fmtTime(pos)}${grid ? ", au début de la mesure la plus proche" : ""}` : `Écouter depuis « ${name} », et le déplacer`} onClick={() => (t === null ? place(i, grid ? onGrid(pos, grid) : Number(pos.toFixed(2))) : (setSlot(i), void seekTo(t, true)))}>
                <b className="rounded-[2px] px-1 text-[11px] text-black" style={{ background: CUE_COLOR[i] }}>{i + 1}</b>
                <span className="truncate">{name}</span>
                <span className="ml-auto font-mono text-[11px] tabular-nums">{t === null ? "libre" : fmtTime(t)}</span>
              </button>
              {t !== null && <button type="button" className="hw-flat px-1" aria-label={`Effacer le repère ${name}`} title="Effacer ce repère" onClick={() => onDeckCue(i, null)}>×</button>}
            </div>
          );
        })}
      </div>

      {slot !== null && deckCues[slot] !== null && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Déplacer ${CUE_LABELS[slot]}`}>
          <span className="text-[12px]">Déplacer « {CUE_LABELS[slot]} »</span>
          {grid ? MOVES.map(([beats, label]) => (
            <button key={label} type="button" className="hw-btn px-2.5" onClick={() => move(slot, beats)}>{label}</button>
          )) : <span className="text-[12px] text-soft">Prépare ce titre pour le caler sur la mesure.</span>}
          <button type="button" className="hw-btn px-2.5" onClick={() => place(slot, grid ? onGrid(pos, grid) : pos)}>Ici ({fmtTime(pos)})</button>
        </div>
      )}

      {notes.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="hw-cap mr-1">Notes</span>
          {notes.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1 rounded-[3px] border bg-well px-2 py-0.5 font-mono text-[11px] font-bold text-ink" style={{ borderColor: c.color }}>
              <button type="button" onClick={() => void seekTo(c.timeSec, true)} title={`Écouter depuis ${c.label}`}>{c.label} {fmtTime(c.timeSec)}</button>
              <button type="button" aria-label={`Supprimer la note ${c.label}`} onClick={() => onDeleteNote(c.id)}>×</button>
            </span>
          ))}
        </div>
      )}

      {err && <p className="mt-1.5 text-[12px] text-warn">{err}</p>}
    </div>
  );
}
