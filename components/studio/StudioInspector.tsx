"use client";
// The tools of AVA Music Studio: write a song, create a new song inspired by an existing one (Suno Studio workflow), edit, restyle stems, add sounds.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { loadLibrary } from "@/lib/library";
import type { Ask } from "@/lib/musicGenClient";
import { CHIPS, ENGINES, minutes, promptOf, REMAKE_MAX, remakeWait, singSeconds, SONG_MAX, studioWait, type GenEngine, type StudioAsk, type StudioOp } from "@/lib/musicGenPlan";
import { keyOf, presetsOf } from "@/lib/musicGenPresets";
import {
  applyPersonaPatch,
  AVOID_CHIPS,
  buildStudioPrompt,
  deletePersona,
  describePersona,
  ENERGIES,
  extractDna,
  harmonicKey,
  INSTRUMENTS,
  loadPersonas,
  LYRIC_TEMPLATES,
  savePersona,
  STYLES_FULL,
  surpriseRecipe,
  type InspireMode,
  type KeyMode,
  type StudioPersona,
} from "@/lib/studioInspire";
import type { Play, Voice } from "@/lib/studioMelody";
import type { MasterPreset } from "@/lib/studioMaster";
import { CRAFT_RECIPES, craftSummary, type CraftMode } from "@/lib/studioCraft";
import { resolveCraftTarget, type RemixScope } from "@/lib/studioRemix";
import { ring, surfaceLevels, type Song } from "@/lib/studioSong";
import { FR, KEYS, keyFr, LANGS, REMIX } from "../jam/made";
import type { FxKind } from "@/lib/studioFx";
import { StudioRemix } from "./StudioRemix";
import { StudioRecreate } from "./StudioRecreate";
import { StyleMap } from "./StyleMap";
import { LengthDial, MoodPads, VoiceTiles } from "./CreateLook";
import { blendAt, SONG_SPOTS } from "@/lib/styleMap";
import { StudioLive } from "./StudioLive";
import type { LiveMusic } from "@/lib/liveMusic";
import type { Cycle, Track } from "./track";

export type Use = Record<string, "in" | "keep" | "out">; // what a new song does with each instrument of the reference
export type StudioAct =
  | { do: "studio"; plan: Ask; refId?: string }
  | { do: "separate"; six: boolean }
  | { do: "remake"; style: string; name: string; near: number; parts: string[]; ids?: string[]; scope?: RemixScope }
  | { do: "inspire"; plan: Ask; title: string; use: Use; refId: string; count: number }
  | { do: "fx"; kind: FxKind; amount: number; ids: string[] }
  | { do: "master"; preset: MasterPreset }
  | { do: "normalize"; ceilingDb: number }
  | { do: "width"; width: number }
  | { do: "fade"; fadeIn: number; fadeOut: number }
  | { do: "trim" }
  | { do: "reverse" }
  | { do: "undo" }
  | { do: "loop"; name: string; prompt: string; seconds: number; mode: CraftMode; target: string; fillPassage: boolean }
  | { do: "melody"; play: Play; voice: Voice; octave: number; name: string }
  | { do: "layer" }
  | { do: "bounce" | "crop" | "without" | "twice" | "live" };

interface Props {
  open: boolean; onOpen: (v: boolean) => void;
  song: Song | null;
  songs: Song[];
  tracks: Track[];
  total: number;
  head: number;
  cycle: Cycle | null;
  encoder: boolean;
  stems: boolean[];
  busy: boolean;
  canUndo: boolean;
  loudness?: { peakDb: number; rmsDb: number; crestDb: number } | null;
  live: LiveMusic;
  installed: Record<GenEngine, boolean> | null;
  inspireSignal?: { songId: string; seq: number } | null;
  personaSignal?: { personaId: string; seq: number } | null;
  personaRev?: number;
  onAct: (a: StudioAct) => void;
  onLevels: (gains: number[]) => void;
  onRedo: (ids: string[]) => void;
  onWords: (p: { style?: string; lyrics?: string }) => void;
  onNotice?: (text: string) => void;
}

const SAVE = "djsynth.avastudio.v2";
const LEGACY_SAVE = "djsynth.acemusic.v1";
const PARTS = [
  ["[Intro]", "Intro"],
  ["[Verse]", "Couplet"],
  ["[Pre-Chorus]", "Pré-refrain"],
  ["[Chorus]", "Refrain"],
  ["[Drop]", "Drop"],
  ["[Bridge]", "Pont"],
  ["[Outro]", "Fin"],
] as const;

const START = {
  title: "",
  style: "house",
  blendStyle: "",
  moods: [] as string[],
  instruments: [] as string[],
  energy: "",
  text: "",
  avoid: [] as string[],
  avoidText: "",
  voice: "",
  lyrics: "",
  language: "fr",
  seconds: 210,
  bpm: 124,
  camelot: "",
  count: 1,
  wild: 1,
  score: false,
  fastMode: false,
  inspireMode: "none" as InspireMode,
  refId: "",
  personaId: "",
  keepRefVibe: true,
  tempoMode: "same" as "same" | "down" | "up" | "free",
  keyMode: "neighbor" as KeyMode,
  audioStrength: 0.14,
  long: 180,
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const read = (): typeof START => {
  try {
    const raw = localStorage.getItem(SAVE) ?? localStorage.getItem(LEGACY_SAVE) ?? "{}";
    return { ...START, ...JSON.parse(raw) };
  } catch {
    return START;
  }
};
const NOTHING: Omit<StudioAsk, "op" | "title"> = { song: "", from: 0, to: 0, length: 0, strength: 0.5, count: 1, score: false, wild: 1, semitones: 0 };
const STEMS = [["drums", "Batterie"], ["bass", "Basse"], ["other", "Autres"], ["vocals", "Voix"]] as const;

function Parts({ label, all, options, value, onChange }: { label: string; all: string; options: readonly (readonly [string, string])[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="lg-pick" role="group" aria-label={label}>
      <b>{label}</b>
      <div>
        <button type="button" className="hw-btn" aria-pressed={!value.length} onClick={() => onChange([])}>{all}</button>
        {options.map(([v, l]) => (
          <button key={v} type="button" className="hw-btn" aria-pressed={value.includes(v)} onClick={() => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

type Tab = "recreate" | "create" | "remix" | "edit" | "stems" | "master" | "craft" | "melody" | "live";
const last: { tab: Tab } = { tab: "create" };
const keepTab = (t: Tab) => { last.tab = t; };

export function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="lg-pick" role="group" aria-label={label}>
      <b>{label}</b>
      <div>
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" className="hw-btn" aria-pressed={v === value} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

const SONG_NAMES = Object.fromEntries(STYLES_FULL.map(([en, fr]) => [en, fr])), SONG_HUES = Object.fromEntries(SONG_SPOTS.map((q) => [q.id, Math.round(130 + q.x * 125)]));
const Go = ({ children, wait, off, onClick }: { children: ReactNode; wait?: string; off: boolean; onClick: () => void }) => (
  <button type="button" className="hw-go lg-go" disabled={off} onClick={onClick}>
    {children}
    {wait && <small>environ {wait}</small>}
  </button>
);

function Lyrics({ value, onChange, rows, refLyrics }: { value: string; onChange: (v: string) => void; rows: number; refLyrics?: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const part = (tag: string) => {
    const at = box.current?.selectionStart ?? value.length;
    const before = value.slice(0, at).trimEnd();
    const top = `${before}${before ? "\n\n" : ""}${tag}\n`;
    flushSync(() => onChange(top + value.slice(at).trimStart()));
    box.current?.focus();
    box.current?.setSelectionRange(top.length, top.length);
  };
  return (
    <div className="lg-words">
      <div className="lg-chips" role="group" aria-label="Ajouter une partie">
        {PARTS.map(([tag, fr]) => (
          <button key={tag} type="button" className="hw-btn" onClick={() => part(tag)}>+ {fr}</button>
        ))}
      </div>
      <div className="lg-row lg-tpl-row">
        <select
          className="prep-input lg-field"
          value=""
          aria-label="Charger un gabarit de structure"
          onChange={(e) => {
            const t = LYRIC_TEMPLATES.find((x) => x.id === e.target.value);
            if (t) onChange(t.text);
          }}
        >
          <option value="">Modèle de structure…</option>
          {LYRIC_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
        {refLyrics && (
          <button type="button" className="hw-btn lg-key" title="Copier les paroles du morceau source pour les réécrire" onClick={() => onChange(refLyrics)}>
            Reprendre paroles
          </button>
        )}
      </div>
      <textarea
        ref={box}
        className="prep-input lg-field"
        rows={rows}
        maxLength={2000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Paroles"
        placeholder={"[Verse]\nLes paroles du couplet\n\n[Chorus]\nCelles du refrain"}
      />
    </div>
  );
}

function Create({ song, songs, total, cycle, busy, installed, inspireSignal, personaSignal, personaRev, onAct, onNotice }: Props) {
  const [f, setF] = useState(read);
  const put = (p: Partial<typeof START>) => setF((v) => ({ ...v, ...p }));
  const [personas, setPersonas] = useState<StudioPersona[]>(() => loadPersonas());
  useEffect(() => {
    if (!personaRev) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync Personas saved from title bar
    setPersonas(loadPersonas());
  }, [personaRev]);
  const [use, setUse] = useState<Use>({ drums: "in", bass: "in", other: "in", vocals: "in" });
  const [renamingPersona, setRenamingPersona] = useState<string | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number; of: string } | null>(null); // where the finger is on the map of styles, as long as the styles are those it gave
  const spot = point?.of === [f.style, f.blendStyle].filter(Boolean).join("|") ? point : SONG_SPOTS.find((q) => q.id === f.style) ?? { x: 0.5, y: 0.5 };
  const mixed = point === spot ? blendAt(spot.x, spot.y, SONG_SPOTS) : [{ id: f.style, part: 1 }, ...(f.blendStyle ? [{ id: f.blendStyle, part: 0.4 }] : [])];
  const presets = useMemo(() => {
    const l = loadLibrary();
    return presetsOf(l.playlists, l.tracks);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE, JSON.stringify(f));
    } catch {
      /* storage full */
    }
  }, [f]);

  // React to "S'inspirer → Nouveau" clicked from the song title bar
  const lastSeq = useRef(0);
  useEffect(() => {
    if (!inspireSignal || inspireSignal.seq === lastSeq.current) return;
    lastSeq.current = inspireSignal.seq;
    const target = songs.find((s) => s.id === inspireSignal.songId);
    if (!target) return;
    const dna = extractDna(target);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- explicit user action bridged via signal
    setF((v) => ({
      ...v,
      inspireMode: "dna",
      refId: target.id,
      style: dna.style,
      bpm: dna.bpm,
      camelot: dna.camelot,
      language: dna.language,
      title: "",
    }));
  }, [inspireSignal, songs]);

  // React to "+ Persona" clicked from the song title bar
  const lastPersonaSeq = useRef(0);
  useEffect(() => {
    if (!personaSignal || personaSignal.seq === lastPersonaSeq.current) return;
    lastPersonaSeq.current = personaSignal.seq;
    const all = loadPersonas();
    const target = all.find((x) => x.id === personaSignal.personaId);
    if (!target) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- explicit user action bridged via signal
    setPersonas(all);
    setF((v) => ({ ...v, ...applyPersonaPatch(target), personaId: target.id }));
  }, [personaSignal]);

  const activePersona = personas.find((x) => x.id === f.personaId) ?? null;

  const refSong = useMemo(() => {
    if (f.refId) {
      const found = songs.find((s) => s.id === f.refId);
      if (found) return found;
    }
    return song ?? songs[0] ?? null;
  }, [f.refId, song, songs]);

  const mode: InspireMode = refSong ? f.inspireMode : "none";
  const isAudioGuided = mode === "audio_fresh" || mode === "cover";
  const isDna = mode === "dna";
  const usingRefOpen = !!refSong && refSong.id === song?.id;
  const at = usingRefOpen ? (cycle?.a ?? 0) : 0;
  const refDur = refSong ? (usingRefOpen ? (cycle?.b ?? total) - at : refSong.seconds) : total;
  const room = Math.min(REMAKE_MAX, Math.max(0, Math.floor(refDur)));
  const len = isAudioGuided ? Math.min(room, f.long || room) : f.seconds;
  const allKept = isAudioGuided && !Object.values(use).includes("in");

  // Compute target BPM & Key depending on inspiration mode
  const targetBpm = (() => {
    if (!refSong || mode === "none") return f.bpm;
    if (isAudioGuided) return refSong.bpm || f.bpm;
    if (f.tempoMode === "same") return refSong.bpm || f.bpm;
    if (f.tempoMode === "down") return Math.max(60, (refSong.bpm || f.bpm) - 4);
    if (f.tempoMode === "up") return Math.min(200, (refSong.bpm || f.bpm) + 4);
    return f.bpm;
  })();

  const targetKey = (() => {
    if (!refSong || mode === "none") return keyOf(f.camelot);
    if (isAudioGuided) return refSong.key;
    if (f.keyMode === "free") return keyOf(f.camelot);
    return harmonicKey(refSong.key, f.keyMode);
  })();

  // Audio strength clamped to mode range
  const strength = mode === "audio_fresh"
    ? Math.max(0.06, Math.min(0.24, f.audioStrength))
    : Math.max(0.25, Math.min(0.75, f.audioStrength));

  const useFast = isAudioGuided || (f.fastMode && !isAudioGuided);
  const ready = (useFast ? installed?.ace : installed?.flash) ?? false;
  const sing = f.voice ? singSeconds(f.lyrics) : 0;
  const missing = f.voice && !sing ? "Écris des paroles, ou choisis « Sans voix »." : "";
  const styleLabel = STYLES_FULL.find(([en]) => en === f.style)?.[1] ?? FR.get(f.style) ?? "Chanson";
  const autoTitle = f.title.trim() || (refSong && mode !== "none" ? `${refSong.title} · ${mode === "dna" ? "nouveau" : mode === "audio_fresh" ? "écho" : "reprise"}` : styleLabel);

  const words = buildStudioPrompt({
    style: f.style,
    blendStyle: f.blendStyle,
    moods: f.moods,
    instruments: f.instruments,
    energy: f.energy,
    voice: f.voice,
    text: f.text,
    avoid: f.avoid,
    avoidText: f.avoidText,
    refSong,
    keepRefVibe: f.keepRefVibe,
    inspireMode: mode,
  });

  const ask: StudioAsk = {
    ...NOTHING,
    op: "new",
    title: autoTitle,
    count: f.count,
    wild: f.wild,
    score: f.score,
  };

  const applyMode = (next: InspireMode) => {
    const patch: Partial<typeof START> = { inspireMode: next };
    if (next === "audio_fresh" && f.audioStrength > 0.24) patch.audioStrength = 0.14;
    if (next === "cover" && f.audioStrength < 0.25) patch.audioStrength = 0.45;
    if (next === "dna" && refSong) {
      const dna = extractDna(refSong);
      patch.style = dna.style;
      patch.bpm = dna.bpm;
      patch.camelot = dna.camelot;
    }
    put(patch);
  };

  const applyPersona = (id: string) => {
    if (!id) {
      put({ personaId: "" });
      onNotice?.("Persona détaché.");
      return;
    }
    const p = personas.find((x) => x.id === id);
    if (!p) return;
    put({ ...applyPersonaPatch(p), personaId: p.id });
    onNotice?.(`Persona « ${p.name} » activé (${describePersona(p)}).`);
  };

  const saveCurrentPersona = (updateExisting = false) => {
    const existing = updateExisting ? activePersona : null;
    const name = existing?.name || f.title.trim() || `${styleLabel}${f.blendStyle ? ` × ${STYLES_FULL.find(([en]) => en === f.blendStyle)?.[1] ?? f.blendStyle}` : ""}`;
    const next = savePersona({
      id: existing?.id,
      name,
      style: f.style,
      blendStyle: f.blendStyle,
      moods: f.moods,
      instruments: f.instruments,
      energy: f.energy,
      voice: f.voice,
      avoid: f.avoid,
      avoidText: f.avoidText.trim().slice(0, 120),
      signature: f.text.trim().slice(0, 240),
      language: f.language,
      bpm: targetBpm,
      camelot: f.camelot,
      sourceTitle: existing?.sourceTitle,
    });
    setPersonas(next);
    const saved = existing ? next.find((x) => x.id === existing.id) : next[0];
    if (saved) put({ personaId: saved.id });
    onNotice?.(existing ? `Persona « ${name} » mis à jour.` : `Persona « ${name} » enregistré et activé.`);
  };

  const removeSelectedPersona = () => {
    if (!f.personaId) return;
    setPersonas(deletePersona(f.personaId));
    put({ personaId: "" });
    onNotice?.("Persona supprimé.");
  };

  const rollSurprise = () => {
    const r = surpriseRecipe();
    put({
      style: r.style,
      blendStyle: r.blendStyle,
      moods: r.moods,
      instruments: r.instruments,
      energy: r.energy,
      bpm: r.bpm,
      camelot: r.camelot,
      title: r.title,
    });
    onNotice?.(`Idée générée : ${r.title}`);
  };

  const go = () => {
    if (isAudioGuided && refSong) {
      return onAct({
        do: "inspire",
        title: autoTitle,
        use,
        refId: refSong.id,
        count: f.count,
        plan: {
          engine: "ace",
          prompt: words,
          lyrics: f.voice ? f.lyrics : "",
          language: f.voice ? f.language : "unknown",
          bpm: targetBpm,
          key: targetKey,
          seconds: len,
          strength,
        },
      });
    }
    if (f.fastMode) {
      return onAct({
        do: "inspire",
        title: autoTitle,
        use: { drums: "out", bass: "out", other: "out", vocals: "out" },
        refId: "",
        count: f.count,
        plan: {
          engine: "ace",
          prompt: words,
          lyrics: f.voice ? f.lyrics : "",
          language: f.voice ? f.language : "unknown",
          bpm: targetBpm,
          key: targetKey,
          seconds: Math.min(300, f.seconds),
          strength: 0,
        },
      });
    }
    return onAct({
      do: "studio",
      refId: isDna && refSong ? refSong.id : undefined,
      plan: {
        engine: "flash",
        prompt: words,
        lyrics: f.voice ? f.lyrics : "",
        language: f.voice ? f.language : "unknown",
        bpm: targetBpm,
        key: targetKey,
        seconds: f.seconds,
        strength: 0,
        studio: ask,
      },
    });
  };

  const estWait = isAudioGuided
    ? minutes(remakeWait(len) * f.count)
    : f.fastMode
      ? minutes(ENGINES.ace.wait(Math.min(300, f.seconds)) * f.count)
      : minutes(studioWait(ask, f.seconds));

  const goLabel = mode === "dna"
    ? "Créer un nouveau morceau inspiré"
    : mode === "audio_fresh"
      ? "Nouveau morceau (empreinte audio)"
      : mode === "cover"
        ? "Créer une reprise / cover"
        : "Créer un nouveau morceau";

  const toggleArr = (list: string[], val: string) => (list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);

  return (
    <>
      {/* Quick Suno bar: Personas + Surprise */}
      <div className="lg-row lg-persona-row">
        <button type="button" className="hw-btn lg-key" onClick={rollSurprise} title="Générer une combinaison créative cohérente">
          Surprise
        </button>
        <button type="button" className="hw-btn lg-key" onClick={() => saveCurrentPersona(false)} title="Sauvegarder les réglages actuels comme nouveau Persona réutilisable">
          + Persona
        </button>
        {personas.length > 0 && (
          <select
            className="prep-input lg-field lg-flex1"
            value={f.personaId}
            aria-label="Charger un Persona sauvegardé"
            onChange={(e) => applyPersona(e.target.value)}
          >
            <option value="">Personas ({personas.length})…</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.bpm} BPM)</option>
            ))}
          </select>
        )}
      </div>

      {activePersona && (
        <div className="lg-from" role="status">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            {renamingPersona !== null ? (
              <input
                className="prep-input h-7 min-w-0 flex-1 px-2 text-xs font-bold"
                value={renamingPersona}
                autoFocus
                aria-label="Renommer le Persona"
                onChange={(e) => setRenamingPersona(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const clean = renamingPersona.trim();
                    if (clean) {
                      setPersonas(savePersona({ ...activePersona, name: clean }));
                      onNotice?.(`Persona renommé en « ${clean} ».`);
                    }
                    setRenamingPersona(null);
                  } else if (e.key === "Escape") setRenamingPersona(null);
                }}
                onBlur={() => {
                  const clean = renamingPersona.trim();
                  if (clean && clean !== activePersona.name) {
                    setPersonas(savePersona({ ...activePersona, name: clean }));
                    onNotice?.(`Persona renommé en « ${clean} ».`);
                  }
                  setRenamingPersona(null);
                }}
              />
            ) : (
              <strong className="text-xs text-white">Persona actif : {activePersona.name}</strong>
            )}
            <div className="flex items-center gap-1">
              {renamingPersona === null && (
                <button type="button" className="hw-btn px-2 text-[11px]" title="Renommer ce Persona" onClick={() => setRenamingPersona(activePersona.name)}>
                  Renommer
                </button>
              )}
              <button type="button" className="hw-btn px-2 text-[11px]" title="Enregistrer tes ajustements actuels dans ce Persona" onClick={() => saveCurrentPersona(true)}>
                Mettre à jour
              </button>
              <button type="button" className="hw-btn px-2 text-[11px]" title="Détacher le Persona sans le supprimer" onClick={() => { setRenamingPersona(null); applyPersona(""); }}>
                Détacher
              </button>
              <button type="button" className="hw-btn px-2 text-[11px]" title="Supprimer définitivement ce Persona" onClick={() => { setRenamingPersona(null); removeSelectedPersona(); }}>
                ×
              </button>
            </div>
          </div>
          <p className="lg-note">{describePersona(activePersona)}</p>
        </div>
      )}

      <StyleMap spots={SONG_SPOTS} names={SONG_NAMES} hues={SONG_HUES} icon={() => <i className="sm-dot" />} x={spot.x} y={spot.y} lit={mixed} onMove={(x, y) => {
        const l = blendAt(x, y, SONG_SPOTS), def = STYLES_FULL.find(([en]) => en === l[0].id)?.[2];
        setPoint({ x, y, of: l.map((b) => b.id).join("|") });
        put({ style: l[0].id, blendStyle: l[1]?.id ?? "", energy: y > 0.8 ? ENERGIES[2][0] : y < 0.25 ? ENERGIES[0][0] : "", ...(mode === "none" && def && l[0].id !== f.style ? { bpm: def } : {}) });
      }} />
      <MoodPads moods={CHIPS[2][1]} on={f.moods} onToggle={(en) => put({ moods: toggleArr(f.moods, en) })} />
      <VoiceTiles value={f.voice} onChange={(voice) => put({ voice })} />
      {f.voice && (
        <>
          <Lyrics value={f.lyrics} rows={7} refLyrics={refSong?.lyrics || undefined} onChange={(lyrics) => put({ lyrics })} />
          <label className="lg-line">
            Langue
            <select className="prep-input lg-field" value={f.language} onChange={(e) => put({ language: e.target.value })}>
              {LANGS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {sing > len && (
        <p className="lg-note" role="note">
          Ces paroles demandent environ {sing} s de chant, pour un morceau de {mmss(len)} : allonge la durée ou raccourcis le texte.
        </p>
      )}

      <div className="lg-dials">
        {isAudioGuided
          ? <LengthDial label={usingRefOpen && cycle ? "Durée dans le passage" : "Durée"} value={f.long} options={[60, 120, 180, 240, 300, 0]} onChange={(long) => put({ long })} />
          : <LengthDial value={f.seconds} options={(f.fastMode ? ENGINES.ace.lengths : ENGINES.flash.lengths)} onChange={(seconds) => put({ seconds })} />}
        <div>
      {(mode === "none" || (isDna && (f.tempoMode === "free" || f.keyMode === "free"))) ? (
        <div className="lg-pair">
          <label>
            Tempo
            <input
              className="prep-input lg-field"
              type="number"
              min={60}
              max={200}
              disabled={isDna && f.tempoMode !== "free"}
              value={isDna && f.tempoMode !== "free" ? targetBpm : f.bpm}
              onChange={(e) => put({ bpm: Math.max(0, Math.min(300, +e.target.value || 0)) })}
            />
          </label>
          <label>
            Tonalité
            <select
              className="prep-input lg-field"
              disabled={isDna && f.keyMode !== "free"}
              value={f.camelot}
              onChange={(e) => put({ camelot: e.target.value })}
            >
              <option value="">Libre</option>
              {KEYS.map((k) => (
                <option key={k} value={k}>{keyFr(k)}</option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <p className="lg-note">
          Cible : <strong>{targetBpm || "?"} BPM</strong>
          {targetKey ? ` · ${targetKey.replace(" minor", " mineur").replace(" major", " majeur")}` : " · tonalité libre"}.
        </p>
      )}
        </div>
      </div>

      <details className="lg-more" open={mode !== "none"}>
        <summary>Partir d&apos;un morceau{mode !== "none" && refSong ? ` · ${refSong.title}` : ""}</summary>
      {songs.length > 0 && (
        <div className="lg-from">
          <div className="lg-refbar">
            <label className="lg-stack">
              S&apos;inspirer d&apos;un morceau
              <select
                className="prep-input lg-field"
                value={refSong?.id ?? ""}
                aria-label="Morceau de référence"
                onChange={(e) => {
                  const id = e.target.value;
                  const picked = songs.find((s) => s.id === id);
                  const dna = picked ? extractDna(picked) : null;
                  put({
                    refId: id,
                    ...(mode === "none" ? { inspireMode: "dna" } : {}),
                    ...(dna && (mode === "dna" || mode === "none") ? { style: dna.style, bpm: dna.bpm, camelot: dna.camelot } : {}),
                  });
                }}
              >
                {songs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}{s.id === song?.id ? " (ouvert)" : ""}{s.bpm ? ` · ${s.bpm} BPM` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Pick
            label="Type d'inspiration"
            value={mode}
            options={[
              ["none", "Libre"],
              ["dna", "Nouveau (ADN)"],
              ["audio_fresh", "Audio léger"],
              ["cover", "Reprise / Cover"],
            ]}
            onChange={applyMode}
          />

          {mode === "dna" && refSong && (
            <div className="lg-subbox">
              <p className="lg-note">
                Compose un <strong>nouveau morceau original</strong> dans l&apos;esprit de « {refSong.title} », sans copier sa mélodie. Tu peux fusionner un 2e style ou changer de tonalité harmonique.
              </p>
              <label className="lg-check">
                <input type="checkbox" checked={f.keepRefVibe} onChange={(e) => put({ keepRefVibe: e.target.checked })} />
                Garder la signature sonore du morceau source
              </label>
              <Pick
                label="Tempo"
                value={f.tempoMode}
                options={[
                  ["same", `Même (${refSong.bpm || f.bpm})`],
                  ["down", "-4 BPM"],
                  ["up", "+4 BPM"],
                  ["free", "Libre"],
                ]}
                onChange={(tempoMode) => put({ tempoMode })}
              />
              <Pick
                label="Harmonie (Camelot)"
                value={f.keyMode}
                options={[
                  ["same", "Même clé"],
                  ["neighbor", "Voisine (+1)"],
                  ["relative", "Relative Maj/Min"],
                  ["free", "Libre"],
                ]}
                onChange={(keyMode) => put({ keyMode })}
              />
            </div>
          )}

          {isAudioGuided && refSong && (
            <div className="lg-subbox">
              <label className="lg-slider">
                <span>
                  Influence audio : <strong>{Math.round(strength * 100)} %</strong>{" "}
                  <small>
                    ({strength < 0.14 ? "Nouveau morceau très libre" : strength < 0.25 ? "Air de famille, composition neuve" : strength < 0.5 ? "Reprise reconnaissable" : "Cover très fidèle"})
                  </small>
                </span>
                <input
                  type="range"
                  min={mode === "audio_fresh" ? 0.06 : 0.25}
                  max={mode === "audio_fresh" ? 0.24 : 0.75}
                  step={0.02}
                  value={strength}
                  onChange={(e) => put({ audioStrength: +e.target.value })}
                />
              </label>
              <div className="lg-use">
                {STEMS.map(([id, name]) => (
                  <div key={id} role="group" aria-label={name}>
                    <b>{name}</b>
                    {([["keep", "Garder"], ["in", "S'inspirer"], ["out", "Sans"]] as const).map(([v, l]) => (
                      <button key={v} type="button" className="hw-btn" aria-pressed={use[id] === v} onClick={() => setUse({ ...use, [id]: v })}>
                        {l}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <p className="lg-note">
                « S&apos;inspirer » guide la création sans copier à l&apos;identique ; « Garder » réinjecte le vrai stem.
              </p>
            </div>
          )}
        </div>
      )}

      {presets.length > 0 && (
        <select
          className="prep-input lg-field"
          value=""
          aria-label="Partir d'une playlist"
          onChange={(e) => {
            const p = presets.find((x) => x.id === e.target.value);
            if (p) put({ style: p.words[0] ?? f.style, moods: p.words.slice(1), bpm: p.bpm || f.bpm, camelot: p.camelot });
          }}
        >
          <option value="">Partir d&apos;une playlist DJSynth…</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      )}

      </details>
      <details>
        <summary>Réglages fins</summary>
      <input
        className="prep-input lg-field"
        value={f.title}
        maxLength={60}
        onChange={(e) => put({ title: e.target.value })}
        aria-label="Titre de la chanson"
        placeholder={`Titre (auto : ${autoTitle})`}
      />

      <input
        className="prep-input lg-field"
        value={f.text}
        maxLength={240}
        onChange={(e) => put({ text: e.target.value })}
        aria-label="Précise en quelques mots"
        placeholder="Détails (anglais recommandé) : rolling bass, brass stab, analog warmth…"
      />

      <Pick label="Énergie" value={f.energy} options={[["", "Auto"], ...ENERGIES] as readonly (readonly [string, string])[]} onChange={(energy) => put({ energy })} />

      <details>
        <summary>Instruments &amp; textures ({f.instruments.length})</summary>
        <div className="lg-chips" role="group" aria-label="Instruments">
          {INSTRUMENTS.map(([fr, en]) => (
            <button key={en} type="button" className="hw-btn" aria-pressed={f.instruments.includes(en)} onClick={() => put({ instruments: toggleArr(f.instruments, en) })}>
              {fr}
            </button>
          ))}
        </div>
      </details>

        <div className="lg-pick" role="group" aria-label="À éviter">
          <b>À éviter</b>
          <div>
            {AVOID_CHIPS.map(([fr, en]) => (
              <button key={en} type="button" className="hw-btn" aria-pressed={f.avoid.includes(en)} onClick={() => put({ avoid: toggleArr(f.avoid, en) })}>
                {fr}
              </button>
            ))}
          </div>
        </div>
        <input
          className="prep-input lg-field"
          value={f.avoidText}
          maxLength={120}
          onChange={(e) => put({ avoidText: e.target.value })}
          aria-label="Autres éléments à éviter"
          placeholder="Exclure autre chose : saxophone, heavy distortion…"
        />
        <Pick label="Versions" value={f.count} options={[[1, "Une"], [2, "Deux au choix"]]} onChange={(count) => put({ count })} />
        {!isAudioGuided && (
          <>
            <Pick
              label="Qualité / vitesse"
              value={f.fastMode ? 1 : 0}
              options={[[0, "AVA Studio (soigné)"], [1, "AVA Rapide (vite)"]]}
              onChange={(v) => put({ fastMode: v === 1, seconds: v === 1 ? Math.min(300, f.seconds) : Math.max(60, f.seconds) })}
            />
            {!f.fastMode && (
              <>
                <Pick label="Audace" value={f.wild} options={[[0.8, "Sage"], [1, "Normale"], [1.2, "Audacieuse"]]} onChange={(wild) => put({ wild })} />
                <label className="lg-check">
                  <input type="checkbox" checked={f.score} onChange={(e) => put({ score: e.target.checked })} />
                  Écrire la partition (permet ensuite une reprise fidèle)
                </label>
              </>
            )}
          </>
        )}
      </details>

      {isAudioGuided && len < 10 && <p className="lg-note lg-warn">Choisis un passage d&apos;au moins 10 secondes.</p>}
      {allKept && <p className="lg-note lg-warn">Laisse au moins un instrument sur « S&apos;inspirer ».</p>}
      {missing && <p className="lg-note">{missing}</p>}
      <div className="lg-stick" title={words}><Go off={busy || !ready || !!missing || allKept || (isAudioGuided && len < 10)} wait={estWait} onClick={go}>
        {goLabel}
      </Go></div>
      {!ready && <p className="lg-note">{useFast ? "Le moteur AVA Rapide" : "Le moteur AVA Studio"} n&apos;est pas installé sur ce Mac.</p>}
    </>
  );
}

type Op = StudioOp | "crop" | "cut" | "insert";
const TOOLS: [Op, string][] = [["extend", "Prolonger"], ["replace", "Refaire"], ["cut", "Couper"], ["crop", "Garder"], ["vary", "Varier"], ["cover", "Reprise"]];
const SECTION_QUICK: [string, string, string][] = [
  ["Intro", "[Intro]", "atmospheric intro, gradual build"],
  ["Drop", "[Drop]", "heavy club drop, full drums and bass"],
  ["Pont", "[Bridge]", "emotional breakdown bridge, sparse percussion"],
  ["Outro", "[Outro]", "dj friendly outro, stripping down layers"],
];

function Edit({ song, tracks, head, cycle, encoder, busy, onAct, onWords }: Props & { song: Song }) {
  const [op, setOp] = useState<Op>("extend");
  const [style, setStyle] = useState(song.style);
  const [words, setWords] = useState(song.lyrics);
  const [more, setMore] = useState(30);
  const [near, setNear] = useState(0.5);
  const [tone, setTone] = useState(0);
  const [here, setHere] = useState(false);

  const plain = tracks.every((t) => !t.free && !t.mute && !t.solo && t.gain === 1);
  const at = here && head >= 1 && head < song.seconds ? head : song.seconds;
  const writes = op === "extend" || op === "replace" || op === "insert";
  const needs = op !== "crop" && op !== "cut";
  const analysed = (song.editable && plain) || !needs;
  const ask: StudioAsk = {
    ...NOTHING,
    song: song.id,
    op: op === "insert" ? "replace" : op === "crop" || op === "cut" ? "vary" : op,
    title: `${song.title} · ${{ extend: "prolongé", replace: "refait", insert: "ajout", cut: "coupé", vary: "variante", cover: "reprise", crop: "", new: "", encode: "" }[op]}`.slice(0, 80),
    from: op === "extend" ? at : op === "insert" ? head : cycle?.a ?? 0,
    to: op === "insert" ? head : cycle?.b ?? 0,
    length: op === "extend" || op === "insert" ? more : op === "replace" && cycle ? cycle.b - cycle.a : 0,
    strength: near,
    semitones: tone,
  };
  const missing =
    (op === "replace" || op === "cut" || op === "crop") && !cycle
      ? "Glisse sur la règle pour choisir le passage."
      : (op === "replace" && cycle!.a < 1) || (op === "insert" && head < 1)
        ? "Il faut au moins une seconde de musique avant : le moteur continue ce qu'il entend."
        : op === "extend" && at + more > SONG_MAX
          ? "Une chanson dure six minutes au plus."
          : op === "cover" && !song.score
            ? "La reprise par partition demande une chanson créée avec « Écrire la partition ». Pour tout autre morceau, utilise Créer → Reprise / Cover ou l'onglet Stems."
            : needs && !plain && !encoder
              ? "Enregistre d'abord le mixage (onglet Stems)."
              : "";
  const run = (a: StudioAsk) =>
    onAct({
      do: "studio",
      plan: {
        engine: "flash",
        prompt: style.trim() || song.style || "music",
        lyrics: words,
        language: /^[a-z]{2}$/.test(song.language) ? song.language : "unknown",
        bpm: song.bpm,
        key: song.key,
        seconds: Math.max(30, Math.round(song.seconds)),
        strength: 0,
        studio: a,
      },
    });
  const go = () => {
    if (op === "crop") return onAct({ do: "crop" });
    if (op === "cut") return onAct({ do: "without" });
    run(ask);
  };
  return (
    <>
      <div className="lg-tools" role="group" aria-label="Outil">
        {[...TOOLS.slice(0, 2), ["insert", "Insérer"] as const, ...TOOLS.slice(2)].map(([k, l]) => (
          <button key={k} type="button" className="hw-btn" aria-pressed={op === k} onClick={() => setOp(k)}>{l}</button>
        ))}
      </div>
      <p className="lg-note">
        {{ extend: "Écrit la suite de la chanson (en gardant ou en faisant évoluer le style).", replace: "Réécrit le passage choisi et garde le reste.", insert: "Ajoute de la musique à la tête de lecture.", cut: "Enlève le passage et recolle les bords.", crop: "Garde seulement le passage choisi.", vary: "Rejoue la même chanson, avec un autre son.", cover: "Même mélodie et mêmes accords, dans un autre style.", new: "", encode: "" }[op]}
      </p>
      {writes && (
        <div className="lg-pick" role="group" aria-label="Direction de section rapide">
          <b>Section rapide</b>
          <div>
            {SECTION_QUICK.map(([label, tag, hint]) => (
              <button
                key={label}
                type="button"
                className="hw-btn"
                onClick={() => {
                  setStyle((s) => (s.includes(hint) ? s : [s.trim(), hint].filter(Boolean).join(", ")));
                  if (!words.includes(tag)) setWords((w) => `${w.trimEnd()}${w.trim() ? "\n\n" : ""}${tag}\n`);
                }}
              >
                + {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {needs && (
        <label className="lg-stack">
          Style
          <input
            className="prep-input lg-field"
            value={style}
            maxLength={580}
            placeholder="techno, dark, female vocals…"
            onChange={(e) => setStyle(e.target.value)}
            onBlur={() => {
              if (style !== song.style) onWords({ style });
            }}
          />
        </label>
      )}
      {op === "extend" && (
        <>
          <Pick label="Repartir" value={here ? 1 : 0} options={[[0, "De la fin"], [1, `De la tête (${Math.floor(head / 60)}:${String(Math.floor(head % 60)).padStart(2, "0")})`]]} onChange={(v) => setHere(v === 1)} />
          <Pick label="Ajouter" value={more} options={[[15, "15 s"], [30, "30 s"], [60, "1 min"], [120, "2 min"]]} onChange={setMore} />
        </>
      )}
      {op === "insert" && <Pick label="Ajouter" value={more} options={[[5, "5 s"], [10, "10 s"], [15, "15 s"], [30, "30 s"]]} onChange={setMore} />}
      {op === "vary" && <Pick label="Ressemblance" value={near} options={[[0.3, "Proche"], [0.5, "Moyenne"], [0.9, "Libre"]]} onChange={setNear} />}
      {op === "cover" && <Pick label="Hauteur" value={tone} options={[[-5, "Plus grave"], [0, "Pareille"], [5, "Plus aiguë"]]} onChange={setTone} />}
      {(writes || op === "cover") && (
        <>
          <Lyrics value={words} rows={6} onChange={setWords} />
          <p className="lg-note">Change les paroles du passage à écrire. Vide : sans voix.</p>
        </>
      )}
      {missing && <p className="lg-note lg-warn">{missing}</p>}
      {!analysed && encoder && !missing && (
        <p className="lg-note">
          {plain ? "AVA Studio écoute d'abord ce vrai morceau, une seule fois" : "Ton mixage est enregistré, puis AVA Studio l'écoute"} : environ {minutes(studioWait({ ...ask, op: "encode" }, song.seconds))} de plus. Cette analyse est réservée à un usage personnel.
        </p>
      )}
      {!analysed && !encoder && <p className="lg-note lg-warn">L&apos;extension « encodeur audio » d&apos;AVA Studio n&apos;est pas installée.</p>}
      {(analysed || encoder) && (
        <Go off={busy || !!missing} wait={needs ? minutes(studioWait(ask, op === "extend" ? at + more : song.seconds)) : undefined} onClick={go}>
          {op === "insert" ? "Insérer" : op === "crop" ? "Garder ce passage" : op === "replace" ? "Refaire le passage" : op === "cut" ? "Couper le passage" : TOOLS.find(([k]) => k === op)?.[1]}
        </Go>
      )}
    </>
  );
}

// one point per name around the pad; the nearer the finger, the more of it
export function Surface({ nodes, from = { x: 50, y: 50 }, onLevels }: { nodes: { id: string; name: string; hue: number }[]; from?: { x: number; y: number }; onLevels: (levels: number[], at: { x: number; y: number }) => void }) {
  const [at, setAt] = useState(from), places = ring(nodes.length);
  const go = (x: number, y: number) => { const p = { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) }; setAt(p); onLevels(surfaceLevels(p, places), p); };
  const point = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); go(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); };
  return (
    <button
      type="button"
      className="lg-surface"
      aria-label="Surface de mélange : flèches pour déplacer le point"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e); }}
      onPointerMove={(e) => { if (e.buttons) point(e); }}
      onKeyDown={(e) => { const d = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); go(at.x + d[0], at.y + d[1]); } }}
    >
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

function Master({ busy, canUndo, loudness, onAct }: Props) {
  const [width, setWidth] = useState(1.25);
  const [fadeIn, setFadeIn] = useState(2);
  const [fadeOut, setFadeOut] = useState(4);
  const [ceiling, setCeiling] = useState(-1);

  return (
    <>
      {loudness && (
        <div className="lg-meter-grid" role="group" aria-label="Niveaux du mix">
          <div><small>Crête (Peak)</small><b>{loudness.peakDb.toFixed(1)} dB</b></div>
          <div><small>Volume (RMS)</small><b>{loudness.rmsDb.toFixed(1)} dB</b></div>
          <div><small>Dynamique</small><b>{loudness.crestDb.toFixed(1)} dB</b></div>
        </div>
      )}

      <h4>Mastering instantané</h4>
      <div className="lg-recipes">
        {([
          ["club", "Club Punch", "Renforce les basses (<120 Hz), ajoute de l'air, saturation douce et -0,8 dB."],
          ["warm", "Chaleur analogique", "Arrondit les bas-médiums et calme les aigus agressifs."],
          ["bright", "Clarté & Présence", "Ouvre le haut du spectre (>3,5 kHz) pour faire ressortir voix et synthés."],
          ["glue", "Colle de mix (Compresseur)", "Compresse doucement l'ensemble (2,5:1) pour un rendu homogène."],
        ] as const).map(([preset, name, desc]) => (
          <button key={preset} type="button" className="hw-pad" disabled={busy} onClick={() => onAct({ do: "master", preset })}>
            <b>{name}</b>
            <small>{desc}</small>
          </button>
        ))}
      </div>

      <h4>Normalisation</h4>
      <Pick label="Plafond" value={ceiling} options={[[-0.3, "-0,3 dB (Fort)"], [-1, "-1 dB (Club)"], [-2, "-2 dB (Marge)"]]} onChange={setCeiling} />
      <button type="button" className="hw-btn lg-key" disabled={busy} onClick={() => onAct({ do: "normalize", ceilingDb: ceiling })}>
        Normaliser les pistes
      </button>

      <h4>Image stéréo (basses centrées)</h4>
      <label className="lg-slider">
        <span>Largeur : <strong>{Math.round(width * 100)} %</strong> <small>({width === 0 ? "Mono" : width < 1 ? "Resserré" : width === 1 ? "Neutre" : "Élargi"})</small></span>
        <input type="range" min={0} max={1.7} step={0.05} value={width} onChange={(e) => setWidth(+e.target.value)} />
      </label>
      <button type="button" className="hw-btn lg-key" disabled={busy} onClick={() => onAct({ do: "width", width })}>
        Appliquer la largeur stéréo
      </button>

      <h4>Fondus d&apos;entrée et de sortie</h4>
      <div className="lg-pair">
        <label>
          Entrée (s)
          <select className="prep-input lg-field" value={fadeIn} onChange={(e) => setFadeIn(+e.target.value)}>
            {[0, 1, 2, 4, 8].map((s) => <option key={s} value={s}>{s === 0 ? "Aucun" : `${s} s`}</option>)}
          </select>
        </label>
        <label>
          Sortie (s)
          <select className="prep-input lg-field" value={fadeOut} onChange={(e) => setFadeOut(+e.target.value)}>
            {[0, 2, 4, 8, 12].map((s) => <option key={s} value={s}>{s === 0 ? "Aucun" : `${s} s`}</option>)}
          </select>
        </label>
      </div>
      <button type="button" className="hw-btn lg-key" disabled={busy || (fadeIn === 0 && fadeOut === 0)} onClick={() => onAct({ do: "fade", fadeIn, fadeOut })}>
        Appliquer les fondus
      </button>

      <h4>Nettoyage &amp; édition rapide</h4>
      <div className="lg-row">
        <button type="button" className="hw-btn lg-key" disabled={busy} title="Supprime automatiquement les blancs au début et à la fin" onClick={() => onAct({ do: "trim" })}>
          Recadrer silences
        </button>
        <button type="button" className="hw-btn lg-key" disabled={busy} title="Inverse la lecture audio (passage sélectionné ou morceau entier)" onClick={() => onAct({ do: "reverse" })}>
          Inverser (Reverse)
        </button>
      </div>

      <div className="lg-row">
        <button type="button" className="hw-btn lg-key" disabled={!canUndo} onClick={() => onAct({ do: "undo" })}>
          Annuler (Ctrl+Z)
        </button>
        <button type="button" className="hw-btn hw-btn-on lg-key" disabled={busy} onClick={() => onAct({ do: "bounce" })}>
          Sauver le master
        </button>
      </div>
      <p className="lg-note">Tout est calculé instantanément sur ton Mac (non destructif jusqu&apos;à « Sauver le master »).</p>
    </>
  );
}

const CRAFT_TARGETS = [
  ["drums", "Batterie"],
  ["bass", "Basse"],
  ["other", "Mélodie / Autres"],
  ["__all__", "Tout le passage"],
] as const;

function Craft({ song, tracks, total, head, cycle, busy, installed, onAct }: Props & { song: Song }) {
  const [mode, setMode] = useState<CraftMode>("replace");
  const [target, setTarget] = useState("drums");
  const [kind, setKind] = useState("drums only");
  const [style, setStyle] = useState("techno");
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(10);
  const [fillPassage, setFillPassage] = useState(true);

  const wait = minutes(ENGINES.musicgen.wait(seconds));
  const split = tracks.some((t) => t.stem);
  const targetOptions: readonly (readonly [string, string])[] = split
    ? [...tracks.filter((t) => t.id !== "rest").map((t) => [t.id, t.name] as const), ["__all__", "Tout le passage"] as const]
    : CRAFT_TARGETS;
  const effectiveTarget = targetOptions.some(([id]) => id === target) ? target : (targetOptions[0]?.[0] ?? "__all__");
  const targetLabel = targetOptions.find(([id]) => id === effectiveTarget)?.[1] ?? "Piste";
  const kindLabel = CHIPS[1][1].find(([, en]) => en === kind)?.[0] ?? "Son";
  const craftPlan = resolveCraftTarget(mode, head, total, cycle, seconds, fillPassage);
  const fromSec = mode === "follow" ? Math.max(0, head - Math.min(10, head)) : craftPlan.atPos;
  const toSec = mode === "follow" ? head : craftPlan.spanEnd;
  const willTile = craftPlan.targetLen !== undefined;

  const summary = craftSummary({
    mode,
    targetLabel,
    kindLabel: mode === "follow" ? "Suite du morceau" : kindLabel,
    fromSec,
    toSec: mode === "follow" ? head : toSec,
    genSec: seconds,
    fillPassage: willTile,
  });

  const applyRecipe = (r: (typeof CRAFT_RECIPES)[number]) => {
    setMode(r.mode);
    if (r.target) setTarget(r.target);
    if (r.mode !== "follow") setKind(r.kind);
    setSeconds(r.defaultSec);
  };

  const launch = () => {
    const prompt = mode === "follow"
      ? promptOf(["same groove, same instruments, evolving", style], text)
      : promptOf([kind, style], text);
    const name = mode === "replace"
      ? `${targetLabel} (AudioCraft)`
      : mode === "follow"
        ? "Suite (AudioCraft)"
        : `${kindLabel} (AudioCraft)`;
    onAct({
      do: "loop",
      name,
      prompt,
      seconds,
      mode,
      target: mode === "replace" ? effectiveTarget : "",
      fillPassage: mode !== "follow" && fillPassage,
    });
  };

  const actionLabel = mode === "replace"
    ? `Remplacer « ${targetLabel} »`
    : mode === "layer"
      ? `Ajouter « ${kindLabel} »`
      : `Inventer ${seconds} s de suite`;

  return (
    <>
      <h4>Recettes rapides</h4>
      <div className="lg-recipes">
        {CRAFT_RECIPES.map((r) => (
          <button key={r.id} type="button" className="hw-pad" onClick={() => applyRecipe(r)}>
            <b>{r.label}</b>
            <small>{r.hint}</small>
          </button>
        ))}
      </div>

      <Pick
        label="Action"
        value={mode}
        options={[
          ["replace", "Remplacer piste"],
          ["layer", "Ajouter couche"],
          ["follow", "Inventer suite"],
        ]}
        onChange={setMode}
      />

      {mode === "replace" && (
        <Pick
          label="Piste à remplacer"
          value={effectiveTarget}
          options={targetOptions}
          onChange={setTarget}
        />
      )}

      {mode !== "follow" && (
        <Pick
          label="Son à générer"
          value={kind}
          options={CHIPS[1][1].filter(([, en]) => en !== "vocals").map(([fr, en]) => [en, fr] as const)}
          onChange={setKind}
        />
      )}

      <Pick label="Style" value={style} options={CHIPS[0][1].map(([fr, en]) => [en, fr] as const)} onChange={setStyle} />
      <input className="prep-input lg-field" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Précise le son" placeholder="Détails (anglais) : punchy 909 kick, warm analog bass, shaker…" />
      <Pick label="Durée générée" value={seconds} options={ENGINES.musicgen.lengths.map((s) => [s, `${s} s`] as const)} onChange={setSeconds} />

      {mode !== "follow" && (
        <label className="lg-check">
          <input type="checkbox" checked={fillPassage} onChange={(e) => setFillPassage(e.target.checked)} />
          {cycle ? `Étendre en boucle sur tout le passage (${mmss(cycle.b - cycle.a)})` : `Étendre en boucle sur tout le morceau (${mmss(total)})`}
        </label>
      )}

      <div className="lg-from">
        <p className="lg-note"><strong>Ce qui va se passer :</strong> {summary}</p>
        {mode === "replace" && !split && effectiveTarget !== "__all__" && (
          <p className="lg-note">Les stems du morceau seront séparés automatiquement pour isoler et remplacer « {targetLabel} ».</p>
        )}
      </div>

      <Go off={busy || !installed?.musicgen || (mode === "follow" && head < 3)} wait={wait} onClick={launch}>
        {actionLabel}
      </Go>
      {mode === "follow" && head < 3 && <p className="lg-note lg-warn">Place la tête de lecture après 0:03 pour qu&apos;AudioCraft ait de la matière à continuer.</p>}
      <p className="lg-note">AudioCraft (MusicGen) génère au tempo du morceau{song.bpm ? ` (${song.bpm} BPM)` : ""}, sans voix. Réservé à un usage non commercial.</p>
    </>
  );
}

function Melody({ song, cycle, busy, onAct }: Props & { song: Song }) {
  const [play, setPlay] = useState<Play>("melody");
  const [voice, setVoice] = useState<Voice>("pluck");
  const [octave, setOctave] = useState(0);
  const names: Record<Play, string> = { melody: "Mélodie", arp: "Arpège", bass: "Basse", chords: "Accords" };
  const vNames: Record<Voice, string> = { pluck: "corde", bell: "cloche", pad: "nappe", lead: "synthé" };
  return (
    <>
      <p className="lg-note">Écrit aussitôt une partie dans la tonalité et au tempo du morceau{song.key ? "" : " (tonalité inconnue : ré majeur)"}. Chaque appui en invente une autre.</p>
      <Pick label="Jeu" value={play} options={[["melody", "Mélodie"], ["arp", "Arpège"], ["chords", "Accords"], ["bass", "Basse"]]} onChange={setPlay} />
      <Pick label="Instrument" value={voice} options={[["pluck", "Corde pincée"], ["bell", "Cloche"], ["pad", "Nappe synthé"], ["lead", "Synthé Lead"]]} onChange={setVoice} />
      <Pick label="Octave" value={octave} options={[[-1, "-1 (Grave)"], [0, "0 (Normal)"], [1, "+1 (Aigu)"]]} onChange={setOctave} />
      <Go off={busy} onClick={() => onAct({ do: "melody", play, voice, octave, name: `${names[play]} · ${vNames[voice]}` })}>Ajouter {cycle ? "sur le passage" : "à la tête de lecture"}</Go>
      <p className="lg-credit">D&apos;après <a href="https://github.com/eyalamirmusic/Lithophone" target="_blank" rel="noreferrer">Lithophone</a>, d&apos;Eyal Amir.</p>
    </>
  );
}

// eight tools under four words; a word opens its panel, the same word folds it
const GROUPS: [string, string, [Tab, string][]][] = [
  ["Créer", "Une chanson neuve à partir de quelques mots", [["create", "Créer"]]],
  ["Transformer", "Refaire, remixer, séparer, ajouter une mélodie", [["recreate", "Ma composition"], ["remix", "Remix"], ["edit", "Refaire"], ["stems", "Stems"], ["melody", "Mélodie"], ["craft", "AudioCraft"]]],
  ["Finir", "Niveau, largeur, son du disque", [["master", "Master"]]],
  ["Jouer", "La musique se fabrique pendant que tu l'écoutes", [["live", "En direct"]]],
];

export function StudioInspector(p: Props) {
  const [tab, setTab] = useState<Tab>(last.tab);
  const lastSeq = useRef(0);
  useEffect(() => {
    if (!p.inspireSignal || p.inspireSignal.seq === lastSeq.current) return;
    lastSeq.current = p.inspireSignal.seq;
    keepTab("create");
     
    setTab("create");
  }, [p.inspireSignal]);

  const lastPersonaSeq = useRef(0);
  useEffect(() => {
    if (!p.personaSignal || p.personaSignal.seq === lastPersonaSeq.current) return;
    lastPersonaSeq.current = p.personaSignal.seq;
    keepTab("create");
    setTab("create");
  }, [p.personaSignal]);

  const now: Tab = p.song || tab === "live" ? tab : "create";
  const group = GROUPS.find((g) => g[2].some(([k]) => k === now))!;
  const go = (t: Tab) => { keepTab(t); setTab(t); };
  return (
    <aside className="lg-inspect" aria-label="Outils" data-open={p.open || undefined}>
      <div className="lg-rail" role="group" aria-label="Outils">
        {GROUPS.map(([l, what, tabs]) => {
          const mine = tabs === group[2], off = !p.song && l !== "Créer" && l !== "Jouer";
          return <button key={l} type="button" className="hw-btn" aria-expanded={mine && p.open} disabled={off} title={off ? "Ouvre ou crée d'abord un morceau" : what} onClick={() => { if (mine) p.onOpen(!p.open); else { go(tabs[0][0]); p.onOpen(true); } }}>{l}</button>;
        })}
      </div>
      {p.open && <div className="lg-panel" data-tab={now}>
      {group[2].length > 1 && <div className="prep-seg lg-tabs" role="group" aria-label={group[0]}>{group[2].map(([k, l]) => <button key={k} type="button" aria-pressed={now === k} onClick={() => go(k)}>{l}</button>)}</div>}
      <div className="lg-tool">
        {now === "create" ? (
          <Create {...p} />
        ) : now === "edit" ? (
          <Edit {...p} song={p.song!} />
        ) : now === "recreate" ? (
          <StudioRecreate tracks={p.tracks} total={p.total} cycle={p.cycle} head={p.head} busy={p.busy} ace={!!p.installed?.ace} craft={!!p.installed?.musicgen} onAct={p.onAct} />
        ) : now === "remix" ? (
          <StudioRemix
            tracks={p.tracks}
            total={p.total}
            cycle={p.cycle}
            busy={p.busy}
            ace={p.installed?.ace ?? false}
            canUndo={p.canUndo}
            stems={p.stems.length > 0}
            onLayer={() => p.onAct({ do: "layer" })}
            onRemake={(style, name, near, parts, scope) => p.onAct({ do: "remake", style: promptOf([style], ""), name: `${name} · ${FR.get(style) ?? style}`, near, parts, scope })}
            onFx={(kind, amount, ids) => p.onAct({ do: "fx", kind, amount, ids })}
            onUndo={() => p.onAct({ do: "undo" })}
            onTwice={() => p.onAct({ do: "twice" })}
            onWithout={() => p.onAct({ do: "without" })}
          />
        ) : now === "stems" ? (
          <Stems {...p} />
        ) : now === "master" ? (
          <Master {...p} />
        ) : now === "live" ? (
          <StudioLive live={p.live} song={p.song} busy={p.busy} onKeep={() => p.onAct({ do: "live" })} />
        ) : now === "craft" ? (
          <Craft {...p} song={p.song!} />
        ) : (
          <Melody {...p} song={p.song!} />
        )}
      </div>
      </div>}
    </aside>
  );
}
