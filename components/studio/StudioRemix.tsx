"use client";
// The remix tools: whole recipes made by AVA Rapide, and effects in time with the song, at once, on the passage.
import { useState } from "react";
import { FX, type FxKind } from "@/lib/studioFx";
import { minutes, REMAKE_MAX, remakeWait } from "@/lib/musicGenPlan";
import {
  REMIX_INTENSITIES,
  REMIX_RECIPES,
  resolveRemixSpan,
  strengthOfIntensity,
  type RemixIntensity,
  type RemixScope,
} from "@/lib/studioRemix";
import { REMIX } from "../jam/made";
import type { Cycle, Track } from "./track";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

interface Props {
  tracks: Track[];
  total: number;
  cycle: Cycle | null;
  busy: boolean;
  ace: boolean;
  canUndo: boolean;
  stems: boolean; // already separated: nothing to wait for before the work starts
  onRemake: (style: string, name: string, near: number, parts: string[], scope: RemixScope) => void;
  onLayer: () => void;
  onFx: (kind: FxKind, amount: number, ids: string[]) => void;
  onUndo: () => void;
  onTwice: () => void;
  onWithout: () => void;
}

const PARTS = [["drums", "Batterie"], ["bass", "Basse"], ["vocals", "Voix"], ["other", "Synthés"], ["guitar", "Guitare"], ["piano", "Piano"]] as const;
let last: { what: string; style: string; own: string; parts: string[]; force: RemixIntensity | "auto" } = { what: "decor", style: "techno", own: "", parts: ["drums", "bass"], force: "auto" }; // as it was left
const keep = (v: typeof last) => { last = v; return v; };

export function StudioRemix({ tracks, total, cycle, busy, ace, canUndo, stems, onRemake, onLayer, onFx, onUndo, onTwice, onWithout }: Props) {
  const [c, setC] = useState(last), [scope, setScope] = useState<RemixScope>("passage"), [amount, setAmount] = useState(0.6), [ids, setIds] = useState<string[]>([]);
  const set = (p: Partial<typeof last>) => setC(keep({ ...c, ...p }));
  const recipe = REMIX_RECIPES.find((r) => r.id === c.what), parts = recipe ? recipe.parts : c.parts, force = c.force === "auto" ? (recipe?.defaultIntensity ?? "balanced") : c.force;
  const style = c.own.trim() || c.style, styleFr = c.own.trim() || (REMIX.find(([en]) => en === c.style)?.[1] ?? c.style), name = recipe?.name ?? PARTS.filter(([k]) => parts.includes(k)).map(([, l]) => l).join(" + ");
  const at: RemixScope = cycle ? scope : "whole", span = resolveRemixSpan(at, total, cycle, REMAKE_MAX), on = ids.filter((id) => tracks.some((t) => t.id === id));
  const no = !ace ? "AVA Rapide n'est pas installé : ouvre l'onglet « Créer » pour l'installer." : !recipe && !parts.length ? "Choisis au moins un instrument à refaire." : span.len < 10 ? "Le passage choisi est trop court : il faut au moins 10 secondes." : "";
  return (
    <>
      <h4>1. Ce qui change</h4>
      <div className="lg-recipes lg-two" role="group" aria-label="Ce qui change">
        {REMIX_RECIPES.map((r) => <button key={r.id} type="button" className="hw-pad" aria-pressed={c.what === r.id} onClick={() => set({ what: r.id })}><b>{r.name}</b><small>{r.desc}</small></button>)}
        <button type="button" className="hw-pad" aria-pressed={!recipe} onClick={() => set({ what: "own" })}><b>Au choix</b><small>Coche toi-même les instruments à refaire.</small></button>
      </div>
      {!recipe && <div className="lg-chips" role="group" aria-label="Instruments à refaire">{PARTS.map(([k, l]) => <button key={k} type="button" className="hw-btn" aria-pressed={c.parts.includes(k)} onClick={() => set({ parts: c.parts.includes(k) ? c.parts.filter((x) => x !== k) : [...c.parts, k] })}>{l}</button>)}</div>}

      <h4>2. Dans quel style</h4>
      <div className="lg-chips" role="group" aria-label="Style">{REMIX.map(([en, fr]) => <button key={en} type="button" className="hw-btn" aria-pressed={!c.own.trim() && c.style === en} onClick={() => set({ style: en, own: "" })}>{fr}</button>)}</div>
      <input type="text" className="prep-input lg-field" value={c.own} aria-label="Style avec tes mots" placeholder="Ou avec tes mots : dark synth pop, 80s…" onChange={(e) => set({ own: e.target.value })} />

      <h4>3. Jusqu&apos;où</h4>
      <div className="lg-chips" role="group" aria-label="Force du changement">
        <button type="button" className="hw-btn" aria-pressed={c.force === "auto"} title="Réglé selon ce qui change" onClick={() => set({ force: "auto" })}>Conseillé</button>
        {REMIX_INTENSITIES.map((it) => <button key={it.id} type="button" className="hw-btn" aria-pressed={c.force === it.id} title={it.hint} onClick={() => set({ force: it.id })}>{it.label}</button>)}
      </div>
      <p className="lg-note">{REMIX_INTENSITIES.find((it) => it.id === force)?.hint}.</p>
      {cycle ? <div className="prep-seg" role="group" aria-label="Durée à remixer"><button type="button" aria-pressed={at === "passage"} onClick={() => setScope("passage")}>Le passage {mmss(cycle.a)}–{mmss(cycle.b)}</button><button type="button" aria-pressed={at === "whole"} onClick={() => setScope("whole")}>Tout le morceau</button></div>
        : <p className="lg-note">Pour ne refaire qu&apos;un passage, tire une zone sur la règle du temps.</p>}

      <button type="button" className="hw-go lg-remix" disabled={busy || !!no} onClick={() => onRemake(style, name, strengthOfIntensity(force), parts, at)}>
        <b>Remixer</b><small>{name} · {styleFr} · {mmss(span.len)}</small><small>environ {minutes(remakeWait(span.len))}{parts.length && !stems ? ", après la séparation des stems" : ""}</small>
      </button>
      <p className="lg-note" role="status">{no || "L'original n'est jamais perdu : à la fin, tu passes de l'un à l'autre pour comparer."}</p>

      <h4>Et par-dessus</h4>
      <button type="button" className="hw-btn lg-key" onClick={onLayer}>Ajouter une couche VST</button>

      <details><summary>Effets en rythme et structure</summary>
      <h4>Effets en rythme</h4>
      <div className="lg-pick" role="group" aria-label="Piste à transformer">
        <b>Piste</b>
        <div>
          <button type="button" className="hw-btn" aria-pressed={!on.length} onClick={() => setIds([])}>Toutes</button>
          {tracks.map((t) => (
            <button key={t.id} type="button" className="hw-btn" aria-pressed={on.includes(t.id)} onClick={() => setIds(on.includes(t.id) ? on.filter((x) => x !== t.id) : [...on, t.id])}>
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <label className="lg-line">Force <input type="range" min={0.1} max={1} step={0.05} value={amount} onChange={(e) => setAmount(+e.target.value)} /></label>
      <div className="lg-pads">{FX.map(([k, name, what]) => <button key={k} type="button" className="hw-pad" title={what} disabled={busy} onClick={() => onFx(k, amount, on)}>{name}</button>)}</div>
      <p className="lg-note">{cycle ? "L'effet s'applique au passage choisi." : "L'effet s'applique à tout le morceau : choisis un passage pour le limiter."} Chaque appui s&apos;ajoute au précédent.</p>
      <button type="button" className="hw-btn lg-key" disabled={!canUndo} onClick={onUndo}>Annuler le dernier changement</button>
      <h4>Structure</h4>
      <div className="lg-row"><button type="button" className="hw-btn lg-key" disabled={busy || !cycle} onClick={onTwice}>Doubler le passage</button><button type="button" className="hw-btn lg-key" disabled={busy || !cycle} onClick={onWithout}>Couper le passage</button></div>
      <p className="lg-note">Le résultat devient une nouvelle chanson ; l&apos;original reste dans la liste.</p>
      </details>
    </>
  );
}
