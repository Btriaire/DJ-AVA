"use client";

import { useCallback, useEffect, useState } from "react";
import { HwButton } from "../hw/HwButton";
import { MidiRedo } from "./MidiRedo";
import { MidiTracks } from "./MidiTracks";
import { usePrepRun } from "@/lib/prepAll";
import type { DJEngine } from "@/lib/audio/engine";
import type { LibTrack } from "@/lib/library";
import {
  askMidi,
  convertToMidi,
  listMidi,
  MIDI_FEEL,
  midiFeel,
  setMidiFeel,
  type MidiEntry,
  type MidiFeel,
} from "@/lib/midiPrep";

export function MidiShelf({
  track,
  engine,
  onDone,
}: {
  track: LibTrack;
  engine: DJEngine | null;
  onDone?: () => void;
}) {
  const [list, setList] = useState<MidiEntry[]>([]);
  const [feel, setFeel] = useState<MidiFeel>(() => midiFeel());
  const [say, setSay] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const done = usePrepRun().done; // the queue has finished a step: a song may have been converted again

  const stemHash = track.stemHash ?? null;
  const entry =
    stemHash ? list.find((e) => e.hash === stemHash) ?? null : null;
  const noStems = !track.stemHash;

  useEffect(() => { let live = true; void listMidi().then((l) => { if (live) setList(l); }); return () => { live = false; }; }, [done]);
  const reload = useCallback(async () => setList(await listMidi()), []);

  const onConvert = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    setSay("Préparation de la partition MIDI…");
    try {
      await convertToMidi(track, (s) => setSay(s));
      await reload();
      onDone?.();
    } catch (e) {
      setSay("");
      setErr(e instanceof Error ? e.message : "La conversion MIDI a échoué.");
    } finally {
      setBusy(false);
    }
  }, [busy, track, reload, onDone]);

  const onReveal = useCallback(async () => {
    if (!entry || opening) return;
    setOpening(true);
    setErr("");
    try {
      const res = await fetch("/api/midi?open=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: entry.song }),
      });
      if (!res.ok) {
        throw new Error(`Le Finder n'a pas pu s'ouvrir (${res.status}).`);
      }
    } catch (e) {
      setSay("");
      setErr(
        e instanceof Error
          ? e.message
          : "Impossible de montrer le dossier dans le Finder.",
      );
    } finally {
      setOpening(false);
    }
  }, [entry, opening]);

  const onPlay = () => { if (entry?.files[0]) askMidi(entry.song, entry.files[0]); };

  const label = entry ? "Refaire" : "Convertir en MIDI";
  const convertTitle = noStems
    ? "Il faut d'abord ses stems"
    : entry
      ? "Relancer la conversion avec les réglages actuels"
      : "Convertir les stems du morceau en partition MIDI";

  return (
    <section
      className="hw-group flex flex-col gap-2 p-3"
      aria-label="MIDI du morceau"
    >
      <h4 className="text-[13px] font-bold">Partition MIDI</h4>
      <p className="text-[12px] text-soft">
        Chaque stem devient une piste de notes : lue, vérifiée dans le son, corrigée par les mesures qui se répètent, calée sur le tempo, avec les accords en repères. À écouter avec les VST ou à glisser dans Logic, FL Studio, Ableton.
      </p>

      <div className="flex flex-wrap gap-1.5">
        {MIDI_FEEL.map((f) => (
          <HwButton
            key={f.id}
            label={f.label}
            title={f.what}
            on={feel === f.id}
            onClick={() => {
              setMidiFeel(f.id);
              setFeel(f.id);
            }}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="hw-go min-h-10 px-4 text-[13px]"
          disabled={busy || noStems}
          title={convertTitle}
          aria-busy={busy || undefined}
          onClick={() => void onConvert()}
        >
          {label}
        </button>
      </div>

      <MidiRedo list={list} />

      {say ? (
        <p aria-live="polite" className="text-[12px]">
          {say}
        </p>
      ) : null}

      {err ? (
        <p aria-live="polite" className="text-[12px] text-warn">
          {err}
        </p>
      ) : null}

      {entry ? (
        <>
          <p className="text-[12px] text-soft">
            {String(Math.round(entry.bpm * 10) / 10).replace(".", ",")} BPM · {entry.files.length} fichiers
          </p>

          <MidiTracks entry={entry} engine={engine} onSaved={() => void reload()} />

          <div className="flex flex-wrap gap-1.5">
            <HwButton
              label="Montrer dans le Finder"
              disabled={opening}
              onClick={() => void onReveal()}
            />
            <HwButton
              label="L'écouter avec les VST"
              disabled={entry.files.length === 0}
              onClick={onPlay}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
