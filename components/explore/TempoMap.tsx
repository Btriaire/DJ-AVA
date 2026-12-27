"use client";
// The songs by tempo and key. Those in the lit zone go with what plays; a click plays the excerpt.
import { useMemo } from "react";
import { keyCompat } from "@/lib/camelot";
import { tempoChart, tempoGap, type Song } from "@/lib/explore";
import { thumbSrc } from "@/lib/thumb";
import type { Ref } from "./Songs";
import type { Fact, Heard } from "./useExplore";

export function TempoMap({ songs, facts, heard, inBasket, playing, working, onHear }: { songs: Song[]; facts: Record<string, Fact>; heard: Heard | null; inBasket: ReadonlySet<string>; playing: Ref | null; working: boolean; onHear: (s: Song) => void }) {
  const by = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const c = useMemo(() => tempoChart(songs.flatMap((s) => { const f = facts[s.id]; return typeof f === "object" ? [{ id: s.id, ...f }] : []; }), playing && { bpm: playing.bpm, camelot: playing.camelot }), [songs, facts, playing]);
  const step = c.to - c.from > 50 ? 10 : c.to - c.from > 24 ? 5 : 2, ticks = Array.from({ length: Math.floor(c.to / step) - Math.ceil(c.from / step) + 1 }, (_, i) => (Math.ceil(c.from / step) + i) * step), x = (v: number) => `${v * 100}%`;
  return (
    <div className="xp-chart">
      <p>{playing ? <>Cerclés de vert : ceux qui se mixent avec « {playing.name} » (deck {playing.side}). La zone claire marque les tempos et tonalités proches.</> : "Lance un deck pour voir ce qui se mixe avec lui."} {working ? "Les titres se placent au fil de la lecture…" : `${c.spots.length} titres placés sur ${songs.length}.`}</p>
      <div className="xp-plot">
        <div className="xp-rows" aria-hidden>{c.rows.map((n) => <span key={n}>{n}</span>)}</div>
        <div className="xp-field">
          {ticks.map((t) => <i key={t} style={{ left: x((t - c.from) / (c.to - c.from)) }} aria-hidden><b>{t}</b></i>)}
          {c.zone && playing?.camelot && <div className="xp-zone" style={{ left: x(c.zone.left), width: x(c.zone.right - c.zone.left) }} aria-hidden />}
          {c.spots.map((p) => { const s = by.get(p.id)!, f = facts[p.id] as { bpm: number; camelot: string }, on = heard?.song.id === p.id; return (
            <button key={p.id} type="button" className="xp-spot" data-on={on ? "" : undefined} data-kept={inBasket.has(p.id) ? "" : undefined} data-fit={playing && tempoGap(playing.bpm, f.bpm) <= 6 && keyCompat(playing.camelot, f.camelot).level !== "clash" ? "" : undefined} style={{ left: x(p.x), top: `${((p.row + 0.27 + p.lane * 0.46) / 12) * 100}%` }} onClick={() => onHear(s)} aria-label={`${on && heard?.state === "playing" ? "Pause" : "Écouter"} : ${s.title}, ${s.artist}, ${Math.round(f.bpm)} BPM, ${f.camelot}`}>
              {s.artwork ? <img src={thumbSrc(s.artwork, 56)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <em>{s.title.slice(0, 1)}</em>}
              <span data-left={p.x > 0.6 ? "" : undefined}><b>{s.title}</b>{s.artist} · {Math.round(f.bpm)} BPM {f.camelot}</span>
            </button>); })}
        </div>
      </div>
    </div>
  );
}
