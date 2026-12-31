"use client";
// The block inspector: what the knobs say is applied to the chosen blocks a moment later, always from the block as it was.
import { useEffect, useRef, useState } from "react";
import { cut, newId, type Clip } from "@/lib/studioClips";
import { FLAT, hitTimes, loudSpans, retouch, type Retouch } from "@/lib/studioRegion";
import { RegionDesk } from "./RegionDesk";

export interface Chosen { clip: Clip; kind: "notes" | "drums" | "audio"; hue: number; name: string }
interface Props { list: Chosen[]; peaksOf: (src: string) => { per: number; data: Float32Array } | null; onChange: (to: Map<string, Clip>, past: boolean) => void; onPieces: (id: string, l: Clip[]) => void }

export function RegionHost({ list, peaksOf, onChange, onPieces }: Props) {
  const [base] = useState(() => list.map((x) => x.clip)), first = list[0], was = base[0]; // the parent gives another key when other blocks are chosen
  const [r, setR] = useState<Retouch>(FLAT), [gain, setGain] = useState(was?.gain ?? 1), [fade, setFade] = useState([was?.in ?? 0, was?.out ?? 0]), [strip, setStrip] = useState([0.08, 0.5]), [seed] = useState(() => Math.floor(Math.random() * 1e6));
  const turn = useRef(0), go = useRef(onChange); useEffect(() => { go.current = onChange; });
  const drums = first?.kind === "drums", made = (c: Clip, i: number): Clip => ({ ...c, ...(c.notes && { notes: retouch(c.notes, c.turn, r, seed + i, drums) }), gain, in: fade[0] || undefined, out: fade[1] || undefined });
  const changed = !!was && (JSON.stringify(r) !== JSON.stringify(FLAT) || gain !== (was.gain ?? 1) || fade[0] !== (was.in ?? 0) || fade[1] !== (was.out ?? 0)), said = JSON.stringify([r, gain, fade]);
  useEffect(() => {
    if (!turn.current && !changed) return;
    const id = setTimeout(() => go.current(new Map(base.map((c, i) => [c.id, changed ? made(c, i) : c])), !turn.current++), 160); // one step of the history for the whole visit
    return () => clearTimeout(id);
  }, [said]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => { setR(FLAT); setGain(was?.gain ?? 1); setFade([was?.in ?? 0, was?.out ?? 0]); };

  const c = first?.clip, size = c?.len ?? 4, p = c?.src ? peaksOf(c.src) : null;
  const line = c && p ? Array.from({ length: Math.ceil(size * p.per) }, (_, i) => p.data[Math.floor(((c.off ?? 0) + ((i / p.per) % Math.max(0.01, c.turn))) * p.per)] ?? 0) : [];
  const top = Math.max(0.001, ...line), spans = p ? loudSpans(line, p.per, { floor: strip[0], hush: strip[1], keep: 0.06 }) : [];
  const pieces = (at: number[]): Clip[] => at.reduce<Clip[]>((l, t) => l.flatMap((x) => cut(x, t)), [c!]);
  const thin = line.length > 400 ? Array.from({ length: 400 }, (_, i) => Math.max(...line.slice(Math.floor((i * line.length) / 400), Math.max(Math.floor((i * line.length) / 400) + 1, Math.floor(((i + 1) * line.length) / 400))))) : line;
  return (
    <RegionDesk kind={first?.kind ?? null} title={c?.name ?? first?.name ?? ""} hue={first?.hue ?? 200} count={list.length} notes={c?.notes ?? []} size={c?.notes ? c.turn : size} peaks={thin.map((v) => v / top)} spans={spans} r={r} onR={setR} gain={gain} onGain={setGain} fadeIn={fade[0]} fadeOut={fade[1]} onFade={(i, o) => setFade([i, o])}
      floor={strip[0]} hush={strip[1]} onStrip={(f, h) => setStrip([f, h])}
      onCutSilence={() => { if (!c || !spans.length) return; const l = pieces(spans.flatMap((s) => [c.at + s.at, c.at + s.at + s.len])); onPieces(c.id, l.filter((x) => spans.some((s) => x.at + x.len / 2 > c.at + s.at && x.at + x.len / 2 < c.at + s.at + s.len)).map((x) => ({ ...x, id: newId() }))); }}
      onCutHits={() => { if (c && p) onPieces(c.id, pieces(hitTimes(line, p.per, 0.75).map((t) => c.at + t)).map((x) => ({ ...x, id: newId() }))); }}
      onKeep={() => onChange(new Map(base.map((x, i) => [x.id, made(x, i)])), !turn.current)} onReset={back} changed={changed} />
  );
}
