"use client";
// Sequences and chords of an instrument, in one machine: by song, by step, by chord. What is read in the user's own songs is told apart from what is written in the manner of an album.
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { VstInstance } from "@/lib/audio/vstCore";
import { vstOf } from "@/lib/audio/vstCore";
import { bankOf, songRef, type Song } from "@/lib/audio/vstCuts";
import { drumVstOf } from "@/lib/audio/vstDrumCore";
import { wakeModule } from "@/lib/audio/vstFeed";
import { bare, DM_ALBUMS, type Role } from "@/lib/vstDepeche";
import { VST_GATE } from "@/lib/vstGate";
import { bestOfAll, idealsFor, ROLES } from "@/lib/vstIdeal";
import { presetsFor, VST_META, VST_PRESETS } from "@/lib/vstPresets";
import { ACW_SONGS, ideasOf, ownedOf, playReal, realIdeas, suiteName, type Idea, type Real, type Title } from "@/lib/vstSongs";
import { HwButton } from "../hw/HwButton";
import { tapeOf } from "@/lib/audio/midiTape";
import { ChordBar } from "./ChordBar";
import { MidiTab } from "./MidiTab";
import { Sequence, StopButton, useSongs } from "./vstTabs";
import "./seqDesk.css";

type Tab = "song" | "steps" | "chords" | "midi";
const TABS: [Tab, string][] = [["song", "Par chanson"], ["steps", "Les 16 pas"], ["chords", "Accords"], ["midi", "Fichier MIDI"]];
interface Pick { title: string; year: number } // year 0: another song of the user
let last: { tab: Tab; pick: Pick; year: number; on: string } = { tab: "song", pick: { title: "", year: 0 }, year: 0, on: "" }; // as it was left, for the next instrument
const plain = (s: string) => s.replace(/\.\w{2,4}$/, ""), clean = (s: string) => s.replace(/^(?:ACW|DM) · /, ""), album = (y: number) => DM_ALBUMS.find((a) => a.year === y)?.title ?? "";
const NONE: Song[] = [], MINE = -1, OWNED = -2;

export function SeqDesk({ v, engine, redo, tell, pc, write, setWrite, dropped }: { v: VstInstance; engine: DJEngine; redo: () => void; tell: (s: string) => void; pc: boolean; write: number; setWrite: (i: number) => void; dropped: { file: File; n: number } | null }) {
  const [tab, setTab] = useState<Tab>(last.tab), [pick, setPick] = useState<Pick>(last.pick), [year, setYear] = useState(last.year), [on, setOn] = useState(last.on), [q, setQ] = useState(""), [real, setReal] = useState<{ of: string; x: Real | null } | null>(null), [busy, setBusy] = useState("");
  const lib = useSongs(), mine = lib?.songs ?? NONE, owned = ownedOf(mine);
  const word = q.trim() && bare(q), titles = ACW_SONGS.filter((t) => (year === 0 || year === t.year || (year === OWNED && owned.get(t.title + t.year))) && (!word || bare(`${t.title} ${album(t.year)} ${t.year}`).includes(word))), others = year === MINE || year === 0 || word ? mine.filter((s) => !s.dm && (!word || bare(s.name).includes(word))).slice(0, 80) : [];
  const title: Title | undefined = ACW_SONGS.find((t) => t.title === pick.title && t.year === pick.year), song: Song | undefined = title ? owned.get(title.title + title.year) : mine.find((s) => plain(s.name) === pick.title), ideas = title ? ideasOf(v.vst, title) : [];
  const known = song && real?.of === song.hash ? real.x : null, idea = ideas.find((i) => i.pattern === on), alone = v.alone(), free = alone || v.sync === "free";
  useEffect(() => { last = { tab, pick, year, on }; }, [tab, pick, year, on]);
  const [took, setTook] = useState(0); if (dropped && dropped.n !== took) { setTook(dropped.n); setTab("midi"); } // a file let go on the instrument opens its tab
  const go = setTab;
  const light = setOn;
  const read = async (s: Song | undefined, bpm: number, make = false) => { if (!s) return; setBusy(s.hash); const x = await realIdeas(s, bpm, make).catch(() => null); setReal({ of: s.hash, x }); setBusy(""); };
  const choose = (p: Pick, s: Song | undefined, bpm: number) => { setPick(p); setOn(""); void read(s, bpm); };
  const play = (i: Idea, preset = v.ideal ? i.preset : undefined) => { light(i.pattern); v.playSequence({ pattern: i.pattern, preset, bpm: i.bpm }); if (v.drums) v.withBeat(v.drums, i.pattern); const s = VST_PRESETS.find((x) => x.id === preset); tell(`« ${i.label} », ${i.own ? `écrite autour de « ${i.song} »` : `à la manière de l'album ${album(i.year)}`}${s ? `, avec ${clean(s.name)}` : ", avec ton son"}.`); redo(); };
  const suite = (r: Real, l: number[], k: string) => { light(k); if (alone) { v.setFreeCamelot(r.camelot); v.setFreeBpm(r.bpm); } v.playProgression(l); tell(`Les accords ${suiteName(l, r.camelot)}, lus dans ton morceau.`); redo(); };
  const again = () => { if (v.seqOn) v.toggleSeq(); else if (tab === "song" && !on && ideas[0]) play(ideas[0]); else v.toggleSeq(); redo(); };
  const best = idea && bestOfAll(idea.pattern);
  const away = async () => { if (!idea || !best) return; const o = vstOf(engine, best.vst); v.stopAll(); await wakeModule(VST_GATE[best.vst], true); o.playSequence({ pattern: idea.pattern, preset: best.id, bpm: idea.bpm }); tell(`La séquence joue maintenant sur ${VST_META[best.vst].title}.`); redo(); };
  const rhythm = async () => { if (v.drums) v.withBeat(null); else { await wakeModule("vstdrum"); v.withBeat(drumVstOf(engine), idea?.pattern); } redo(); };
  const cut = async () => { // the sound itself, cut from the user's copy
    if (!song) return; setBusy("cut"); const cat = VST_PRESETS.find((x) => x.id === v.presetId)?.category ?? "";
    try { const r = await songRef(song), b = r && (await bankOf(r, cat === "Bass" ? "bass" : /^(Pad|Strings|Choir)$/.test(cat) ? "held" : "note")); if (b) { v.setSound(b); if (!v.seqOn) v.toggleSeq(); tell(`Joue avec les vraies notes de « ${r.name} ».`); } else tell("Pas assez de notes nettes dans ce morceau : le synthé garde son son."); } catch { tell("Ce morceau n'a pas pu être lu."); }
    setBusy(""); redo();
  };
  const tape = (t: string, y: number, s: Song | undefined, meta: string, bpm: number) => <li key={t + y}><button type="button" className={pick.title === t && pick.year === y ? "sd-tape on" : "sd-tape"} aria-pressed={pick.title === t && pick.year === y} onClick={() => choose({ title: t, year: y }, s, bpm)}><span className="sd-tape-year">{y || "à toi"}</span><span className="sd-tape-title">{t}</span><span className="sd-tape-meta">{meta}{s && <small>vraies notes</small>}</span></button></li>;
  const key = (id: string, label: string, under: string, act: () => void, hint = "") => <button key={id} type="button" title={hint} aria-pressed={on === id && v.seqOn} className={on === id && v.seqOn ? "sd-key sd-idea on" : "sd-key sd-idea"} onClick={act}><i className="sd-key-led" aria-hidden="true" /><span>{label}<small>{under}</small></span></button>;

  return (
    <section className="sd" aria-label="Séquences et accords">
      <header className="sd-bar">
        <h3 className="sd-plate">Séquences et accords</h3>
        <div className="sd-display">
          <p className="sd-disp-main"><span>{tab === "song" ? pick.title : tab === "steps" ? "Motif libre" : tab === "midi" ? tapeOf(v).score?.name ?? "Fichier MIDI" : "Accords"}</span>{idea && tab === "song" && <><span className="sd-sep">·</span><span>{idea.label}</span></>}</p>
          <p className="sd-disp-sub"><span>{`${v.bpm().toFixed(1)} BPM`}</span><span>{v.scaleInfo().label}</span><span>{alone ? "tempo libre" : "suit la platine"}</span></p>
          <div className="sd-leds" aria-hidden="true">{v.steps.map((s, i) => <i key={i} data-step={i} className={s.active ? "sd-led on" : "sd-led"} data-accent={s.accent ? "1" : undefined} />)}</div>
        </div>
        <div className="sd-ctl">
          <button type="button" className={v.seqOn ? "sd-key on" : "sd-key"} aria-pressed={v.seqOn} onClick={again}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d={v.seqOn ? "M2 1h3v10H2zM7 1h3v10H7z" : "M2 1l9 5-9 5z"} fill="currentColor" /></svg>{v.seqOn ? "Arrêter" : "Lancer"}</button>
          <StopButton stop={() => { v.stopAll(); redo(); }} />
          {free && <div className="sd-tempo"><HwButton label="− 1" title="Un battement par minute de moins" onClick={() => { v.setFreeBpm(Math.round(v.freeBpm) - 1); redo(); }} /><span className="sd-bpm">{Math.round(v.freeBpm)}</span><HwButton label="+ 1" title="Un battement par minute de plus" onClick={() => { v.setFreeBpm(Math.round(v.freeBpm) + 1); redo(); }} /></div>}
          <HwButton label="Son idéal" title="Allumé : chaque séquence arrive avec le son de cet instrument qui lui va le mieux. Éteint : elle garde le son en place" on={v.ideal} onClick={() => { v.setIdeal(!v.ideal); redo(); }} />
          <HwButton label="Rythme de l'album" title="La boîte à rythmes joue en même temps, avec le kit et un rythme de l'album" on={!!v.drums} onClick={() => void rhythm()} />
        </div>
      </header>
      <div className="sd-tabs" role="group" aria-label="Façon de jouer">{TABS.map(([t, lab]) => <button key={t} type="button" aria-pressed={tab === t} className={tab === t ? "sd-key sd-tabkey on" : "sd-key sd-tabkey"} onClick={() => go(t)}><i className="sd-key-led" aria-hidden="true" /><span>{lab}</span></button>)}</div>
      {tab === "song" && <div className="sd-songs">
        <div className="sd-rack">
          <input className="sd-search" type="search" value={q} placeholder="Chercher un titre, un album" aria-label="Chercher une chanson" onChange={(e) => setQ(e.target.value)} />
          <div className="sd-years" role="group" aria-label="Années">{([[0, "Toutes"], [MINE, "Mes morceaux"], [OWNED, "DM, vraies notes"]] as const).map(([y, t]) => <button key={y} type="button" className={year === y ? "sd-year on" : "sd-year"} aria-pressed={year === y} onClick={() => { setYear(y); }}>{t}</button>)}{DM_ALBUMS.map((a) => <button key={a.year} type="button" title={a.title} className={year === a.year ? "sd-year on" : "sd-year"} aria-pressed={year === a.year} onClick={() => { setYear(a.year); }}>{a.year}</button>)}</div>
          <ul className="sd-tapes" aria-label="Chansons">{others.map((s) => tape(plain(s.name), 0, s, "", 0))}{year !== MINE && titles.map((t) => tape(t.title, t.year, owned.get(t.title + t.year), t.sure ? `${t.bpm} BPM` : `environ ${t.bpm} BPM`, t.bpm))}{!titles.length && !others.length && <li className="sd-note">Aucun titre de ce nom.</li>}</ul>
        </div>
        <div className="sd-sheet">
          <h4 className="sd-cur">{pick.title || "Choisis une chanson dans la liste"}</h4><p className="sd-cur-meta">{!pick.title ? "Ses basses, ses mélodies et ses accords viendront ici." : title ? `${album(title.year)}, ${title.year}` : "Un de tes morceaux"}</p>
          {song ? <div className="sd-real"><b>Lu dans ton morceau</b>
            {known ? <>{!!known.suites.length && <div className="sd-group"><span className="sd-group-lab">Ses accords</span><div className="sd-group-keys">{known.suites.map((s, i) => key(`s${i}`, suiteName(s.degrees, known.camelot), `${s.times} fois dans le morceau`, () => suite(known, s.degrees, `s${i}`)))}</div></div>}
              {!!known.lines.length && <div className="sd-group"><span className="sd-group-lab">Ses lignes</span><div className="sd-group-keys">{known.lines.map((l) => key(l.label, l.label, `${l.times} fois`, () => { light(l.label); playReal(v, known, l); tell(`${l.label} de « ${pick.title} », dans sa tonalité et à son tempo.`); redo(); }))}</div></div>}
              {!known.suites.length && !known.lines.length && <p className="sd-note">Aucun passage assez régulier pour tenir dans seize pas.</p>}</>
              : busy === song.hash ? <p className="sd-note">Je lis ses notes… (une à trois minutes la première fois)</p> : real?.of === song.hash ? <div className="sd-tools"><HwButton label="Lire ses notes maintenant" title="Une à trois minutes, une seule fois" disabled={!!busy} onClick={() => void read(song, title?.bpm ?? 0, true)} /><p className="sd-note">Ses notes manquent. Si rien ne vient, sa tonalité ou son tempo manque : passe-le dans Préparation.</p></div> : <HwButton label="Lire ses vraies séquences" onClick={() => void read(song, title?.bpm ?? 0)} />}
            <div className="sd-tools"><HwButton label={busy === "cut" ? "Je découpe…" : "Jouer avec son vrai son"} title="Le clavier et la séquence prennent les notes découpées dans ton morceau" disabled={!!busy} onClick={() => void cut()} />{v.sound && <HwButton label="Revenir au synthé" onClick={() => { v.setSound(null); redo(); }} />}</div></div>
            : title && <p className="sd-note">Tu n&apos;as pas ce titre avec ses stems : voici des séquences écrites à la manière de l&apos;album. Prépare ta copie du titre pour avoir ses vraies notes et ses vrais accords.</p>}
          <div className="sd-groups">{(ROLES as [Role, string][]).map(([r, lab]) => { const l = ideas.filter((i) => i.role === r); return l.length > 0 && <div className="sd-group" key={r}><span className="sd-group-lab">{lab}</span><div className="sd-group-keys">{l.map((i) => key(i.pattern, i.label, i.own ? "pour ce titre" : i.sound, () => play(i), `Son idéal : ${i.sound}`))}</div></div>; })}</div>
          {idea && <div className="sd-tools" role="group" aria-label="Sons qui vont à cette séquence"><span className="sd-group-lab">Autres sons</span>{idealsFor(idea.pattern, presetsFor(v.vst)).slice(0, 5).map((s) => <HwButton key={s.id} label={clean(s.name)} on={v.presetId === s.id && !v.sound} onClick={() => play(idea, s.id)} />)}{best && best.vst !== v.vst && <HwButton label={`Jouer sur ${VST_META[best.vst].title}`} title={`${clean(best.name)} : le son de toute la collection qui va le mieux`} onClick={() => void away()} />}</div>}
        </div>
      </div>}
      {tab === "steps" && <div className="sd-panel"><div className="sd-tools"><HwButton label="Écrire la basse du morceau" title="Lit la basse du morceau sur la platine, à cet endroit" onClick={() => { tell(v.captureStem("bass")); redo(); }} /><HwButton label="Écrire sa mélodie" title="Lit la mélodie du morceau sur la platine, à cet endroit" onClick={() => { tell(v.captureStem("melody")); redo(); }} /></div><Sequence v={v} redo={redo} tell={tell} write={write} setWrite={setWrite} /></div>}
      {tab === "chords" && <div className="sd-panel"><ChordBar v={v} redo={redo} pc={pc} tell={tell} /></div>}
      {tab === "midi" && <MidiTab v={v} redo={redo} tell={tell} dropped={dropped} />}
    </section>
  );
}
