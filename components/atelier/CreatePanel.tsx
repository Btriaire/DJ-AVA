"use client";
// Créer: describe a sound, a music model of this Mac makes it (AudioCraft or ACE-Step) and it opens in the Atelier.
import { useEffect, useState } from "react";
import { create, extract, stopCreation, useMusicGen } from "@/lib/musicGenClient";
import { CHIPS, ENGINES, keyWords, promptOf, waitText, type GenEngine } from "@/lib/musicGenPlan";
import type { WorkSample } from "@/lib/atelier/types";

// the choices stay: the panel folds away each time a sound opens, and the next try starts from them
let last = { engine: "musicgen" as GenEngine, words: ["techno"], text: "", lyrics: "", language: "fr", seconds: 10, bpm: 125, like: true, strength: 0.5 };

export function CreatePanel({ cur, color, onOpenBytes }: { cur: WorkSample | null; color: string; onOpenBytes: (name: string, bytes: ArrayBuffer, info?: { label: string; value: string }[]) => Promise<void> }) {
  const [engine, setEngine] = useState(last.engine);
  const [words, setWords] = useState<string[]>(last.words);
  const [text, setText] = useState(last.text);
  const [lyrics, setLyrics] = useState(last.lyrics);
  const [language, setLanguage] = useState(last.language);
  const [seconds, setSeconds] = useState(last.seconds);
  const [bpm, setBpm] = useState(last.bpm);
  const [like, setLike] = useState(last.like); // tempo and key of the open sound
  const [from, setFrom] = useState(false);
  const [strength, setStrength] = useState(last.strength);
  const gen = useMusicGen("atelier", (d) => void onOpenBytes(d.name, d.bytes, [{ label: "Créé par", value: d.name.split(" · ")[0] }]));
  useEffect(() => { last = { engine, words, text, lyrics, language, seconds, bpm, like, strength }; });

  const E = ENGINES[engine], ready = gen.installed?.[engine] ?? false, prompt = promptOf(words, text);
  const tempo = like && cur?.bpm ? Math.round(cur.bpm) : bpm, key = like && cur ? keyWords(cur.key) : "";
  const pick = (e: GenEngine) => { setEngine(e); setSeconds(ENGINES[e].lengths[1]); };
  const toggle = (w: string) => setWords((v) => (v.includes(w) ? v.filter((x) => x !== w) : [...v, w]));

  const go = () => {
    const dur = cur?.buf.duration ?? 0;
    // AudioCraft goes on from the last ten seconds; ACE-Step remakes the beginning, at the length asked
    const source = from && cur && E.from ? (engine === "ace" ? extract(cur.buf, 0, Math.min(dur, seconds)) : extract(cur.buf, dur - 10, dur)) : null;
    void create("atelier", `${E.name} · ${prompt.slice(0, 40)}`, { engine, prompt, lyrics: engine !== "musicgen" ? lyrics : "", language, bpm: tempo, key, seconds, strength }, source);
  };

  const on = (v: boolean) => `hw-btn px-2 py-1 text-[11px] font-bold ${v ? "hw-btn-on" : ""}`, led = { ["--led" as string]: color };
  const label = "w-16 shrink-0 text-[11px] font-bold text-neutral-300";
  return (
    <div className="atl-create flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className={label}>Moteur</span>
        {(["musicgen", "ace"] as GenEngine[]).map((e) => <button key={e} className={on(engine === e)} style={led} aria-pressed={engine === e} disabled={gen.busy} onClick={() => pick(e)}>{ENGINES[e].name}</button>)}
        <span className="text-[11px] text-neutral-300">{E.what}</span>
      </div>
      {CHIPS.map(([group, list]) => (
        <div key={group} className="flex flex-wrap items-center gap-1">
          <span className={label}>{group}</span>
          {list.map(([fr, en]) => <button key={en} className={on(words.includes(en))} style={led} aria-pressed={words.includes(en)} onClick={() => toggle(en)}>{fr}</button>)}
        </div>
      ))}
      <input className="prep-input px-2 py-1.5 text-[12px]" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Précise le son" placeholder="Précise si tu veux (en anglais, c'est mieux compris) : rolling bass, vinyl crackle…" />
      {engine !== "musicgen" && (
        <div className="flex flex-wrap items-start gap-1">
          <textarea className="prep-input min-w-[240px] flex-1 px-2 py-1.5 text-[12px]" rows={3} value={lyrics} maxLength={2000} onChange={(e) => setLyrics(e.target.value)} aria-label="Paroles à chanter" placeholder="Paroles à chanter (vide = sans voix)" />
          <select className="prep-input px-2 py-1.5 text-[12px]" value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Langue des paroles">
            {[["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["it", "Italien"], ["de", "Allemand"], ["pt", "Portugais"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <span className={label}>Durée</span>
        {E.lengths.map((s) => <button key={s} className={on(seconds === s)} style={led} aria-pressed={seconds === s} onClick={() => setSeconds(s)}>{s} s</button>)}
        <span className="ml-3 text-[11px] font-bold text-neutral-300">Tempo</span>
        <input type="number" min={60} max={200} className="prep-input w-16 px-2 py-1 text-[12px]" value={tempo} disabled={like && !!cur?.bpm} aria-label="Tempo" onChange={(e) => setBpm(Math.min(300, Math.max(0, +e.target.value || 0)))} />
        {cur && <button className={on(like)} style={led} aria-pressed={like} onClick={() => setLike((v) => !v)} title="Demande le tempo et la tonalité du son ouvert dans l'Atelier">Tempo et tonalité du son ouvert{key ? ` (${cur.key})` : ""}</button>}
        {cur && E.from && <button className={on(from)} style={led} aria-pressed={from} onClick={() => setFrom((v) => !v)} title={engine === "ace" ? `Refait le début de « ${cur.name} » dans le style demandé` : `Repart des dix dernières secondes de « ${cur.name} »`}>{E.from}</button>}
      </div>
      {engine === "ace" && from && cur && (
        <label className="flex items-center gap-2 text-[11px] text-neutral-300">
          <span className={label}>Fidélité</span>
          <input type="range" min={0.1} max={0.8} step={0.05} style={{ ["--cap-ink" as string]: color }} value={strength} onChange={(e) => setStrength(+e.target.value)} aria-label="Fidélité au son ouvert" />
          {strength < 0.3 ? "libre" : strength < 0.5 ? "reconnaissable" : strength < 0.65 ? "très reconnaissable" : "presque pareil"}
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {gen.mine
          ? <button className="hw-btn px-4" onClick={stopCreation}>Arrêter</button>
          : <button className="hw-btn hw-btn-on px-4" style={led} disabled={!ready || !prompt || gen.busy} onClick={go}>Créer</button>}
        {gen.mine && <div className="hw-recess h-3 min-w-[160px] flex-1 overflow-hidden" role="progressbar" aria-label="Création" aria-valuemin={0} aria-valuemax={100} aria-valuenow={gen.pct}><div className="h-full" style={{ width: `${gen.pct}%`, background: color }} /></div>}
        <span role="status" className="text-[11px] text-neutral-300">
          {gen.mine ? (gen.pct ? `${gen.pct} %` : "Le moteur se prépare…") : gen.busy ? "Une création est déjà en cours." : gen.msg || (gen.installed && !ready ? "Ce moteur n'est pas installé sur ce Mac." : `Environ ${waitText(engine, seconds)} de calcul, puis le son s'ouvre dans l'Atelier.`)}
        </span>
      </div>
      {engine === "musicgen" && <p className="text-[11px] text-neutral-300">Le modèle MusicGen est réservé à un usage non commercial.</p>}
    </div>
  );
}
