"use client";
import { useState } from "react";
import { BLEND_LABEL, type DjOptions } from "@/lib/mixPlan";
import { TRANSITIONS } from "@/lib/transitions";
import { MIX_PRESETS, applyPreset, describeLaunch, setDj } from "@/lib/mixLaunch";
import { setMixLaunch, useMixLaunch } from "@/lib/mixLaunchStore";

const A = "#22d3ee";

// The options of a classic mix, chosen when it is launched (A to B to A, or a set): presets, how the DJ blends, and what the preparation makes possible.
export function MixLaunchPanel() {
  const l = useMixLaunch();
  const [open, setOpen] = useState(false);
  const dj = l.dj;
  const val = <K extends keyof DjOptions>(k: K, d: DjOptions[K]): DjOptions[K] => (dj[k] ?? d) as DjOptions[K];
  const set = (patch: Partial<DjOptions>) => setMixLaunch(setDj(l, patch));
  const toggle = (k: "sync" | "phrase" | "bassSwap" | "loudness" | "keyFix" | "tails", d: boolean, label: string, hint: string) => (
    <button key={k} type="button" aria-pressed={val(k, d)} onClick={() => set({ [k]: !val(k, d) } as Partial<DjOptions>)} className={`hw-btn px-2 ${!!val(k, d) ? "hw-btn-on" : ""}`} title={hint}>{label}</button>
  );
  const row = (label: string, children: React.ReactNode) => (
    <div className="flex items-baseline gap-1.5"><span className="hw-cap w-[104px] shrink-0">{label}</span><div className="flex min-w-0 flex-wrap gap-1.5">{children}</div></div>
  );
  return (
    <div className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`hw-btn px-2 ${l.enabled ? "hw-btn-on" : ""}`} style={{ ["--led" as string]: A }} title={`Options du mix classique : ${describeLaunch(l)}`}>Options du mix</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 pt-16" style={{ background: "oklch(0 0 0 / 0.5)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div role="dialog" aria-label="Options du mix classique" className="hw-panel flex w-[min(700px,94vw)] flex-col gap-2.5 overflow-hidden p-3">
          <div className="hw-plate -mx-3 -mt-3 flex items-center gap-2 px-4 py-2">
            <h2 className="text-[18px] font-bold">Options du mix</h2>
            <label className="ml-auto flex items-center gap-1.5 text-[11px]"><input type="checkbox" checked={l.enabled} onChange={(e) => setMixLaunch({ ...l, enabled: e.target.checked })} />Utiliser ces options au lancement</label>
            <button type="button" onClick={() => setOpen(false)} className="hw-btn px-3" aria-label="Fermer">Fermer</button>
          </div>
          <div className="text-[11px] text-neutral-400">{l.enabled ? describeLaunch(l) : "Désactivé : le mix suit les options du set, ou celles du DJ. Choisis un style pour les activer."}</div>
          {row("Style", <div className="flex flex-wrap gap-1.5" role="group" aria-label="Style de mix">{MIX_PRESETS.map((p) => <button key={p.id} type="button" aria-pressed={l.preset === p.id && l.enabled} onClick={() => setMixLaunch(applyPreset(l, p.id))} className={`hw-btn px-2.5 ${l.preset === p.id && l.enabled ? "hw-btn-on" : ""}`} title={p.hint}>{p.label}</button>)}</div>)}
          {row("Enchaînement", <>
            <button type="button" aria-pressed={l.fixed === ""} onClick={() => setMixLaunch({ ...l, enabled: true, fixed: "" })} className={`hw-btn px-2 ${l.fixed === "" ? "hw-btn-on" : ""}`} title="Le DJ choisit le fondu ou l'effet pour chaque paire de titres : tempo, tonalité, voix">Choisi par le DJ</button>
            <select value={l.fixed} onChange={(e) => setMixLaunch({ ...l, enabled: true, fixed: e.target.value })} aria-label="Un seul enchaînement pour tous les changements" className="hw-btn px-1.5">
              <option value="">Un seul enchaînement…</option>
              {TRANSITIONS.map((t) => <option key={t.key} value={t.key} title={t.hint}>{t.label}</option>)}
            </select>
          </>)}
          {row("Durée", (["short", "normal", "long", "xlong"] as const).map((b) => <button key={b} type="button" aria-pressed={val("blend", "normal") === b} onClick={() => set({ blend: b })} className={`hw-btn px-2 ${val("blend", "normal") === b ? "hw-btn-on" : ""}`}>{BLEND_LABEL[b]}</button>))}
          {row("Calage", <>
            {toggle("sync", true, "Sur les temps", "Le titre qui entre est calé sur le tempo de celui qui sort et démarre sur un temps")}
            {toggle("phrase", true, "Sur la mesure", "Il démarre sur une mesure (4 temps), pas seulement sur un temps")}
            {toggle("bassSwap", true, "Échange des basses", "Les graves du nouveau titre sont retenus, puis les deux graves changent de place au milieu du fondu")}
            {toggle("loudness", true, "Volumes égalisés", "Le titre qui entre est amené au volume de celui qui sort")}
            {toggle("keyFix", false, "Tonalité", "Transpose le titre qui entre d'un demi-ton quand les tonalités se heurtent")}
            {toggle("tails", true, "Freinage", "Sur une coupure, le titre qui sort freine comme un vinyle")}
          </>)}
          {row("Stems", (["off", "smooth", "punchy"] as const).map((s) => <button key={s} type="button" aria-pressed={val("stems", "punchy") === s} onClick={() => set({ stems: s })} className={`hw-btn px-2 ${val("stems", "punchy") === s ? "hw-btn-on" : ""}`} title={s === "off" ? "Jamais de technique sur les stems" : s === "smooth" ? "Les stems changent doucement" : "Les stems changent franchement"}>{s === "off" ? "Sans" : s === "smooth" ? "Souples" : "Vifs"}</button>))}
          {row("Force du DJ", ([1, 2, 3, 4, 5] as const).map((f) => <button key={f} type="button" aria-pressed={val("force", 3) === f} onClick={() => set({ force: f })} className={`hw-btn w-7 ${val("force", 3) === f ? "hw-btn-on" : ""}`} title="Combien le DJ ajoute d'effets et de mouvements : 1 presque rien, 5 à chaque changement">{f}</button>))}
          <div className="hw-group flex flex-col gap-1.5 p-2">
            <div className="hw-cap">Optimisé par la préparation (Prépa Remix)</div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={l.smartOut} onClick={() => setMixLaunch({ ...l, smartOut: !l.smartOut })} className={`hw-btn px-2 ${l.smartOut ? "hw-btn-on" : ""}`} title="Le fondu démarre jusqu'à 16 secondes plus tôt, sur la mesure où la voix du titre qui sort se tait : aucun mot coupé">Sortie sur un repos de la voix</button>
              <button type="button" aria-pressed={l.smartIn} onClick={() => setMixLaunch({ ...l, smartIn: !l.smartIn })} className={`hw-btn px-2 ${l.smartIn ? "hw-btn-on" : ""}`} title="Le titre qui entre démarre à sa première mesure où la musique est lancée (on saute le silence ou le souffle du début)">Entrée au premier passage utile</button>
            </div>
            <div className="text-[10px] text-neutral-400">Ne joue que pour les titres dont la lecture est faite (pastille « + remix » dans Préparation). Les autres se mixent comme d&apos;habitude.</div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
