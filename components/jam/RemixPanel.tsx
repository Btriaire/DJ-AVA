"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { remix } from "@/lib/audio/remix";
import { microStems } from "@/lib/audio/microStems";
import { RECIPES, type RemixOpts } from "@/lib/remixPlan";
import { JamHead } from "./JamKit";
import { JamHelp } from "./JamHelp";
import { RemixGrid } from "./RemixGrid";
import type { Insight } from "@/lib/remixAnalysis";


type Row = { key: keyof RemixOpts; label: string; choices: { value: RemixOpts[keyof RemixOpts]; label: string; hint: string }[] };
const INSIGHT_LABEL: Record<Insight["kind"], string> = { drop: "Drop", hook: "Refrain", break: "Break", breakdown: "Breakdown", voice: "Voix seule", drums: "Batterie seule", build: "Montée", bassless: "Sans basse" };

const OPTION_ROWS: Row[] = [
  { key: "length", label: "Durée", choices: [
    { value: 1, label: "Morceau", hint: "Le morceau dans son ordre" },
    { value: 1.5, label: "×1,5", hint: "Prolongé d'environ la moitié : les blocs sont réordonnés et répétés" },
    { value: 2, label: "×2", hint: "Deux fois plus long : plusieurs cycles couplet, montée, drop, break" },
    { value: 3, label: "×3", hint: "Trois fois plus long : le morceau devient un set" },
  ] },
  { key: "intensity", label: "Contraste", choices: [
    { value: 0, label: "Doux", hint: "Les pistes baissent peu entre les scènes" },
    { value: 1, label: "Normal", hint: "Les niveaux du style" },
    { value: 2, label: "Fort", hint: "Les pistes tombent plus bas, les filtres et la réverbération vont plus loin" },
  ] },
  { key: "added", label: "Sons ajoutés", choices: [
    { value: "none", label: "Aucun", hint: "Seulement les pistes du morceau" },
    { value: "fill", label: "Combler", hint: "Batterie, basse et accords du jam du style, là où une piste est retirée" },
    { value: "rich", label: "Riche", hint: "En plus : une couche de batterie, des accords et des harmonies sur les drops" },
  ] },
  { key: "voice", label: "Voix", choices: [
    { value: "keep", label: "Telle quelle", hint: "La voix suit le style" },
    { value: "wash", label: "Lavée", hint: "Voix noyée de réverbération, sauf à l'intro et à l'outro" },
    { value: "cut", label: "Retirée", hint: "Version instrumentale" },
  ] },
  { key: "smart", label: "Sources", choices: [
    { value: true, label: "Selon l'analyse", hint: "Le drop, le break, la montée et le refrain sont pris là où l'analyse des stems les trouve" },
    { value: false, label: "Ordre simple", hint: "Les blocs sont pris dans l'ordre du morceau, par rôle" },
  ] },
  { key: "micro", label: "Micro-stems", choices: [
    { value: "off", label: "Non", hint: "Les sons du morceau ne sont pas ré-utilisés" },
    { value: "rhythm", label: "Rythme", hint: "Les scènes avec une batterie jouent les propres coups du morceau, au rythme réécrit selon le rôle (montée dense, break épuré). Ouvre le module Micro-stems pour préparer le kit." },
    { value: "both", label: "Rythme + ambiance", hint: "En plus : une boucle d'ambiance du morceau sous les breaks, les intros et les outros" },
  ] },
  { key: "transitions", label: "Transitions", choices: [
    { value: true, label: "Filtres et trous", hint: "Montées de filtre, sourdine des breaks, silence d'un temps avant le drop" },
    { value: false, label: "Aucune", hint: "Les scènes s'enchaînent sans effet de transition" },
  ] },
];

export function RemixPanel({ engine }: { engine: DJEngine }) {
  const m = remix(engine);
  microStems(engine); // the bank of the song is built as soon as the Remix is open, for its Micro-stems option
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  useEffect(() => {
    const interval = setInterval(bump, 250);
    return () => clearInterval(interval);
  }, [m]);

  const scenes = m.scenes();
  const { pos, duration } = m.clock();
  const cur = m.sceneIndex();

  return (
    <section className="hw-panel flex flex-col gap-3 p-3" aria-label="Remix auto">
      <JamHead title="Remix auto" tag={`un plan d'arrangement écrit sur les stems · Deck ${m.deck() === engine.deckA ? "A" : "B"}`}>
        <button className="hw-btn ml-auto px-1.5" type="button" onClick={() => { m.reset(); bump(); }}>RAZ</button>
      </JamHead>
      <JamHelp>Le morceau est découpé en blocs de 8 mesures (intro, couplet, montée, drop, break, outro). Chaque style écrit pour chaque bloc le niveau des quatre pistes, une réverbération, un kit de batterie ou un chœur. Durée : ×1,5, ×2 ou ×3 réordonne et répète les blocs du morceau (cycles couplet, montée, drop, break, avec un drop final plus long) pour le prolonger. Sons ajoutés : le jam du style (batterie, basse, accords, harmonies) comble les pistes retirées ; ouvre Beat Lab, Basse, Synthé et Voix pour les entendre. Clique une scène pour la désactiver (le morceau revient à l&apos;original). Lance le remix et enregistre le résultat avec REC. Pour le chœur, ouvre Acoustique.</JamHelp>
      <div className="flex flex-wrap items-center gap-2">
        <span className="hw-cap w-[96px]">Style</span>
        <div role="group" aria-label="Style" className="flex flex-wrap gap-2">
          {RECIPES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={m.recipe === r.id}
              onClick={() => { m.setRecipe(r.id); bump(); }}
              className="hw-btn px-2.5"
              title={r.hint}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {OPTION_ROWS.map((row) => (
          <div key={row.key} className="flex flex-wrap items-center gap-2">
            <span className="hw-cap w-[96px]">{row.label}</span>
            <div role="group" aria-label={row.label} className="flex flex-wrap gap-1.5">
              {row.choices.map((c) => (
                <button
                  key={String(c.value)}
                  type="button"
                  aria-pressed={m.opts[row.key] === c.value}
                  onClick={() => { m.setOpt(row.key, c.value as never); bump(); }}
                  className="hw-btn px-2.5"
                  title={c.hint}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {scenes.length > 0 && (
        <RemixGrid scenes={scenes} cur={cur} pos={pos} duration={duration} beatSec={m.deck().bpm > 0 ? 60 / m.deck().bpm : 0.5} progress={(i) => m.progressOf(i)} live={(st) => m.liveLevel(st)} running={m.directing} modes={Object.fromEntries(["drums", "bass", "other", "vocals"].map((st) => [st, m.stemModeOf(st)]))} looping={m.loopOn} queued={m.queuedScene()} onLaunch={(i) => { m.launchScene(i); bump(); }} onQueue={(i) => { m.queueScene(i); bump(); }} transOf={(i) => m.resolveTrans(i)} onTail={(i, st, b) => { m.setTail(i, st, b); bump(); }} onTrans={(i, sp) => { m.setTrans(i, sp); bump(); }} onAudition={(i) => { m.auditionBoundary(i); bump(); }} onCellMode={(st, mode, n) => { m.setCellMode(st, mode, n); bump(); }} onMode={(st, mode) => { m.setStemMode(st, mode); bump(); }} onLoop={() => { m.toggleLoop(); bump(); }} onSkip={() => { m.skipScene(); bump(); }} onCycle={(i, stem, bars) => { m.setCycle(i, stem, bars); bump(); }} onShape={(i, stem, shape) => { m.setShape(i, stem, shape); bump(); }} onToggle={(i) => { m.toggleScene(i); bump(); }} onCell={(i, stem, lv) => { m.setCell(i, stem, lv); bump(); }} />
      )}
      {(() => {
        const pr = m.prep();
        const names: [string, string][] = [["drums", "Batterie"], ["bass", "Basse"], ["other", "Reste"], ["vocals", "Voix"]];
        if (!pr) return <div className="hw-screen p-2 text-[11px] text-soft" >Lecture des stems : pas encore faite. Elle se fait dans Préparation (Prépa Remix) ou à la première lecture du morceau ; elle place les transitions entre les mots.</div>;
        return (
          <div className="hw-screen flex flex-col gap-1.5 p-2" role="group" aria-label="Lecture des stems" >
            <div className="hw-cap">Lecture des stems · {pr.rests.length} repos de la voix · {pr.hits.length} coups de batterie</div>
            {names.filter(([n]) => pr.profiles[n]).map(([n, label]) => {
              const p = pr.profiles[n];
              return (
                <div key={n} className="flex items-center gap-2 text-[11px] text-soft">
                  <span className="w-[64px] shrink-0 font-bold">{label}</span>
                  <span className="w-[200px] shrink-0 text-soft">{Math.round(p.coverage * 100)} % du morceau · {p.onsetRate.toFixed(1)} attaques/s · {p.tags.join(", ")}</span>
                  <div className="flex h-[22px] min-w-0 flex-1 items-end gap-[1px]" role="img" aria-label={`Niveau de ${label} mesure par mesure`}>
                    {(pr.strips[n] ?? []).map((db, i) => <span key={i} className="min-w-[1px] flex-1 rounded-[1px]" style={{ height: `${Math.max(6, ((db + 60) / 60) * 100)}%`, background: "oklch(0.72 0.12 195)", opacity: 0.35 + 0.65 * Math.max(0, (db + 60) / 60) }} />)}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}
      {m.insights().length > 0 && (
        <div className="hw-screen flex flex-col gap-1.5 p-2" role="group" aria-label="Propositions de l'analyse" >
          <div className="hw-cap">Ce que l&apos;analyse des stems a trouvé</div>
          {m.insights().map((ins) => (
            <div key={ins.id} className="flex items-center gap-2 text-[11px] text-soft">
              <span className="hw-cap w-[110px] shrink-0">{INSIGHT_LABEL[ins.kind]}</span>
              <span className="min-w-0 flex-1">{ins.text}</span>
              <button type="button" onClick={() => { m.audition(ins); bump(); }} className="hw-btn shrink-0 px-2" title="Place la lecture au début de cette proposition">Écouter</button>
            </div>
          ))}
        </div>
      )}
      {m.preparedInfo() && <div className="text-[11px] text-ok">{m.preparedInfo()}</div>}
      {m.remarks().map((r) => (
        <div key={r} className="text-[11px] text-warn">
          {r}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={m.directing}
          disabled={scenes.length === 0}
          onClick={() => { if (m.directing) { m.stop(); } else { m.start(false); } bump(); }}
          className="hw-btn px-2.5"
        >
          {m.directing ? "Arrêt" : "Lancer le remix"}
        </button>
        <button
          type="button"
          disabled={scenes.length === 0}
          onClick={() => { m.start(true); bump(); }}
          className="hw-btn px-2.5"
        >
          Depuis le début
        </button>
        <button
          type="button"
          aria-pressed={m.recording}
          disabled={scenes.length === 0 && !m.recording}
          onClick={() => { if (m.recording) { m.stop(); } else { m.record(); } bump(); }}
          className="hw-btn px-2.5"
          title="Lance le remix depuis le début, enregistre le mix en WAV et le télécharge à la fin du morceau"
        >
          {m.recording ? `Enregistrement ${Math.floor(m.recordingSec() / 60)}:${String(Math.floor(m.recordingSec() % 60)).padStart(2, "0")}` : "Enregistrer le remix"}
        </button>
      </div>
      <div role="status" className="text-[10px] text-soft">
        {m.info()}
      </div>
    </section>
  );
}
