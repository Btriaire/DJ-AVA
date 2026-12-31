"use client";
// An instrument laid over the song: which one, which sound, and what it plays (the chords of the song, its melody, its bass, its voice, a pattern, a file). Heard at once over eight bars; its sound can be changed after it is laid.
import { Glyph } from "../Icons";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { dmCalm } from "@/lib/vstDepeche";
import { VST_GATE } from "@/lib/vstGate";
import { ALL_VSTS, PATTERN_PRESETS, presetsFor, VST_META, type PatternPresetId, type VstKind } from "@/lib/vstPresets";
import { parseMidiFile, type Layer, type LayerFrom, type LayerPlay } from "@/lib/studioVstRender";
import type { Track } from "./track";

export interface LayerProps {
  editing: Track | null; busy: boolean; ready: boolean; songKey: string | null | undefined; hearing: boolean; cycle: boolean; // ready: the stems of the song are there, so its notes can be read
  onHear: (r: Layer | null, edited: string | null) => void;
  onLay: (r: Layer, name: string, whole: boolean, edited: string | null) => void;
  onSeparate: () => void;
}
const FROM: [LayerFrom, string, string][] = [["chords", "Ses accords", "Une nappe qui suit l'harmonie du morceau"], ["other", "Sa mélodie", "L'instrument double ou remplace les synthés"], ["bass", "Sa basse", "Les notes de la basse"], ["vocals", "Sa voix", "L'instrument chante la ligne de voix"], ["drums", "Sa batterie", "Le rythme de la batterie, sur les accords"], ["pattern", "Un motif", "Seize pas, dans la tonalité du morceau"], ["midi", "Un fichier MIDI", "Tes notes, au tempo du morceau"]];
const PLAY: [LayerPlay, string][] = [["note", "Notes"], ["chord", "Accords"], ["arp", "Arpège"]];
const KINDS: [string, string, RegExp][] = [["pad", "Nappes", /^(Pad|Swell|Drone)/i], ["str", "Cordes", /^String/i], ["cho", "Chœurs", /^(Choir|Vox|Voice)/i], ["key", "Claviers", /^(Keys|Piano|Organ|Bell|EP)/i], ["plk", "Pincés", /^(Pluck|Arp|Seq)/i], ["bas", "Basses", /^Bass/i], ["led", "Leads", /^(Lead|Brass|Stab)/i]];
const ALL = ALL_VSTS.flatMap((v) => presetsFor(v).map((s) => ({ ...s, vst: v })));
let last: Layer = { vst: "nnxt", preset: presetsFor("nnxt")[0].id, from: "chords", play: "chord", pattern: "house", octave: 0 }; // as it was left
const keep = (v: Layer) => { last = v; return v; };

export function StudioVstTrack({ editing, busy, ready, songKey, hearing, cycle, onHear, onLay, onSeparate }: LayerProps) {
  const [r, setR] = useState<Layer>(editing?.layer ?? last), [seen, setSeen] = useState(editing?.id ?? null), [find, setFind] = useState(""), [kind, setKind] = useState("vst"), [whole, setWhole] = useState(!cycle), [say, setSay] = useState(""), list = useRef<HTMLDivElement>(null);
  if ((editing?.id ?? null) !== seen) { setSeen(editing?.id ?? null); if (editing?.layer) setR(editing.layer); } // a track picked above shows its own sound
  const sounds = useMemo(() => {
    const q = find.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean), at = KINDS.find(([k]) => k === kind);
    return ALL.filter((s) => (q.length || kind !== "vst" || s.vst === r.vst) && (!at || at[2].test(s.category)) && (kind !== "calm" || (s.id.startsWith("dm") && dmCalm(s))) && q.every((w) => `${s.name} ${VST_META[s.vst].title} ${s.category}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(w))).slice(0, 200);
  }, [find, kind, r.vst]);
  const sound = ALL.find((s) => s.id === r.preset) ?? ALL.find((s) => s.vst === r.vst)!, needs = ["other", "bass", "vocals", "drums"].includes(r.from), deaf = (needs && !ready) || (r.from === "midi" && !r.midi?.length);
  const change = (p: Partial<Layer>) => { const n = keep({ ...r, ...(p.preset && { params: undefined }), ...p }); setR(n); setSay(""); if (hearing && !(["other", "bass", "vocals", "drums"].includes(n.from) && !ready) && (n.from !== "midi" || n.midi?.length)) onHear(n, editing?.id ?? null); };
  const pick = (v: VstKind) => { setKind("vst"); setFind(""); change({ vst: v, preset: presetsFor(v)[0].id }); };
  const step = (d: number) => { const i = sounds.findIndex((s) => s.id === r.preset), s = sounds[(i + d + sounds.length) % sounds.length]; if (s) change({ vst: s.vst, preset: s.id }); };
  useEffect(() => { const l = list.current, b = l?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (l && b) { const y = b.offsetTop - l.offsetTop; if (y < l.scrollTop || y + b.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = y - l.clientHeight / 2; } }, [r.preset]);
  const midi = async (f: File) => { const notes = parseMidiFile(await f.arrayBuffer()); if (notes.length) change({ from: "midi", midi: notes, file: f.name, once: undefined }); else setSay("Ce fichier MIDI est vide ou illisible."); };
  const name = `${VST_META[sound.vst].title.replace(/ ·.*$/, "")} · ${sound.name.replace(/^(?:ACW|DM) · /, "")}`.slice(0, 60);
  return (
    <div className="lg-vst">
      <section aria-label="Instrument">
        <h4>1. L&apos;instrument</h4>
        <div className="lg-vsts">{ALL_VSTS.map((v) => <button key={v} type="button" className="hw-btn" aria-pressed={sound.vst === v} title={VST_META[v].title} onClick={() => pick(v)}><Image src={`/module-thumbs/${VST_GATE[v]}.jpg`} alt="" width={84} height={84} unoptimized /><span>{VST_META[v].title.replace(/ ·.*$/, "")}</span></button>)}</div>
      </section>
      <section aria-label="Son">
        <h4>2. Le son</h4>
        <input className="prep-input lg-field" type="search" value={find} placeholder={`Chercher parmi ${ALL.length} sons`} aria-label="Chercher un son" onChange={(e) => setFind(e.target.value)} />
        <div className="lg-chips">{[["vst", "Cet instrument"], ...KINDS, ["calm", "Ballades DM"]].map(([k, l]) => <button key={k as string} type="button" className="hw-btn" aria-pressed={kind === k} onClick={() => setKind(k as string)}>{l as string}</button>)}</div>
        <div className="lg-sounds" ref={list} role="group" aria-label={`${sounds.length} sons`}>{sounds.map((s) => <button key={s.id} type="button" className="hw-flat" aria-pressed={s.id === r.preset} onClick={() => change({ vst: s.vst, preset: s.id })}><b>{s.name.replace(/^(?:ACW|DM) · /, "")}</b><small>{VST_META[s.vst].title.replace(/ ·.*$/, "")}</small></button>)}{!sounds.length && <p className="lg-note">Aucun son ne correspond.</p>}</div>
      </section>
      <section aria-label="Notes">
        <h4>3. Ce qu&apos;il joue{songKey ? ` (${songKey.replace(" minor", " mineur").replace(" major", " majeur")})` : ""}</h4>
        <div className="lg-from">{FROM.map(([k, l, what]) => k === "midi" ? <label key={k} className={`hw-btn lg-file ${r.from === k ? "hw-btn-on" : ""}`} title={what}>{r.from === k && r.file ? r.file : l}<input type="file" accept=".mid,.midi" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void midi(f); }} /></label> : <button key={k} type="button" className="hw-btn" aria-pressed={r.from === k} disabled={!ready && !["chords", "pattern"].includes(k)} title={what} onClick={() => change({ from: k, play: k === "chords" ? "chord" : "note" })}>{l}</button>)}</div>
        {!ready && <p className="lg-note">Pour suivre les vraies notes du morceau, il faut ses stems. Sans eux, l&apos;instrument joue quatre accords de sa tonalité. <button type="button" className="hw-btn lg-key" disabled={busy} onClick={onSeparate}>Séparer les stems</button></p>}
        {r.from === "pattern" && <select className="prep-input lg-field" aria-label="Motif" value={r.pattern} onChange={(e) => change({ pattern: e.target.value as PatternPresetId })}>{(Object.keys(PATTERN_PRESETS) as PatternPresetId[]).map((k) => <option key={k} value={k}>{PATTERN_PRESETS[k].label}</option>)}</select>}
        <div className="lg-row">
          {r.from !== "midi" && r.from !== "drums" && <div className="prep-seg" role="group" aria-label="Façon de jouer">{PLAY.map(([k, l]) => <button key={k} type="button" aria-pressed={r.play === k} onClick={() => change({ play: k })}>{l}</button>)}</div>}
          <div className="prep-seg" role="group" aria-label="Octave"><span>Octave</span>{[-2, -1, 0, 1, 2].map((o) => <button key={o} type="button" aria-pressed={r.octave === o} title="Octave" onClick={() => change({ octave: o })}>{o > 0 ? `+${o}` : o}</button>)}</div>
        </div>
        {!editing && <div className="prep-seg" role="group" aria-label="Où il joue"><button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>Tout le morceau</button><button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>{cycle ? "Le passage choisi" : "8 mesures, ici"}</button></div>}
        <div className="lg-row">
          <button type="button" className="hw-btn lg-key lg-listen" aria-pressed={hearing} disabled={busy || deaf} onClick={() => onHear(hearing ? null : r, editing?.id ?? null)}>{hearing ? "Arrêter" : "Écouter avec le morceau"}</button>
          <button type="button" className="hw-btn lg-key" aria-label="Son précédent" onClick={() => step(-1)}><Glyph k="left" /></button><button type="button" className="hw-btn lg-key" aria-label="Son suivant" onClick={() => step(1)}><Glyph k="right" /></button>
        </div>
        <div className="lg-row">
          {editing && <button type="button" className="hw-go lg-key" disabled={busy || deaf} onClick={() => onLay(r, name, whole, editing.id)}>Changer le son de la piste</button>}
          <button type="button" className={editing ? "hw-btn lg-key" : "hw-go lg-key"} disabled={busy || deaf} onClick={() => onLay(r, name, whole, null)}>{editing ? "Poser une autre couche" : "Ajouter la couche"}</button>
        </div>
        <p className="lg-note" role="status">{say || `${name}${editing ? `, à la place de « ${editing.name} »` : ""}`}</p>
      </section>
    </div>
  );
}
