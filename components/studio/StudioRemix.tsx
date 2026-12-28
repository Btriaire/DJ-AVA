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
import type { Cycle, Track } from "./StudioTimeline";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

interface Props {
  tracks: Track[];
  total: number;
  cycle: Cycle | null;
  busy: boolean;
  ace: boolean;
  canUndo: boolean;
  onRemake: (style: string, name: string, near: number, parts: string[], scope: RemixScope) => void;
  onFx: (kind: FxKind, amount: number, ids: string[]) => void;
  onUndo: () => void;
  onTwice: () => void;
  onWithout: () => void;
}

const STEM_TARGETS = [
  ["drums", "Batterie"],
  ["bass", "Basse"],
  ["vocals", "Voix"],
  ["other", "Mélodie / Autres"],
  ["guitar", "Guitare"],
  ["piano", "Piano"],
] as const;

export function StudioRemix({ tracks, total, cycle, busy, ace, canUndo, onRemake, onFx, onUndo, onTwice, onWithout }: Props) {
  const [style, setStyle] = useState("techno");
  const [customStyle, setCustomStyle] = useState("");
  const [stemTargets, setStemTargets] = useState<string[]>(["drums", "bass"]);
  const [scope, setScope] = useState<RemixScope>("whole");
  const [intensity, setIntensity] = useState<RemixIntensity | "auto">("auto");
  const [amount, setAmount] = useState(0.6);
  const [ids, setIds] = useState<string[]>([]);

  const toggleStemTarget = (id: string) => {
    setStemTargets((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const effectiveStyle = customStyle.trim() || style;

  const activeScope: RemixScope = cycle ? scope : "whole";
  const span = resolveRemixSpan(activeScope, total, cycle, REMAKE_MAX);
  const wholeSpan = resolveRemixSpan("whole", total, null, REMAKE_MAX);
  const passSpan = cycle ? resolveRemixSpan("passage", total, cycle, REMAKE_MAX) : null;
  const on = ids.filter((id) => tracks.some((t) => t.id === id));

  return (
    <>
      <h4>Recettes Remix</h4>
      <label className="lg-line">
        Style
        <select className="prep-input lg-field" value={style} onChange={(e) => setStyle(e.target.value)}>
          {REMIX.map(([en, fr]) => <option key={en} value={en}>{fr}</option>)}
        </select>
      </label>

      {cycle && passSpan && (
        <div className="lg-pick" role="group" aria-label="Durée à remixer">
          <b>Portée</b>
          <div>
            <button type="button" className="hw-btn" aria-pressed={activeScope === "whole"} onClick={() => setScope("whole")}>
              Tout le morceau ({mmss(wholeSpan.len)})
            </button>
            <button type="button" className="hw-btn" aria-pressed={activeScope === "passage"} onClick={() => setScope("passage")}>
              Passage choisi ({mmss(passSpan.len)})
            </button>
          </div>
        </div>
      )}

      <div className="lg-pick" role="group" aria-label="Intensité du remix">
        <b>Intensité</b>
        <div>
          <button type="button" className="hw-btn" aria-pressed={intensity === "auto"} onClick={() => setIntensity("auto")} title="Réglage optimal selon la recette choisie">
            Auto
          </button>
          {REMIX_INTENSITIES.map((it) => (
            <button key={it.id} type="button" className="hw-btn" aria-pressed={intensity === it.id} title={it.hint} onClick={() => setIntensity(it.id)}>
              {it.label}
            </button>
          ))}
        </div>
      </div>

      <div className="lg-recipes">
        {REMIX_RECIPES.map((r) => {
          const near = strengthOfIntensity(intensity === "auto" ? r.defaultIntensity : intensity);
          return (
            <button key={r.id} type="button" className="hw-pad" disabled={busy || !ace || span.len < 10} onClick={() => onRemake(effectiveStyle, r.name, near, r.parts, activeScope)}>
              <b>{r.name}</b>
              <small>{r.desc}</small>
            </button>
          );
        })}
      </div>

      {/* Dedicated multi-stem targeted remix */}
      <h4>Remix dédié à 1 ou plusieurs Stems</h4>
      <div className="lg-pick" role="group" aria-label="Stems ciblés pour le remix">
        <b>Stems</b>
        <div>
          {STEM_TARGETS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="hw-btn"
              aria-pressed={stemTargets.includes(id)}
              onClick={() => toggleStemTarget(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="hw-btn px-2 text-[11px]" onClick={() => setStemTargets(["drums", "bass"])}>Rythmique (Batt+Basse)</button>
        <button type="button" className="hw-btn px-2 text-[11px]" onClick={() => setStemTargets(["other", "guitar", "piano"])}>Harmonie seule</button>
        <button type="button" className="hw-btn px-2 text-[11px]" onClick={() => setStemTargets(["vocals"])}>Voix seule</button>
        <button type="button" className="hw-btn px-2 text-[11px]" onClick={() => setStemTargets(["drums", "bass", "other"])}>Tout sauf Voix</button>
      </div>
      <input
        type="text"
        className="prep-input lg-field"
        value={customStyle}
        placeholder="Style sur mesure (ex : dub echo, 80s synthwave, heavy acid bass)…"
        onChange={(e) => setCustomStyle(e.target.value)}
      />
      <button
        type="button"
        className="hw-go lg-key font-bold"
        disabled={busy || !ace || span.len < 10 || stemTargets.length === 0}
        onClick={() =>
          onRemake(
            effectiveStyle,
            `Stems (${stemTargets.map((s) => STEM_TARGETS.find(([k]) => k === s)?.[1] ?? s).join("+")})`,
            strengthOfIntensity(intensity === "auto" ? "balanced" : intensity),
            stemTargets,
            activeScope,
          )
        }
      >
        Remixer {stemTargets.length} stem{stemTargets.length > 1 ? "s" : ""} ({mmss(span.len)})
      </button>
      <p className="lg-note">
        {span.len < 10
          ? "Choisis un passage d'au moins 10 secondes (ou bascule sur « Tout le morceau »)."
          : `${activeScope === "passage" ? `Passage ${mmss(span.from)}–${mmss(span.to)}` : "Tout le morceau"} (${mmss(span.len)}) : environ ${minutes(remakeWait(span.len))}.${activeScope === "passage" ? " Le reste du morceau avant/après reste intact." : ""}`}
      </p>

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
    </>
  );
}
