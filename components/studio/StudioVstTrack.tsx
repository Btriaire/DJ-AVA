"use client";
// Integrate all 16 Arturia/FL/Logic VST synthesizers directly into AVA Music Studio multitrack timeline (BPM-synced grooves or imported .mid MIDI files!).
import { useState } from "react";
import {
  ALL_VSTS,
  PATTERN_PRESETS,
  VST_META,
  presetsFor,
  type ArpMode,
  type ArpRate,
  type PatternPresetId,
  type VstKind,
} from "@/lib/vstPresets";
import { parseMidiFile, renderVstTrackStereo, type MidiNoteEvent } from "@/lib/studioVstRender";
import type { Stereo } from "@/lib/studioSong";

const ARP_MODES: [ArpMode, string][] = [
  ["off", "Séquence"],
  ["up", "Arp Up"],
  ["down", "Arp Down"],
  ["updown", "Up/Down"],
  ["chord", "Accords"],
];

export function StudioVstTrack({
  bpm,
  songKey,
  busy,
  onAddVstTrack,
}: {
  bpm: number;
  songKey?: string | null;
  busy: boolean;
  onAddVstTrack: (name: string, stereo: Stereo) => void;
}) {
  const [vst, setVst] = useState<VstKind>("prophet");
  const list = presetsFor(vst);
  const [presetId, setPresetId] = useState<string>(list[0]?.id ?? "");
  const [patternId, setPatternId] = useState<PatternPresetId>("house");
  const [arpMode, setArpMode] = useState<ArpMode>("chord");
  const [arpRate, setArpRate] = useState<ArpRate>("1/8");
  const [bars, setBars] = useState<number>(4);
  const [midiNotes, setMidiNotes] = useState<MidiNoteEvent[] | null>(null);
  const [midiName, setMidiName] = useState<string>("");
  const [rendering, setRendering] = useState(false);

  const activePreset = list.find((x) => x.id === presetId) ?? list[0];

  const handleVstChange = (next: VstKind) => {
    setVst(next);
    const first = presetsFor(next)[0];
    if (first) setPresetId(first.id);
  };

  const handleMidiUpload = async (file: File) => {
    const buf = await file.arrayBuffer();
    const parsed = parseMidiFile(buf);
    if (parsed.length > 0) {
      setMidiNotes(parsed);
      setMidiName(`${file.name} (${parsed.length} notes)`);
    } else {
      setMidiNotes(null);
      setMidiName("Fichier MIDI vide ou illisible");
    }
  };

  const handleRender = async () => {
    if (rendering || busy) return;
    setRendering(true);
    try {
      const stereo = await renderVstTrackStereo({
        vst,
        presetId: activePreset?.id ?? "",
        bpm: bpm || 124,
        bars,
        camelot: songKey ?? "8A",
        patternId,
        arpMode,
        arpRate,
        midiNotes,
      });
      const label = `${VST_META[vst].title} · ${activePreset?.name ?? "VST"}${midiNotes ? " (MIDI)" : ""}`;
      onAddVstTrack(label, stereo);
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-white">
            Intégration VST au rythme &amp; MIDI → Nouvelle piste Multipiste
          </h4>
          <p className="text-[11px] text-neutral-400">
            Choisis un des 16 synthés VST, cale un motif au BPM ({Math.round(bpm || 124)} BPM) ou importe un fichier <code>.mid</code>, puis pose-le en piste dans le projet.
          </p>
        </div>
        <button
          type="button"
          className="hw-go px-4 py-1.5 text-xs font-black"
          disabled={busy || rendering}
          onClick={() => void handleRender()}
        >
          {rendering ? "Rendu audio VST…" : `+ Poser piste VST (${bars} mesures)`}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-black/25 p-2.5">
          <span className="hw-cap">1 · Instrument VST &amp; Preset</span>
          <select
            className="prep-input px-2 py-1.5 text-xs font-bold"
            value={vst}
            aria-label="Choisir un synthé VST"
            onChange={(e) => handleVstChange(e.target.value as VstKind)}
          >
            {ALL_VSTS.map((k) => (
              <option key={k} value={k}>
                {VST_META[k].title} ({VST_META[k].era})
              </option>
            ))}
          </select>
          <select
            className="prep-input px-2 py-1.5 text-xs"
            value={activePreset?.id ?? ""}
            aria-label="Choisir un preset VST"
            onChange={(e) => setPresetId(e.target.value)}
          >
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-black/25 p-2.5">
          <span className="hw-cap">2 · Rythme / Arpège ou Fichier MIDI</span>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(PATTERN_PRESETS) as PatternPresetId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                className="hw-btn px-2 text-[11px]"
                aria-pressed={!midiNotes && patternId === pid}
                onClick={() => {
                  setMidiNotes(null);
                  setMidiName("");
                  setPatternId(pid);
                }}
              >
                {PATTERN_PRESETS[pid].label}
              </button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <label className="hw-btn cursor-pointer px-2.5 py-1 text-[11px] font-bold">
              Importer .mid (MIDI)
              <input
                type="file"
                accept=".mid,.midi"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void handleMidiUpload(f);
                }}
              />
            </label>
            {midiName && (
              <span className="text-[11px] text-emerald-300">
                {midiName}
                <button
                  type="button"
                  className="ml-1.5 underline"
                  onClick={() => {
                    setMidiNotes(null);
                    setMidiName("");
                  }}
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-black/25 p-2.5">
          <span className="hw-cap">3 · Jeu &amp; Longueur</span>
          <div className="flex flex-wrap gap-1">
            {ARP_MODES.map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className="hw-btn px-2 text-[11px]"
                aria-pressed={arpMode === id}
                onClick={() => setArpMode(id)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <div className="hw-seg">
              {(["1/4", "1/8", "1/16"] as ArpRate[]).map((r) => (
                <button key={r} type="button" aria-pressed={arpRate === r} onClick={() => setArpRate(r)}>{r}</button>
              ))}
            </div>
            <div className="hw-seg">
              {[2, 4, 8, 16].map((b) => (
                <button key={b} type="button" aria-pressed={bars === b} onClick={() => setBars(b)}>{b} mes.</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
