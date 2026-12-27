"use client";

import type { PrepBoard, PrepNext } from "@/lib/prepBoard";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";

export function PrepBoardPanel({ board, onNext }: { board: PrepBoard; onNext?: (next: PrepNext) => void }) {
  const getMessage = (next: PrepNext): string => {
    switch (next) {
      case "empty":
        return "Ajoute des titres à ton bac pour commencer.";
      case "bpm":
        return "Analyse le tempo des titres.";
      case "stems":
        return "Prépare les stems des titres.";
      case "remix":
        return "Lance la lecture Remix pour de meilleures transitions.";
      case "done":
        return "Tout est prêt : tu peux jouer.";
      default:
        return "";
    }
  };

  const renderMeter = (label: string, n: number) => {
    const lit = board.total === 0 ? 0 : Math.round((n / board.total) * 10);
    return (
      <div>
        <div className="hw-cap flex items-baseline justify-between">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{n}/{board.total}</span>
        </div>
        <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={board.total} aria-valuenow={n} className="mt-1 flex gap-[2px]">
          {[...Array(10)].map((_, i) => (
            <span key={i} className="h-[6px] flex-1 rounded-[1px]" style={{ background: i < lit ? "oklch(0.82 0.17 150)" : "var(--sk-well)", boxShadow: i < lit ? undefined : "inset 0 1px 1px oklch(0 0 0 / 0.8)" }} />
          ))}
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Tableau de préparation" className="flex flex-wrap items-center gap-x-5 gap-y-3 hw-group p-3">
      <HwLcd cols={12} label="Préparation" lines={["PREPARATION", `PRET ${String(board.percent).padStart(3, " ")} %`]} />
      <div className="grid min-w-[240px] flex-1 grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {renderMeter("Tempo", board.bpm)}
        {renderMeter("Tonalité", board.key)}
        {renderMeter("Stems", board.stems)}
        {renderMeter("Remix", board.remix)}
      </div>
      <div className="flex min-w-[200px] flex-col gap-1.5">
        <p role="status" className="text-[11px] text-ink">{getMessage(board.next)}</p>
        <HwButton label="Prochaine étape" disabled={!onNext || board.next === "empty" || board.next === "done"} onClick={() => onNext?.(board.next)} />
      </div>
    </section>
  );
}
