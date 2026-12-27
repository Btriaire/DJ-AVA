"use client";
// The check of a set before the evening: every change marked and explained, repaired in one click, and heard before playing.
import { useMemo, useState } from "react";
import type { LibTrack } from "@/lib/library";
import { WEAK, bridgeFor, checkSet, improveOrder, nextIdeas, tracklistCsv, tracklistText } from "@/lib/setCheck";
import { BpmChip, Icon, KeyChip } from "../prep/parts";

const tone = (score: number) => (score >= 80 ? "#34d399" : score >= WEAK ? "#fbbf24" : "#fca5a5");

export interface SetCheckPanelProps {
  name: string;
  list: LibTrack[];
  library: LibTrack[];
  blendSec: number;
  analyzing: ReadonlySet<string>;
  onReorder: (ids: string[]) => void;
  onInsert: (id: string, at: number) => void;
  onAnalyze: (ids: string[]) => void;
  onRehearse: (index: number) => void;
}

export function SetCheckPanel({ name, list, library, blendSec, analyzing, onReorder, onInsert, onAnalyze, onRehearse }: SetCheckPanelProps) {
  const [before, setBefore] = useState<string[] | null>(null); // the order before the repair
  const [note, setNote] = useState("");
  const used = useMemo(() => new Set(list.map((t) => t.id)), [list]);
  const check = useMemo(() => checkSet(list), [list]);
  const bridges = useMemo(() => check.links.map((l, i) => (l.score < WEAK ? bridgeFor(list[i], list[i + 1], library, used) : null)), [check, list, library, used]);
  const better = useMemo(() => { const order = improveOrder(list); return { ids: order.map((t) => t.id), score: checkSet(order).score }; }, [list]);
  const unknown = list.filter((t) => !t.bpm || !t.camelot).map((t) => t.id);
  const working = unknown.filter((id) => analyzing.has(id)).length;

  const copy = async () => {
    try { await navigator.clipboard.writeText(tracklistText(list, blendSec)); setNote("Tracklist copiée, avec les horaires"); } catch { setNote("Copie refusée par le système"); }
  };
  const csv = () => {
    const url = URL.createObjectURL(new Blob(["\uFEFF", tracklistCsv(list)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "set"}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote("Fichier CSV enregistré");
  };

  if (list.length < 2) return <p className="text-xs text-neutral-300">Il faut deux titres pour contrôler les enchaînements.</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
        <div className="font-mono text-3xl font-bold tabular-nums" style={{ color: tone(check.score) }}>{check.score}<span className="text-sm text-neutral-400"> / 100</span></div>
        <p className="min-w-0 flex-1 basis-[200px] text-xs text-neutral-300" role="status">
          {check.weak === 0 ? "Tous les enchaînements tiennent." : `${check.weak} enchaînement(s) sur ${check.links.length} à revoir.`} {note}
        </p>
        <div className="flex flex-wrap gap-2">
          {better.score > check.score && (
            <button type="button" className="hw-go px-3" title="Déplace les titres qui bloquent ; le premier ne bouge pas" onClick={() => { setBefore(list.map((t) => t.id)); onReorder(better.ids); }}>Meilleur ordre : {better.score} / 100</button>
          )}
          {before && before.length === list.length && before.every((id) => used.has(id)) && (
            <button type="button" className="hw-btn px-3" onClick={() => { onReorder(before); setBefore(null); }}>Remettre mon ordre</button>
          )}
          {unknown.length > 0 && (
            <button type="button" className="hw-btn px-3" disabled={working > 0} onClick={() => onAnalyze(unknown)}>{working ? `Analyse : ${working} restant(s)` : `Analyser ${unknown.length} titre(s)`}</button>
          )}
          <button type="button" className="hw-btn px-3" onClick={() => void copy()}>Copier la tracklist</button>
          <button type="button" className="hw-btn px-3" onClick={csv}>Csv</button>
        </div>
      </div>
      <ol className="flex flex-col gap-1.5" aria-label="Enchaînements contrôlés">
        {check.links.map((l, i) => {
          const a = list[i], b = list[i + 1], bridge = bridges[i];
          return (
            <li key={`${a.id}|${b.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-black/20 px-3 py-2">
              <span className="w-9 shrink-0 text-right font-mono text-sm font-bold tabular-nums" style={{ color: tone(l.score) }} aria-label={`Note ${l.score} sur 100`}>{l.score}</span>
              <div className="min-w-0 flex-1 basis-[220px] text-xs">
                <div className="truncate text-neutral-100" title={a.name}><span className="mr-1.5 font-mono text-neutral-400">{i + 1}</span>{a.name}</div>
                <div className="truncate text-neutral-100" title={b.name}><span className="mr-1.5 font-mono text-neutral-400">{i + 2}</span>{b.name}</div>
                {l.issues.length > 0 && <div className="mt-0.5" style={{ color: tone(l.score) }}>{l.issues.join(" · ")}</div>}
              </div>
              {bridge && (
                <button type="button" className="hw-btn flex max-w-[260px] items-center gap-1.5 px-3" title={`Insérer « ${bridge.name} » entre les deux`} onClick={() => onInsert(bridge.id, i + 1)}>
                  <Icon name="plus" size={12} /><span className="truncate">Passer par {bridge.name}</span>
                </button>
              )}
              <button type="button" className="hw-btn flex items-center gap-1.5 px-3" title="Lance le set juste avant ce passage" onClick={() => onRehearse(i)}>
                <Icon name="play" size={12} /> Écouter le passage
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// what to add after the last song: five songs of the library that follow it well
export function NextIdeas({ last, library, used, onAdd }: { last: LibTrack; library: LibTrack[]; used: ReadonlySet<string>; onAdd: (id: string) => void }) {
  const ideas = useMemo(() => nextIdeas(last, library, used), [last, library, used]);
  if (!ideas.length) return null;
  return (
    <section aria-label="Et après" className="flex flex-col gap-1 rounded-lg border border-line p-2">
      <h3 className="hw-cap px-1">Et après ? Dans ta bibliothèque</h3>
      {ideas.map(({ track: t, score }) => (
        <button key={t.id} type="button" className="prep-row flex min-h-10 items-center gap-2 px-2 text-left text-xs" onClick={() => onAdd(t.id)} title={`Ajouter « ${t.name} » à la fin du set`}>
          <Icon name="plus" size={12} />
          <span className="min-w-0 flex-1 truncate font-semibold text-neutral-100">{t.name}</span>
          <BpmChip bpm={t.bpm} estimated={t.bpmEstimated} />
          <KeyChip camelot={t.camelot} />
          <span className="font-mono tabular-nums" style={{ color: tone(score) }}>{score}</span>
        </button>
      ))}
    </section>
  );
}
