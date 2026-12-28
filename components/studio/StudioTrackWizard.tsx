"use client";
// Logic Pro-style "Nouvelle Piste" sheet for AVA Music Studio:
// 5 distinct track types: Instrument VST/MIDI, Drummer, Piste Audio, Stem de Platine (Deck A/B), and Micro/Voix.
import { useState, type ReactNode } from "react";
import { ALL_VSTS, PATTERN_PRESETS, VST_META, type PatternPresetId, type VstKind } from "@/lib/vstPresets";
import { PATTERNS } from "@/lib/studioRack";

export type StudioTrackKind = "audio" | "stem" | "vst" | "drums" | "mic";
export type DeckStemName = "drums" | "bass" | "vocals" | "other";

export interface StudioTrackWizardProps {
  open: boolean;
  bpm: number;
  hasDeckA: boolean;
  hasDeckB: boolean;
  hasDeckAStems: boolean;
  hasDeckBStems: boolean;
  busy: boolean;
  onClose: () => void;
  onCreateDrummer: (patternName: string, bars: number) => void;
  onCreateVst: (vst: VstKind, patternId: PatternPresetId, bars: number) => void;
  onImportFile: (file: File) => void;
  onCaptureDeck: (side: "A" | "B", stem?: DeckStemName) => void;
  onStartMic: () => void;
}

const STEM_CHOICES: { id: DeckStemName; label: string }[] = [
  { id: "drums", label: "Batterie" },
  { id: "bass", label: "Basse" },
  { id: "vocals", label: "Voix" },
  { id: "other", label: "Mélodie / Autres" },
];

const DRUM_CHOICES = PATTERNS.filter(([n]) => n !== "Vide").map(([n]) => n);

function IconVst() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="7" y1="9" x2="7" y2="15" />
      <line x1="12" y1="7" x2="12" y2="17" />
      <line x1="17" y1="10" x2="17" y2="14" />
    </svg>
  );
}

function IconDrummer() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
      <line x1="12" y1="3" x2="12" y2="6" />
      <line x1="12" y1="18" x2="12" y2="21" />
      <line x1="3" y1="12" x2="6" y2="12" />
      <line x1="18" y1="12" x2="21" y2="12" />
    </svg>
  );
}

function IconAudio() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h2l2-6 3 12 3-9 2 4 2-2h4" />
    </svg>
  );
}

function IconStem() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <rect x="3" y="10" width="18" height="4" rx="1" />
      <rect x="3" y="16" width="18" height="4" rx="1" />
    </svg>
  );
}

function IconMic() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <line x1="12" y1="18" x2="12" y2="21" />
      <line x1="9" y1="21" x2="15" y2="21" />
    </svg>
  );
}

const TRACK_CARDS: { kind: StudioTrackKind; title: string; subtitle: string; color: string; icon: () => ReactNode }[] = [
  { kind: "vst", title: "Instrument VST", subtitle: "16 synthés au tempo", color: "#38bdf8", icon: IconVst },
  { kind: "drums", title: "Drummer", subtitle: "Groove 808 / 909 / Brut", color: "#f97316", icon: IconDrummer },
  { kind: "audio", title: "Piste Audio", subtitle: "Fichier WAV/MP3 ou Deck", color: "#34d399", icon: IconAudio },
  { kind: "stem", title: "Stem de Platine", subtitle: "Voix, Basse, Drums Deck", color: "#a78bfa", icon: IconStem },
  { kind: "mic", title: "Micro / Voix", subtitle: "Prise directe + décompte", color: "#ef4444", icon: IconMic },
];

export function StudioTrackWizard({
  open,
  bpm,
  hasDeckA,
  hasDeckB,
  hasDeckAStems,
  hasDeckBStems,
  busy,
  onClose,
  onCreateDrummer,
  onCreateVst,
  onImportFile,
  onCaptureDeck,
  onStartMic,
}: StudioTrackWizardProps) {
  const [kind, setKind] = useState<StudioTrackKind>("vst");
  const [vst, setVst] = useState<VstKind>("prophet");
  const [patternId, setPatternId] = useState<PatternPresetId>("house");
  const [drumStyle, setDrumStyle] = useState<string>(DRUM_CHOICES[1] ?? "House");
  const [bars, setBars] = useState<number>(4);
  const [deckSide, setDeckSide] = useState<"A" | "B">(hasDeckA ? "A" : "B");
  const [stemKind, setStemKind] = useState<DeckStemName>("vocals");

  if (!open) return null;

  const hasSelectedDeckStems = deckSide === "A" ? hasDeckAStems : hasDeckBStems;
  const hasSelectedDeck = deckSide === "A" ? hasDeckA : hasDeckB;

  return (
    <section
      className="hw-panel flex flex-col gap-3 border border-cyan-400/35 bg-black/55 p-3.5"
      role="dialog"
      aria-label="Nouvelle piste Logic Pro"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="hw-cap text-cyan-300">Logic Pro · Nouvelle Piste</span>
          <h4 className="text-sm font-black text-white">Choisis un type de piste à ajouter à l&apos;arrangement ({Math.round(bpm || 124)} BPM)</h4>
        </div>
        <button type="button" className="hw-btn px-2.5 text-xs" onClick={onClose}>
          Fermer ×
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Type de piste">
        {TRACK_CARDS.map((c) => {
          const active = kind === c.kind;
          return (
            <button
              key={c.kind}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setKind(c.kind)}
              className="flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition-colors"
              style={{
                borderColor: active ? c.color : "rgba(255,255,255,0.12)",
                background: active ? `color-mix(in oklab, ${c.color} 18%, rgba(0,0,0,0.5))` : "rgba(0,0,0,0.3)",
                color: active ? "#fff" : "#cbd5e1",
              }}
            >
              <span style={{ color: c.color }}>{c.icon()}</span>
              <strong className="text-xs font-black">{c.title}</strong>
              <span className="text-[10px] opacity-75">{c.subtitle}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/35 p-3">
        {kind === "vst" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="prep-input px-2 py-1.5 text-xs font-bold"
                value={vst}
                aria-label="Synthé VST"
                onChange={(e) => setVst(e.target.value as VstKind)}
              >
                {ALL_VSTS.map((k) => (
                  <option key={k} value={k}>
                    {VST_META[k].title} ({VST_META[k].era})
                  </option>
                ))}
              </select>
              <div className="hw-seg" role="group" aria-label="Motif VST">
                {(Object.keys(PATTERN_PRESETS) as PatternPresetId[]).map((pid) => (
                  <button key={pid} type="button" aria-pressed={patternId === pid} onClick={() => setPatternId(pid)}>
                    {PATTERN_PRESETS[pid].label.split(" ")[0]}
                  </button>
                ))}
              </div>
              <div className="hw-seg" role="group" aria-label="Durée en mesures">
                {[2, 4, 8, 16].map((b) => (
                  <button key={b} type="button" aria-pressed={bars === b} onClick={() => setBars(b)}>
                    {b} mes.
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="hw-go px-4 py-1.5 text-xs font-black"
              disabled={busy}
              onClick={() => { onCreateVst(vst, patternId, bars); onClose(); }}
            >
              + Créer Piste VST
            </button>
          </>
        )}

        {kind === "drums" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="hw-seg" role="group" aria-label="Style Drummer">
                {DRUM_CHOICES.map((st) => (
                  <button key={st} type="button" aria-pressed={drumStyle === st} onClick={() => setDrumStyle(st)}>
                    {st}
                  </button>
                ))}
              </div>
              <div className="hw-seg" role="group" aria-label="Durée Drummer">
                {[2, 4, 8, 16].map((b) => (
                  <button key={b} type="button" aria-pressed={bars === b} onClick={() => setBars(b)}>
                    {b} mes.
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="hw-go px-4 py-1.5 text-xs font-black"
              disabled={busy}
              onClick={() => { onCreateDrummer(drumStyle, bars); onClose(); }}
            >
              + Créer Piste Drummer
            </button>
          </>
        )}

        {kind === "audio" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <label className="hw-go cursor-pointer px-3.5 py-1.5 text-xs font-black">
                Importer un fichier audio…
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.flac,.aif,.aiff,.m4a,.ogg"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) { onImportFile(f); onClose(); }
                  }}
                />
              </label>
              <button
                type="button"
                className="hw-btn px-3 py-1.5 text-xs font-bold"
                disabled={!hasDeckA || busy}
                onClick={() => { onCaptureDeck("A"); onClose(); }}
              >
                + Audio du Deck A
              </button>
              <button
                type="button"
                className="hw-btn px-3 py-1.5 text-xs font-bold"
                disabled={!hasDeckB || busy}
                onClick={() => { onCaptureDeck("B"); onClose(); }}
              >
                + Audio du Deck B
              </button>
            </div>
            <span className="text-[11px] text-neutral-400">Pose le fichier sur une nouvelle piste superposable</span>
          </>
        )}

        {kind === "stem" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="hw-seg" role="group" aria-label="Platine source">
                <button type="button" aria-pressed={deckSide === "A"} onClick={() => setDeckSide("A")}>
                  Deck A {hasDeckAStems ? "(Stems OK)" : hasDeckA ? "(Sans stems)" : "(Vide)"}
                </button>
                <button type="button" aria-pressed={deckSide === "B"} onClick={() => setDeckSide("B")}>
                  Deck B {hasDeckBStems ? "(Stems OK)" : hasDeckB ? "(Sans stems)" : "(Vide)"}
                </button>
              </div>
              <div className="hw-seg" role="group" aria-label="Stem à importer">
                {STEM_CHOICES.map((st) => (
                  <button key={st.id} type="button" aria-pressed={stemKind === st.id} onClick={() => setStemKind(st.id)}>
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="hw-go px-4 py-1.5 text-xs font-black"
              disabled={!hasSelectedDeck || busy}
              title={hasSelectedDeckStems ? `Ajouter le stem ${stemKind} du Deck ${deckSide}` : "Importe l'audio du deck si ses stems ne sont pas encore prêts"}
              onClick={() => { onCaptureDeck(deckSide, hasSelectedDeckStems ? stemKind : undefined); onClose(); }}
            >
              + Ajouter Stem {STEM_CHOICES.find((x) => x.id === stemKind)?.label}
            </button>
          </>
        )}

        {kind === "mic" && (
          <>
            <p className="text-xs text-neutral-300">
              Enregistre ta voix ou un instrument en direct sur une nouvelle piste audio (avec décompte 1-2-3-4 si activé).
            </p>
            <button
              type="button"
              className="hw-go px-4 py-1.5 text-xs font-black"
              disabled={busy}
              onClick={() => { onClose(); onStartMic(); }}
            >
              Armer et Enregistrer Micro
            </button>
          </>
        )}
      </div>
    </section>
  );
}
