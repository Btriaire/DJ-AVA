"use client";
// The effects of a deck, where the deck is: choose what they are for (the whole song, or one stem alone), then press a ready chain or add boxes one by one.
import { useEffect, useReducer, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { chainOf, FX_BY, FX_CHAINS } from "@/lib/fxPlugs";
import { LANES, vstFxRackOf, type Lane, type Side } from "@/lib/audio/vstFxRack";
import { FxSlots } from "../studio/FxSlots";
import { FxWindow } from "../studio/PlugWindow";
import { HwButton } from "../hw/HwButton";
import "./vstPanel.css";
import "./vstFx.css";

export function DeckFx({ engine, side, lane, setLane }: { engine: DJEngine; side: Side; lane: Lane | null; setLane: (l: Lane | null) => void }) {
  const rack = vstFxRackOf(engine), deck = side === "A" ? engine.deckA : engine.deckB, [, redo] = useReducer((c: number) => c + 1, 0), seen = useRef("");
  const [open, setOpen] = useState<{ lane: Lane; uid: string } | null>(null);
  useEffect(() => {
    const t = setInterval(() => { const now = [deck.name, deck.stemReady, rack.status(side), ...LANES.map(([l]) => `${rack.has(side, l)}${rack.list(side, l).map((x) => x.id + x.on)}`)].join("|"); if (now !== seen.current) { seen.current = now; redo(); } }, 500);
    return () => clearInterval(t);
  }, [deck, rack, side]);
  useEffect(() => { // the meters of the open box; its chain may still be on its way
    if (!open) return; let on = false;
    const look = () => { const c = rack.chain(side, open.lane); if (c && !on) { on = true; c.watch(true); } }, t = setInterval(look, 100); look();
    return () => { clearInterval(t); rack.chain(side, open.lane)?.watch(false); };
  }, [open, rack, side]);

  const list = lane ? rack.list(side, lane) : [], name = LANES.find(([l]) => l === lane)?.[1] ?? "", x = open && rack.list(side, open.lane).find((i) => i.uid === open.uid), any = LANES.some(([l]) => rack.list(side, l).length);
  return (
    <section className="hw-recess vfx-deck" aria-label={`Effets de la platine ${side}`}>
      <div className="vfx-head"><b className="hw-cap">Effets</b><span>{lane ? `sur : ${name.toLowerCase()}` : "sur la chanson ou sur un stem"}</span>{any && <HwButton label="Tout enlever" title="Le morceau retrouve son son d'origine" onClick={() => { rack.clear(side); setOpen(null); redo(); }} />}</div>
      <div className="vfx-lanes" role="group" aria-label="Où mettre les effets">
        {LANES.map(([id, t]) => { const n = rack.list(side, id).length; if ((id === "guitar" || id === "piano") && !n && !rack.has(side, id)) return null; return <button key={id} type="button" className="hw-btn" aria-pressed={lane === id} data-fx={n || undefined} title={id === "song" ? "Des effets sur toute la chanson" : rack.has(side, id) ? `Des effets sur ce stem seul : ${t.toLowerCase()}` : "Ce morceau n'a pas encore ce stem : l'effet attendra qu'il soit prêt"} onClick={() => setLane(lane === id ? null : id)}><i aria-hidden="true" />{id === "song" ? "Chanson" : t}{n > 0 && <em>{n}</em>}</button>; })}
      </div>
      {lane && <>
        <div className="vfx-chains" role="group" aria-label={`Effets prêts pour : ${name}`}>
          {FX_CHAINS.map(([c, fx]) => { const on = list.length === fx.length && fx.every(([id, preset], i) => list[i]?.id === id && list[i]?.preset === preset); return <HwButton key={c} label={c} title={`${fx.map(([id]) => FX_BY.get(id)?.name ?? id).join(" puis ")}. Un second clic l'enlève`} on={on} onClick={() => { rack.set(side, lane, on ? [] : chainOf(c)); setOpen(null); redo(); }} />; })}
        </div>
        <FxSlots name={name} list={list} open={open?.lane === lane ? open.uid : null} onOpen={(uid) => setOpen({ lane, uid })} onList={(l) => { rack.set(side, lane, l); if (open?.lane === lane && !l.some((i) => i.uid === open.uid)) setOpen(null); redo(); }} />
        <p role="status" className="vf-say">{rack.status(side) || (list.length ? "Clique le nom d'un effet : sa façade s'ouvre." : "Un clic sur un effet prêt, ou « + Effet » pour en choisir un parmi quarante-cinq.")}</p>
      </>}
      {open && x && <FxWindow key={x.uid} x={x} track={`${LANES.find(([l]) => l === open.lane)?.[1]}, platine ${side}`} bpm={deck.effectiveBPM || 120} chain={() => rack.chain(side, open.lane)} onChange={(n) => { rack.set(side, open.lane, rack.list(side, open.lane).map((i) => (i.uid === n.uid ? n : i))); redo(); }} onClose={() => setOpen(null)} />}
    </section>
  );
}
