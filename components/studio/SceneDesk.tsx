"use client";
// The scenes of the studio, as Live Loops in Logic Pro: each part of each track loops, is launched at a bar, and what was played is written in the arrangement.
import { useEffect, useMemo, useState } from "react";
import type { Lane, Section } from "@/lib/studioClips";
import { filled, hush, launch, nextBar, nowAt, scene, write, type Turn } from "@/lib/studioScenes";
import type { StudioPlayer } from "@/lib/studioPlayer";
import { VST_GATE } from "@/lib/vstGate";
import { clipsOf, type Beats } from "./clipSound";
import SceneGrid from "./SceneGrid";
import type { Track } from "./track";

interface Props { player: StudioPlayer; tracks: Track[]; sections: Section[]; g: Beats; jamming: boolean; peaksOf: (src: string) => { per: number; data: Float32Array } | null; onJam: () => void; onStop: () => void; onWrite: (lanes: Lane[], marks: { at: number; label: string }[]) => void }

export function SceneDesk({ player, tracks, sections: marked, g, jamming, peaksOf, onJam, onStop, onWrite }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]), [beat, setBeat] = useState(0), [wait, setWait] = useState(4), [take, setTake] = useState<{ a: number; b: number | null } | null>(null);
  const ids = tracks.map((t) => t.id), lanes = useMemo((): Lane[] => tracks.map((t) => ({ id: t.id, clips: clipsOf(t, g) ?? [] })), [tracks, g]);
  const sections = useMemo((): Section[] => { // a song with no marks is cut every four bars
    const end = Math.max(0, ...lanes.flatMap((l) => l.clips.map((c) => c.at + c.len))), bars = Math.max(1, Math.ceil(end / 16 / 12)) * 16;
    const kept = marked.filter((s) => s.at < end - 0.5).map((s) => ({ ...s, len: Math.max(1, Math.round(Math.min(s.len, end - s.at))) })); // the last part stops where the music stops
    return kept.length > 1 ? kept : end < 1 ? [] : Array.from({ length: Math.max(1, Math.round(end / bars)) }, (_, i) => ({ id: `auto${i}`, label: `Partie ${i + 1}`, at: i * bars, len: bars }));
  }, [marked, lanes]);
  const full = useMemo(() => filled(lanes, sections), [lanes, sections]);
  const drawn = useMemo(() => lanes.map((l) => sections.map((s) => { // 24 bars in each cell
    const out = new Array<number>(24).fill(0), k = 24 / s.len;
    for (const c of l.clips) {
      if (c.mute || c.at >= s.at + s.len || c.at + c.len <= s.at) continue;
      const p = c.src ? peaksOf(c.src) : null, turn = Math.max(0.01, c.turn);
      for (let i = 0; i < 24; i++) {
        const b = s.at + i / k, at = b - c.at; if (at < 0 || at >= c.len) continue;
        if (p) out[i] = Math.max(out[i], p.data[Math.floor(((c.off ?? 0) + (at % turn)) * p.per)] ?? 0);
        else for (const n of c.notes ?? []) if (n.at < (at % turn) + 1 / k && n.at + n.len > at % turn) out[i] = Math.max(out[i], 0.25 + 0.75 * n.vel);
      }
    }
    return out;
  })), [lanes, sections, peaksOf]);

  useEffect(() => { if (!jamming) return; const id = setInterval(() => setBeat(player.jamTime() / g.beat), 80); return () => clearInterval(id); }, [jamming, player, g.beat]);

  const play = (next: (from: Turn[], at: number) => Turn[]) => { // the first launch starts the machine; the others wait for the bar
    const on = jamming && player.jamming, was = on ? turns : [], at = on ? nextBar(player.jamTime() / g.beat, wait) : 0, l = next(was, at);
    if (!on) { onJam(); setBeat(0); setTake(null); }
    for (const id of ids) {
      const t = l.find((x) => x.lane === id && Math.abs(x.at - at) < 1e-6); if (!t) continue;
      const s = t.cell === null ? null : sections[t.cell];
      player.turn(id, s ? { a: g.origin + s.at * g.beat, b: g.origin + (s.at + s.len) * g.beat } : null, at * g.beat);
    }
    setTurns(l);
  };
  const live = jamming ? beat : 0, now = jamming ? nowAt(turns, live) : {}, next = Object.fromEntries(turns.filter((t) => jamming && t.at > live + 1e-6).sort((a, b) => b.at - a.at).map((t) => [t.lane, t.cell]));
  const keep = () => {
    const a = take?.a ?? 0, b = Math.max(a + 4, nextBar(take?.b ?? beat, 4)), from = nowAt(turns, a);
    const l: Turn[] = [...ids.flatMap((id) => (id in from ? [{ at: 0, lane: id, cell: from[id] }] : [])), ...turns.filter((t) => t.at > a + 1e-6 && t.at < b).map((t) => ({ ...t, at: t.at - a }))];
    const marks = [...new Set([0, ...l.map((t) => t.at)])].sort((p, q) => p - q).flatMap((at) => { // a mark where most tracks go to the same part
      const cells = Object.values(nowAt(l, at)).filter((c): c is number => c !== null), top = cells.sort((p, q) => cells.filter((c) => c === q).length - cells.filter((c) => c === p).length)[0];
      return top === undefined ? [] : [{ at, label: sections[top].label }];
    }).filter((m, i, all) => m.label !== all[i - 1]?.label);
    onStop(); onWrite(write(lanes, sections, l, b - a), marks);
  };

  return (
    <SceneGrid tracks={tracks.map((t) => ({ id: t.id, name: t.name, hue: t.hue, thumb: t.layer ? `/module-thumbs/${VST_GATE[t.layer.vst]}.jpg` : t.kit ? "/module-thumbs/vstdrum.jpg" : undefined }))} sections={sections} filled={full} peaks={(id, s) => drawn[ids.indexOf(id)]?.[s] ?? []}
      now={now} next={next} playing={jamming} phase={(live % 4) / 4} rec={!!take && take.b === null} wait={wait} onWait={setWait}
      onCell={(id, s) => play((l, at) => launch(l, id, s, at))} onScene={(s) => play((l, at) => scene(l, ids.filter((_, i) => full[i]?.[s]), s, at).concat(ids.filter((_, i) => !full[i]?.[s]).map((lane) => ({ at, lane, cell: null }))))} onHush={() => { if (jamming) play((l, at) => hush(l, ids, at)); }}
      onStop={onStop} onRec={() => setTake((t) => (t && t.b === null ? { ...t, b: nextBar(beat, 4) } : { a: jamming ? nextBar(beat, 4) : 0, b: null }))} onWrite={keep} canWrite={turns.length > 0 && beat > 1} />
  );
}
