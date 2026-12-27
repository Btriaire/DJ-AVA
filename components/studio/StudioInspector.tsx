"use client";
// The tools of the studio: write a song, change the open one, restyle its stems, add sounds.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { loadLibrary } from "@/lib/library";
import type { Ask } from "@/lib/musicGenClient";
import { CHIPS, ENGINES, minutes, promptOf, REMAKE_MAX, remakeWait, singSeconds, SONG_MAX, studioWait, type GenEngine, type StudioAsk, type StudioOp } from "@/lib/musicGenPlan";
import { keyOf, presetsOf } from "@/lib/musicGenPresets";
import type { Play, Voice } from "@/lib/studioMelody";
import { ring, surfaceLevels, type Song } from "@/lib/studioSong";
import { clock, FR, KEYS, keyFr, LANGS, REMIX } from "../jam/made";
import type { FxKind } from "@/lib/studioFx";
import { StudioRemix } from "./StudioRemix";
import { StudioLive } from "./StudioLive";
import type { LiveMusic } from "@/lib/liveMusic";
import type { Cycle, Track } from "./StudioTimeline";

export type Use = Record<string, "in" | "keep" | "out">; // what a new song does with each instrument of the open one
export type StudioAct = { do: "studio"; plan: Ask } | { do: "separate"; six: boolean } | { do: "remake"; style: string; name: string; near: number; parts: string[] } | { do: "inspire"; plan: Ask; title: string; use: Use } | { do: "fx"; kind: FxKind; amount: number; ids: string[] } | { do: "undo" } | { do: "loop"; name: string; prompt: string; seconds: number; follow: boolean } | { do: "melody"; play: Play; voice: Voice; name: string } | { do: "bounce" | "crop" | "without" | "twice" | "live" };
interface Props { song: Song | null; tracks: Track[]; total: number; head: number; cycle: Cycle | null; encoder: boolean; stems: boolean[]; busy: boolean; canUndo: boolean; live: LiveMusic; installed: Record<GenEngine, boolean> | null; onAct: (a: StudioAct) => void; onLevels: (gains: number[]) => void; onRedo: (ids: string[]) => void; onWords: (p: { style?: string; lyrics?: string }) => void }

const SAVE = "djsynth.acemusic.v1", PARTS = [["[Intro]", "Intro"], ["[Verse]", "Couplet"], ["[Chorus]", "Refrain"], ["[Bridge]", "Pont"], ["[Outro]", "Fin"]];
const START = { title: "", style: "house", moods: [] as string[], text: "", voice: "", lyrics: "", language: "fr", seconds: 30, bpm: 124, camelot: "", count: 1, wild: 1, score: false, near: 0.5, long: 60 };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const read = (): typeof START => { try { return { ...START, ...JSON.parse(localStorage.getItem(SAVE) ?? "{}") }; } catch { return START; } };
const NOTHING: Omit<StudioAsk, "op" | "title"> = { song: "", from: 0, to: 0, length: 0, strength: 0.5, count: 1, score: false, wild: 1, semitones: 0 };
const STEMS = [["drums", "Batterie"], ["bass", "Basse"], ["other", "Autres"], ["vocals", "Voix"]] as const;
function Parts({ label, all, options, value, onChange }: { label: string; all: string; options: readonly (readonly [string, string])[]; value: string[]; onChange: (v: string[]) => void }) {
  return <div className="lg-pick" role="group" aria-label={label}><b>{label}</b><div><button type="button" className="hw-btn" aria-pressed={!value.length} onClick={() => onChange([])}>{all}</button>{options.map(([v, l]) => <button key={v} type="button" className="hw-btn" aria-pressed={value.includes(v)} onClick={() => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])}>{l}</button>)}</div></div>;
}
type Tab = "create" | "remix" | "edit" | "stems" | "craft" | "melody" | "live";
const last: { tab: Tab } = { tab: "create" }; // another song opened: the same tools stay in hand
const keepTab = (t: Tab) => { last.tab = t; };

export function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return <div className="lg-pick" role="group" aria-label={label}><b>{label}</b><div>{options.map(([v, l]) => <button key={v} type="button" className="hw-btn" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div></div>;
}
const Go = ({ children, wait, off, onClick }: { children: ReactNode; wait?: string; off: boolean; onClick: () => void }) => <button type="button" className="hw-go lg-go" disabled={off} onClick={onClick}>{children}{wait && <small>environ {wait}</small>}</button>;

function Lyrics({ value, onChange, rows }: { value: string; onChange: (v: string) => void; rows: number }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const part = (tag: string) => {
    const at = box.current?.selectionStart ?? value.length, before = value.slice(0, at).trimEnd(), top = `${before}${before ? "\n\n" : ""}${tag}\n`;
    flushSync(() => onChange(top + value.slice(at).trimStart())); // at once: a space typed too early would press the button again
    box.current?.focus(); box.current?.setSelectionRange(top.length, top.length);
  };
  return (
    <div className="lg-words">
      <div className="lg-chips" role="group" aria-label="Ajouter une partie">{PARTS.map(([tag, fr]) => <button key={tag} type="button" className="hw-btn" onClick={() => part(tag)}>+ {fr}</button>)}</div>
      <textarea ref={box} className="prep-input lg-field" rows={rows} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Paroles" placeholder={"[Verse]\nLes paroles du couplet\n\n[Chorus]\nCelles du refrain"} />
    </div>
  );
}

function Create({ song, total, cycle, busy, installed, onAct }: Props) {
  const [f, setF] = useState(read), put = (p: Partial<typeof START>) => setF((v) => ({ ...v, ...p })), presets = useMemo(() => { const l = loadLibrary(); return presetsOf(l.playlists, l.tracks); }, []);
  useEffect(() => { try { localStorage.setItem(SAVE, JSON.stringify(f)); } catch { /* full: the form still works */ } }, [f]); // words take time to write: they are never lost
  const [use, setUse] = useState<Use>({ drums: "in", bass: "in", other: "in", vocals: "in" }), at = cycle?.a ?? 0, room = Math.min(REMAKE_MAX, Math.floor((cycle?.b ?? total) - at)), near = song ? f.near : -2, from = near >= 0, mood = near === -1, len = from ? Math.min(room, f.long || room) : f.seconds, allKept = from && !Object.values(use).includes("in"), ready = (from ? installed?.ace : installed?.flash) ?? false, bpm = song && near > -2 ? song.bpm : f.bpm, key = song && near > -2 ? song.key : keyOf(f.camelot);
  const sing = f.voice ? singSeconds(f.lyrics) : 0, missing = f.voice && !sing ? "Écris des paroles, ou choisis « Sans voix »." : "", ask: StudioAsk = { ...NOTHING, op: "new", title: f.title.trim() || (FR.get(f.style) ?? "Chanson"), count: f.count, wild: f.wild, score: f.score };
  const words = promptOf([f.style, ...f.moods, f.voice, mood && song ? song.style : ""].filter(Boolean), f.text);
  const go = () => from ? onAct({ do: "inspire", title: f.title.trim(), use, plan: { engine: "ace", prompt: words, lyrics: f.voice ? f.lyrics : "", language: f.voice ? f.language : "unknown", bpm, key, seconds: len, strength: near } }) : onAct({ do: "studio", plan: { engine: "flash", prompt: words, lyrics: f.voice ? f.lyrics : "", language: f.voice ? f.language : "unknown", bpm, key, seconds: f.seconds, strength: 0, studio: ask } });
  return (
    <>
      {song && <div className="lg-from">
        <Pick label={`S'inspirer de « ${song.title} »`} value={f.near} options={[[-2, "Non"], [-1, "Tempo et tonalité"], [0.12, "Un peu"], [0.35, "Fortement"], [0.5, "Très fortement"], [0.7, "Presque pareil"]]} onChange={(v) => put({ near: v })} />
        {from && <><div className="lg-use">{STEMS.map(([id, name]) => <div key={id} role="group" aria-label={name}><b>{name}</b>{([["keep", "Garder"], ["in", "S'inspirer"], ["out", "Sans"]] as const).map(([v, l]) => <button key={v} type="button" className="hw-btn" aria-pressed={use[id] === v} onClick={() => setUse({ ...use, [id]: v })}>{l}</button>)}</div>)}</div>
          <p className="lg-note">{near < 0.3 ? "On devine à peine le morceau." : near < 0.5 ? "On reconnaît le morceau, dans le nouveau style." : near < 0.6 ? "Le morceau est très reconnaissable, le style le colore." : "Presque le même morceau."} « Garder » remet le vrai son dans la nouvelle chanson.</p></>}
      </div>}
      {presets.length > 0 && <select className="prep-input lg-field" value="" aria-label="Partir d'une playlist" onChange={(e) => { const p = presets.find((x) => x.id === e.target.value); if (p) put({ style: p.words[0] ?? f.style, moods: p.words.slice(1), bpm: p.bpm || f.bpm, camelot: p.camelot }); }}><option value="">Partir d&apos;une playlist…</option>{presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      <Pick label="Style" value={f.style} options={REMIX.map(([en, fr]) => [en, fr] as const)} onChange={(style) => put({ style })} />
      <div className="lg-pick" role="group" aria-label="Humeur"><b>Humeur</b><div>{CHIPS[2][1].map(([fr, en]) => <button key={en} type="button" className="hw-btn" aria-pressed={f.moods.includes(en)} onClick={() => put({ moods: f.moods.includes(en) ? f.moods.filter((x) => x !== en) : [...f.moods, en] })}>{fr}</button>)}</div></div>
      <input className="prep-input lg-field" value={f.text} maxLength={300} onChange={(e) => put({ text: e.target.value })} aria-label="Précise en quelques mots" placeholder="Détails, plutôt en anglais : rolling bass, brass…" />
      <Pick label="Voix" value={f.voice} options={[["", "Sans voix"], ["female vocals", "Féminine"], ["male vocals", "Masculine"], ["male and female duet", "Duo"]]} onChange={(voice) => put({ voice })} />
      {f.voice && <><Lyrics value={f.lyrics} rows={8} onChange={(lyrics) => put({ lyrics })} /><label className="lg-line">Langue <select className="prep-input lg-field" value={f.language} onChange={(e) => put({ language: e.target.value })}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></>}
      {sing > len && <p className="lg-note" role="note">Ces paroles demandent environ {sing} s de chant, pour un morceau de {mmss(len)} : allonge la durée, ou raccourcis le texte.</p>}
      {from ? <Pick label={cycle ? "Durée (dans le passage choisi)" : "Durée"} value={f.long} options={[[30, "0:30"], [60, "1:00"], [120, "2:00"], [0, `Tout (${mmss(room)})`]]} onChange={(long) => put({ long })} /> : <Pick label="Durée" value={f.seconds} options={ENGINES.flash.lengths.map((s) => [s, clock(s)] as const)} onChange={(seconds) => put({ seconds })} />}
      {near > -2 ? <p className="lg-note">Tempo et tonalité du morceau : {song!.bpm || "?"} BPM{song!.key ? `, ${song!.key.replace(" minor", " mineur").replace(" major", " majeur")}` : ""}.</p> : <div className="lg-pair"><label>Tempo <input className="prep-input lg-field" type="number" min={60} max={200} value={f.bpm} onChange={(e) => put({ bpm: Math.max(0, Math.min(300, +e.target.value || 0)) })} /></label><label>Tonalité <select className="prep-input lg-field" value={f.camelot} onChange={(e) => put({ camelot: e.target.value })}><option value="">Libre</option>{KEYS.map((k) => <option key={k} value={k}>{keyFr(k)}</option>)}</select></label></div>}
      <input className="prep-input lg-field" value={f.title} maxLength={60} onChange={(e) => put({ title: e.target.value })} aria-label="Titre de la chanson" placeholder="Titre (facultatif)" />
      {!from && <details><summary>Options avancées</summary>
        <Pick label="Versions" value={f.count} options={[[1, "Une"], [2, "Deux au choix"]]} onChange={(count) => put({ count })} />
        <Pick label="Audace" value={f.wild} options={[[0.8, "Sage"], [1, "Normale"], [1.2, "Audacieuse"]]} onChange={(wild) => put({ wild })} />
        <label className="lg-check"><input type="checkbox" checked={f.score} onChange={(e) => put({ score: e.target.checked })} /> Écrire la partition (plus long, permet d&apos;en faire une reprise)</label>
      </details>}
      {from && len < 10 && <p className="lg-note lg-warn">Choisis un passage d&apos;au moins 10 secondes.</p>}
      {allKept && <p className="lg-note lg-warn">Laisse au moins un instrument sur « S&apos;inspirer ».</p>}
      {missing && <p className="lg-note">{missing}</p>}
      <Go off={busy || !ready || !!missing || allKept || (from && len < 10)} wait={minutes(from ? remakeWait(len) : studioWait(ask, f.seconds))} onClick={go}>{from ? "Créer à partir du morceau" : "Créer"}</Go>
      {!ready && <p className="lg-note">{from ? "ACE-Step" : "ACE Music"} n&apos;est pas installé sur ce Mac.</p>}
    </>
  );
}

type Op = StudioOp | "crop" | "cut" | "insert";
const TOOLS: [Op, string][] = [["extend", "Prolonger"], ["replace", "Refaire"], ["cut", "Couper"], ["crop", "Garder"], ["vary", "Varier"], ["cover", "Reprise"]];

function Edit({ song, tracks, head, cycle, encoder, busy, onAct, onWords }: Props & { song: Song }) {
  const [op, setOp] = useState<Op>("extend"), [style, setStyle] = useState(song.style), [words, setWords] = useState(song.lyrics), [more, setMore] = useState(30), [near, setNear] = useState(0.5), [tone, setTone] = useState(0), [here, setHere] = useState(false);
  const plain = tracks.every((t) => !t.free && !t.mute && !t.solo && t.gain === 1), at = here && head >= 1 && head < song.seconds ? head : song.seconds, writes = op === "extend" || op === "replace" || op === "insert", needs = op !== "crop" && op !== "cut", analysed = (song.editable && plain) || !needs;
  const ask: StudioAsk = { ...NOTHING, song: song.id, op: op === "insert" ? "replace" : op === "crop" || op === "cut" ? "vary" : op, title: `${song.title} · ${{ extend: "prolongé", replace: "refait", insert: "ajout", cut: "coupé", vary: "variante", cover: "reprise", crop: "", new: "", encode: "" }[op]}`.slice(0, 80), from: op === "extend" ? at : op === "insert" ? head : cycle?.a ?? 0, to: op === "insert" ? head : cycle?.b ?? 0, length: op === "extend" || op === "insert" ? more : op === "replace" && cycle ? cycle.b - cycle.a : 0, strength: near, semitones: tone };
  const missing = (op === "replace" || op === "cut" || op === "crop") && !cycle ? "Glisse sur la règle pour choisir le passage."
    : (op === "replace" && cycle!.a < 1) || (op === "insert" && head < 1) ? "Il faut au moins une seconde de musique avant : le moteur continue ce qu'il entend."
    : op === "extend" && at + more > SONG_MAX ? "Une chanson dure cinq minutes au plus."
    : op === "cover" && !song.score ? "La reprise demande une chanson créée avec « Écrire la partition » (options avancées). Pour un autre morceau, utilise l'onglet Stems."
    : needs && !plain && !encoder ? "Enregistre d'abord le mixage (onglet Stems)." : "";
  const run = (a: StudioAsk) => onAct({ do: "studio", plan: { engine: "flash", prompt: style.trim() || song.style || "music", lyrics: words, language: /^[a-z]{2}$/.test(song.language) ? song.language : "unknown", bpm: song.bpm, key: song.key, seconds: Math.max(30, Math.round(song.seconds)), strength: 0, studio: a } });
  const go = () => {
    if (op === "crop") return onAct({ do: "crop" });
    if (op === "cut") return onAct({ do: "without" });
    run(ask);
  };
  return (
    <>
      <div className="lg-tools" role="group" aria-label="Outil">{[...TOOLS.slice(0, 2), ["insert", "Insérer"] as const, ...TOOLS.slice(2)].map(([k, l]) => <button key={k} type="button" className="hw-btn" aria-pressed={op === k} onClick={() => setOp(k)}>{l}</button>)}</div>
      <p className="lg-note">{{ extend: "Écrit la suite de la chanson.", replace: "Réécrit le passage choisi et garde le reste.", insert: "Ajoute de la musique à la tête de lecture.", cut: "Enlève le passage et recolle les bords.", crop: "Garde seulement le passage choisi.", vary: "Rejoue la même chanson, avec un autre son.", cover: "Même mélodie et mêmes accords, dans un autre style.", new: "", encode: "" }[op]}</p>
      {needs && <label className="lg-stack">Style <input className="prep-input lg-field" value={style} maxLength={400} placeholder="techno, dark, female vocals…" onChange={(e) => setStyle(e.target.value)} onBlur={() => { if (style !== song.style) onWords({ style }); }} /></label>}
      {op === "extend" && <><Pick label="Repartir" value={here ? 1 : 0} options={[[0, "De la fin"], [1, `De la tête (${Math.floor(head / 60)}:${String(Math.floor(head % 60)).padStart(2, "0")})`]]} onChange={(v) => setHere(v === 1)} /><Pick label="Ajouter" value={more} options={[[15, "15 s"], [30, "30 s"], [60, "1 min"]]} onChange={setMore} /></>}
      {op === "insert" && <Pick label="Ajouter" value={more} options={[[5, "5 s"], [10, "10 s"], [15, "15 s"], [30, "30 s"]]} onChange={setMore} />}
      {op === "vary" && <Pick label="Ressemblance" value={near} options={[[0.3, "Proche"], [0.5, "Moyenne"], [0.9, "Libre"]]} onChange={setNear} />}
      {op === "cover" && <Pick label="Hauteur" value={tone} options={[[-5, "Plus grave"], [0, "Pareille"], [5, "Plus aiguë"]]} onChange={setTone} />}
      {(writes || op === "cover") && <><Lyrics value={words} rows={6} onChange={setWords} /><p className="lg-note">Change les paroles du passage à écrire. Vide : sans voix.</p></>}
      {missing && <p className="lg-note lg-warn">{missing}</p>}
      {!analysed && encoder && !missing && <p className="lg-note">{plain ? "ACE Music écoute d'abord ce vrai morceau, une seule fois" : "Ton mixage est enregistré, puis ACE Music l'écoute"} : environ {minutes(studioWait({ ...ask, op: "encode" }, song.seconds))} de plus. Cette analyse est réservée à un usage personnel.</p>}
      {!analysed && !encoder && <p className="lg-note lg-warn">L&apos;extension « encodeur audio » d&apos;ACE Music n&apos;est pas installée.</p>}
      {(analysed || encoder) && <Go off={busy || !!missing} wait={needs ? minutes(studioWait(ask, op === "extend" ? at + more : song.seconds)) : undefined} onClick={go}>{op === "insert" ? "Insérer" : op === "crop" ? "Garder ce passage" : op === "replace" ? "Refaire le passage" : op === "cut" ? "Couper le passage" : TOOLS.find(([k]) => k === op)?.[1]}</Go>}
    </>
  );
}

// one point per name around the pad; the nearer the finger, the more of it
export function Surface({ nodes, from = { x: 50, y: 50 }, onLevels }: { nodes: { id: string; name: string; hue: number }[]; from?: { x: number; y: number }; onLevels: (levels: number[], at: { x: number; y: number }) => void }) {
  const [at, setAt] = useState(from), places = ring(nodes.length);
  const go = (x: number, y: number) => { const p = { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) }; setAt(p); onLevels(surfaceLevels(p, places), p); };
  const point = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); go(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); };
  return (
    <button type="button" className="lg-surface" aria-label="Surface de mélange : flèches pour déplacer le point" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e); }} onPointerMove={(e) => { if (e.buttons) point(e); }}
      onKeyDown={(e) => { const d = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); go(at.x + d[0], at.y + d[1]); } }}>
      {nodes.map((t, i) => <span key={t.id} style={{ left: `${places[i].x}%`, top: `${places[i].y}%`, "--h": t.hue } as CSSProperties}>{t.name}</span>)}
      <i style={{ left: `${at.x}%`, top: `${at.y}%` }} />
    </button>
  );
}

function Stems({ tracks, total, cycle, stems, busy, installed, onAct, onLevels, onRedo }: Props) {
  const [style, setStyle] = useState("techno"), [text, setText] = useState(""), [near, setNear] = useState(0.35), [want, setWant] = useState<string[]>(["drums"]), split = tracks.some((t) => t.stem), marked = tracks.filter((t) => t.redo).map((t) => t.id), redo = split || marked.length ? marked : want, len = Math.min(REMAKE_MAX, Math.floor(cycle ? cycle.b - cycle.a : total));
  return (
    <>
      <h4>1. Séparer</h4>
      {split ? <p className="lg-note">Les stems sont sur leurs pistes : M coupe, S isole, le curseur règle le volume.</p> : <><p className="lg-note">{stems.length ? "Les stems de ce morceau existent déjà : ils s'ouvrent sans nouveau calcul." : cycle ? "Seul le passage choisi sera séparé." : "Tout le morceau sera séparé. Choisis un passage sur la règle pour aller plus vite."}</p><div className="lg-row"><button type="button" className="hw-btn lg-key" disabled={busy} onClick={() => onAct({ do: "separate", six: false })}>4 stems{stems.length ? " (prêts)" : ""}</button><button type="button" className="hw-btn lg-key" disabled={busy} onClick={() => onAct({ do: "separate", six: true })}>6 stems ({stems.includes(true) ? "prêts" : stems.length ? "à calculer" : "guitare, piano"})</button></div></>}
      <h4>2. Refaire dans un autre style</h4>
      <Parts label="Quoi refaire" all={split ? "Tout ce qui s'entend" : "Tout le morceau"} options={split ? tracks.filter((t) => t.id !== "rest").map((t) => [t.id, t.name] as const) : STEMS} value={redo.filter((x) => split || x !== "song")} onChange={(v) => { onRedo(split ? v : []); if (!split) setWant(v); }} />
      <p className="lg-note">{redo.length ? "Le reste du morceau ne change pas." : ""}{split || marked.length || !redo.length ? "" : " Les stems s'ouvrent tout seuls."}{len > 120 ? " Pour aller plus vite, choisis un passage sur la règle." : ""}</p>
      <Pick label="Style" value={style} options={REMIX.map(([en, fr]) => [en, fr] as const)} onChange={setStyle} />
      <input className="prep-input lg-field" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Détails du nouveau style" placeholder="Détails, plutôt en anglais" />
      <Pick label="Ressemblance" value={near} options={[[0.12, "Libre"], [0.35, "Reconnaissable"], [0.5, "Proche"], [0.7, "Presque pareil"]]} onChange={setNear} />
      {len < 10 && <p className="lg-note lg-warn">Choisis un passage d&apos;au moins 10 secondes.</p>}
      <Go off={busy || len < 10 || !installed?.ace} wait={minutes(remakeWait(len))} onClick={() => onAct({ do: "remake", style: promptOf([style], text), name: FR.get(style) ?? style, near, parts: redo })}>Refaire {len >= 10 ? mmss(len) : ""}</Go>
      {tracks.length > 1 && <><h4>Mélanger en glissant</h4><p className="lg-note">Plus le point est près d&apos;une piste, plus elle est forte. Essaie pendant la lecture.</p><Surface key={tracks.length} nodes={tracks} onLevels={onLevels} /></>}
      <h4>3. Garder le résultat</h4>
      <button type="button" className="hw-btn lg-key" disabled={busy} onClick={() => onAct({ do: "bounce" })}>Enregistrer le mixage</button>
    </>
  );
}

function Craft({ song, head, busy, installed, onAct }: Props & { song: Song }) {
  const [kind, setKind] = useState("drums only"), [style, setStyle] = useState("techno"), [text, setText] = useState(""), [seconds, setSeconds] = useState(10), wait = minutes(ENGINES.musicgen.wait(seconds));
  return (
    <>
      <p className="lg-note">AudioCraft crée des sons sans voix, en mono. Ils se posent sur une nouvelle piste, à la tête de lecture ({Math.floor(head / 60)}:{String(Math.floor(head % 60)).padStart(2, "0")}), au tempo du morceau{song.bpm ? ` (${song.bpm})` : ""}.</p>
      <Pick label="Son" value={kind} options={CHIPS[1][1].filter(([, en]) => en !== "vocals").map(([fr, en]) => [en, fr] as const)} onChange={setKind} />
      <Pick label="Style" value={style} options={CHIPS[0][1].map(([fr, en]) => [en, fr] as const)} onChange={setStyle} />
      <input className="prep-input lg-field" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Précise le son" placeholder="Détails, plutôt en anglais : vinyl crackle, shaker…" />
      <Pick label="Durée" value={seconds} options={ENGINES.musicgen.lengths.map((s) => [s, `${s} s`] as const)} onChange={setSeconds} />
      <Go off={busy || !installed?.musicgen} wait={wait} onClick={() => onAct({ do: "loop", name: CHIPS[1][1].find(([, en]) => en === kind)?.[0] ?? "Son", prompt: promptOf([kind, style], text), seconds, follow: false })}>Ajouter ce son</Go>
      <h4>Inventer la suite</h4>
      <p className="lg-note">Écoute les dix secondes avant la tête de lecture et joue ce qui pourrait suivre.</p>
      <Go off={busy || !installed?.musicgen || head < 3} wait={wait} onClick={() => onAct({ do: "loop", name: "Suite", prompt: promptOf(["same groove, same instruments, evolving"], text), seconds, follow: true })}>Inventer {seconds} s</Go>
      <p className="lg-note">Le modèle MusicGen est réservé à un usage non commercial.</p>
    </>
  );
}

function Melody({ song, cycle, busy, onAct }: Props & { song: Song }) {
  const [play, setPlay] = useState<Play>("melody"), [voice, setVoice] = useState<Voice>("pluck"), names = { melody: "Mélodie", arp: "Arpège", bass: "Basse" };
  return (
    <>
      <p className="lg-note">Écrit aussitôt une partie dans la tonalité et au tempo du morceau{song.key ? "" : " (tonalité inconnue : ré majeur)"}. Chaque appui en invente une autre.</p>
      <Pick label="Jeu" value={play} options={[["melody", "Mélodie"], ["arp", "Arpège"], ["bass", "Basse"]]} onChange={setPlay} />
      <Pick label="Instrument" value={voice} options={[["pluck", "Corde pincée"], ["bell", "Cloche"]]} onChange={setVoice} />
      <Go off={busy} onClick={() => onAct({ do: "melody", play, voice, name: `${names[play]} · ${voice === "pluck" ? "corde" : "cloche"}` })}>Ajouter {cycle ? "sur le passage" : "à la tête de lecture"}</Go>
      <p className="lg-credit">D&apos;après <a href="https://github.com/eyalamirmusic/Lithophone" target="_blank" rel="noreferrer">Lithophone</a>, d&apos;Eyal Amir.</p>
    </>
  );
}

export function StudioInspector(p: Props) {
  const [tab, setTab] = useState<Tab>(p.song && last.tab === "create" ? "edit" : last.tab), now: Tab = p.song || tab === "live" ? tab : "create";
  const go = (t: Tab) => { keepTab(t); setTab(t); };
  return (
    <aside className="lg-inspect" aria-label="Outils">
      <div className="prep-seg lg-tabs" role="group" aria-label="Outils">{([["create", "Créer"], ["edit", "Modifier"], ["remix", "Remix"], ["stems", "Stems"], ["craft", "AudioCraft"], ["melody", "Mélodie"], ["live", "En direct"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={now === k} disabled={k !== "create" && k !== "live" && !p.song} onClick={() => go(k)}>{l}</button>)}</div>
      <div className="lg-tool">
        {now === "create" ? <Create {...p} /> : now === "edit" ? <Edit {...p} song={p.song!} /> : now === "remix" ? <StudioRemix tracks={p.tracks} total={p.total} cycle={p.cycle} busy={p.busy} ace={p.installed?.ace ?? false} canUndo={p.canUndo} onRemake={(style, name, near, parts) => p.onAct({ do: "remake", style: promptOf([style], ""), name: `${name} · ${FR.get(style) ?? style}`, near, parts })} onFx={(kind, amount, ids) => p.onAct({ do: "fx", kind, amount, ids })} onUndo={() => p.onAct({ do: "undo" })} onTwice={() => p.onAct({ do: "twice" })} onWithout={() => p.onAct({ do: "without" })} /> : now === "stems" ? <Stems {...p} /> : now === "live" ? <StudioLive live={p.live} song={p.song} busy={p.busy} onKeep={() => p.onAct({ do: "live" })} /> : now === "craft" ? <Craft {...p} song={p.song!} /> : <Melody {...p} song={p.song!} />}
        <p className="lg-credit">Créé avec <a href="https://acemusic.ai" target="_blank" rel="noreferrer">ACE Music</a></p>
      </div>
    </aside>
  );
}
