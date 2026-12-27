"use client";

import type { CellTool, ToolGroup } from "@/lib/atelier/cellOps";
import { GROUP_FR } from "@/lib/atelier/cellOps";
import { HwButton } from "../../hw/HwButton";
import { HwDial, HwGroup, HwTabs } from "../../hw/HwFrame";
import { HwSeg } from "../../hw/HwSeg";
import { HwLcd } from "../../hw/HwLcd";
import { Fader } from "../../Fader";

export function ToolRack(props: {
  order: ToolGroup[]; group: ToolGroup; onGroup: (g: ToolGroup) => void;
  tools: CellTool[]; tool: CellTool | null; onTool: (t: CellTool) => void;
  params: Record<string, number>; onParam: (key: string, v: number) => void; onDefaults: () => void;
  wet: number; onWet: (v: number) => void;
  previewing: boolean; onPreview: () => void; onApply: () => void;
  busy: boolean; color: string; scope: string;
  voice: boolean;
}) {
  const { order, group, onGroup, tools, tool, onTool, params, onParam, onDefaults, wet, onWet, previewing, onPreview, onApply, busy, color, scope, voice } = props;

  const tabs = order.map((g) => [g, GROUP_FR[g]] as const);

  const fmtParam = (p: CellTool["params"][number], v: number): string => {
    const decimals = p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0;
    if (p.unit) return v.toFixed(decimals) + " " + p.unit;
    if (p.min >= 0 && p.max <= 1) return Math.round(v * 100) + " %";
    return v.toFixed(decimals);
  };

  const snapParam = (p: CellTool["params"][number], v: number): number => {
    return Math.min(p.max, Math.max(p.min, Math.round((v - p.min) / p.step) * p.step + p.min));
  };

  const lcdLines: string[] = [];
  if (tool) {
    lcdLines.push(tool.label.toUpperCase().slice(0, 24));
    const p0 = tool.params[0];
    const p1 = tool.params[1];
    const line1 = p0 ? `${p0.label} ${fmtParam(p0, params[p0.key] ?? p0.def)}` : "";
    const line2 = p1 ? `${p1.label} ${fmtParam(p1, params[p1.key] ?? p1.def)}` : "";
    lcdLines.push([line1, line2].filter(Boolean).join("  "));
    lcdLines.push(tool.whole ? "SON ENTIER" : "DOSAGE " + Math.round(wet * 100) + " %");
  }

  return (
    <div className="flex flex-col gap-2">
      <HwTabs label="Groupes d'outils" tabs={tabs} value={group} onChange={onGroup} />

      <div className="flex flex-wrap items-center gap-1.5">
        {voice && group === "voix" && (
          <span className="flex items-center gap-1.5 text-[11px]">
            <i aria-hidden="true" className="hw-lamp" data-on style={{ ["--led" as string]: color }} />
            Voix détectée
          </span>
        )}
        {tools.map((t) => (
          <HwButton
            key={t.id}
            label={t.label}
            on={tool?.id === t.id}
            title={t.hint}
            color={color}
            disabled={busy}
            onClick={() => onTool(t)}
          />
        ))}
      </div>

      {tool ? (
        <HwGroup title={tool.label} note={tool.hint + " · " + scope}>
          <HwLcd cols={24} label="Réglages de l'outil" lines={lcdLines} />

          {tool.params.map((p) => {
            if (p.choices) {
              return (
                <HwSeg
                  key={p.key}
                  label={p.label}
                  options={p.choices.map((c) => [String(c.v), c.label] as const)}
                  value={String(params[p.key] ?? p.def)}
                  onChange={(v) => onParam(p.key, Number(v))}
                  color={color}
                />
              );
            }
            return (
              <HwDial
                key={p.key}
                label={p.label}
                value={params[p.key] ?? p.def}
                min={p.min}
                max={p.max}
                def={p.def}
                fmt={(v) => fmtParam(p, v)}
                skin="black"
                size={64}
                color={color}
                onChange={(v) => onParam(p.key, snapParam(p, v))}
              />
            );
          })}

          {!tool.whole && (
            <div style={{ width: 150 }}>
              <div className="hw-cap mb-1" title="Entre le son sec et le son traité">
                Dosage
              </div>
              <Fader value={wet} min={0} max={1} step={0.01} onChange={onWet} label="Dosage" led={color} />
              <div className="text-center text-[11px] text-soft">
                {Math.round(wet * 100)} %
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <HwButton label="Valeurs par défaut" onClick={onDefaults} />
            <HwButton
              label={previewing ? "Arrêter l'écoute" : "Écouter"}
              on={previewing}
              onClick={onPreview}
              disabled={busy}
              title="Maj + Entrée"
            />
            <button
              className="hw-go px-3"
              disabled={busy}
              title="Entrée"
              onClick={onApply}
            >
              Appliquer
            </button>
          </div>
        </HwGroup>
      ) : (
        <div className="text-[11px] text-soft">
          Choisis un outil, ou tape une recette. Flèches gauche / droite : outil précédent / suivant.
        </div>
      )}
    </div>
  );
}
