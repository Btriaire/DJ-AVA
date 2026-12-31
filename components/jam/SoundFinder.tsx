"use client";
// The one place where a sound is chosen, the same in every synthesizer: a song gives all that belongs to it, whichever instrument it was made on.
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import { deleteKept, keepSound, loadKept, rebuild, type Kept } from "@/lib/keptSounds";
import { ALL, FAMILIES, find, fromPreset, fromStem, guessFamily, marks, onMarks, plainSong, seen, songsOf, toggleFav, type Family, type Found } from "@/lib/vstSounds";
import { deleteUserPreset, demoNotes, type VstPreset } from "@/lib/vstPresets";
import { readyVideos, soundOfVideo } from "@/lib/audio/vstVideo";
import { bankSound } from "@/lib/audio/vstBank";
import { bankOf, cutsOf, songRef, type BankKind, type Song, type Sound } from "@/lib/audio/vstCuts";
import { openFolder, refreshOwn, useOwnInstruments } from "@/lib/ownInstruments";
import { sequencesOf } from "@/lib/vstIdeal";
import { bare } from "@/lib/vstDepeche";
import { HwButton } from "../hw/HwButton";
import { NO_SONG, useCells, useSongs, type TabProps } from "./vstTabs";
import "./soundFinder.css";

export type Walk = { list: Found[]; play: (s: Found) => void };

type Scope = "here" | "stems" | "acw" | "all" | "bank" | "mine" | "fav" | "recent";

const SCOPES: [Scope, string][] = [
  ["here", "Cet instrument"], ["stems", "Mes stems"], ["fav", "Favoris"], ["recent", "Récents"],
  ["all", "Tous les synthés"], ["bank", "Mes banques"], ["mine", "Mes réglages"], ["acw", "DM"],
];

const ACW = ALL.filter((s) => s.acw);
let left: { scope: Scope; fam: Family | ""; year: number; song: string | null } = { scope: "here", fam: "", year: 0, song: null }; // as it was left, for the next instrument

const fileName = (f: string) => f.split("/").pop()!.replace(/\.\w{2,4}$/, "");
const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  const target = e.target;
  if (!(target instanceof HTMLButtonElement) || !target.classList.contains("sf-play") || !e.currentTarget.contains(target)) return;
  e.preventDefault();
  const list = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".sf-play"));
  const next = list[list.indexOf(target) + (e.key === "ArrowDown" ? 1 : -1)];
  if (next) { next.focus(); next.click(); }
};

export function SoundFinder({ v, redo, tell, say, walkRef, own: kept, changed }: TabProps & { say: string; walkRef: { current: Walk | null }; own: VstPreset[]; changed: () => void }) {
  const m = useSyncExternalStore(onMarks, marks, marks), own = useOwnInstruments();
  const [scope, setScope] = useState<Scope>(left.scope), [fam, setFam] = useState<Family | "">(left.fam), [song, setSong] = useState(left.song), [year, setYear] = useState(left.year);
  const [q, setQ] = useState(""), [busy, setBusy] = useState(""), [max, setMax] = useState(120), [held, setHeld] = useState<{ id: string; sound: Sound } | null>(null);
  const seq = useRef(0);
  const [cuts, setCuts] = useState(loadKept), bankCells = useCells(), cells = useMemo(() => bankCells.map((c) => fromStem(c, c.stem, c.loop)), [bankCells]), lib = useSongs(), [read, setRead] = useState<{ song: string; list: Found[] } | null>(null);
  const kept2 = [...cuts.map((k) => fromStem(k)), ...cells], mine = kept.map((p) => fromPreset(p, "mine")), here = ALL.filter((s) => s.preset?.vst === v.vst), plain = [...here.filter((s) => !s.acw), ...here.filter((s) => s.acw)]; // its own sounds, then those of DM
  const banks = (own?.list ?? []).map((o): Found => ({ id: "bank:" + o.id, from: "bank", name: o.label, song: fileName(o.file), year: 0, fam: guessFamily(o.label), acw: false, tag: o.format, hay: bare(o.label + " " + o.file), bank: o.id }));
  const byId = new Map([...ALL, ...mine, ...kept2, ...banks].map((s) => [s.id, s])), order = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const pools: Record<Scope, Found[]> = { acw: ACW, here: plain, stems: scope === "stems" && song && read?.song === song ? [...kept2, ...read.list] : kept2, all: ALL, bank: banks, mine, fav: order(m.fav), recent: order(m.recent) };
  const counts = Object.fromEntries(SCOPES.map(([k]) => [k, pools[k].length])) as Record<Scope, number>;
  const inStems = scope === "stems" && !q.trim(), browse = scope === "acw" && !q.trim(), shelf = scope === "bank" && !q.trim(), files = shelf ? [...new Set(banks.map((b) => b.song))] : [];
  const pre = find(pools[scope], q).filter((s) => (shelf ? song === null || s.song === song : inStems ? song === null || bare(s.song) === bare(song) : !browse) || (browse && (!year || s.year === year) && (song === null || s.song === song)));
  const famN = Object.fromEntries(FAMILIES.map(([f]) => [f, pre.filter((s) => s.fam === f).length])) as Record<Family, number>, total = pre.length;
  const one = (browse || inStems) && !!song && !fam, kept1 = pre.filter((s) => !fam || s.fam === fam), list = one ? FAMILIES.flatMap(([f]) => kept1.filter((s) => s.fam === f)) : kept1; // one song: sorted by kind
  const shown = list.slice(0, max), favs = new Set(m.fav), now = held && held.sound === v.sound ? held.id : "", ready = readyVideos();
  const albums = browse ? songsOf(fam ? ACW.filter((s) => s.fam === fam) : ACW) : [];

  // my songs: those with sounds kept first, then every song whose stems are ready
  const saved = new Map<string, number>(); for (const s of kept2) saved.set(s.song, (saved.get(s.song) ?? 0) + 1);
  const ready2 = new Map((lib?.songs ?? []).map((s) => [bare(plainSong(s.name)), s])), titles = [...[...saved.keys()].sort((a, b) => +(a === NO_SONG) - +(b === NO_SONG) || a.localeCompare(b, "fr")), ...(lib?.songs ?? []).map((s) => plainSong(s.name)).filter((t) => ![...saved.keys()].some((k) => bare(k) === bare(t)))];
  const mySong = song && scope === "stems" ? ready2.get(bare(song)) ?? null : null, reading = !!mySong && read?.song !== song;
  useEffect(() => { // everything the stems of this song can give, played on the spot; « Garder » keeps one
    if (!mySong || !song) return; let gone = false;
    void songRef(mySong).then(async (ref) => (ref ? (await cutsOf(ref)).map((cut, i) => fromStem({ id: `cut:${ref.hash}:${i}`, name: cut.label, ref, cut, morphs: [] })) : [])).catch(() => []).then((list) => { if (!gone) setRead({ song, list }); });
    return () => { gone = true; };
  }, [mySong?.hash, song]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (k: Kept) => { keepSound(k.name.includes(" · ") ? k.name : `${plainSong(k.ref.name)} · ${k.name}`, { ref: k.ref, bank: k.bank, cut: k.cut, morphs: k.morphs }); setCuts(loadKept()); changed(); tell(`« ${k.name} » est gardé dans « Mes stems », pour tous les synthés.`); };

  async function play(s: Found) {
    const tick = ++seq.current;
    if (scope !== "recent") seen(s.id); // the list does not move under the pointer
    if (s.from === "synth" || s.from === "mine") {
      const p = s.preset;
      v.loadPreset(s.id);
      if (p && !v.seqOn && v.stemFollow === "off") for (const n of demoNotes(p)) v.noteOn(n, 0.8, 1.2);
      tell(`« ${s.name} »${p && p.vst !== v.vst ? `, son de ${s.tag}, joué ici.` : "."}`);
      redo();
      return;
    }
    setBusy(s.id);
    try {
      const file = own?.list.find((o) => o.id === s.bank), x = s.video ? await soundOfVideo(s.video, tell) : file ? await bankSound(file, new OfflineAudioContext(2, 1, 44100)) : s.kept ? await rebuild(s.kept, s.name) : null;
      if (tick !== seq.current) return;
      if (!x) { tell(`« ${s.name} » : son introuvable.`); return; }
      v.setSound(x); setHeld({ id: s.id, sound: x });
      if (!v.seqOn) v.noteOn(Math.round(x.root), 0.9, x.loop ? 2.5 : 1.5);
      tell(`Le clavier joue « ${s.name} »${s.song ? `, ${s.song}` : ""}.`);
    } catch (e) {
      if (tick === seq.current) tell(`« ${s.name} » : ${e instanceof Error ? e.message : "son illisible"}`);
    } finally {
      if (tick === seq.current) { setBusy(""); redo(); }
    }
  }

  const drop = (s: Found) => { if (s.kept) { deleteKept(s.id); setCuts(loadKept()); } else deleteUserPreset(s.id); changed(); tell(`« ${s.name} » est supprimé.`); };
  useEffect(() => { walkRef.current = { list, play }; return () => { walkRef.current = null; }; });
  useEffect(() => { left = { scope, fam, year, song }; }, [scope, fam, year, song]);
  useEffect(() => () => { seq.current++; }, []);

  return (
    <section className="hw-group sf" aria-label="Choisir un son">
      <div className="sf-head">
        <input type="search" className="vx-find" value={q} placeholder="Chercher : une chanson, un album, « basse », « nappe »…" aria-label="Chercher un son" onChange={e => { setQ(e.target.value); setMax(120); }} />
        <span role="status">{list.length} sons</span>
        {v.sound && <HwButton label="Revenir au synthé" title="Remet les oscillateurs à la place de l'échantillon" onClick={() => { v.setSound(null); redo(); }} />}
        {scope === "bank" && <>
          <HwButton label="Ouvrir le dossier" onClick={() => { openFolder().catch((e: Error) => tell(e.message)); }} />
          <HwButton label="Relire" onClick={() => { refreshOwn().catch((e: Error) => tell(e.message)); }} />
        </>}
      </div>
      <div className="sf-scopes" role="group" aria-label="Où chercher">
        {SCOPES.map(([id, nom]) => (
          <button key={id} type="button" className="hw-btn" aria-pressed={scope === id} onClick={() => { setScope(id); setYear(0); setSong(null); setFam(""); setMax(120); }}>
            <span>{nom}</span><em>{counts[id]}</em>
          </button>
        ))}
      </div>
      <div className="sf-fams" role="group" aria-label="Sorte de son">
        <button type="button" className="hw-btn" aria-pressed={fam === ""} onClick={() => setFam("")}>Tout <em>{total}</em></button>
        {FAMILIES.map(([id, nom]) => (
          <button key={id} type="button" className="hw-btn" aria-pressed={fam === id} disabled={!famN[id]} onClick={() => setFam(fam === id ? "" : id)}>
            {nom} <em>{famN[id]}</em>
          </button>
        ))}
      </div>
      {(say || busy) && <p role="status" className="sf-say">{say || "Lecture…"}</p>}
      <div className="sf-body" data-songs={browse || inStems || files.length > 1}>
        {files.length > 1 && <nav className="sf-songs" aria-label="Mes banques"><button type="button" className="hw-btn" aria-pressed={song === null} onClick={() => setSong(null)}>Toutes mes banques</button>{files.map((f) => <button key={f} type="button" className="hw-btn" aria-pressed={song === f} onClick={() => { setSong(song === f ? null : f); setMax(120); }}><span>{f}</span><em>{banks.filter((b) => b.song === f).length}</em></button>)}</nav>}
        {inStems && <nav className="sf-songs" aria-label="Mes morceaux"><button type="button" className="hw-btn" aria-pressed={song === null} onClick={() => setSong(null)}><span>Tout ce que j&apos;ai gardé</span><em>{kept2.length}</em></button>{titles.map((t) => <button key={t} type="button" className="hw-btn" aria-pressed={song === t} onClick={() => { setSong(song === t ? null : t); setMax(120); }}><span>{t}</span>{saved.has(t) && <em>{saved.get(t)}</em>}</button>)}</nav>}
        {browse && (
          <nav className="sf-songs" aria-label="Albums et chansons">
            <button type="button" className="hw-btn" aria-pressed={!year} onClick={() => { setYear(0); setSong(null); setMax(120); }}>Toutes les chansons</button>
            {albums.map(a => (
              <details key={a.year} open={year === a.year}>
                <summary style={{ "--c": a.color } as CSSProperties} onClick={e => { e.preventDefault(); setSong(null); setYear(year === a.year ? 0 : a.year); setMax(120); }}>
                  <b>{a.year > 0 ? a.year : "E-mu"}</b><span>{a.title}</span></summary>
                {a.songs.map(x => (
                  <button key={`${x.song}-${x.n}`} type="button" className="hw-btn" aria-pressed={song === x.song} onClick={() => setSong(song === x.song ? null : x.song)}>
                    <span>{x.song || "Autres sons de l'album"}</span><em>{x.n}</em>
                  </button>
                ))}
              </details>
            ))}
          </nav>
        )}
        <div className="sf-list" onKeyDown={arrows}>
          {(browse || inStems) && song && <SongExtras key={song} song={song} from={mySong} v={v} redo={redo} tell={tell} keep={keep} />}
          {inStems && reading && <p role="status">Lecture des stems de ce morceau…</p>}
          {shown.map((s, i) => <Fragment key={s.id}>
          {one && shown[i - 1]?.fam !== s.fam && <h4>{FAMILIES.find(([f]) => f === s.fam)?.[1]}</h4>}
            <div className="sf-row">
              <button type="button" className="hw-btn sf-play" aria-pressed={v.sound ? now === s.id : v.presetId === s.id} aria-busy={busy === s.id} title={s.song ? `${s.song}${s.year > 0 ? `, ${s.year}` : ""}` : s.tag} onClick={() => void play(s)}>
                <span>{busy === s.id ? "Lecture…" : s.name}{s.song && !((browse || inStems) && song) && !bare(s.name).includes(bare(s.song)) && <small>{s.song}</small>}</span><em data-real={s.from === "video" || s.from === "kept"} title={s.video && !ready.has(s.video.v) ? "La vidéo est lue et séparée une seule fois : une à trois minutes, puis tous ses sons sont immédiats" : undefined}>{s.video && !ready.has(s.video.v) ? "Vrai son · à préparer" : s.tag}</em>
              </button>
              {s.id.startsWith("cut:") ? <button type="button" className="hw-btn sf-keep" title="Le garde dans « Mes stems », pour tous les synthés" onClick={() => keep(s.kept!)}>Garder</button> : <button type="button" className="hw-btn sf-star" aria-pressed={favs.has(s.id)} aria-label={`Garder ${s.name} dans les favoris`} title="Favori" onClick={() => toggleFav(s.id)}><Star on={favs.has(s.id)} /></button>}
              {(s.from === "mine" || s.id.startsWith("kept:")) && <button type="button" className="hw-flat" data-danger aria-label={`Supprimer ${s.name}`} onClick={() => drop(s)}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>}
            </div>
        </Fragment>)}
          {list.length > shown.length && <HwButton label="Montrer la suite" onClick={() => setMax(max + 120)} />}
          {!list.length && <p>{scope === "fav" ? "Touche l'étoile d'un son : il reste ici, pour tous les synthés." : scope === "recent" ? "Les derniers sons joués viendront ici." : scope === "stems" ? (song ? (reading ? "" : "Ce morceau n'a pas de stems prêts : lance « Tout préparer » dans Préparation.") : "Choisis un morceau à gauche : ses vrais sons viennent ici, « Garder » les range. Les cellules sauvées y sont aussi.") : scope === "mine" ? "« Garder » enregistre ton réglage ici." : scope === "bank" ? "Ouvre le dossier, dépose un SF2, SFZ ou DecentSampler, puis « Relire »." : "Aucun son ne correspond."}</p>}
        </div>
      </div>
    </section>
  );
}

function Star({ on }: { on: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

const kinds: [string, BankKind][] = [["Basse", "bass"], ["Mélodie", "note"], ["Nappes", "pad"], ["Voix", "voice"]];
function SongExtras({ song, from, v, redo, tell, keep }: TabProps & { song: string; from: Song | null; keep: (k: Kept) => void }) {
  const songs = useSongs()?.songs ?? null;
  const mine = from ?? songs?.find(s => s.dm && bare(s.name).includes(bare(song))) ?? null;
  const seqs = useMemo(() => sequencesOf(v.vst).filter((s) => s.song === song), [v.vst, song]);
  const [busy, setBusy] = useState<BankKind | "">("");
  const [last, setLast] = useState<Kept | null>(null), run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);
  if (!seqs.length && !mine) return null;
  const read = async (kind: BankKind) => {
    if (!mine) return;
    const token = ++run.current;
    setBusy(kind);
    try {
      const ref = await songRef(mine);
      if (run.current !== token) return;
      if (!ref) throw new Error("lecture");
      const sound = await bankOf(ref, kind);
      if (run.current !== token) return;
      if (!sound) { tell("Pas assez de notes nettes pour ce son dans ton morceau."); return; }
      v.setSound(sound); setLast({ id: "", name: `${plainSong(mine.name)} · ${kinds.find(([, k]) => k === kind)![0]}`, ref, bank: kind, morphs: [] });
      if (!v.seqOn) v.noteOn(Math.round(sound.root), 0.9, sound.loop ? 2.5 : 1.5);
      tell(`Le clavier joue les vraies notes de « ${mine.name} ».`);
      redo();
    } catch {
      if (run.current === token) tell("Ce morceau n'a pas pu être lu.");
    } finally {
      if (run.current === token) setBusy("");
    }
  };
  return (
    <div className="sf-extra" role="group" aria-label={`Avec ${song}`}>
      {seqs.length > 0 && <>
        <em>Séquences</em>
        {seqs.map(s => (
          <HwButton key={`${s.pattern}-${s.preset}-${s.label}`} label={s.label} title={`${s.bpm} BPM, avec ${s.sound}`} onClick={() => { v.playSequence({ pattern: s.pattern, preset: s.preset, bpm: s.bpm }); tell(`« ${s.label} » joue avec ${s.sound}.`); redo(); }} />
        ))}
      </>}
      {mine && <>
        <em>Un instrument entier</em>
        {kinds.map(([label, kind]) => (
          <HwButton key={kind} label={busy === kind ? "Lecture…" : label} title={mine.name} disabled={busy !== ""} onClick={() => void read(kind)} />
        ))}
        {last && <HwButton label="Garder" title={last.name} onClick={() => { keep(last); setLast(null); }} />}
      </>}
    </div>
  );
}
