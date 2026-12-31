"use client";
// The seven kinds of real sounds of one song, each with the synthesizer it goes into. Shared by the rack and by Préparation.
import { useEffect, useReducer, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { cutsOf, findRiffs, fxCuts, type Cut, type CutKind, type SongRef } from "@/lib/audio/vstCuts";
import { feed, hush, isFed, listen, loadPlan, offers, openModule, planFrom, readSong, ROLE, savePlan, SLOTS, soundOf, type Choice, type Plan } from "@/lib/audio/vstFeed";
import { vstOf } from "@/lib/audio/vstCore";
import { VST_GATE } from "@/lib/vstGate";
import { ALL_VSTS, VST_META, type VstKind } from "@/lib/vstPresets";
import { HwButton } from "../hw/HwButton";
import { StopButton } from "./vstTabs";
import { moduleOpen } from "@/lib/audio/moduleGate";
import "./vstPanel.css";

const VSTS = [...ALL_VSTS].sort((a, b) => VST_META[a].title.localeCompare(VST_META[b].title, "fr"));

// now: feeds by itself as soon as the sounds are found (the deck has just taken this song)
export function VstFeed({ engine, song: given, now = false, live = false }: { engine: DJEngine; song: SongRef; now?: boolean; live?: boolean }) {
  const [song] = useState(given); // one song for the life of the panel: its key changes with the song
  const [cuts, setCuts] = useState<Cut[] | null>(null), [plan, setPlan] = useState<Plan>(() => (typeof localStorage === "undefined" ? planFrom() : loadPlan(song.hash, !!song.span))), [busy, setBusy] = useState(""), [say, setSay] = useState(""), [, redo] = useReducer((n: number) => n + 1, 0);
  const gone = useRef(false), done = useRef(false);
  useEffect(() => { gone.current = false; cutsOf(song).then((c) => { if (!gone.current) setCuts(c); }, () => { if (!gone.current) setCuts([]); }); return () => { gone.current = true; hush(); }; }, [song]);
  useEffect(() => { const id = setInterval(redo, 1000); return () => clearInterval(id); }, []);
  const set = (id: CutKind, x: Partial<Choice>) => { const next = { ...plan, [id]: { ...plan[id], ...x } }; setPlan(next); savePlan(song.hash, next); };
  const work = async (id: string, fn: () => Promise<string>) => { setBusy(id); setSay(""); let s = ""; try { s = await fn(); } catch (e) { s = e instanceof Error ? e.message : "Ce passage n'a pas pu être lu."; } if (!gone.current) { setBusy(""); setSay(s); } };
  const have = (id: CutKind) => (cuts ? offers(cuts, id) : []);
  const put = async (ids: CutKind[], c = plan) => { // two parts never share one instrument: the first keeps it
    const taken = new Set<VstKind>(), names: string[] = [], twice: string[] = [];
    for (const id of ids) {
      const { vst, pick } = c[id]; if (!cuts || !have(id).length) continue; if (taken.has(vst)) { twice.push(SLOTS.find((s) => s.id === id)!.name); continue; }
      const s = await soundOf(song, cuts, id, pick); if (gone.current || !s) continue; taken.add(vst); await feed(engine, vst, s, live && ids.length === 1); names.push(VST_META[vst].title);
    }
    return `${names.length ? `Vrais sons posés dans : ${names.join(", ")}.` : "Rien à poser : ce morceau n'a pas ces sons."}${twice.length ? ` ${twice.join(", ")} : ce VST est déjà pris, choisis-en un autre.` : ""}`;
  };
  const chosen = SLOTS.filter((s) => plan[s.id].on && have(s.id).length).map((s) => s.id);
  useEffect(() => { if (now && cuts?.length && !done.current) { done.current = true; void work("all", () => put(chosen)); } });
  const search = () => work("riff", async () => { const got = await findRiffs(song).catch(() => []); if (!got.length) return "Aucune boucle régulière n'a été trouvée dans ce morceau."; setCuts((c) => { const all = [...got, ...(c ?? []).filter((x) => x.kind !== "fx" && x.kind !== "riff")]; return [...all, ...fxCuts(all)]; }); return `${got.length} riffs trouvés.`; });
  const read = () => work("read", async () => { if (!(await readSong(song))) return "Les notes de ce morceau n'ont pas pu être lues."; setCuts(await cutsOf(song)); return ""; });
  if (!cuts) return <p className="vf-say">Je cherche ses plus beaux sons…</p>;
  if (!cuts.some((c) => c.kind === "bass" || c.kind === "note" || c.kind === "pad")) return <div className="vf-say"><p>Les notes de ce morceau n&apos;ont pas encore été lues.</p><button type="button" className="hw-btn hw-go px-4" disabled={!!busy} onClick={() => void read()}>{busy ? "Lecture des notes… une à deux minutes" : "Lire ses notes"}</button><p role="status">{say}</p></div>;
  return (
    <div className="vf">
      <div className="vf-top">
        <button type="button" className="hw-btn hw-go px-5" disabled={!!busy || !chosen.length} title="Pose d'un coup chaque son allumé dans le VST choisi en face" onClick={() => void work("all", () => put(chosen))}>{busy === "all" ? "Je pose les sons…" : `Nourrir ${chosen.length} VST d'un coup`}</button>
        <StopButton stop={() => { hush(); for (const s of SLOTS) if (moduleOpen(VST_GATE[plan[s.id].vst])) vstOf(engine, plan[s.id].vst).stopAll(); redo(); }} what="l'écoute et tous les VST choisis ici" />
        <HwButton label="Rendre tous les synthés" title="Chaque VST retrouve son propre son" disabled={!!busy || !SLOTS.some((s) => isFed(engine, plan[s.id].vst, song))} onClick={() => { for (const s of SLOTS) if (isFed(engine, plan[s.id].vst, song)) { const v = vstOf(engine, plan[s.id].vst); v.setStem("off"); v.setSound(null); } setSay("Les VST ont retrouvé leur propre son."); }} />
        <p role="status">{say}</p>
      </div>
      {SLOTS.map((s) => { const c = plan[s.id], list = have(s.id), v = vstOf(engine, c.vst), fed = isFed(engine, c.vst, song), title = VST_META[c.vst].title, role = ROLE[s.id], pick = list.some((o) => o.id === c.pick) ? c.pick : list[0]?.id ?? "", follows = role && (s.id !== "pad" || pick === "held"); return (
        <section key={s.id} className="hw-group vf-row" aria-label={s.name} data-fed={fed || undefined}>
          <button type="button" className="hw-btn vf-on" aria-pressed={c.on && !!list.length} disabled={!list.length} title={`${s.what}. Allumé : posé avec « Nourrir d'un coup »`} onClick={() => set(s.id, { on: !c.on })}>{s.name}</button>
          {list.length ? <select aria-label={`${s.name} : quel son`} value={pick} onChange={(e) => set(s.id, { pick: e.target.value })}>{list.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
            : s.id === "riff" ? <HwButton label={busy === "riff" ? "Je cherche… une minute environ" : "Chercher ses riffs"} disabled={!!busy} onClick={() => void search()} /> : <span className="vf-none">Rien de ce genre dans ce morceau</span>}
          <HwButton label={busy === `h${s.id}` ? "Lecture…" : "Écouter"} title="Écoute le son avant de le poser" disabled={!!busy || !list.length} onClick={() => void work(`h${s.id}`, async () => { const x = await soundOf(song, cuts, s.id, pick); if (x && !gone.current) listen(engine, x); return ""; })} />
          <i className="vf-to" aria-hidden />
          <span className="vf-vst"><img src={`/module-thumbs/${VST_GATE[c.vst]}.jpg`} alt="" width={64} height={36} loading="lazy" />
            <select aria-label={`${s.name} : dans quel VST`} value={c.vst} onChange={(e) => set(s.id, { vst: e.target.value as VstKind })}>{VSTS.map((k) => <option key={k} value={k}>{VST_META[k].title}</option>)}</select></span>
          <button type="button" className="hw-btn vf-put" disabled={!!busy || !list.length} aria-label={`${fed ? "Remettre" : "Poser"} ${s.name} dans ${title}`} onClick={() => void work(s.id, () => put([s.id]))}>{busy === s.id ? "Je pose…" : fed ? "Remettre" : "Nourrir"}</button>
          <span className="vf-after">
            {fed && live && follows && <HwButton label="Joue sa partie" title={`${title} rejoue ${s.name.toLowerCase()} du morceau de la platine avec ce vrai son`} on={v.stemFollow === role} onClick={() => { if (v.stemFollow === role) v.setStem("off"); else v.setStem(role, "notes", 1); redo(); }} />}
            {fed && <HwButton label="Voir le VST" title={`Ouvre ${title} dans la console`} onClick={() => openModule(VST_GATE[c.vst], true)} />}
          </span>
        </section>
      ); })}
    </div>
  );
}
