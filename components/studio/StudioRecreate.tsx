// Panneau StudioRecreate : ACE rejoue la composition avec un son d'enregistrement réel.
"use client";

import { RecreateCards } from "./RecreateCards";
import type { Track } from "./track";
import { VST_GATE } from "@/lib/vstGate";
import { blendAt, blendName, blendText, energyWords, place } from "@/lib/styleMap";
import { useState } from "react";
import { resolveRemixSpan, strengthOfIntensity, type RemixIntensity, type RemixScope } from "@/lib/studioRemix";
import type { StudioAct } from "./StudioInspector";

interface Props {
  tracks: Pick<Track, "id" | "name" | "mute" | "clips" | "hue" | "layer" | "kit">[];
  total: number;
  cycle: { a: number; b: number } | null;
  head: number;
  busy: boolean;
  ace: boolean;
  craft: boolean;
  onAct: (a: StudioAct) => void;
}

export const PLAYERS: readonly { id: string; name: string; hint: string; en: string }[] = [
  {
    id: "pop-rock",
    name: "Vrai groupe pop-rock",
    hint: "Batterie, basse et guitares live",
    en: "live drums, electric bass, clean electric guitars, warm analog recording, upbeat band energy",
  },
  {
    id: "strings",
    name: "Orchestre à cordes",
    hint: "Cordes chaleureuses en salle de concert",
    en: "lush string orchestra, violins, violas, cellos, double basses, concert hall reverb, cinematic warmth",
  },
  {
    id: "piano",
    name: "Piano seul",
    hint: "Piano acoustique intime et proche",
    en: "solo acoustic grand piano, close microphone, soft dynamics, intimate room sound, expressive performance",
  },
  {
    id: "folk",
    name: "Folk acoustique",
    hint: "Guitares sèches et voix proche",
    en: "acoustic folk band, steel string guitars, upright bass, brushed percussion, warm natural room",
  },
  {
    id: "synthpop",
    name: "Synthpop années 80",
    hint: "Synthés brillants et batterie électronique",
    en: "1980s synthpop, bright analog synthesizers, drum machine, gated reverb drums, melodic bass, nostalgic chorus",
  },
  {
    id: "dark-electro",
    name: "Électro sombre",
    hint: "Basses profondes et textures nocturnes",
    en: "dark electronic music, deep analog bass, brooding pads, tight programmed drums, nocturnal atmosphere, subtle distortion",
  },
  {
    id: "house",
    name: "House",
    hint: "Groove quatre temps et basses chaudes",
    en: "classic house groove, four on the floor drums, warm bassline, piano stabs, open hi-hats, club energy",
  },
  {
    id: "techno",
    name: "Techno",
    hint: "Pulsation régulière et nappes hypnotiques",
    en: "driving techno, steady kick drum, hypnotic arpeggios, deep sub bass, metallic percussion, warehouse ambience",
  },
  {
    id: "jazz-trio",
    name: "Trio de jazz",
    hint: "Piano, contrebasse et batterie feutrée",
    en: "jazz piano trio, acoustic grand piano, upright double bass, brushes on drums, swing feel, warm club recording",
  },
  {
    id: "trip-hop",
    name: "Trip-hop",
    hint: "Batterie lente et nappes mélancoliques",
    en: "trip hop, slow dusty drum break, deep sub bass, melancholic Rhodes chords, vinyl crackle, smoky atmosphere",
  },
  {
    id: "film-score",
    name: "Musique de film",
    hint: "Nappes larges et tension orchestrale",
    en: "cinematic film score, wide orchestral strings, soft brass, timpani swells, emotional tension, epic hall reverb",
  },
  {
    id: "calm",
    name: "Ambiance calme",
    hint: "Nappes douces et piano lointain",
    en: "calm ambient soundscape, soft pads, distant felt piano, gentle textures, slow breathing space, peaceful mood",
  },
];

export function minutesFor(sec: number): number {
  return Math.max(1, Math.ceil((sec / 60) * 1.2 + 0.5));
}

export function selfTest(): void {
  const ids = new Set<string>();
  for (const player of PLAYERS) {
    if (ids.has(player.id)) {
      throw new Error(`Identifiant de joueur dupliqué : ${player.id}`);
    }
    ids.add(player.id);
    if (player.en.trim().split(/\s+/).filter(Boolean).length < 5) {
      throw new Error(`Prompt anglais trop court pour ${player.id}`);
    }
  }
  const short = minutesFor(10);
  if (short < 1) {
    throw new Error("minutesFor(10) doit être au moins 1");
  }
  if (!(minutesFor(120) > minutesFor(60)) || !(minutesFor(600) > short)) {
    throw new Error("minutesFor doit croître avec la durée");
  }
}

const last: { at: { x: number; y: number }; own: string; near: RemixIntensity; ids: string[] } = {
  at: place(PLAYERS[0]!.id) ?? { x: 0.3, y: 0.7 },
  own: "",
  near: "balanced",
  ids: [],
};

function formatClock(sec: number): string {
  const whole = Math.max(0, Math.round(sec));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function StudioRecreate(props: Props) {
  const { tracks, total, cycle, head, busy, ace, craft, onAct } = props;

  const [chosenIds, setChosenIds] = useState<string[]>(() => {
    const known = new Set(tracks.map((track) => track.id));
    return last.ids.filter((id) => known.has(id));
  });
  const [at, setAt] = useState(last.at); // the point on the map of styles
  const [own, setOwn] = useState<string>(last.own);
  const [near, setNear] = useState<RemixIntensity>(last.near);
  const [scope, setScope] = useState<RemixScope>("passage");

  const trackById = new Map(tracks.map((track) => [track.id, track] as const));
  const validIds = chosenIds.filter((id) => trackById.has(id));
  const ownTrim = own.trim();
  const lit = blendAt(at.x, at.y), of = (id: string) => PLAYERS.find((p) => p.id === id) ?? PLAYERS[0]!;
  const player = { name: blendName(lit, (id) => of(id).name), en: [blendText(lit, (id) => of(id).en), energyWords(at.y)].filter(Boolean).join(", ") };

  const effectiveScope: RemixScope = cycle ? scope : "whole";
  const span = resolveRemixSpan(effectiveScope, total, cycle, Math.max(0, total));
  const lengthClock = formatClock(span.len);
  const minutes = minutesFor(span.len);

  const what =
    validIds.length === 0
      ? "Toutes les pistes"
      : validIds.length === 1
        ? (trackById.get(validIds[0]!)?.name ?? "1 piste")
        : `${validIds.length} pistes`;
  const whoLabel = ownTrim ? "tes mots" : player.name;

  const disabled = !ace || tracks.length === 0 || busy || span.len < 10;
  function remember(nextAt: { x: number; y: number }, nextOwn: string, nextNear: RemixIntensity, nextIds: string[]) {
    Object.assign(last, { at: nextAt, own: nextOwn, near: nextNear, ids: nextIds });
  }

  function selectAll() {
    setChosenIds([]);
    remember(at, own, near, []);
  }

  function toggleTrack(id: string) {
    const next = validIds.includes(id) ? validIds.filter((item) => item !== id) : [...validIds, id];
    setChosenIds(next);
    remember(at, own, near, next);
  }

  function move(x: number, y: number) {
    setAt({ x, y });
    setOwn("");
    remember({ x, y }, "", near, validIds);
  }

  function changeOwn(value: string) {
    setOwn(value);
    remember(at, value, near, validIds);
  }

  function chooseNear(id: RemixIntensity) {
    setNear(id);
    remember(at, own, id, validIds);
  }

  function remake(as?: { name: string; near: RemixIntensity }) {
    if (disabled) return;
    const style = ownTrim || player.en;
    const name = as?.name ?? (ownTrim || player.name);
    onAct({
      do: "remake",
      style,
      name,
      near: strengthOfIntensity(as?.near ?? near),
      parts: [],
      ids: validIds,
      scope: cycle ? scope : "whole",
    });
  }

  const problem = !ace ? "AVA Rapide n'est pas installé : ouvre « Créer »." : !tracks.length ? "Pose d'abord quelques notes ou un rythme." : span.len < 10 ? "Il faut au moins 10 secondes de musique." : busy ? "Le moteur travaille déjà." : null;

  return (
    <RecreateCards players={PLAYERS} at={at} lit={lit} own={own} onMove={move} onOwn={changeOwn}
      tracks={tracks.map((t) => ({ id: t.id, name: t.name, hue: t.hue, thumb: t.layer ? `/module-thumbs/${VST_GATE[t.layer.vst]}.jpg` : t.kit ? "/module-thumbs/vstdrum.jpg" : undefined }))} chosen={validIds} onAll={selectAll} onTrack={toggleTrack}
      near={near === "radical" ? "strong" : near} onNear={chooseNear} scope={cycle ? (scope === "whole" ? "whole" : "passage") : null} onScope={setScope}
      summary={`${what} · ${whoLabel} · ${lengthClock}`} wait={`environ ${minutes} min`} problem={problem} disabled={disabled} onGo={() => remake()} onVary={() => remake({ name: "Variation", near: "subtle" })}
      onNext={() => onAct({ do: "loop", name: "Suite", prompt: ownTrim || player.en, seconds: 15, mode: "follow", target: "", fillPassage: false })} nextOff={busy || !craft || head < 2} />
  );
}
