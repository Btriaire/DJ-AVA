"use client";
// The artists around one another: the close ones on the first circle, those close to them further out. A click makes one the centre.
import { useMemo, useState } from "react";
import { placeArtists, type ArtistCard, type MapData } from "@/lib/explore";
import { thumbSrc } from "@/lib/thumb";

export function ArtistMap({ center, map, busy, onGo }: { center: ArtistCard; map: MapData | null; busy: boolean; onGo: (a: ArtistCard) => void }) {
  const [over, setOver] = useState<string | null>(null);
  const spots = useMemo(() => (map ? placeArtists(center.id, map) : [{ id: center.id, x: 0, y: 0, ring: 0 as const, ties: 0 }]), [center.id, map]);
  const card = new Map<string, ArtistCard>([...(map?.nodes ?? []).map((n) => [n.id, n] as const), [center.id, center]]), at = new Map(spots.map((s) => [s.id, s]));
  const lines = (map?.links ?? []).filter(([a, b], i, all) => at.has(a) && at.has(b) && all.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a)) === i);
  const lit = new Set(over ? lines.flatMap(([a, b]) => (a === over || b === over ? [a, b] : [])) : []);
  return (
    <div className="xp-map" data-busy={busy || !map ? "" : undefined} role="group" aria-label={`Artistes proches de ${center.name}`}>
      <svg viewBox="-110 -110 220 220" preserveAspectRatio="none" aria-hidden>{lines.map(([a, b]) => { const p = at.get(a)!, q = at.get(b)!; return <line key={a + b} x1={p.x * 88} y1={p.y * 88} x2={q.x * 88} y2={q.y * 88} vectorEffect="non-scaling-stroke" data-on={over && (a === over || b === over) ? "" : undefined} data-dim={over && a !== over && b !== over ? "" : undefined} />; })}</svg>
      {spots.map((s) => { const a = card.get(s.id)!; return (
        <button key={s.id} type="button" className="xp-node" data-ring={s.ring} data-dim={over && over !== s.id && !lit.has(s.id) ? "" : undefined} style={{ left: `${50 + s.x * 40}%`, top: `${50 + s.y * 40}%` }}
          onPointerEnter={() => setOver(s.id)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(s.id)} onBlur={() => setOver(null)} disabled={s.ring === 0} onClick={() => onGo(a)} title={s.ring === 0 ? a.name : `Aller vers ${a.name}`}>
          { }
          {a.art ? <img src={thumbSrc(a.art, s.ring === 0 ? 120 : s.ring === 1 ? 76 : 50)} alt="" referrerPolicy="no-referrer" decoding="async" /> : <i aria-hidden>{a.name.slice(0, 2).toUpperCase()}</i>}
          <span>{a.name}</span>
        </button>); })}
      {!map && <p className="xp-mapmsg" role="status">Je cherche les artistes proches…</p>}
    </div>
  );
}
