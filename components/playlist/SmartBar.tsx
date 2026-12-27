"use client";
// The collections that fill themselves: ready-made ones, and the DJ's own, made of a few rules with the count seen live.
import { useMemo, useState } from "react";
import type { LibTrack } from "@/lib/library";
import { askYes } from "@/lib/ask";
import { BUILT_IN, MISSING_LABEL, PLAYED_LABEL, collect, loadCollections, saveCollections, type SmartCollection, type SmartContext, type SmartRules } from "@/lib/smartCollections";
import { Icon } from "../prep/parts";

const KEYS = Array.from({ length: 24 }, (_, i) => `${Math.floor(i / 2) + 1}${i % 2 ? "B" : "A"}`);

export function SmartBar({ tracks, ctx, active, onPick }: { tracks: LibTrack[]; ctx: SmartContext; active: SmartCollection | null; onPick: (c: SmartCollection | null) => void }) {
  const [mine, setMine] = useState<SmartCollection[]>(loadCollections);
  const [draft, setDraft] = useState<SmartCollection | null>(null);
  const tags = useMemo(() => [...new Set(tracks.flatMap((t) => t.tags ?? []))].sort((a, b) => a.localeCompare(b)), [tracks]);
  const count = (r: SmartRules) => collect(tracks, r, ctx).length;
  const store = (list: SmartCollection[]) => { setMine(list); saveCollections(list); };
  const own = !!active && mine.some((c) => c.id === active.id);

  const set = <K extends keyof SmartRules>(k: K, v: SmartRules[K] | "" | 0) => setDraft((d) => (d ? { ...d, rules: { ...d.rules, [k]: v || undefined } } : d));
  const save = () => {
    if (!draft) return;
    const c = { ...draft, name: draft.name.trim() || "Ma collection" };
    store(mine.some((x) => x.id === c.id) ? mine.map((x) => (x.id === c.id ? c : x)) : [...mine, c]);
    setDraft(null);
    onPick(c);
  };
  const remove = async () => {
    if (!active || !(await askYes(`Supprimer la collection « ${active.name} » ? Les titres restent dans la bibliothèque.`, "Supprimer"))) return;
    store(mine.filter((c) => c.id !== active.id));
    onPick(null);
  };
  const r = draft?.rules ?? {};
  const field = "prep-input min-h-9 w-full min-w-0 px-2 text-xs";

  return (
    <section aria-label="Collections" className="flex flex-col gap-2 border-b border-line p-2">
      <div className="flex items-center gap-2">
        <span className="hw-cap flex-1">Collections automatiques</span>
        {own && active && (
          <>
            <button type="button" className="hw-btn px-2.5" onClick={() => setDraft(active)}>Modifier</button>
            <button type="button" className="hw-btn px-2.5" onClick={() => void remove()}>Supprimer</button>
          </>
        )}
        <button type="button" className="hw-btn flex items-center gap-1 px-2.5" aria-expanded={!!draft} onClick={() => setDraft(draft ? null : { id: crypto.randomUUID(), name: "", rules: {} })}>
          <Icon name="plus" size={11} /> Nouvelle
        </button>
      </div>
      <div className="pl-chips" role="group" aria-label="Choisir une collection">
        <button className="hw-btn px-3" type="button" aria-pressed={!active} onClick={() => onPick(null)}>Tout <small>{tracks.length}</small></button>
        {[...BUILT_IN, ...mine].map((c) => {
          const n = count(c.rules);
          return (
            <button className="hw-btn px-3" key={c.id} type="button" aria-pressed={active?.id === c.id} disabled={n === 0 && active?.id !== c.id && !mine.includes(c)} onClick={() => onPick(active?.id === c.id ? null : c)}>
              {c.name} <small>{n}</small>
            </button>
          );
        })}
      </div>
      {draft && (
        <form className="grid gap-2 rounded-lg bg-black/25 p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="hw-cap sm:col-span-2">Nom<input autoFocus className={field} maxLength={40} placeholder="Ex. : montée du samedi" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="hw-cap">BPM de<input className={field} type="number" min={40} max={240} value={r.bpmMin ?? ""} onChange={(e) => set("bpmMin", Number(e.target.value))} /></label>
            <label className="hw-cap">à<input className={field} type="number" min={40} max={240} value={r.bpmMax ?? ""} onChange={(e) => set("bpmMax", Number(e.target.value))} /></label>
          </div>
          <label className="hw-cap">Se mélange avec<select className={field} value={r.key ?? ""} onChange={(e) => set("key", e.target.value)}><option value="">Toute tonalité</option>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="hw-cap">Note<select className={field} value={r.stars ?? 0} onChange={(e) => set("stars", Number(e.target.value))}><option value={0}>Peu importe</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? "5 sur 5" : `${n} et plus`}</option>)}</select></label>
          <label className="hw-cap">Étiquette<select className={field} value={r.tag ?? ""} onChange={(e) => set("tag", e.target.value)}><option value="">Toutes</option>{tags.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="hw-cap">Écoutes<select className={field} value={r.played ?? ""} onChange={(e) => set("played", e.target.value as SmartRules["played"])}><option value="">Peu importe</option>{Object.entries(PLAYED_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="hw-cap">Ajoutés depuis<select className={field} value={r.addedDays ?? 0} onChange={(e) => set("addedDays", Number(e.target.value))}><option value={0}>Toujours</option>{[7, 14, 30, 90].map((n) => <option key={n} value={n}>{n} jours</option>)}</select></label>
          <label className="hw-cap">Ce qui manque<select className={field} value={r.missing ?? ""} onChange={(e) => set("missing", e.target.value as SmartRules["missing"])}><option value="">Peu importe</option>{Object.entries(MISSING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="hw-cap">Mots (titre, thème, groupe)<input className={field} value={r.text ?? ""} onChange={(e) => set("text", e.target.value)} /></label>
          <div className="flex items-center gap-2 sm:col-span-2">
            <span className="flex-1 text-xs text-neutral-300" role="status">{count(r)} titre(s) maintenant ; elle se tient à jour toute seule.</span>
            <button type="button" className="hw-btn px-3" onClick={() => setDraft(null)}>Annuler</button>
            <button type="submit" className="hw-go px-3">Enregistrer</button>
          </div>
        </form>
      )}
    </section>
  );
}
