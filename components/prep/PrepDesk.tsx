"use client";
// The desk above the tray: one key prepares everything, the step keys show where each step stands and run it alone.
import { useEffect, useState, type ReactNode } from "react";
import type { LibTrack } from "@/lib/library";
import { STEPS, dropFromPrep, etaSec, isReady, prepareFirst, readSpeed, stopPrepareAll, usePrepRun, type PrepItem, type StepId } from "@/lib/prepAll";
import { Icon } from "./parts";

const fmtLeft = (s: number) => (s < 60 ? "moins d'une minute" : s < 5400 ? `environ ${Math.round(s / 60)} min` : `environ ${(s / 3600).toFixed(1).replace(".", ",")} h`);

export function PrepDesk({ tracks, checked, missing, stems, onRun, auto, onAuto, children }: {
  tracks: LibTrack[];
  checked: boolean; // only the checked songs, not the whole tray
  missing: ReadonlyMap<string, StepId[]>;
  stems: { name: string; pct: number | null } | null; // the separation under way
  onRun: (tracks: LibTrack[], only?: StepId[]) => void;
  auto: boolean;
  onAuto: (on: boolean) => void;
  children?: ReactNode;
}) {
  const run = usePrepRun();
  const [, tick] = useState(0);
  useEffect(() => { if (!run.running) return; const id = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(id); }, [run.running]);
  const lacks = (t: LibTrack) => missing.get(t.id) ?? [];
  const ready = tracks.filter((t) => isReady(lacks(t))).length, todo = tracks.length - ready;
  const cells = run.items.flatMap((it) => Object.values(it.steps)), over = cells.filter((c) => c === "ok" || c === "fail").length;
  const failed = run.items.filter((it) => it.why);
  const queue = run.items.filter((it) => Object.values(it.steps).some((c) => c === "run" || c === "wait"));
  const now = run.items.flatMap((it) => (Object.entries(it.steps) as [StepId, string][]).filter(([id, s]) => s === "run" && id !== "stems").map(([id]) => `${STEPS.find((x) => x.id === id)!.label.toLowerCase()} de « ${it.name} »`))[0];
  const left = run.running ? etaSec(run.items, readSpeed()) : null;
  return (
    <section aria-label="Tout préparer" className="flex flex-col gap-3 border-b border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onRun(tracks)} disabled={!todo || run.running} className="hw-go flex min-h-11 items-center gap-2 px-5 text-[14px]" title="Tempo, qualité, stems, toutes les lectures, pads et repères : une seule pression, et le travail continue même si tu changes de vue">
          <Icon name={todo ? "bolt" : "check"} size={15} />
          {todo ? `Tout préparer (${todo}${checked ? (todo > 1 ? " cochés" : " coché") : ""})` : "Tout est prêt"}
        </button>
        {children}
        <label className="ml-auto flex min-h-9 cursor-pointer items-center gap-2 text-[12px] text-soft" title="Chaque titre mis de côté se prépare sans rien presser, même quand une autre vue est ouverte">
          <input type="checkbox" checked={auto} onChange={(e) => onAuto(e.target.checked)} className="h-4 w-4 accent-[var(--sk-led)]" />
          Préparer seul les nouveaux titres
        </label>
      </div>
      {run.running && (
        <div className="hw-screen flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5">
          <div role="progressbar" aria-label="Préparation" aria-valuemin={0} aria-valuemax={cells.length} aria-valuenow={over} className="h-2 min-w-[140px] flex-1 overflow-hidden rounded-[2px] bg-lane">
            <span className="block h-full origin-left bg-led transition-transform motion-reduce:transition-none" style={{ transform: `scaleX(${cells.length ? over / cells.length : 0})` }} />
          </div>
          <span className="font-mono text-[12px] tabular-nums text-ink">{over}/{cells.length}</span>
          <button type="button" onClick={stopPrepareAll} disabled={run.stopping} className="hw-btn prep-tap px-3" title="Ce qui attend est abandonné, l'étape en cours se termine">{run.stopping ? "Arrêt…" : "Arrêter"}</button>
          <p className="w-full truncate text-[12px] text-ink" aria-live="polite">
            {[stems && `séparation de « ${stems.name} »${stems.pct === null ? "" : ` ${stems.pct} %`}`, now].filter(Boolean).join(" · ") || "En file…"}
            <span className="text-soft">{" · "}{left === null ? "durée inconnue la première fois" : fmtLeft(left)}</span>
          </p>
        </div>
      )}
      {run.running && queue.length > 1 && (
        <details className="hw-group px-3 py-2 text-[12px]">
          <summary className="cursor-pointer">File d&apos;attente : {queue.length} titres</summary>
          <ul className="mt-1.5 flex max-h-60 flex-col overflow-y-auto" aria-label="File d'attente">
            {queue.map((it, i) => (
              <li key={it.id} className="flex items-center gap-2 border-b border-line py-1">
                <span className="w-5 text-right font-mono text-[11px] text-soft">{i + 1}</span>
                <b className="min-w-0 flex-1 truncate text-ink">{it.name}</b>
                <span className="text-soft">{STEPS.filter((s) => it.steps[s.id] === "run").map((s) => s.label.toLowerCase()).join(", ") || "attend"}</span>
                {i > 0 && <button type="button" className="hw-btn prep-tap px-2.5" aria-label={`Préparer ${it.name} en premier`} onClick={() => prepareFirst(it.id)}>En premier</button>}
                <button type="button" className="hw-btn prep-tap px-2.5" aria-label={`Retirer ${it.name} de la file`} title="Ce qui est déjà fait pour ce titre est gardé" onClick={() => dropFromPrep(it.id)}>Retirer</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!run.running && failed.length > 0 && (
        <details className="hw-group px-3 py-2 text-[12px]">
          <summary className="cursor-pointer text-warn">{failed.length} titre{failed.length > 1 ? "s" : ""} à revoir : « Tout préparer » réessaie</summary>
          <ul className="mt-1.5 flex max-h-40 flex-col gap-1 overflow-y-auto">{failed.map((it) => <li key={it.id}><b className="text-ink">{it.name}</b> <span className="text-soft">{it.why}</span></li>)}</ul>
        </details>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(148px,1fr))] gap-1.5" role="group" aria-label="Étapes de la préparation">
        {STEPS.map((s) => {
          const lack = tracks.filter((t) => lacks(t).includes(s.id)), n = tracks.length - lack.length;
          const busy = run.running && run.items.some((it) => it.steps[s.id] === "run" || it.steps[s.id] === "wait");
          const reads = !["tempo", "quality", "stems"].includes(s.id); // a reading needs the stems first
          const can = reads ? lack.filter((t) => !lacks(t).includes("stems")) : lack;
          return (
            <button key={s.id} type="button" disabled={!can.length || busy} onClick={() => onRun(can, [s.id])} className="hw-btn flex flex-col items-stretch gap-1.5 px-2.5 py-2 text-left"
              title={`${s.help}.${busy ? " En cours." : can.length ? ` Presser : seulement cette étape, pour ${can.length} titre(s).` : lack.length ? " Il faut d'abord les stems." : " Fait partout."}`}>
              <span className="flex items-center gap-2">
                <i aria-hidden className={`hw-lamp ${busy ? "prep-blink" : ""}`} data-on={busy || !lack.length || undefined} style={{ ["--led" as string]: busy ? "var(--sk-warn)" : "var(--sk-ok)" }} />
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <span className="font-mono text-[11px] tabular-nums">{n}/{tracks.length}</span>
              </span>
              <span aria-hidden className="block h-1 overflow-hidden rounded-[1px] bg-well"><span className="block h-full bg-ok" style={{ width: `${tracks.length ? (n / tracks.length) * 100 : 0}%` }} /></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// One song: a lamp per step and the one thing to press. `full` (the sheet): every step by its name, each can be run again.
export function TrackSteps({ missing, item, full, onRun }: { missing: StepId[]; item?: PrepItem; full?: boolean; onRun: (only?: StepId[], again?: boolean) => void }) {
  const run = usePrepRun().running;
  const at = (id: StepId) => (run ? item?.steps[id] : undefined) ?? (missing.includes(id) ? (item?.steps[id] === "fail" ? "fail" : "todo") : "ok");
  const busy = STEPS.some((s) => ["run", "wait"].includes(at(s.id))), ready = isReady(missing), n = STEPS.length - missing.length;
  const colour = (id: StepId) => ({ ok: "var(--sk-ok)", run: "var(--sk-warn)", wait: "var(--sk-warn)", fail: "var(--sk-bad)", todo: "" })[at(id)];
  const word = (id: StepId) => ({ ok: "fait", run: "en cours", wait: "en attente", fail: "échec", todo: "à faire" })[at(id)];
  if (full) return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-1.5" role="group" aria-label="Étapes de ce titre">
        {STEPS.map((s) => (
          <button key={s.id} type="button" disabled={["run", "wait"].includes(at(s.id)) || (missing.includes("stems") && !["tempo", "quality", "stems"].includes(s.id))} onClick={() => onRun([s.id], !missing.includes(s.id))} title={`${s.help}. ${at(s.id) === "ok" ? "Presser pour refaire." : "Presser pour faire."}`} className="hw-btn flex items-center gap-2 px-2.5 text-left">
            <i aria-hidden className={`hw-lamp ${at(s.id) === "run" ? "prep-blink" : ""}`} data-on={at(s.id) !== "todo" || undefined} style={{ ["--led" as string]: colour(s.id) }} />
            <span className="min-w-0 flex-1 truncate">{s.label}</span><span className="text-[11px] font-normal">{word(s.id)}</span>
          </button>
        ))}
      </div>
      {item?.why && <p className="text-[12px] text-warn">{item.why}</p>}
    </div>
  );
  return (
    <span className="inline-flex items-center gap-2" title={ready ? "Prêt : tout est lu" : `Manque : ${missing.map((m) => STEPS.find((s) => s.id === m)!.label).join(", ")}`}>
      <span className="grid grid-flow-col gap-[2px]" role="img" aria-label={`${n} étapes sur ${STEPS.length}`}>
        {STEPS.map((s) => <i key={s.id} className={`h-3 w-1 rounded-[1px] ${at(s.id) === "run" ? "prep-blink" : ""}`} style={{ background: colour(s.id) || "oklch(0.46 0 0)" }} />)}
      </span>
      {ready && !busy ? <span className="text-[12px] font-bold text-ok">Prêt</span>
        : <button type="button" disabled={busy} onClick={() => onRun()} className="hw-btn prep-tap whitespace-nowrap px-2.5">{busy ? "En cours" : item?.why ? "Réessayer" : "Préparer"}</button>}
    </span>
  );
}
