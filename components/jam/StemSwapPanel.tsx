"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { FADES, SWAP_WHEN, stemSwap } from "@/lib/audio/stemSwap";
import { deckOf, type SideId } from "@/lib/audio/copilot";
import { ROWS, allTo, type Owners, type RowId } from "@/lib/duoMath";
import { HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";

const mix = (b: RowId[]): Owners => Object.fromEntries(ROWS.map((r) => [r.id, { A: !b.includes(r.id), B: b.includes(r.id) }])) as Owners;
const SCENES: [string, Owners][] = [
  ["Tout A", allTo("A")], ["Batterie de B", mix(["drums"])], ["Rythme de B", mix(["drums", "bass"])], ["Voix de A sur B", mix(["drums", "bass", "music"])], ["Voix de B sur A", mix(["vocals"])], ["Tout B", allTo("B")],
];

export function StemSwapPanel({ engine }: { engine: DJEngine }) {
  const m = stemSwap(engine);
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 80); return () => clearInterval(id); }, [m]);
  const left = m.left(), names = [engine.deckA.name, engine.deckB.name];
  const level = (s: SideId, r: (typeof ROWS)[number]) => { const d = deckOf(engine, s); return m.on ? Math.max(0, ...r.stems.map((n) => { const i = d.stemNames.indexOf(n); return i < 0 ? 0 : d.stemLevel(i); })) : 0; };
  const has = (s: SideId, r: (typeof ROWS)[number]) => r.stems.some((n) => deckOf(engine, s).stemNames.includes(n));
  return (
    <HwFrame label="Échange de stems">
      <HwTop title="Échange">
        <HwButton label={m.busy ? "Préparation…" : m.on ? "En marche" : "Démarrer"} on={m.on} disabled={m.busy || m.on || !names[0] || !names[1]} title="Fait jouer les deux decks ensemble, au même tempo, sur la même mesure" onClick={() => { void m.start().then(bump); bump(); }} />
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink">A : {names[0] || "vide"} · B : {names[1] || "vide"}</span>
      </HwTop>
      <div className="duo flex flex-col gap-2.5">
        <div role="status" className="min-h-[18px] text-[12px] text-warn">{m.message || (m.next ? `Change dans ${Math.max(0, left).toFixed(1)} s${m.auto ? `, passage vers ${m.auto.to} en cours` : ""}` : m.on ? "Choisis d'où vient chaque partie : le changement se fait sur la mesure." : "Charge un morceau sur chaque deck, puis démarre. Les pistes sont séparées si besoin.")}</div>
        <div className="duo-swap">
          {ROWS.map((r) => (
            <div key={r.id} className="duo-piece" role="group" aria-label={r.name}>
              <h4>{r.name}</h4>
              {(["A", "B"] as const).map((s) => {
                const on = m.on && m.owners[r.id][s], soon = m.next && m.next[r.id][s] !== m.owners[r.id][s] ? (m.next[r.id][s] ? "on" : "off") : undefined;
                return (
                  <button key={s} type="button" className="hw-pad duo-pad" aria-pressed={on} data-soon={soon} disabled={!m.on || !has(s, r)} style={{ ["--rgb" as string]: `var(--${s.toLowerCase()})`, ["--v" as string]: level(s, r).toFixed(2) }} onClick={() => { m.pick(r.id, s); bump(); }}>
                    <strong>{s}</strong><span>{!m.on ? "" : soon ? (soon === "on" ? "arrive" : "s'en va") : on ? "joue" : has(s, r) ? "en silence" : "absente"}</span><i aria-hidden />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="grid gap-2.5 md:grid-cols-2">
          <HwGroup title="Mélanges tout faits">{SCENES.map(([name, o]) => <HwButton key={name} label={name} disabled={!m.on} onClick={() => { m.scene(structuredClone(o)); bump(); }} />)}</HwGroup>
          <HwGroup title="Terminer" note="Le deck choisi continue seul, l'autre s'arrête et retrouve ses niveaux.">
            <HwButton label="Passer partie par partie" on={!!m.auto} disabled={!m.on} title="Batterie, musique, basse puis voix : un changement toutes les 4 mesures, puis l'autre deck reste seul" onClick={() => { m.travel(); bump(); }} />
            {(["A", "B"] as const).map((s) => <HwButton key={s} label={`Finir sur ${s}`} on={m.ending === s} disabled={!m.on} onClick={() => { m.finish(s); bump(); }} />)}
          </HwGroup>
          <HwGroup title="Changer au prochain">{SWAP_WHEN.map(([v, name]) => <HwButton key={v} label={name} on={m.when === v} onClick={() => { m.put({ when: v }); bump(); }} />)}</HwGroup>
          <HwGroup title="Réglages">
            {FADES.map(([v, name]) => <HwButton key={v} label={v ? `Fondu ${name}` : name} on={m.fade === v} title="Longueur du passage d'un deck à l'autre" onClick={() => { m.put({ fade: v }); bump(); }} />)}
            <HwButton label="Superposer" on={m.both} title="Une partie peut venir des deux morceaux à la fois" onClick={() => { m.put({ both: !m.both }); bump(); }} />
            <HwButton label="Accorder" on={!!m.tuned} disabled={!m.on} title="Met le deuxième morceau dans la tonalité du premier" onClick={() => { m.tune(); bump(); }} />
            <HwButton label="Recaler" disabled={!m.on} title="Si les deux batteries ne tombent pas ensemble" onClick={() => { m.fix(); bump(); }} />
          </HwGroup>
        </div>
      </div>
    </HwFrame>
  );
}
