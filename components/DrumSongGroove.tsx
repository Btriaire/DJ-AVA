"use client";

import { HwButton } from "./hw/HwButton";
import { Fader } from "./Fader";

export function DrumSongGroove(p: {
  status: "none" | "working" | "ready";
  sections: { whole: boolean; share: number }[];
  swingPct: number;
  applied: number | null; canUndo: boolean;
  onApply: (i: number) => void; onUndo: () => void;
  replacing: boolean; canReplace: boolean; onReplace: (on: boolean) => void;
  mix: number; onMix: (v: number) => void;
  matches: { id: string; name: string; score: number; from: "machine" | "beatlab" }[];
  current: string | null; onPattern: (id: string) => void;
  color: string;
  gridFix: { steps: number } | null;
  onGridFix: () => void;
}) {
  const {
    status,
    sections,
    swingPct,
    applied,
    canUndo,
    onApply,
    onUndo,
    replacing,
    canReplace,
    onReplace,
    mix,
    onMix,
    matches,
    current,
    onPattern,
    color,
    gridFix,
    onGridFix,
  } = p;

  const replaceLabel = replacing
    ? "Batterie remplacée : appuie pour la rendre"
    : "Remplacer la batterie du morceau";

  const replaceTitle = canReplace
    ? "La batterie du morceau baisse, la machine joue son rythme à sa place, calée sur la platine"
    : "Sépare d'abord les stems du morceau sur la platine maître";

  const machinePct = Math.round(mix * 100);

  const statusText =
    status === "none"
      ? "Prépare les stems du morceau sur la platine maître : la machine reprendra le rythme de sa batterie."
      : status === "working"
        ? "Lecture de la batterie du morceau..."
        : sections.length === 0
          ? "La batterie du morceau ne donne pas de rythme net."
          : "";

  return (
    <div
      role="group"
      aria-label="Batterie du morceau"
      className="flex flex-col gap-2 rounded-md p-2.5"
      style={{
        background: "var(--sk-well)",
        border: "1px solid var(--sk-rim)" }}
    >
      <h4 className="hw-cap">Batterie du morceau</h4>

      {gridFix !== null && (
        <div
          className="rounded px-2 py-1.5 flex flex-wrap items-center gap-2"
          style={{
            background: "oklch(0.32 0.08 75 / 0.35)",
            border: "1px solid oklch(0.7 0.14 75 / 0.6)" }}
        >
          <span className="text-[11px]" style={{ color: "var(--sk-ink)" }}>
            {`La grille de tempo du morceau tombe ${Math.abs(gridFix.steps)} double croche${Math.abs(gridFix.steps) > 1 ? "s" : ""} ${gridFix.steps > 0 ? "avant" : "après"} sa grosse caisse : rythmes, motifs et remplacement sont décalés.`}
          </span>
          <HwButton
            label="Recaler la grille sur la grosse caisse"
            color={color}
            onClick={onGridFix}
            title="Déplace la grille de la platine pour que les temps tombent sur la grosse caisse : la machine, le Beat Lab et le Remix relisent le morceau"
          />
        </div>
      )}

      <button
        type="button"
        aria-pressed={replacing}
        disabled={!canReplace}
        title={replaceTitle}
        onClick={() => onReplace(!replacing)}
        className={`${replacing ? "hw-btn" : "hw-go"} min-h-11 w-full`}
        style={{ ["--led" as string]: color }}
      >
        {replaceLabel}
      </button>

      {replacing && (
        <div className="flex items-center gap-2">
          <span className="text-[10px]">Morceau</span>
          <Fader
            value={mix}
            min={0}
            max={1}
            step={0.01}
            onChange={onMix}
            label="Mélange morceau et machine"
            led={color}
            neutral={0.5}
            className="flex-1"
          />
          <span className="text-[10px]">Machine</span>
          <span className="text-[10px] font-mono">{machinePct} %</span>
        </div>
      )}

      <p
        aria-live="polite"
        className="text-[10px] text-soft"
      >
        {statusText}
      </p>

      {status === "ready" && sections.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="hw-cap">
            Son rythme
          </span>
          <div className="flex flex-wrap gap-1.5">
            {sections.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onApply(i)}
                title={
                  s.whole
                    ? "Ce que la batterie joue le plus, avec son swing"
                    : `Passage joué sur ${Math.round(s.share * 100)} % du morceau`
                }
                className={`hw-btn px-2 ${applied === i ? "hw-btn-on" : ""}`}
                aria-pressed={applied === i} style={{ ["--led" as string]: color }}
              >
                {s.whole ? "Rythme du morceau" : `Variante ${i}`}
              </button>
            ))}
            <HwButton
              label="Motif d'avant"
              disabled={!canUndo}
              onClick={onUndo}
            />
          </div>
          <span className="text-[10px] text-soft">
            Swing du morceau {swingPct} %
          </span>
        </div>
      )}

      {matches.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="hw-cap">
            Motifs les plus proches
          </span>
          <div className="flex flex-wrap gap-1.5">
            {matches.map((m) => (
              <HwButton
                key={m.id}
                label={`${m.name} ${Math.round(m.score * 100)} %`}
                on={current === m.id}
                title={`${m.from === "machine" ? "Motif de la machine" : "Motif du Beat Lab"} : ressemble à ${Math.round(m.score * 100)} % au rythme du morceau`}
                onClick={() => onPattern(m.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
