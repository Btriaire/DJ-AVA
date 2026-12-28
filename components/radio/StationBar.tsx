"use client";
// The radios, side by side as in the path of the Explorer; the open one can be renamed, copied, deleted.
import { useState } from "react";
import { Icon } from "../prep/parts";

export interface StationInfo { id: string; name: string; artistCount: number }
export interface StationBarProps {
  stations: StationInfo[]; currentId: string; locked: boolean;
  onSelect: (id: string) => void; onCreate: () => void; onRename: (id: string, name: string) => void; onDuplicate: (id: string) => void; onDelete: (id: string) => void;
}
const TOOL = "hw-btn flex min-w-9 items-center justify-center px-2";

export function StationBar({ stations, currentId, locked, onSelect, onCreate, onRename, onDuplicate, onDelete }: StationBarProps) {
  const [draft, setDraft] = useState<string | null>(null), [sure, setSure] = useState(false), now = stations.find((s) => s.id === currentId);
  const rename = () => { const n = draft?.trim(); if (n && n !== now?.name) onRename(currentId, n); setDraft(null); };
  const leave = (f: () => void) => () => { setSure(false); setDraft(null); f(); };
  return (
    <nav aria-label="Mes radios" className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[13px] text-neutral-200">Mes radios</span>
      {stations.map((s) => s.id === currentId && draft !== null
        ? <input key={s.id} className="prep-input h-9 w-44 px-2 text-[13px] font-bold" value={draft} maxLength={40} autoFocus aria-label="Nom de la radio" onChange={(e) => setDraft(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setDraft(null); }} />
        : <button key={s.id} type="button" className="hw-btn inline-flex items-center gap-1.5 px-3" aria-pressed={s.id === currentId} disabled={locked && s.id !== currentId} onClick={leave(() => { if (s.id !== currentId) onSelect(s.id); })} onDoubleClick={() => { if (!locked && s.id === currentId) { setSure(false); setDraft(s.name); } }} title={s.id === currentId ? "Double-clic pour renommer" : `Ouvrir ${s.name}`} aria-label={`${s.name} : ${s.artistCount} artiste(s)`}>{s.name} <small>{s.artistCount}</small></button>)}
      <button type="button" className="hw-btn inline-flex items-center gap-1.5 px-3" disabled={locked} onClick={leave(onCreate)} aria-label="Nouvelle radio"><Icon name="plus" size={14} />Nouvelle</button>
      <span className="ml-auto flex gap-1.5">
        <button type="button" className={TOOL} disabled={locked} onClick={() => { setSure(false); setDraft(now?.name ?? ""); }} aria-label="Renommer la radio" title="Renommer cette radio"><Icon name="edit" size={14} /></button>
        <button type="button" className={TOOL} disabled={locked} onClick={leave(() => onDuplicate(currentId))} aria-label="Dupliquer la radio" title="Dupliquer cette radio"><Icon name="copy" size={14} /></button>
        <button type="button" className={TOOL} disabled={locked || stations.length < 2} onClick={() => { if (sure) onDelete(currentId); setSure(!sure); }} onBlur={() => setSure(false)} aria-label={sure ? "Confirmer la suppression" : "Supprimer la radio"} title="Supprimer cette radio">{sure ? "Supprimer ?" : <Icon name="trash" size={14} />}</button>
      </span>
    </nav>
  );
}
