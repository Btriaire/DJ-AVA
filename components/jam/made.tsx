"use client";
// The sounds the Compositeur made, and the words it shares with AVA Music Studio.
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { Deck } from "@/lib/audio/Deck";
import { addLocalTrack } from "@/lib/library";
import { create, useMusicGen, type GenDone, type Owner } from "@/lib/musicGenClient";
import { CHIPS } from "@/lib/musicGenPlan";
import { keyOf } from "@/lib/musicGenPresets";
import { HwButton } from "../hw/HwButton";

export const FR = new Map<string, string>([...CHIPS.flatMap(([, l]) => l.map(([fr, en]) => [en, fr] as const)), ["deep house", "Deep house"], ["acid techno", "Acid techno"], ["minimal techno", "Minimal"], ["dub reggae", "Reggae dub"], ["jazz", "Jazz"], ["rock", "Rock"], ["latin pop", "Latino"], ["afrobeats", "Afrobeats"], ["80s synthwave", "Années 80"], ["soul", "Soul"], ["piano, classical", "Piano classique"], ["downtempo, chill", "Chill"], ["pop", "Pop"], ["french pop", "Pop française"], ["electro", "Électro"], ["electronic", "Électronique"]]);
export const REMIX: [string, string, number][] = [["techno", "Techno", 285], ["house", "House", 60], ["dub techno", "Dub techno", 200], ["drum and bass", "Drum and bass", 145], ["trance", "Trance", 250], ["disco funk", "Disco", 25], ["ambient", "Ambient", 175], ["hip hop", "Hip-hop", 90], ["80s synthwave", "Années 80", 330]];
export const KEYS = Array.from({ length: 24 }, (_, i) => `${(i >> 1) + 1}${i % 2 ? "B" : "A"}`), keyFr = (c: string) => `${c} · ${keyOf(c).replace(" minor", "m").replace(" major", "").replace("#", "♯")}`;
export const LANGS = [["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["it", "Italien"], ["de", "Allemand"], ["pt", "Portugais"]];
export const clock = (s: number) => (s < 60 ? `${s} s` : s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export interface Made extends GenDone { id: number; url: string; kept: boolean }
const store: Partial<Record<Owner, Made[]>> = {}; // the last sounds, kept while the app is open: closing the module loses nothing
let n = 0;
export const nextNumber = () => ++n;

export function useMade(owner: Owner, engine: DJEngine, onLibraryChange: () => void) {
  const [list, setList] = useState<Made[]>(store[owner] ?? []), [playing, setPlaying] = useState(0), [say, setSay] = useState(""), ear = useRef<HTMLAudioElement | null>(null);
  const all = () => store[owner] ?? [], put = (next: Made[]) => { store[owner] = next; setList(next); };
  const gen = useMusicGen(owner, (d) => {
    const next = [{ ...d, id: ++n, url: URL.createObjectURL(new Blob([d.bytes], { type: "audio/wav" })), kept: false }, ...all()];
    next.slice(6).forEach((m) => URL.revokeObjectURL(m.url)); // ponytail: six sounds in memory, three minutes weigh 52 MB
    put(next.slice(0, 6));
    setSay("C'est prêt : écoute-le, ou pose-le sur un deck.");
  });
  useEffect(() => () => ear.current?.pause(), []);
  const hush = () => { setSay(""); ear.current?.pause(); setPlaying(0); };
  const listen = (m: Made) => {
    const a = (ear.current ??= new Audio());
    a.onended = () => setPlaying(0);
    if (playing === m.id) { a.pause(); setPlaying(0); return; }
    a.src = m.url;
    a.play().then(() => setPlaying(m.id), () => setSay("Ce son ne se lit pas."));
  };
  const load = async (m: Made, letter: "A" | "B") => {
    const d: Deck = letter === "A" ? engine.deckA : engine.deckB;
    if (d.playing) return setSay(`Le deck ${letter} joue : mets-le en pause d'abord.`);
    ear.current?.pause(); setPlaying(0);
    try { await d.load(m.bytes.slice(0), m.name); setSay(`Posé sur le deck ${letter}.`); } catch { setSay("Ce son ne se charge pas."); }
  };
  const keep = async (m: Made) => {
    if (m.kept) return setSay("Déjà rangé dans ta bibliothèque.");
    try {
      await addLocalTrack(new Blob([m.bytes], { type: "audio/wav" }), m.name, { group: "Compositeur" });
      onLibraryChange(); put(all().map((x) => (x.id === m.id ? { ...x, kept: true } : x))); setSay("Rangé dans ta bibliothèque, groupe « Compositeur ».");
    } catch { setSay("Pas assez de place pour le garder."); }
  };
  const again = (m: Made) => { // the same request, another draw
    setSay("");
    const base = m.name.replace(/ · version \d+$/, ""), last = all().map((x) => (x.name.startsWith(base) ? +(/ · version (\d+)$/.exec(x.name)?.[1] ?? 1) : 0));
    void create(owner, `${base} · version ${Math.max(...last) + 1}`, m.plan, m.source);
  };
  return { list, playing, say, setSay, gen, hush, listen, load, keep, again };
}

export function MadeList({ box }: { box: ReturnType<typeof useMade> }) {
  const { list, playing, gen } = box;
  if (!list.length) return null;
  return (
    <ul className="mk-made" aria-label="Mes créations">
      {list.map((m) => (
        <li key={m.id}>
          <button type="button" className="hw-transport hw-transport-play mk-play" aria-pressed={playing === m.id} aria-label={`${playing === m.id ? "Arrêter" : "Écouter"} ${m.name}`} onClick={() => box.listen(m)}><svg viewBox="0 0 24 24" aria-hidden="true">{playing === m.id ? <path d="M7 6h10v12H7z" /> : <path d="M8 5v14l11-7z" />}</svg></button>
          <strong>{m.name}</strong>
          <HwButton label="Deck A" onClick={() => void box.load(m, "A")} />
          <HwButton label="Deck B" onClick={() => void box.load(m, "B")} />
          <HwButton label="Refaire" disabled={gen.busy} title="La même demande, une autre version" onClick={() => box.again(m)} />
          <HwButton label={m.kept ? "Gardé" : "Garder"} on={m.kept} title="Le range dans ta bibliothèque" onClick={() => void box.keep(m)} />
        </li>
      ))}
    </ul>
  );
}
