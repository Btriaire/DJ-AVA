"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { ENTRY, LENGTHS, WHEN, copilot, deckOf, leadSide, otherOf, type SideId } from "@/lib/audio/copilot";
import { DRAWN, loadDrawings, type Drawing } from "@/lib/drawnTransition";
import { PHRASE, beatOf, gapOf, syncPct, toNext } from "@/lib/duoMath";
import { keyCompat } from "@/lib/camelot";
import { HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";

const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

export function CopilotPanel({ engine }: { engine: DJEngine }) {
  const m = copilot(engine);
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  const [styles] = useState<Drawing[]>(loadDrawings);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 100); return () => clearInterval(id); }, [m]);
  const put = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  const side = leadSide(engine), to = otherOf(side), lead = deckOf(engine, side), inc = deckOf(engine, to), why = m.why(), both = lead.playing && inc.playing;
  const gap = both && lead.bpm && inc.bpm ? gapOf(lead, inc, 1) : 0, bar = both ? Math.round(gapOf(lead, inc, 4) - gap) : 0, ms = Math.round((gap * 60000) / (lead.effectiveBPM || 120));
  const tempo = lead.bpm && inc.bpm ? syncPct(lead.effectiveBPM, inc.bpm) : null, keys = keyCompat(lead.effectiveKey?.camelot, inc.effectiveKey?.camelot);
  const mixSec = (m.beats * 60) / (lead.effectiveBPM || 120), rest = (lead.duration - lead.position()) / (lead.playbackRate || 1);
  const strip = (s: SideId) => {
    const d = deckOf(engine, s), beat = d.bpm ? beatOf(d, m.oneOf(d)) : 0, wait = Math.ceil(toNext(beat, PHRASE)), at = ((PHRASE - toNext(beat, PHRASE)) / PHRASE) * 100;
    return (
      <div key={s} className="duo-strip" style={{ ["--c" as string]: `var(--${s.toLowerCase()})` }}>
        <b>{s}</b>
        <p>{d.name || "Aucun morceau"}{d.bpm ? ` · ${d.effectiveBPM.toFixed(1)} BPM` : ""}{d.effectiveKey ? ` · ${d.effectiveKey.camelot}` : ""}</p>
        <em>{d.name ? `reste ${clock((d.duration - d.position()) / (d.playbackRate || 1))}` : ""}</em>
        <div className="duo-phrase" role="img" aria-label={d.bpm ? `Deck ${s} : phrase suivante dans ${wait} temps` : `Deck ${s} : pas de tempo`}>{d.bpm > 0 && <><i style={{ width: `${at}%` }} /><u style={{ left: `${at}%` }} /></>}</div>
        <em>{d.bpm ? `${wait} temps` : ""}<button type="button" className="hw-btn ml-2 px-2" disabled={!d.name || !d.bpm} title="Si la phrase affichée ne tombe pas juste : clique au moment où une nouvelle partie commence" onClick={() => { m.setOne(d); bump(); }}>Le 1 est ici</button></em>
      </div>
    );
  };
  const armed = m.armed, left = armed ? Math.max(0, armed.count.left()) : 0;
  const go = (mix: boolean) => { if (armed) m.cancel(); else m.arm(mix); bump(); };

  return (
    <HwFrame label="Copilote">
      <HwTop title="Copilote"><span className="text-[12px] text-soft">{lead.playing ? `On entend le deck ${side}, le suivant est le deck ${to}` : "Lance un morceau, charge le suivant sur l'autre deck"}</span></HwTop>
      <div className="duo flex flex-col gap-2.5">
        {strip("A")}{strip("B")}
        <div className="grid gap-2.5 md:grid-cols-2">
          <HwGroup title="Calage" note={!both ? "Les deux decks doivent jouer." : Math.abs(ms) < 8 && !bar ? "Calés." : `Le deck ${to} est ${Math.abs(ms) < 8 ? "sur le temps" : `${ms > 0 ? "en avance" : "en retard"} de ${Math.abs(ms)} ms`}${bar ? `, et ${Math.abs(bar)} temps ${bar > 0 ? "trop loin" : "trop tôt"} dans la mesure` : ""}.`}>
            <div className="flex w-full items-center gap-2.5">
              <div className="duo-gap flex-1" role="img" aria-label={both ? `Écart ${ms} millisecondes` : "Pas d'écart à mesurer"}>{both && <i style={{ left: `${50 + gap * 100}%` }} />}</div>
              <HwButton label="Recaler" disabled={!both} title="Même tempo, même temps, même mesure : c'est le deck qui n'est pas devant qui bouge" onClick={() => { m.fix(); bump(); }} />
            </div>
          </HwGroup>
          <HwGroup title="Vont-ils ensemble ?">
            <p className="text-[12px] text-ink">{tempo === null ? "Tempo : inconnu" : `Tempo : ${tempo >= 0 ? "+" : ""}${tempo.toFixed(1)} % sur le deck ${to}${Math.abs(tempo) > 8 ? ", c'est beaucoup" : ""}`}</p>
            <p className="text-[12px] text-ink">Tonalité : {keys.level === "unknown" ? "inconnue" : keys.label}</p>
          </HwGroup>
        </div>
        <div role="status" className="min-h-[18px] text-[12px] text-warn">{m.message || (mixSec > rest && lead.playing ? `Le mix dure ${Math.round(mixSec)} s et il reste ${Math.round(rest)} s : choisis plus court.` : why)}</div>
        <div className="flex flex-wrap items-stretch gap-3">
          {m.blend
            ? <button type="button" className="hw-go duo-go" aria-pressed onClick={() => { if (m.blend && m.blend.k > 0.15) m.blend.stop(); bump(); }}><strong>Mix vers {m.blend.to} : {Math.round(m.blend.k * 100)} %</strong><span>{m.blend.k > 0.15 ? "Clique pour finir tout de suite" : "C'est parti"}</span></button>
            : armed
              ? <button type="button" className="hw-go duo-go" aria-pressed onClick={() => go(false)}><strong>Dans {left.toFixed(1)} s</strong><span>{armed.mix ? "Mix" : "Départ"} du deck {otherOf(armed.lead)}. Clique pour annuler</span></button>
              : <>
                  <button type="button" className="hw-go duo-go" disabled={!!why} onClick={() => go(true)}><strong>Mixer vers {to}</strong><span>Part au bon moment, puis passe tout seul</span></button>
                  <button type="button" className="hw-btn duo-go" disabled={!!why || inc.playing} onClick={() => go(false)}><strong>Lancer {to}</strong><span>Part calé, tu gardes la main sur le mix</span></button>
                </>}
        </div>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          <HwGroup title="Partir au prochain">{WHEN.map(([v, name]) => <HwButton key={v} label={name} on={m.when === v} title={`${v} temps`} onClick={() => put({ when: v })} />)}</HwGroup>
          <HwGroup title="Le morceau commence">{ENTRY.map(([v, name]) => <HwButton key={v} label={name} on={m.entry === v} onClick={() => put({ entry: v })} />)}</HwGroup>
          <HwGroup title="Durée du mix" note={`${Math.round(mixSec)} secondes`}>{LENGTHS.map((v) => <HwButton key={v} label={`${v} temps`} on={m.beats === v} onClick={() => put({ beats: v })} />)}</HwGroup>
          <HwGroup title="Façon de mixer" note="Tes transitions Perso : elles se dessinent dans Sets, Régler le mix.">{DRAWN.map((v, i) => <HwButton key={v} label={styles[i].name} on={m.style === v} onClick={() => put({ style: v })} />)}</HwGroup>
        </div>
      </div>
    </HwFrame>
  );
}
