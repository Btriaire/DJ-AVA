"use client";
// Under the instrument: what it does with the stems of the song, the sounds taken from the user's own songs, its sixteen steps, its effects and where it goes.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { downloadBlob } from "@/lib/atelier/download";
import { rebuilt } from "@/lib/audio/stemGraft";
import { MORPHS, morph } from "@/lib/audio/vstMorph";
import { BANK_NAME, bankOf, CUT_KINDS, cutsOf, findRiffs, fxCuts, keysOf, openCut, refOf, songRef, songsWithStems, type Cut, type CutKind, type SongRef, type Sound } from "@/lib/audio/vstCuts";
import type { DJEngine } from "@/lib/audio/engine";
import { MAX_LOUD, type VstBase } from "@/lib/audio/vstCore";
import { sequencesOf } from "@/lib/vstIdeal";
import type { QuickStemName, RiffPlace, StemHarmonyMode, StemUse, SyncSource, VstInstance } from "@/lib/audio/vstCore";
import type { DmRemix } from "@/lib/audio/vstRemix";
import { type VstDrumInstance } from "@/lib/audio/vstDrumCore";
import { controlOf, fromNorm, shown, toNorm, WAVE_NAME, type NumKey } from "@/lib/vstControls";
import { enqueuePrep } from "@/lib/stemPrep";
import { DM_ALBUMS, DM_STEP_YEAR, dmYear } from "@/lib/vstDepeche";
import { patchFor, type Patch } from "@/lib/vstModels";
import { PATTERN_PRESETS, presetsFor, type ArpMode, type ArpRate, type PatternPresetId, type StepPresetCell, type VstParams, type WaveTableId } from "@/lib/vstPresets";
import type { StemRole } from "@/lib/vstSeq";
import { noteName } from "@/lib/sampleFont";
import type { Kept, Recipe } from "@/lib/keptSounds";
import { songOfCell } from "@/lib/audio/cellSound";
import { listSoundMetas } from "@/lib/soundBankStore";
import { HwButton } from "../hw/HwButton";
import { SendSound } from "./SendSound";
import { HwDial, HwGroup } from "../hw/HwFrame";

export interface TabProps { v: VstInstance; redo: () => void; tell: (s: string) => void }

// ---------- whose tempo and whose key ----------
const SYNC: [SyncSource, string, string][] = [["auto", "Auto", "Suit la platine que l'on entend"], ["A", "Platine A", "Suit toujours la platine A"], ["B", "Platine B", "Suit toujours la platine B"], ["free", "Libre", "Son propre tempo et sa propre tonalité"]];
const KEYS = [..."AB"].flatMap((m) => Array.from({ length: 12 }, (_, i) => `${i + 1}${m}`));
export function Tempo({ v, redo }: { v: VstInstance | VstDrumInstance; redo: () => void }) {
  const deck = v.activeDeck(), alone = v.sync === "free" || !deck?.name || !(deck.bpm > 0), synth = "freeCamelot" in v ? v : null;
  return <>
    <span className="vx-sync" role="group" aria-label="Tempo">{SYNC.map(([s, t, fr]) => <HwButton key={s} label={t} title={fr} on={v.sync === s} onClick={() => { v.setSync(s); redo(); }} />)}</span>
    {alone ? <span className="vx-free"><label>Tempo<input type="number" min={60} max={190} value={Math.round(v.freeBpm)} onChange={(e) => { v.setFreeBpm(+e.target.value); redo(); }} /></label>{synth && <label>Tonalité<select value={synth.freeCamelot} onChange={(e) => { synth.setFreeCamelot(e.target.value); redo(); }}>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>}</span>
      : <span className="hw-screen vx-deck"><b>{v.deckSide()}</b><span>{deck!.name.replace(/\.\w{2,4}$/, "")}</span><em>{v.bpm().toFixed(1)}{synth && ` · ${synth.camelot()}`}</em></span>}
  </>;
}
// the original on the left, the machine on the right
export const Fade = ({ value, set, right, off, name }: { value: number; set: (x: number) => void; right: string; off?: boolean; name: string }) => <label className="vx-fade"><span>Original</span><input type="range" min={0} max={100} value={Math.round(value * 100)} disabled={off} aria-label={name} aria-valuetext={value === 0.5 ? "les deux" : value < 0.5 ? "surtout l'original" : `surtout ${right.toLowerCase()}`} onChange={(e) => set(+e.target.value / 100)} onDoubleClick={() => set(0.5)} /><span>{right}</span></label>;

// ---------- the stems of the song on the deck: which one, by what, how much of each, then for good ----------
const WHO: [StemRole, string, string, string[]][] = [["drums", "Batterie", "la batterie", ["drums"]], ["bass", "Basse", "la basse", ["bass"]], ["melody", "Mélodie", "toute la mélodie", ["other"]], ["synths", "Synthés", "les synthés seuls", ["other", "guitar"]], ["guitar", "Guitare", "la guitare", ["guitar"]], ["piano", "Piano", "le piano", ["piano"]], ["vocals", "Voix", "la voix", ["vocals"]], ["chords", "Accords", "une nappe sur les accords, sans rien couper", []]]; // the last: the stems a song must have
const WHAT: [StemUse, string, string][] = [["notes", "Rejouer ses notes", "Le synthé joue les notes de ce stem, avec son propre son"], ["filter", "Filtrer", "Le vrai son passe dans le filtre et les effets du synthé"], ["gate", "Hacher", "Les seize pas découpent le vrai son"], ["talk", "Vocodeur", "Le synthé tient les accords et parle avec ce son"]];
const VOICES: [StemHarmonyMode, string, string][] = [["note", "Notes", "Les notes telles quelles"], ["chord", "En accords", "Chaque note devient un accord de la tonalité"], ["arp", "En arpège", "Chaque note monte dans l'accord"]];
export const PARTS: [number, string, string][] = [[0, "Original", "Le stem du morceau seul"], [0.5, "Les deux", "Le stem et la machine ensemble"], [1, "Remplacé", "La machine seule"]];
// how much of the original and of the machine; Comparer gives the original back as long as it is pressed
export function Balance({ mix, set, off, right }: { mix: number; set: (x: number) => void; off: boolean; right: string }) {
  const was = useRef(-1), back = () => { if (was.current >= 0) { set(was.current); was.current = -1; } };
  return <>
    <div className="vx-pick" role="group" aria-label="Original ou machine">{PARTS.map(([x, t, fr]) => <HwButton key={t} label={t} title={fr} disabled={off} on={!off && Math.abs(mix - x) < 0.02} onClick={() => set(x)} />)}
      <button type="button" className="hw-btn px-3" disabled={off} title="Tant que tu appuies, tu entends l'original" onPointerDown={() => { was.current = mix; set(0); }} onPointerUp={back} onPointerLeave={back} onPointerCancel={back} onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { was.current = mix; set(0); } }} onKeyUp={back} onBlur={back}>Comparer</button></div>
    <Fade name="Dosage entre le son d'origine et la machine" right={right} off={off} value={off ? 0 : mix} set={set} />
  </>;
}
// what is kept: in the song on the deck (every module hears it), or in a file
export function Keep({ v, can, redo, tell }: { v: VstInstance | VstDrumInstance | DmRemix; can: boolean; redo: () => void; tell: (s: string) => void }) {
  const [busy, setBusy] = useState(""), d = v.activeDeck(), done = d?.engraved.size ?? 0;
  const run = async (what: string, job: () => Promise<string>) => { setBusy(what); tell(what); try { tell(await job()); } catch (e) { tell(e instanceof Error ? e.message : "Cela n'a pas marché."); } setBusy(""); redo(); };
  return <div className="vx-pick" role="group" aria-label="Garder ce remplacement">
    <button type="button" className="hw-btn hw-go px-4" disabled={!can || !!busy} title="Le stem de la platine devient ce que tu entends, pour tout le morceau et tous les modules" onClick={() => void run("Je grave tout le morceau…", () => v.engrave())}>Graver dans le morceau</button>
    <HwButton label="Rendre l'original" title="Remet les stems d'origine" disabled={!done || !!busy} onClick={() => void run("Je remets les stems d'origine…", async () => { await d!.bringBackStems(); return "Les stems d'origine sont revenus."; })} />
    <HwButton label="Enregistrer le morceau refait" title="Un fichier WAV avec tous les stems, tels qu'ils sont maintenant sur la platine" disabled={!d?.stemReady || !!busy} onClick={() => void run("Je remonte tout le morceau…", async () => { const url = URL.createObjectURL(await rebuilt(d!)), a = document.createElement("a"); a.href = url; a.download = `${d!.name.replace(/\.\w{2,4}$/, "")} refait.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000); return "Le morceau refait est dans tes téléchargements."; })} />
  </div>;
}

export function Stems({ v, engine, redo, tell }: TabProps & { engine: DJEngine }) {
  const d = v.activeDeck(), role = v.stemFollow, on = role !== "off", replay = on && v.stemUse === "notes", has = (n: string) => !!d?.stemReady && d.stemIndex(n) >= 0, cut = v.getDeckStemStates().muted, one = WHO.find(([w]) => w === role);
  const shown = WHO.filter(([w, , , need]) => !["synths", "guitar", "piano"].includes(w) || (w === "synths" ? has("other") && (has("guitar") || has("piano")) : need.every(has)));
  return (
    <div className="vx-steps3">
      <section className="hw-group"><h4><b>1</b>Quel stem remplacer</h4>
        <div className="vx-who" role="group" aria-label="Quel stem">{shown.map(([w, name, la]) => <button type="button" key={w} className="hw-pad" data-stem={w} aria-pressed={role === w} title={role === w ? "Un second clic rend le morceau comme il était" : `Prendre ${la}`} onClick={() => { v.setStem(role === w ? "off" : w, v.stemUse, v.stemUse === "notes" && role === "off" && w !== "chords" ? 1 : undefined); redo(); }}><b>{name}</b><small>{role === w ? (w === "chords" ? "en nappe" : v.stemMix > 0.98 ? "remplacé" : v.stemMix < 0.02 ? "original" : "les deux") : la}</small></button>)}</div>
        <div className="vx-pick" role="group" aria-label="Couper un stem du morceau"><em>Couper</em>{(Object.keys(cut) as QuickStemName[]).map((n) => { const name = WHO.find((x) => x[3][0] === n)!; return <HwButton key={n} label={name[1]} title={d?.stemReady ? `Coupe ou rend ${name[2]} du morceau` : "Ce morceau n'a pas encore de stems"} disabled={!d?.stemReady} on={cut[n]} onClick={() => { v.toggleDeckStemMute(n); redo(); }} />; })}</div>
      </section>
      <section className="hw-group" data-off={!on || undefined}><h4><b>2</b>Par quoi</h4>
        <div className="vx-pick" role="group" aria-label="Par quoi">{WHAT.map(([u, t, fr]) => <HwButton key={u} label={t} title={fr} disabled={!on || (role === "chords" && u !== "notes")} on={on && v.stemUse === u} onClick={() => { if (on) v.setStem(role, u, u === "notes" ? 1 : undefined); redo(); }} />)}</div>
        <div className="vx-pick" role="group" aria-label="Harmonie"><em>Jouer</em>{VOICES.map(([h, t, fr]) => <HwButton key={h} label={t} title={fr} disabled={!replay || role === "chords" || role === "drums"} on={v.stemHarmony === h} onClick={() => { v.setStemHarmony(h); redo(); }} />)}{([[-1, "Octave −"], [0, "Même octave"], [1, "Octave +"]] as const).map(([o, t]) => <HwButton key={o} label={t} disabled={!on} on={v.stemOctave === o} onClick={() => { v.setStemOctave(o); redo(); }} />)}</div>
        <div className="vx-pick" role="group" aria-label="Aides">
          <HwButton label="Dans la tonalité" title="Ramène chaque note dans la gamme du morceau" disabled={!replay} on={v.stemQuantize} onClick={() => { v.setOption("stemQuantize", !v.stemQuantize); redo(); }} />
          <HwButton label="Pomper sur la grosse caisse" title="Le synthé s'efface à chaque vraie grosse caisse du morceau" on={v.stemSidechain} onClick={() => { v.setOption("stemSidechain", !v.stemSidechain); redo(); }} />
          <HwButton label="Écrire dans les 16 pas" title="Recopie ce que joue ce stem à cet endroit du morceau dans la séquence" disabled={!on} onClick={() => { tell(v.captureStem()); redo(); }} />
        </div>
      </section>
      <section className="hw-group" data-off={!on || undefined}><h4><b>3</b>Écouter, puis garder</h4>
        <Balance mix={v.stemMix} right="Synthé" off={!on} set={(x) => { v.setStemMix(x); redo(); }} />
        <div className="vx-pick"><HwButton label="Au volume de l'original" title="Le synthé prend de lui-même le niveau du stem qu'il remplace" disabled={!replay} on={v.sameLevel} onClick={() => { v.setSameLevel(!v.sameLevel); redo(); }} />{replay && v.sameLevel && Math.abs(20 * Math.log10(v.gain)) > 0.5 && <span className="text-[12px]">{`${v.gain > 1 ? "+" : "−"}${Math.abs(20 * Math.log10(v.gain)).toFixed(0)} dB`}</span>}</div>
        <Keep v={v} can={(on || v.seqOn || v.riffOn) && !!d?.stemReady} redo={redo} tell={tell} />
        <SendSound v={v} engine={engine} redo={redo} tell={tell} />
        <p className="vx-hint">{on ? `${one?.[1]} : ${WHAT.find(([u]) => u === v.stemUse)![1].toLowerCase()}.` : "Choisis un stem : le synthé joue à sa place, au même volume. Un second clic rend le morceau comme il était."}</p>
      </section>
    </div>
  );
}

// ---------- Stop, and the ready sequences ----------
export const StopButton = ({ stop, what = "les notes, la séquence, le riff et les échos. Le morceau retrouve ses stems" }: { stop: () => void; what?: string }) => <button type="button" className="hw-btn vx-stop" title={`Coupe tout de suite ${what}`} onClick={stop}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><rect x="1" y="1" width="10" height="10" rx="1.5" fill="currentColor" /></svg>Stop</button>;

// the same knob on every synthesizer and on the drum machine: it keeps its place when the sound changes. A double click goes back to 100 %
export const Volume = ({ v, redo }: { v: VstBase; redo: () => void }) => <span className="vx-vol" title="Volume de cet instrument. Il ne bouge pas quand tu changes de son et monte jusqu'à 300 %. Double-clic : 100 %"><HwDial label="Volume" value={v.loud} min={0} max={MAX_LOUD} def={1} size={46} fmt={(x) => `${Math.round(x * 100)} %`} onChange={(x) => { v.setLoud(x); redo(); }} /></span>;

// ---------- the real sound of the user's own songs, on the keys ----------
export function useSongs(): Awaited<ReturnType<typeof songsWithStems>> | null { // null: being read
  const [x, setX] = useState<Awaited<ReturnType<typeof songsWithStems>> | null>(null);
  useEffect(() => { let gone = false; songsWithStems().then((s) => { if (!gone) setX(s); }, () => { if (!gone) setX({ songs: [], missing: [] }); }); return () => { gone = true; }; }, []);
  return x;
}
export const NO_SONG = "Sans titre";
export function useCells(): (Kept & { stem: string; loop: boolean })[] { // the cells saved from the stems, each one a sound for the keys
  const [x, setX] = useState<(Kept & { stem: string; loop: boolean })[]>([]);
  useEffect(() => { let gone = false; void listSoundMetas().then((l) => { if (!gone) setX(l.map((c) => ({ id: `cell:${c.id}`, name: c.name, cell: c.id, ref: { id: "", name: songOfCell(c) || NO_SONG, hash: "", model: "", qs: "" }, morphs: [], stem: c.stem, loop: c.kind === "loop" }))); }); return () => { gone = true; }; }, []);
  return x;
}
const albumName = (year: number) => DM_ALBUMS.find((a) => a.year === year)?.title;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export function SongSounds({ v, engine, redo, tell, kept }: TabProps & { engine: DJEngine; kept: () => void }) {
  const [recipe, setRecipe] = useState<Recipe | null>(null); // how the sound in place was made, to keep it
  const here = refOf(v.activeDeck()), [first] = useState(here), all = useSongs(), [q, setQ] = useState(""), [from, setFrom] = useState<SongRef | null>(first), [cuts, setCuts] = useState<Cut[] | null>(null), [kind, setKind] = useState<CutKind>("riff"), [busy, setBusy] = useState(-1), [asked, setAsked] = useState(0);
  useEffect(() => { let gone = false; if (first) cutsOf(first).then((c) => { if (!gone) setCuts(c); }, () => { if (!gone) setCuts([]); }); return () => { gone = true; }; }, [first]);
  const open = async (r: SongRef | null) => { setFrom(r); setCuts(null); setCuts(r ? await cutsOf(r).catch(() => []) : []); };
  const play = async (i: number, get: () => Promise<Sound | null>, how: Recipe | null) => {
    setBusy(i);
    try { const s = await get(); if (s) { v.setSound({ ...s, recipe: how ?? undefined }); setRecipe(how); if (s.beats) tell(`« ${s.name} » tourne au tempo et dans la tonalité du morceau. Les touches le rejouent plus haut ou plus bas.`); else { if (!v.seqOn) v.noteOn(Math.round(s.root), 0.9, s.loop ? 3 : 1.8); tell(`Le clavier, la séquence et les stems jouent maintenant « ${s.name} ».`); } } else tell("Rien de ce genre n'a été trouvé dans ce morceau."); } catch (e) { tell(e instanceof Error ? e.message : "Ce passage n'a pas pu être lu."); }
    setBusy(-1); redo();
  };
  const search = async () => { if (!from) return; setBusy(98); const got = await findRiffs(from).catch(() => []); if (got.length) setCuts((c) => { const all = [...got, ...(c ?? []).filter((x) => x.kind !== "fx")]; return [...all, ...fxCuts(all)]; }); else tell("Aucune boucle régulière n'a été trouvée dans ce morceau."); setBusy(-1); };
  const riff = !!v.sound?.beats, word = q.trim().toLowerCase(), found = (all?.songs ?? []).filter((s) => !word || `${s.name} ${s.year || ""} ${albumName(s.year) ?? ""}`.toLowerCase().includes(word)).slice(0, 60), mine = (cuts ?? []).filter((c) => c.kind === kind && !c.take), bank = kind === "hit" || kind === "riff" || kind === "fx" ? null : kind, keys = bank ? keysOf(mine) : 0, missing = all?.missing ?? [];
  return (
    <div className="vx-two">
      <div className="hw-group vx-songs">
        <input type="search" className="vx-find" value={q} placeholder="Chercher un de tes morceaux ou un album" aria-label="Chercher un de tes morceaux ou un album" onChange={(e) => setQ(e.target.value)} />
        <div role="group" aria-label="Morceaux dont les stems sont prêts">
          {here && !word && <button type="button" className="hw-btn" aria-pressed={from?.hash === here.hash} onClick={() => void open(here)}><span>{here.name}</span><em>sur la platine</em></button>}
          {found.filter((s) => word || s.hash !== here?.hash).map((s) => <button type="button" key={s.hash} className="hw-btn" aria-pressed={from?.hash === s.hash} onClick={() => void songRef(s).then(open, () => open(null))}><span>{s.name.replace(/\.\w{2,4}$/, "")}</span>{s.dm && <em>{s.year ? `${albumName(s.year)} ${s.year}` : "ACW"}</em>}</button>)}
          {all && !found.length && <p>Aucun morceau de ce nom n&apos;a ses stems. Prépare-le dans Préparation.</p>}
        </div>
        {!!missing.length && <HwButton label={asked ? `Préparation lancée : ${asked}` : `Préparer ${missing.length > 1 ? `mes ${missing.length} autres morceaux` : "mon autre morceau"} DM`} title={`Sépare les stems, un morceau après l'autre : ${missing.slice(0, 6).map((t) => t.name).join(", ")}${missing.length > 6 ? "…" : ""}`} disabled={!!asked} onClick={() => setAsked(enqueuePrep(missing))} />}
      </div>
      <div className="hw-group vx-cuts">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sorte de son">{CUT_KINDS.map(([k, t]) => <HwButton key={k} label={t} on={kind === k} onClick={() => setKind(k)} />)}<span className="ml-auto" /><HwButton label="Revenir au synthé" title="Remet les oscillateurs à la place de l'échantillon" disabled={!v.sound} onClick={() => { v.setSound(null); tell(""); redo(); }} /></div>
        {from && bank && keys > 1 && <button type="button" className="hw-btn hw-go vx-bank" disabled={busy >= 0} aria-pressed={v.sound?.name === `${from.name} · ${BANK_NAME[bank]}`} title="Chaque touche joue la vraie note la plus proche, accordée à l'oreille. Une note répétée change de prise, comme un vrai musicien" onClick={() => void play(99, () => bankOf(from, bank, cuts ?? undefined), { ref: from, bank, morphs: [] })}>{busy === 99 ? "Lecture…" : `Tout l'instrument sur le clavier (${keys} vraies notes)`}</button>}
        <div className="vx-pads" role="group" aria-label="Sons trouvés dans ce morceau">
          {mine.map((c, i) => <button type="button" key={`${c.at}${c.label}`} className="hw-pad" data-stem={c.stem} disabled={busy >= 0} aria-pressed={v.sound?.name === `${from?.name} · ${c.label}`} title={`À ${clock(c.at)} du morceau, ${c.sec.toFixed(1)} s`} onClick={() => void play(i, () => openCut(from!, c), { ref: from!, cut: c, morphs: [] })}><b>{busy === i ? "Lecture…" : c.label}</b><small>{clock(c.at)}</small></button>)}
          {kind === "riff" && !mine.length && from && cuts && <HwButton label={busy === 98 ? "Je cherche ses boucles… une minute environ" : "Chercher les riffs de ce morceau"} disabled={busy >= 0} onClick={() => void search()} />}
          {!mine.length && !(kind === "riff" && from && cuts) && <p>{!from ? "Choisis un morceau : ses riffs, ses nappes, ses notes et des effets faits avec viennent se poser ici, et sur le clavier." : cuts ? "Rien de ce genre n'a été trouvé dans ce morceau." : "Je cherche les plus beaux passages…"}</p>}
        </div>
        {riff && <div className="vx-riff" role="group" aria-label="Le riff">
          <button type="button" className="hw-btn hw-go px-4" aria-pressed={v.riffOn} onClick={() => { v.setRiff({ on: !v.riffOn }); redo(); }}>{v.riffOn ? "Arrêter le riff" : "Lancer le riff"}</button>
          <HwButton label="Haché par les 16 pas" title="Seuls les pas allumés laissent passer le riff. G le laisse durer, 8 le joue à l'octave" on={v.riffChop} onClick={() => { v.setRiff({ chop: !v.riffChop }); redo(); }} />
          <span className="vx-pick" role="group" aria-label="À la place de"><em>À la place de</em>{PLACES.map(([p, t]) => <HwButton key={p} label={t} title={p === "over" ? "Le riff se pose sur le morceau entier" : `Le riff remplace : ${t.toLowerCase()} du morceau se taisent`} on={v.riffIn === p} onClick={() => { v.setRiff({ on: true, place: p }); redo(); }} />)}</span>
          <Keep v={v} can={(v.riffOn || v.seqOn) && !!v.activeDeck()?.stemReady} redo={redo} tell={tell} />
        </div>}
        <div className="vx-pick" role="group" aria-label="Transformer le son"><em>Transformer</em>{MORPHS.map(([m, t, fr]) => <HwButton key={m} label={busy === 90 ? "…" : t} title={fr} disabled={!v.sound || busy >= 0} onClick={() => { const s = v.sound; if (s) void play(90, () => morph(s, m, v.bpm()), recipe && { ...recipe, morphs: [...recipe.morphs, m] }); }} />)}</div>
        <SendSound v={v} engine={engine} redo={redo} tell={tell} recipe={recipe} kept={kept} />
      </div>
    </div>
  );
}
const PLACES: [RiffPlace, string][] = [["over", "Rien"], ["drums", "La batterie"], ["bass", "La basse"], ["other", "La mélodie"], ["vocals", "La voix"]];

// ---------- the sixteen steps, the arpeggios, the chords ----------
const ARPS: [ArpMode, string, string][] = [["off", "Motif", "Joue la note de chaque pas"], ["up", "Monte", "Arpège qui monte dans l'accord"], ["down", "Descend", "Arpège qui descend"], ["updown", "Aller-retour", "Arpège qui monte puis descend"], ["chord", "Accords", "Chaque pas joue l'accord entier"], ["random", "Hasard", "Notes de l'accord tirées au sort"]];
const RATES: [ArpRate, string][] = [["1/4", "Noires"], ["1/8", "Croches"], ["3/16", "Pointées"], ["1/16", "Doubles"]];
const PATTERNS = Object.entries(PATTERN_PRESETS) as [PatternPresetId, (typeof PATTERN_PRESETS)[PatternPresetId]][];
const rows = { "--rows": 7 } as CSSProperties;

export function Sequence({ v, redo, write, setWrite }: TabProps & { write: number; setWrite: (i: number) => void }) {
  const sc = v.scaleInfo(), p = v.params, drag = useRef<{ i: number; d: number; off: boolean } | null>(null), [year, setYear] = useState(() => dmYear(v.activeDeck()?.name ?? "") || 1990);
  const edit = (i: number, x: Partial<StepPresetCell>) => { v.setStep(i, x); redo(); }, put = (x: Partial<VstParams>) => { v.setParams(x); redo(); };
  const at = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(6, Math.floor((1 - (e.clientY - r.top) / r.height) * 7))); };
  const note = (c: StepPresetCell) => noteName(sc.rootMidi + sc.intervals[c.degree % 7] + 12 * c.oct).replace(/-?\d+$/, "");
  return (
    <>
      <div className="ac-grid" role="group" aria-label="Les seize pas">
        {v.steps.map((s, i) => (
          <div key={i} className="ac-col" data-step={i} data-beat={i % 4 === 0 ? "" : undefined} data-write={write === i || undefined}>
            <div className="ac-lane vx-lane" style={rows} role="slider" tabIndex={0} aria-label={`Pas ${i + 1}`} aria-valuemin={0} aria-valuemax={6} aria-valuenow={s.degree} aria-valuetext={s.active ? note(s) : "silence"}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const d = at(e); drag.current = { i, d, off: s.active && s.degree === d }; edit(i, { degree: d, active: true }); }}
              onPointerMove={(e) => { const g = drag.current; if (!g) return; const d = at(e); if (d !== g.d) { drag.current = { i, d, off: false }; edit(i, { degree: d }); } }}
              onPointerUp={() => { if (drag.current?.off) edit(i, { active: false }); drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
              onKeyDown={(e) => {
                const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
                if (d) edit(i, { degree: Math.max(0, Math.min(6, s.degree + d)), active: true }); else if (e.key === " " || e.key === "Enter") edit(i, { active: !s.active }); else if (e.key === "Delete" || e.key === "Backspace") edit(i, { active: false }); else return;
                e.preventDefault();
              }}>{s.active && <i data-acc={s.accent ? "" : undefined} data-slide={s.slide ? "" : undefined} style={{ bottom: `${(s.degree / 7) * 100}%` }}><span>{note(s)}</span></i>}</div>
            <button type="button" className="hw-btn" aria-pressed={s.accent} aria-label={`Accent, pas ${i + 1}`} disabled={!s.active} onClick={() => edit(i, { accent: !s.accent })}>A</button>
            <button type="button" className="hw-btn" aria-pressed={s.slide} aria-label={`Glissé depuis la note d'avant, pas ${i + 1}`} disabled={!s.active} onClick={() => edit(i, { slide: !s.slide })}>G</button>
            <button type="button" className="hw-btn" aria-pressed={s.oct !== 0} aria-label={`Octave du pas ${i + 1} : ${s.oct > 0 ? "au-dessus" : s.oct < 0 ? "en dessous" : "normale"}`} disabled={!s.active} onClick={() => edit(i, { oct: s.oct === 0 ? 1 : s.oct === 1 ? -1 : 0 })}>{s.oct > 0 ? "+8" : s.oct < 0 ? "−8" : "8"}</button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <HwButton label="Inventer" title="Un nouveau motif à chaque clic, dans la tonalité" onClick={() => { v.inventPattern(); redo(); }} />
        <HwButton label="Vider" onClick={() => { v.clearSteps(); redo(); }} />
        <HwButton label={write < 0 ? "Écrire au clavier" : `Pas ${write + 1} : joue une note`} title="Chaque touche jouée s'écrit dans un pas, puis passe au suivant" on={write >= 0} onClick={() => setWrite(write < 0 ? 0 : -1)} />
        <HwButton label="Suivre les accords du morceau" title="Le motif se déplace avec les accords de la platine" on={v.followChords} onClick={() => { v.setOption("followChords", !v.followChords); redo(); }} />
        <span className="text-[12px] text-soft">A : accent, G : glissé, 8 : octave. Tonalité : {sc.label}.</span>
      </div>
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Motifs">{PATTERNS.filter(([, x]) => !x.dm).map(([id, x]) => <HwButton key={id} label={x.label} onClick={() => { v.loadPatternPreset(id); redo(); }} />)}</HwGroup>
        <HwGroup title="Motifs à la manière DM"><Albums year={year} pick={setYear} />{PATTERNS.filter(([id]) => DM_STEP_YEAR[id] === year).map(([id, x]) => <HwButton key={id} label={x.label.slice(5)} title={v.ideal ? "Arrive avec son son idéal" : "Garde ton son"} onClick={() => { v.playSequence({ pattern: id, preset: v.ideal ? sequencesOf(v.vst).find((q) => q.pattern === id)?.preset : undefined }); redo(); }} />)}</HwGroup>
        <HwGroup title="Jeu et vitesse">
          {ARPS.map(([m, t, fr]) => <HwButton key={m} label={t} title={fr} on={p.arpMode === m} onClick={() => put({ arpMode: m })} />)}
          {RATES.map(([r, t]) => <HwButton key={r} label={t} on={p.arpRate === r} onClick={() => put({ arpRate: r })} />)}
          <label className="vx-swing"><span>Swing</span><input type="range" min={0} max={60} value={Math.round(p.swing * 100)} aria-label="Swing des pas" onChange={(e) => put({ swing: +e.target.value / 100 })} /></label>
        </HwGroup>
      </div>
    </>
  );
}

// ---------- what the front panel of the original does not show ----------
type Src = Patch["src"];
const TWO: NumKey[] = ["mix", "morph", "semi", "unison", "detune"], WIDE: NumKey[] = ["unison", "detune"];
const INSIDE: Record<Src, NumKey[]> = {
  va: [...TWO, "sync", "ring", "xmod", "pwm", "pwmMod", "twin"], table: ["morph", "morphY", "grain", "sync", "semi", ...WIDE], spectral: ["morph", "morphY", ...WIDE], vector: ["morph", "morphY", "semi", ...WIDE], ppg: ["morph", "scan", ...WIDE], fm: ["fmRatio", "fmIndex", "fmDecay", "tine", "detune"],
  additive: ["fmRatio", "fmIndex", "fmDecay", "detune"], organ: ["percussion"], choir: ["vowel", "breath", "mouth", "singers", "detune"], bowed: ["breath", "detune"], metal: ["fmIndex", "fmRatio", "fmDecay"], string: ["damping", "brightness"],
};
const SOURCES: [Src, string][] = [["va", "Oscillateurs"], ["table", "Tables d'ondes"], ["spectral", "Spectre"], ["vector", "Vecteur"], ["ppg", "PPG"], ["fm", "FM"], ["additive", "Harmoniques"], ["organ", "Orgue"], ["choir", "Chœur"], ["bowed", "Archet"], ["metal", "Métal"], ["string", "Corde"]];
const FILTERS: [Patch["flt"], string][] = [["ladder", "Moog"], ["diode", "303"], ["ota", "Roland"], ["sem", "Oberheim"], ["ms20", "Korg"], ["lpg", "Buchla"]];
const METALS: [Patch["metal"], string][] = [["pipe", "Tuyau"], ["rail", "Rail"], ["anvil", "Enclume"], ["gong", "Gong"], ["glass", "Verre"], ["sheet", "Tôle"], ["hammer", "Marteau"], ["chain", "Chaîne"], ["spring", "Ressort"]];
const LFOS: [Patch["lfoShape"], string][] = [["sine", "Sinus"], ["triangle", "Triangle"], ["square", "Carré"], ["saw", "Scie"], ["random", "Hasard"]];
const TURNS: [number, string][] = [[0, "Libre"], [0.25, "1/16"], [0.5, "1/8"], [0.75, "3/16"], [1, "1/4"], [2, "1/2"], [4, "1 mes."], [16, "4 mes."]];
const WAVES = Object.entries(WAVE_NAME) as [WaveTableId, string][];
const MANY: Partial<Record<Src, [boolean, boolean]>> = { va: [true, true], table: [true, true], spectral: [true, true], vector: [true, false], ppg: [true, false] }; // which of the two waves it reads
export function Engine({ v, redo }: TabProps) {
  const p = patchFor(v.vst, v.params), put = (x: Partial<VstParams>) => { v.setParams(x); redo(); }, home = presetsFor(v.vst).find((s) => s.id === v.presetId), at = home && patchFor(v.vst, home.params), [A, B] = MANY[p.src] ?? [false, false];
  const dials = (keys: NumKey[]) => keys.map((k) => { const c = controlOf(k); return <HwDial key={k} label={SHORT[k] ?? c.fr} size={42} value={toNorm(k, shown(p, k))} def={at ? toNorm(k, shown(at, k)) : undefined} fmt={(x) => c.say(fromNorm(k, x))} onChange={(x) => put({ [k]: fromNorm(k, x) } as Partial<VstParams>)} />; });
  const pick = <T extends string | number | boolean>(fr: string, now: T, o: [T, string][], set: (x: T) => void) => <span className="vx-pick" role="group" aria-label={fr}><em>{fr}</em>{o.map(([x, t]) => <HwButton key={String(x)} label={t} on={now === x} onClick={() => set(x)} />)}</span>;
  return (
    <div className="grid gap-2.5 md:grid-cols-2">
      <HwGroup title="Ce qui vibre" note="Change la matière du son, en gardant le filtre et les effets de cet instrument.">
        {pick("Source", p.src, SOURCES, (src) => put({ src }))}
        {A && pick("Onde A", p.wave, WAVES, (wave) => put({ wave }))}{B && pick("Onde B", p.waveB, WAVES, (waveB) => put({ waveB }))}{p.src === "metal" && pick("Objet", p.metal, METALS, (metal) => put({ metal }))}
        {dials([...INSIDE[p.src], "subLevel", "noiseLevel", "drift", "tape"])}
      </HwGroup>
      <HwGroup title="Filtre">
        {pick("Modèle", p.flt, FILTERS, (flt) => put({ flt }))}
        {pick("Laisse passer", p.filterMode, [["lowpass", "Les graves"], ["bandpass", "Le milieu"], ["highpass", "Les aigus"]], (filterMode) => put({ filterMode }))}
        {dials(["cutoff", "resonance", "envDepth", "track", "comp", "fAttack", "fDecay", "fSustain"])}
      </HwGroup>
      <HwGroup title="Mouvement" note="Un même balancement peut bouger cinq choses à la fois.">
        {pick("Forme", p.lfoShape, LFOS, (lfoShape) => put({ lfoShape }))}{pick("Un tour", p.lfoBeats, TURNS, (lfoBeats) => put({ lfoBeats }))}
        {dials([...(p.lfoBeats ? [] : (["lfoRate"] as NumKey[])), "toCut", "toPitch", "toAmp", "toPan", "toMorph"])}
      </HwGroup>
      <HwGroup title="Jeu">
        {pick("Voix", p.mono, [[true, "Une note"], [false, "Accords"]], (mono) => put({ mono }))}
        {pick("Molette", v.pitchBendRange, [[2, "± 2"], [7, "± 7"], [12, "± 12"]], (r) => { v.setPitchBendRange(r as 2 | 7 | 12); redo(); })}
        {dials(["octave", "tune", "glide", "accent", "attack", "decay", "sustain", "release", "aDecay", "aSustain"])}
      </HwGroup>
    </div>
  );
}
const SHORT: Partial<Record<NumKey, string>> = {
  mix: "Oscillateurs", morph: "Mélange", morphY: "Dimension 2", semi: "Écart", unison: "Voix", detune: "Désaccord", drift: "Âge", tape: "Bande", sync: "Synchro", ring: "Anneau", xmod: "Croisée", pwm: "Largeur", pwmMod: "Mouvement", twin: "Jumeau", grain: "Grains", scan: "Balayage", fmRatio: "Rapport", fmIndex: "Force", fmDecay: "Éclat", tine: "Marteau", percussion: "Percussion",
  vowel: "Voyelle", breath: "Souffle", mouth: "Bouche", singers: "Chanteurs", damping: "Étouffé", brightness: "Brillance", subLevel: "Sous-basse", noiseLevel: "Bruit", cutoff: "Ouverture", resonance: "Résonance", envDepth: "Enveloppe", track: "Clavier", comp: "Graves", fAttack: "Attaque", fDecay: "Chute", fSustain: "Tenue", lfoRate: "Vitesse", toCut: "Filtre", toPitch: "Vibrato", toAmp: "Trémolo", toPan: "Gauche-droite", toMorph: "Onde",
  octave: "Octave", tune: "Accord", glide: "Glissé", accent: "Accent", attack: "Attaque", decay: "Chute", sustain: "Tenue", release: "Relâche", aDecay: "Chute vol.", aSustain: "Tenue vol.",
};
// the fifteen albums, as a row of years
export const Albums = ({ year, pick, only }: { year: number; pick: (y: number) => void; only?: Set<number> }) => <span className="vx-albums" role="group" aria-label="Album">{DM_ALBUMS.filter((a) => !only || only.has(a.year)).map((a) => <button type="button" key={a.year} className="hw-btn" aria-pressed={year === a.year} title={a.title} aria-label={`${a.title}, ${a.year}`} style={{ "--c": a.color } as CSSProperties} onClick={() => pick(a.year)}>{a.year}</button>)}</span>;

// ---------- the effects, and where the sound goes ----------
const SPACES: [Patch["space"], string][] = [["hall", "Salle"], ["plate", "Plaque"], ["room", "Pièce"], ["hansa", "Hansa"], ["spring", "Ressort"], ["gated", "Coupée"], ["shimmer", "Céleste"]];
const CHORUS: [Patch["chorusKind"], string][] = [["juno", "Juno"], ["ensemble", "Ensemble"], ["wide", "Large"]];
const DRIVES: [Patch["driveKind"], string][] = [["tube", "Lampe"], ["fold", "Replié"], ["bit8", "8 bits"], ["bit12", "12 bits"]];
export function Effects({ v, redo, tell }: TabProps) {
  const p = patchFor(v.vst, v.params), home = presetsFor(v.vst).find((s) => s.id === v.presetId), at = home && patchFor(v.vst, home.params), [busy, setBusy] = useState(false), song = v.stemFollow !== "off";
  const dial = (k: NumKey, label: string) => { const c = controlOf(k); return <HwDial key={k} label={label} size={46} value={toNorm(k, shown(p, k))} def={at ? toNorm(k, shown(at, k)) : undefined} fmt={(x) => c.say(fromNorm(k, x))} onChange={(x) => { v.setParams({ [k]: fromNorm(k, x) } as Partial<VstParams>); redo(); }} />; };
  const pick = <T extends string>(k: keyof Patch, o: [T, string][], fr: string) => <span className="vx-pick" role="group" aria-label={fr}>{o.map(([x, t]) => <HwButton key={x} label={t} on={p[k] === x} onClick={() => { v.setParams({ [k]: x } as Partial<VstParams>); redo(); }} />)}</span>;
  const run = async (what: string, go: () => Promise<string | void>) => { if (busy) return; setBusy(true); tell(what); try { tell((await go()) || "C'est fait."); } catch { tell("Le rendu n'a pas pu se faire."); } setBusy(false); redo(); };
  const wav = (whole: boolean) => run("Je calcule le fichier…", async () => { downloadBlob(await v.exportWav(whole), `${home?.name ?? v.vst} ${Math.round(v.bpm())} BPM.wav`); return "Le fichier est dans tes téléchargements."; });
  return (
    <div className="grid gap-2.5 md:grid-cols-2">
      <HwGroup title="Espace">{dial("reverb", "Réverbe")}{dial("delay", "Écho")}{dial("echoBeats", "Temps d'écho")}{dial("width", "Largeur")}{pick("space", SPACES, "Le lieu")}</HwGroup>
      <HwGroup title="Couleur">{dial("chorus", "Chœur")}{dial("drive", "Saturation")}{dial("sidechain", "Pompage")}{pick("chorusKind", CHORUS, "Sorte de chœur")}{pick("driveKind", DRIVES, "Sorte de saturation")}</HwGroup>
      <HwGroup title="Égaliseur">{dial("hpf", "Coupe-bas")}{dial("eqLow", "Graves")}{dial("eqMid", "Médiums")}{dial("eqHigh", "Aigus")}{dial("volume", "Volume")}</HwGroup>
      <HwGroup title="Emporter le son" note={song ? "Quatre mesures autour de la lecture, ou le morceau entier." : "La boucle des seize pas, calée au tempo."}>
        <HwButton label="Boucle WAV" disabled={busy} onClick={() => void wav(false)} />
        {song && <HwButton label="Morceau entier WAV" disabled={busy} onClick={() => void wav(true)} />}
        {(["A", "B"] as const).map((s) => <HwButton key={s} label={`Vers la platine ${s}`} disabled={busy} onClick={() => void run("Je calcule la boucle…", () => v.sendToDeck(s))} />)}
        <HwButton label="Vers AVA Studio" disabled={busy} onClick={() => void run("Je calcule la piste…", () => v.sendToStudio(song))} />
      </HwGroup>
    </div>
  );
}
