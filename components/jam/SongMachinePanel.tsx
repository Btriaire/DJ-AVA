"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { machineOf, midiOf, scoreOfMidi, scoreOfSong, type Score } from "@/lib/audio/songMachine";
import type { Song } from "@/lib/audio/vstCuts";
import { listMidi, MIDI_PLAY, midiUrl, takeMidi, type MidiEntry } from "@/lib/midiPrep";
import { useSongs, StopButton } from "./vstTabs";
import { HwButton } from "../hw/HwButton";
import { VST_PRESETS } from "@/lib/vstPresets";
import { HwFrame, HwTop, HwDial } from "../hw/HwFrame";
import { useFrameLoop } from "../frameLoop";
import { downloadBlob } from "@/lib/atelier/download";
import { SoundPick } from "./SoundPick";
import { DRUM_KITS, VstDrumInstance } from "@/lib/audio/vstDrumCore";
import type { VstInstance } from "@/lib/audio/vstCore";
import "./songMachine.css";

type M = ReturnType<typeof machineOf>;
type LaneRow = { id: string; name: string; role: string; on: boolean; solo: boolean; vol: number; kit: string; drums: boolean };

const HUE: Record<string, string> = { drums: "oklch(0.80 0.15 85)", bass: "oklch(0.72 0.14 250)", piano: "oklch(0.76 0.13 165)", melody: "oklch(0.74 0.16 35)", chords: "oklch(0.76 0.11 205)", voice: "oklch(0.80 0.12 15)" };
const roleColor = (r: string) => HUE[r] ?? "oklch(0.78 0.13 70)";
const fmtTime = (t: number) => { const v = Math.max(0, t || 0); return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`; };
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "morceau";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const readLanes = (m: M): LaneRow[] => (m.score?.tracks ?? []).flatMap((t) => { const l = m.lanes.get(t.id); return l ? [{ id: t.id, name: t.name, role: t.role, on: l.on, solo: l.solo, vol: l.player.loud, kit: l.player instanceof VstDrumInstance ? l.player.kit : "", drums: t.role === "drums" }] : []; });

export function SongMachinePanel({ engine }: { engine: DJEngine }) {
  const machine = useMemo(() => machineOf(engine), [engine]);
  const songs = useSongs();
  const [q, setQ] = useState(""); const [loaded, setLoaded] = useState(false); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("Choisis un de tes morceaux, ou pose un fichier MIDI que tu possèdes. Chaque partie reçoit un son de l'album : tu peux tout changer.");
  const [title, setTitle] = useState(""); const [source, setSource] = useState("");
  const [score, setScore] = useState<Score | null>(null); const [lanes, setLanes] = useState<LaneRow[]>([]);
  const [playing, setPlaying] = useState(false); const [loopOn, setLoopOn] = useState(false);
  const [speed, setSpeed] = useState(100); const [semis, setSemis] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null); const timeRef = useRef<HTMLDivElement>(null); const fileRef = useRef<HTMLInputElement>(null);
  const ledRefs = useRef(new Map<string, HTMLElement>()); const cvRefs = useRef(new Map<string, HTMLCanvasElement>());
  const playingRef = useRef(false); const totalRef = useRef(1);
  const say = useCallback((s: string) => setMsg(s), []);
  const total = score?.sec ?? 1, bpmBase = score?.bpm ?? 0; const bpm = bpmBase > 0 ? Math.round(bpmBase * (speed / 100)) : 0;
  const refresh = () => setLanes(readLanes(machine));
  const [real, setReal] = useState<string | null>(null), [canReal, setCanReal] = useState(false);
  const [like, setLike] = useState(true); // through the colour and the levels of the record
  const [alike, setAlike] = useState<Record<string, string[]>>({}); // part -> the three sounds nearest to its stem
  const apply = (sc: Score, name: string, from: string, origin: M["origin"] = null) => { machine.load(sc, origin); setReal(null); setLike(true); setAlike({}); setCanReal(!!origin); setScore(sc); setTitle(name); setSource(from); setLoaded(true); setLoopOn(false); refresh(); };
  async function onFaithful() { // each part takes the sound heard as the nearest to its stem, then its colour and its levels; the real voice
    setBusy(true);
    try { setAlike(await machine.faithful(say)); setMsg("Prêt : chaque partie a reçu le son le plus proche du disque, sa couleur et ses nuances. Appuie sur Lecture, puis change ce que tu veux."); }
    catch (e) { setMsg(`Les sons du disque n'ont pas pu être repris : ${errMsg(e)}`); } finally { setReal(machine.realId); refresh(); setBusy(false); }
  }
  async function loadSong(s: Song) {
    if (busy) return; setBusy(true); setMsg(`Analyse de « ${s.name} »…`);
    try { apply(await scoreOfSong(s, say), s.name, s.dm ? "Bibliothèque — DM" : "Bibliothèque", { song: s, shift: 0 }); await onFaithful(); }
    catch (e) { setMsg(`Analyse impossible : ${errMsg(e)}`); } finally { setBusy(false); }
  }
  async function loadMidi(file: File) {
    if (busy) return;
    if (!/\.midi?$/i.test(file.name)) { setMsg("Format refusé : il faut un fichier .mid ou .midi."); return; }
    setBusy(true); setMsg(`Lecture de « ${file.name} »…`);
    try { apply(scoreOfMidi(file.name.replace(/\.midi?$/i, ""), await file.arrayBuffer()), file.name.replace(/\.midi?$/i, ""), `Fichier MIDI — ${file.name}`); }
    catch (e) { setMsg(`Fichier MIDI illisible : ${errMsg(e)}`); } finally { setBusy(false); }
  }
  const [mine, setMine] = useState<MidiEntry[]>([]);
  async function loadMine(song: string, file: string) {
    setBusy(true); setMsg(`Lecture de « ${song} »…`);
    try { const [r, all] = await Promise.all([fetch(midiUrl(song, file)), listMidi()]), e = all.find((x) => x.song === song); if (!r.ok) throw new Error("il n'est plus dans le dossier"); apply(scoreOfMidi(song, await r.arrayBuffer()), song, "Mes MIDI", e?.hash && e.shift !== undefined && !file.startsWith("Boucle") ? { song: { id: e.hash, name: song, hash: e.hash, dm: false, year: 0 }, shift: e.shift } : null); if (machine.origin) await onFaithful(); else setMsg(`« ${song} » est prêt : appuie sur Lecture.`); }
    catch (e) { setMsg(`Fichier MIDI illisible : ${errMsg(e)}`); } finally { setBusy(false); }
  }
  useEffect(() => { let live = true; void listMidi().then((l) => { if (live) setMine(l); }); return () => { live = false; }; }, [loaded]);
  useEffect(() => { const take = () => { const a = takeMidi(); if (a) void loadMine(a.song, a.file); }, id = setTimeout(take, 0); window.addEventListener(MIDI_PLAY, take); return () => { clearTimeout(id); window.removeEventListener(MIDI_PLAY, take); }; });
  async function dress(id: string, how: () => void | Promise<unknown>) { // another sound for a part, then set on the record again
    setBusy(true); try { await how(); refresh(); if (canReal) { await machine.match(say, id); setMsg("Le nouveau son a pris la couleur et les nuances du disque."); } } catch (e) { setMsg(`Réglage impossible : ${errMsg(e)}`); } finally { refresh(); setBusy(false); }
  }
  async function onReal(id: string) {
    setBusy(true); setMsg("Je charge le vrai stem…");
    try { await machine.original(id); setMsg(machine.realId ? "Le vrai stem joue à la place de l'instrument. Appuie encore sur Original pour revenir." : "L'instrument est revenu."); }
    catch (e) { setMsg(`Original impossible : ${errMsg(e)}`); } finally { setReal(machine.realId); setBusy(false); }
  }
  async function onAlike() {
    setBusy(true); const got: Record<string, string[]> = {}, bad: string[] = [];
    for (const l of lanes) if (!l.drums) {
      setMsg(`J'écoute le vrai son : ${l.name}…`);
      try { got[l.id] = await machine.alike(l.id); if (got[l.id][0]) machine.wear(l.id, got[l.id][0]); } catch { bad.push(l.name); }
      if (machine.score !== score) { setBusy(false); return; } // another song was loaded meanwhile
    }
    setAlike(got); refresh(); await machine.match(say).catch(() => {}); refresh(); setBusy(false);
    setMsg(`${Object.keys(got).length ? "Chaque piste a reçu le VST le plus proche de son stem. Les boutons 1, 2 et 3 changent de proposition." : ""}${bad.length ? ` Pas assez de notes claires pour : ${bad.join(", ")}.` : ""}`.trim());
  }
  async function onWav() {
    if (busy || !loaded) return; setBusy(true); setMsg("Rendu du fichier WAV en cours…");
    try {
      downloadBlob(await machine.exportWav(say), `${slug(title)}.wav`); setMsg("Fichier WAV prêt.");
    } catch (e) { setMsg(`Rendu impossible : ${errMsg(e)}`); } finally { setBusy(false); }
  }
  async function onDeck(d: "A" | "B") {
    if (busy || !loaded) return; setBusy(true); setMsg(`Envoi vers la platine ${d}…`);
    try { await machine.sendToDeck(d, say); setMsg(`Morceau envoyé sur la platine ${d}.`); }
    catch (e) { setMsg(`Envoi impossible : ${errMsg(e)}`); } finally { setBusy(false); }
  }
  function toggleLoop() {
    if (loopOn) { machine.setLoop(null); setLoopOn(false); return; }
    const bar = (bpmBase > 0 ? 60 / bpmBase : 0.5) * 4, start = Math.max(0, Math.floor((machine.pos || 0) / bar) * bar);
    machine.setLoop([start, start + bar * 4]); setLoopOn(true);
  }
  useEffect(() => { totalRef.current = total || 1; }, [total]);
  useEffect(() => {
    if (!score) return; const dur = total || 1;
    cvRefs.current.forEach((cv, id) => {
      const w = cv.clientWidth || 640, h = 46, dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const ctx = cv.getContext("2d"); if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1; ctx.strokeStyle = "oklch(0.62 0.02 70 / 0.3)";
      for (let i = 1; i < 8; i++) { const x = Math.round((w * i) / 8) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      ctx.fillStyle = roleColor(lanes.find((l) => l.id === id)?.role ?? "part");
      const tr = score.tracks.find((t) => t.id === id), low = tr?.role === "drums" ? 0 : 24, high = tr?.role === "drums" ? 7 : 72;
      for (const n of tr?.plays ?? []) ctx.fillRect((n.at / dur) * w, h - 6 - Math.max(0, Math.min(1, (n.m - low) / high)) * (h - 12), Math.max(1.5, (n.d / dur) * w), 3.5);
    });
  }, [score, lanes, total]);
  const tick = useCallback(() => {
    const m = machine, tot = totalRef.current || 1, pos = Math.max(0, m.pos || 0);
    rootRef.current?.style.setProperty("--sm-pos", `${Math.min(100, (pos / tot) * 100).toFixed(2)}%`);
    if (timeRef.current) timeRef.current.textContent = `${fmtTime(pos)} / ${fmtTime(tot)}`;
    const p = !!m.playing; if (p !== playingRef.current) { playingRef.current = p; setPlaying(p); }
    m.lanes.forEach((lane, id) => { const el = ledRefs.current.get(id); if (el) { const lit = Date.now() - lane.note < 160 ? "1" : "0"; if (el.dataset.led !== lit) el.dataset.led = lit; } });
  }, [machine]);
  useFrameLoop(rootRef, tick, 30);
  const k = q.trim().toLowerCase();
  const list = (songs?.songs ?? []).filter((s) => !k || s.name.toLowerCase().includes(k)).sort((a, b) => Number(!!b.dm) - Number(!!a.dm) || (b.year ?? 0) - (a.year ?? 0));

  return (
    <HwFrame label="Recréer un morceau">
      <HwTop title="Recréer un morceau">
        <HwButton label="Début" title="Revenir au début du morceau" on={false} disabled={busy || !loaded} onClick={() => machine.seek(0)} />
        <HwButton label={playing ? "Pause" : "Lecture"} title="Lancer ou suspendre la lecture" on={playing} disabled={busy || !loaded} onClick={() => (machine.playing ? machine.pause() : machine.play())} />
        {canReal ? <><HwButton label="Au plus près du disque" title="Essayer plusieurs sons pour chaque partie, garder le plus proche de son stem, et reprendre la vraie voix" on={false} disabled={busy || !loaded} onClick={() => void onFaithful()} />
        <HwButton label="Que des VST" title="Donner à chaque partie le son de synthétiseur qui ressemble le plus à son stem, sans rien prendre au disque" on={false} disabled={busy || !loaded} onClick={() => void onAlike()} />
        <HwButton label="Comme le disque" title="Donner à chaque instrument la couleur, le volume et les nuances de son stem" on={like} disabled={busy || !loaded} onClick={() => { machine.setLike(!like); setLike(!like); }} /></> : null}
        <HwButton label="Boucle 4 mes." title="Boucler quatre mesures autour de la tête" on={loopOn} disabled={busy || !loaded} onClick={toggleLoop} />
        <HwDial label="Vitesse" value={speed} min={50} max={150} def={100} size={44} fmt={(x) => `${Math.round(x)} %`} onChange={(x) => { setSpeed(x); machine.setSpeed(x / 100); }} />
        <HwDial label="Tonalité" value={semis} min={-12} max={12} def={0} size={44} fmt={(x) => `${x > 0 ? "+" : ""}${Math.round(x)}`} onChange={(x) => { setSemis(x); machine.setSemis(x); }} />
        <StopButton stop={() => { machine.stopAll(); setPlaying(false); }} what="le magnétophone" />
      </HwTop>
      <div className="sm-screen">
        <div className="sm-title">{title || "Aucun morceau chargé"}</div>
        <div className="sm-time" ref={timeRef}>0:00 / 0:00</div>
        <div className="sm-meta"><span>{bpm > 0 ? `${bpm} BPM` : "— BPM"}</span><span>{score?.key ?? "—"}</span><span>{source || "notes : —"}</span></div>
      </div>
      <div className={loaded ? "sm-doors sm-closed" : "sm-doors"}>
        <div className="sm-swap"><span className="sm-loaded">Chargé : {title || "aucun morceau"}</span><HwButton label="Changer de morceau" title="Rouvrir la bibliothèque et le dépôt MIDI" on={false} disabled={busy} onClick={() => setLoaded(false)} /></div>
        <section className="sm-door">
          <h3 className="sm-h">Mes chansons</h3>
          <input className="sm-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" aria-label="Rechercher une chanson" />
          <ul className="sm-list">
            {list.map((s) => (
              <li key={s.id}><button type="button" className="sm-song" disabled={busy} onClick={() => void loadSong(s)}><span className="sm-songname">{s.name}</span>{s.dm ? <span className="sm-tag">DM</span> : null}<span className="sm-year">{s.year || ""}</span></button></li>
            ))}
            {list.length === 0 ? <li className="sm-empty">{songs ? "Aucun morceau ne correspond" : "Chargement de la bibliothèque…"}</li> : null}
          </ul>
        </section>
        <section className="sm-door">
          <h3 className="sm-h">Mes MIDI</h3>
          <ul className="sm-list">
            {mine.map((m) => <li key={m.song + m.files[0]}><button type="button" className="sm-song" disabled={busy} onClick={() => void loadMine(m.song, m.files[0])}><span className="sm-songname">{m.song}</span>{m.hash ? <span className="sm-tag">Stems</span> : null}<span className="sm-year">{m.bpm ? Math.round(m.bpm) : ""}</span></button></li>)}
            {mine.length === 0 ? <li className="sm-empty">Convertis un morceau dans Préparation, ou range tes fichiers .mid dans Musique, dossier DJSynth MIDI</li> : null}
          </ul>
        </section>
        <section className="sm-door" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void loadMidi(f); }}>
          <h3 className="sm-h">Fichier MIDI</h3>
          <p className="sm-drop">Dépose un fichier .mid ici</p>
          <HwButton label="Choisir un fichier" title="Choisir un fichier MIDI sur le disque" on={false} disabled={busy} onClick={() => fileRef.current?.click()} />
          <input ref={fileRef} className="sm-file" type="file" accept=".mid,.midi,audio/midi" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadMidi(f); e.target.value = ""; }} />
        </section>
      </div>
      <div className="sm-lanes" ref={rootRef}>
        {lanes.map((l) => (
          <div className="sm-row" key={l.id}>
            <i className="sm-led" data-led="0" aria-hidden="true" ref={(el) => { if (el) ledRefs.current.set(l.id, el); else ledRefs.current.delete(l.id); }} /><span className="sm-lname">{l.name}</span>
            <HwButton label="Couper" title={l.on ? "Couper cette piste" : "Rétablir cette piste"} on={!l.on} disabled={busy} onClick={() => { machine.toggle(l.id); refresh(); }} />
            <HwButton label="Seule" title="N'écouter que cette piste" on={l.solo} disabled={busy} onClick={() => { machine.solo(l.id); refresh(); }} />
            {canReal ? <HwButton label="Original" title={real === l.id ? "Revenir à l'instrument" : "Écouter le vrai stem à la place de l'instrument, au même endroit"} on={real === l.id} disabled={busy} onClick={() => void onReal(l.id)} /> : null}
            {canReal && l.role !== "voice" ? <HwButton label="Vrai son" title="Jouer cette partie avec ses propres notes, découpées dans son stem" on={machine.isOwn(l.id)} disabled={busy} onClick={() => void dress(l.id, () => machine.contest(say, l.id))} /> : null}
            {l.drums ? (
              <select className="sm-kit" aria-label="Kit de batterie" value={l.kit} disabled={busy} onChange={(e) => { const k = e.target.value; void dress(l.id, () => machine.wear(l.id, k)); }}>{l.kit === "song" ? <option value="song">Frappes du morceau</option> : null}{DRUM_KITS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
            ) : <SoundPick v={machine.lanes.get(l.id)!.player as VstInstance} onPick={(id) => void dress(l.id, () => machine.wear(l.id, id))} />}
            {(alike[l.id] ?? []).map((id, i) => <HwButton key={id} label={`${i + 1}`} title={`Son proche numéro ${i + 1} : ${VST_PRESETS.find((p) => p.id === id)?.name ?? id}`} on={(machine.lanes.get(l.id)?.player as VstInstance | undefined)?.presetId === id} disabled={busy} onClick={() => void dress(l.id, () => machine.wear(l.id, id))} />)}
            <HwDial label="Volume" value={l.vol} min={0} max={3} def={1} size={44} fmt={(x) => `${Math.round(x * 100)} %`} onChange={(x) => { machine.lanes.get(l.id)?.player.setLoud(x); refresh(); }} />
            <div className="sm-track"><canvas className="sm-canvas" ref={(el) => { if (el) cvRefs.current.set(l.id, el); else cvRefs.current.delete(l.id); }} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (r.width > 0) machine.seek(((e.clientX - r.left) / r.width) * total); }} /><span className="sm-play" aria-hidden="true" /></div>
          </div>
        ))}
        {lanes.length === 0 ? <p className="sm-empty">Charge un morceau pour voir ses pistes.</p> : null}
      </div>
      <div className="sm-foot">
        <HwButton label="Sur la platine A" title="Envoyer le morceau sur la platine A" on={false} disabled={busy || !loaded} onClick={() => void onDeck("A")} />
        <HwButton label="Sur la platine B" title="Envoyer le morceau sur la platine B" on={false} disabled={busy || !loaded} onClick={() => void onDeck("B")} />
        <HwButton label="Fichier MIDI" title="Garder la partition en fichier .mid, pour un autre logiciel" on={false} disabled={busy || !loaded} onClick={() => { if (score) downloadBlob(new Blob([midiOf(score) as BlobPart], { type: "audio/midi" }), `${slug(title)}.mid`); }} />
        <HwButton label="Fichier WAV" title="Exporter le morceau en fichier WAV" on={false} disabled={busy || !loaded} onClick={() => void onWav()} />
      </div>
      <p className="sm-status" role="status" aria-live="polite">{msg}</p>
    </HwFrame>
  );
}
