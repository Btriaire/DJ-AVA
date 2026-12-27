"use client";
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { AIMS, FADERS, scratch, type Scratch } from "@/lib/audio/scratch";
import { SOUNDS } from "@/lib/scratchSounds";
import { SOLOS, TECHNIQUES, beatsOf, chain, placeAt, surpriseSolo, technique, type Technique } from "@/lib/scratchMath";
import { HwDial, HwFrame, HwGroup, HwTabs, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { stemLabel } from "../RackGuideBlock";
import "./scratch.css";

const TABS = [["base", "Scratch"], ["expert", "Avancé"], ["slip", "Roll & freins"], ["solo", "Solos"]] as const;
type Tab = (typeof TABS)[number][0];

// a technique as turntablists write it: the line is the hand, bright where the fader lets the sound through
function score(t: Pick<Technique, "moves" | "open">): { hand: string; heard: string } {
  const len = beatsOf(t), n = 96, all = Array.from({ length: n + 1 }, (_, i) => placeAt(t.moves, (i * len) / n));
  const top = Math.max(...all, 0), low = Math.min(...all, 0), at = (b: number) => `${((b / len) * 100).toFixed(1)} ${(35 - ((placeAt(t.moves, b) - low) / (top - low || 1)) * 30).toFixed(1)}`;
  const line = (a: number, b: number) => { const k = Math.max(2, Math.ceil(((b - a) / len) * n)); return `M${Array.from({ length: k + 1 }, (_, i) => at(a + ((b - a) * i) / k)).join("L")}`; };
  return { hand: line(0, len), heard: t.open.map(([a, b]) => line(a, b)).join("") };
}
const SCORES = new Map([...TECHNIQUES.map((t) => [t.id, score(t)] as const), ...SOLOS.map((s) => [s.id, score(chain(s.ids))] as const)]);

function Pad({ id, name, hint, on, down, up }: { id: string; name: string; hint: string; on: boolean; down: () => void; up?: () => void }) {
  const s = SCORES.get(id), key = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  return (
    <button
      type="button" className="hw-pad scr-pad" aria-pressed={on} title={hint}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down(); }} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => { if (key(e)) { e.preventDefault(); if (!e.repeat) down(); } }} onKeyUp={(e) => { if (key(e)) up?.(); }} onBlur={() => { if (on) up?.(); }} onContextMenu={(e) => e.preventDefault()}
    >
      <strong>{name}</strong>
      {s && <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden><path d={s.hand} /><path d={s.heard} className="scr-heard" /></svg>}
      <span>{hint}</span>
    </button>
  );
}

// the record: turns with the song, follows the scratches, and can be taken by hand
function Record({ m, engine }: { m: Scratch; engine: DJEngine }) {
  const disc = useRef<HTMLDivElement>(null), needle = useRef<HTMLSpanElement>(null), last = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const sec = m.active ? m.place : 0;
      if (disc.current) disc.current.style.transform = `rotate(${((((m.base() + sec) / 1.8) * 360) % 360).toFixed(1)}deg)`;
      if (needle.current) needle.current.style.transform = `translateX(${Math.max(-90, Math.min(90, sec * 60)).toFixed(1)}px)`;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [m, engine]);
  const angle = (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) / (2 * Math.PI); };
  const drop = () => { if (last.current !== null) { last.current = null; m.drop(); } };
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="scr-deck" role="img" aria-label="Disque : attrape-le et tourne pour scratcher à la main. À l'arrêt, il déplace le morceau." title="Attrape le disque et tourne"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (m.grab()) last.current = angle(e); }}
        onPointerMove={(e) => { if (last.current === null) return; const a = angle(e); let d = a - last.current; d -= Math.round(d); last.current = a; m.turn(d); }}
        onPointerUp={drop} onPointerCancel={drop}
      >
        <div ref={disc} className="scr-disc"><i /><b>{m.side}</b></div>
      </div>
      <div className="scr-slide" aria-hidden><span ref={needle} /></div>
    </div>
  );
}

export function ScratchPanel({ engine }: { engine: DJEngine }) {
  const m = scratch(engine), deck = m.deck;
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  const [tab, setTab] = useState<Tab>("base");
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 200); return () => { clearInterval(id); m.release(); }; }, [m]);
  const file = useRef<HTMLInputElement>(null);
  const choose = (id: string) => { void m.choose(id).then(bump); bump(); };
  const put = (o: Parameters<Scratch["put"]>[0]) => { m.put(o); bump(); };
  const up = (id: string) => () => { if (m.active === id) { m.release(); bump(); } };
  const stems = deck.stemsActive && deck.stemReady ? deck.stemNames : [];

  return (
    <HwFrame label="Scratch">
      <HwTop title="Scratch">
        <div role="group" aria-label="Deck à scratcher" className="flex gap-1.5">
          {(["A", "B"] as const).map((s) => <HwButton key={s} label={`Deck ${s}`} on={m.side === s} onClick={() => put({ side: s })} />)}
        </div>
        <span className="min-w-0 truncate text-[12px] text-soft">{deck.name || "Aucun morceau"}</span>
      </HwTop>
      <div role="status" className="min-h-[18px] text-[12px] text-warn">{m.message}</div>

      <div className="grid gap-3 md:grid-cols-[230px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2.5">
          <Record m={m} engine={engine} />
          <HwGroup title="Fader à la main">
            <div className="flex flex-wrap gap-1.5">
              {FADERS.map(([id, name]) => <HwButton key={id} label={name} on={m.fader === id} title={id === "ouvert" ? "Le son passe tout le temps" : "Le fader coupe en rythme pendant que tu tournes le disque"} onClick={() => put({ fader: id })} />)}
            </div>
          </HwGroup>
        </div>

        <div className="flex min-w-0 flex-col gap-2.5">
          <HwTabs label="Techniques" tabs={TABS} value={tab} onChange={setTab} />
          <div role="tabpanel" aria-label={TABS.find((t) => t[0] === tab)?.[1]} className="scr-pads">
            {tab === "solo"
              ? <>
                  {SOLOS.map((s) => <Pad key={s.id} id={s.id} name={s.name} hint={s.hint} on={m.active === s.id} down={() => { if (m.active === s.id) m.release(); else m.solo(s.id, s.ids); bump(); }} />)}
                  {m.mine.length > 0 && <Pad id="mine" name="Ton solo" hint={`${beatsOf(chain(m.mine))} temps, composé par toi`} on={m.active === "mine"} down={() => { if (m.active === "mine") m.release(); else m.solo("mine", m.mine); bump(); }} />}
                  <Pad id="surprise" name="Surprise" hint="Un nouveau solo à chaque clic" on={m.active === "surprise"} down={() => { m.solo("surprise", surpriseSolo()); bump(); }} />
                </>
              : TECHNIQUES.filter((t) => t.page === tab).map((t) => <Pad key={t.id} id={t.id} name={t.name} hint={t.hint} on={m.active === t.id} down={() => { m.press(t.id); bump(); }} up={up(t.id)} />)}
          </div>
          {tab === "solo" && (
            <HwGroup title="Composer ton solo" note={m.mine.length ? undefined : "Clique des techniques : elles s'enchaînent dans l'ordre."}>
              <div className="flex flex-wrap items-center gap-1.5">
                {m.mine.map((id, i) => <button key={i} type="button" className="hw-btn scr-step" aria-label={`Retirer ${technique(id)?.name}, place ${i + 1}`} onClick={() => { put({ mine: m.mine.filter((_, j) => j !== i) }); }}>{technique(id)?.name}<span aria-hidden>×</span></button>)}
                {m.mine.length > 0 && <HwButton label="Vider" onClick={() => { put({ mine: [] }); }} />}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Ajouter une technique">
                {TECHNIQUES.filter((t) => t.page !== "slip").map((t) => <HwButton key={t.id} label={`+ ${t.name}`} disabled={m.mine.length >= 16} title={t.hint} onClick={() => { put({ mine: [...m.mine, t.id] }); }} />)}
              </div>
            </HwGroup>
          )}
          <p className="text-[12px] text-soft">{tab === "solo" ? "Un clic : le solo part à la mesure suivante, se joue une fois, puis le morceau revient." : "Tiens un pad : ça joue. Lâche : le morceau reprend là où il en serait."}</p>
        </div>
      </div>

      <HwGroup title="Quel son scratcher" note={m.sound ? "Coche « Garder le morceau dessous » pour scratcher par-dessus la musique. Les rolls et les freins utilisent toujours le morceau." : undefined}>
        <div className="flex flex-wrap items-center gap-1.5">
          <HwButton label="Le morceau" on={!m.sound} onClick={() => choose("")} />
          {SOUNDS.map(([id, name, title]) => <HwButton key={id} label={name} on={m.sound === id} title={title} onClick={() => choose(id)} />)}
          {m.own.map((s) => (
            <span key={s.id} className="flex items-center gap-0.5">
              <HwButton label={s.name} on={m.sound === s.id} onClick={() => choose(s.id)} />
              <button type="button" className="hw-btn w-7" aria-label={`Supprimer le son ${s.name}`} onClick={() => void m.drop1(s.id).then(bump)}>×</button>
            </span>
          ))}
          <span className="flex-1" />
          <HwButton label="Garder le son sous l'aiguille" title="Copie deux secondes et demie de ce morceau, pour les scratcher sur un autre" onClick={() => void m.take().then(bump)} />
          <HwButton label="Ajouter un fichier" onClick={() => file.current?.click()} />
          <input ref={file} type="file" accept="audio/*" className="hidden" aria-label="Fichier son à scratcher" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void m.addFile(f).then(bump); }} />
        </div>
      </HwGroup>

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
        <HwGroup title="Son sous l'aiguille">
          <div className="flex flex-wrap gap-1.5">
            {AIMS.map(([id, name, title]) => <HwButton key={id} label={name} on={m.aim === id} disabled={id.startsWith("cue") && deck.hotCues[Number(id[3])] == null} title={title || "Le repère posé sur le deck"} onClick={() => put({ aim: id })} />)}
          </div>
        </HwGroup>
        <HwGroup title="Ce qui est scratché" note={stems.length ? undefined : "Active les stems du deck pour ne scratcher que la voix ou la batterie."}>
          <div className="flex flex-wrap gap-1.5">
            <HwButton label="Tout" on={!stems.includes(m.stem)} onClick={() => put({ stem: "" })} />
            {stems.map((s) => <HwButton key={s} label={stemLabel(s)} on={m.stem === s} onClick={() => put({ stem: s })} />)}
            <HwButton label="Garder le morceau dessous" on={m.over} title="Le scratch s'ajoute au lieu de remplacer" onClick={() => put({ over: !m.over })} />
          </div>
        </HwGroup>
        <HwGroup title="Geste">
          <div className="flex items-center gap-3">
            <div role="group" aria-label="Vitesse" className="flex gap-1.5">
              {([[0.5, "Lent"], [1, "Normal"], [2, "Rapide"]] as const).map(([v, name]) => <HwButton key={v} label={name} on={m.speed === v} onClick={() => put({ speed: v })} />)}
            </div>
            <HwDial label="Longueur" value={m.size} min={0.5} max={2} def={1} fmt={(v) => `${Math.round(v * 100)} %`} onChange={(v) => put({ size: v })} size={48} />
          </div>
        </HwGroup>
      </div>
    </HwFrame>
  );
}
