"use client";
// One field for everything: an artist, a style, or a whole list pasted at once.
import { useMemo, useState } from "react";
import { COMPOSERS } from "@/lib/classical";
import { isTopic, splitNames } from "@/lib/radioPick";
import { COLLECTIONS, STYLES } from "@/lib/styles";
import { Icon } from "../prep/parts";

export function RadioSearch({ composer, library, locked, full, onAdd }: { composer: boolean; library: string[]; locked: boolean; full: boolean; onAdd: (names: string[]) => void }) {
  const [text, setText] = useState(""), [list, setList] = useState<string | null>(null), names = splitNames(text), many = splitNames(list ?? "");
  const known = useMemo(() => (composer ? COMPOSERS.map((c) => c.name) : [...new Set([...library, ...STYLES.flatMap((s) => [s.label, ...s.artists]), ...COLLECTIONS.map((c) => c.label)])]), [composer, library]);
  const add = () => { if (!names.length || locked || full) return; onAdd(names); setText(""); };
  return (
    <div className="flex flex-col gap-2">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <span className="relative min-w-0 flex-1 basis-[240px]">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-200" aria-hidden><Icon name="search" size={20} /></span>
          <input className="prep-input h-12 w-full pl-11 pr-3 text-[16px]" list="radio-known" value={text} disabled={locked} autoComplete="off" spellCheck={false} aria-label="Ajouter un artiste" placeholder={composer ? "Un compositeur : Bach, Chopin, Debussy" : "Un artiste, un style ou une ambiance"}
            onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData("text"); if (t.includes("\n") && splitNames(t).length > 1) { e.preventDefault(); setList(t); } }} />
          <datalist id="radio-known">{known.map((k) => <option key={k} value={k} />)}</datalist>
        </span>
        <button type="submit" className="hw-go px-5" disabled={!names.length || locked || full}>Ajouter</button>
        <button type="button" className="hw-btn px-3" aria-expanded={list !== null} disabled={locked} onClick={() => setList(list === null ? "" : null)} title="Un nom par ligne, ou « Artiste - Titre »">Coller une liste</button>
      </form>
      <p className="min-h-5 text-[13px] text-neutral-200" aria-live="polite">{full ? "La radio est pleine." : names.length === 1 && !composer ? (isTopic(names[0]) ? "Un style : la radio prendra ses titres les plus écoutés." : "Un artiste : la radio cherchera ses titres.") : names.length > 1 ? `${names.length} noms à ajouter d'un coup.` : "Entrée pour ajouter. Plusieurs noms : sépare-les par des virgules."}</p>
      {list !== null && <div className="flex flex-col gap-2">
        <textarea className="prep-input min-h-[120px] w-full px-3 py-2 text-[14px]" autoFocus aria-label="Coller une liste d'artistes ou de titres" placeholder="Un nom par ligne, ou séparés par des virgules. « Artiste - Titre » compte pour l'artiste." value={list} onChange={(e) => setList(e.target.value)} />
        <button type="button" className="hw-go self-start px-4" disabled={!many.length || locked || full} onClick={() => { onAdd(many); setList(null); }}>{many.length ? `Ajouter ces ${many.length} noms` : "Ajouter la liste"}</button>
      </div>}
    </div>
  );
}
