"use client";
// En direct: music that never stops, steered with the finger while it plays (Magenta RealTime 2, on this Mac).
import { useState, useSyncExternalStore } from "react";
import { chordsOf, KEEP, MAX_STYLES, type LiveMusic } from "@/lib/liveMusic";
import { CHIPS } from "@/lib/musicGenPlan";
import type { Song } from "@/lib/studioSong";
import { Pick, Surface } from "./StudioInspector";

const HUES = [245, 75, 330, 145];

export function StudioLive({ live, song, busy, onKeep }: { live: LiveMusic; song: Song | null; busy: boolean; onKeep: () => void }) {
  const look = useSyncExternalStore(live.subscribe, live.getLook, live.getLook), [text, setText] = useState(""), { styles } = live, chords = chordsOf(song?.key || "A minor"), full = styles.length >= MAX_STYLES;
  const flip = (s: LiveMusic["styles"][number]) => { const has = styles.some((x) => x.name === s.name); if (has ? styles.length > 1 : !full) live.set({ styles: has ? styles.filter((x) => x.name !== s.name) : [...styles, s] }); };
  const add = () => { const w = text.trim(); if (w && !full && !styles.some((s) => s.name === w)) { flip({ name: w, words: w }); setText(""); } };
  const list = [...(song ? [{ name: song.title, song: song.id }] : []), ...CHIPS[0][1].map(([fr, en]) => ({ name: fr, words: en }))], own = styles.filter((s) => !list.some((x) => x.name === s.name));
  return (
    <>
      <p className="lg-note">Une musique sans fin, jouée au fur et à mesure. Elle sort dans le mixage, avec tes decks.</p>
      <button type="button" className="hw-go lg-go" disabled={busy && !look.on} onClick={() => { if (look.on) live.stop(); else void live.start(); }}>{look.on ? "Arrêter" : "Lancer la musique"}</button>
      <p className={look.late || look.msg ? "lg-note lg-warn" : "lg-note"} role="status">{look.late ? "Ton Mac n'arrive pas à suivre : ferme ce qui calcule à côté." : look.on ? (look.heard ? "Elle joue. Un changement s'entend après une seconde environ." : "Préparation… Un style nouveau demande quelques secondes, un vrai morceau une vingtaine.") : look.msg}</p>
      <div className="lg-pick" role="group" aria-label="Styles">
        <b>Styles ({styles.length} sur {MAX_STYLES})</b>
        <div>{[...own, ...list].map((s) => { const on = styles.some((x) => x.name === s.name); return <button key={s.name} type="button" className="hw-btn" aria-pressed={on} disabled={!on && full} onClick={() => flip(s)}>{s.name}</button>; })}</div>
      </div>
      <div className="lg-line"><input className="prep-input lg-field" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} aria-label="Ton style, avec tes mots" placeholder="Tes mots, plutôt en anglais" /><button type="button" className="hw-btn lg-key" disabled={full || !text.trim()} onClick={add}>Ajouter</button></div>
      {styles.length > 1 && <><p className="lg-note">Glisse le point vers un style pour l&apos;entendre davantage.</p><Surface nodes={styles.map((s, i) => ({ id: s.name, name: s.name, hue: HUES[i] }))} from={live.point} onLevels={(_, point) => live.set({ point })} /></>}
      <Pick label={song?.key ? "Accord, dans la tonalité du morceau" : "Accord"} value={live.chord} options={[["", "Libre"], ...chords.map((c) => [c.name, c.name] as const)]} onChange={(chord) => live.set({ chord, notes: chords.find((c) => c.name === chord)?.notes ?? [] })} />
      <Pick label="Batterie" value={live.drums ? "oui" : "non"} options={[["oui", "Avec"], ["non", "Sans"]]} onChange={(v) => live.set({ drums: v === "oui" })} />
      <Pick label="Fantaisie" value={live.wild} options={[[0.9, "Sage"], [1.3, "Normale"], [1.7, "Folle"]]} onChange={(wild) => live.set({ wild })} />
      <label className="lg-stack">Volume <input type="range" min={0} max={1.5} step={0.01} value={live.level} onChange={(e) => live.set({ level: +e.target.value })} /></label>
      <button type="button" className="hw-btn lg-key" disabled={busy || look.seconds < 1} onClick={onKeep}>Garder ce qui a joué{look.seconds ? ` (${look.seconds >= KEEP ? "3 dernières minutes" : `${look.seconds} s`})` : ""}</button>
      <p className="lg-credit">Moteur <a href="https://github.com/magenta/magenta-realtime" target="_blank" rel="noreferrer">Magenta RealTime 2</a>, de Google ; idée de <a href="https://github.com/eyalamirmusic/MagnetaRT" target="_blank" rel="noreferrer">MagnetaRT</a>, d&apos;Eyal Amir.</p>
    </>
  );
}
