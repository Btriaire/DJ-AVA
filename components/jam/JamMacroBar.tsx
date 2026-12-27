"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules, jamSettings, setJamQuant } from "@/lib/audio/jamModules";
import { JamSeg, useJamRefresh } from "./JamKit";
import { JamPicker } from "./JamPicker";
import { KEY_ROWS, keyLabel, useJamKeys, useJamKeysEnabled } from "./jamKeys";

const row = (codes: string[]) => `${keyLabel(codes[0])}…${keyLabel(codes[codes.length - 1])}`;

// the pad keys alone, for the pad modules shown without the macro bar (only one of the two may be mounted)
export function JamKeysHost({ engine }: { engine: DJEngine }) {
  const [keysOn] = useJamKeysEnabled();
  useJamKeys(engine, keysOn);
  return null;
}

export function JamMacroBar({ engine }: { engine: DJEngine }) {
  const [keysOn, setKeysOn] = useJamKeysEnabled();
  useJamKeys(engine, keysOn);
  const [, bump] = useReducer((x) => x + 1, 0);
  const mac = jamModules(engine).macro;
  useJamRefresh();

  return (
    <div className="space-y-2">
    <JamPicker engine={engine} />
    <section aria-label="Macro jam" className="hw-panel flex flex-wrap items-center gap-4 p-3">
      <div>
        <h3 className="hw-cap">Jam</h3>
        <div className="text-[11px] text-soft">les 4 stems ensemble</div>
      </div>

      <JamSeg
        label="Montée"
        options={[["2","2 mes."],["4","4 mes."],["8","8 mes."]]}
        value={String(mac.bars)}
        onChange={(v) => { mac.setBars(Number(v) as 2 | 4 | 8); bump(); }}
      />

      <button
        className="hw-btn relative overflow-hidden px-5" aria-pressed={mac.phase === "build"}
        disabled={mac.phase !== "idle"}
        onClick={() => { mac.build(); bump(); }}
      >
        {mac.phase === "build" ? (
          <>
            <span className="absolute inset-y-0 left-0 bg-led/35" style={{ width: `${mac.progress() * 100}%` }} />
            <span>Build {Math.round(mac.progress() * 100)} %</span>
          </>
        ) : "Build"}
      </button>

      <button
        className={`px-5 ${mac.phase === "build" ? "hw-go" : "hw-btn"}`}
        disabled={mac.phase !== "build"}
        onClick={() => { mac.dropNow(); bump(); }}
      >
        Drop
      </button>

      <button
        className="hw-btn px-5"
        aria-pressed={mac.phase === "break"}
        disabled={mac.phase === "build"}
        onClick={() => { mac.toggleBreak(); bump(); }}
      >
        {mac.phase === "break" ? "Reprise" : "Break"}
      </button>

      <div className="ml-auto">
        <JamSeg
          label="Départ des pads"
          options={[["0","Direct"],["0.25","1/16"],["1","Temps"],["4","Mesure"]]}
          value={String(jamSettings.quant)}
          onChange={(v) => { setJamQuant(Number(v) as 0 | 0.25 | 1 | 4); bump(); }}
        />
      </div>

      <button
        type="button"
        aria-pressed={keysOn}
        onClick={() => setKeysOn(!keysOn)}
        className={`hw-btn px-3 ${keysOn ? "hw-btn-on" : ""}`}
       
        title="Joue les pads au clavier de l'ordinateur"
      >
        Clavier {keysOn ? "actif" : "coupé"}
      </button>
      {keysOn && <span className="text-[10px] text-soft">{`${row(KEY_ROWS.bass)} basse · ${row(KEY_ROWS.vox)} voix (+ Maj : morceaux) · ${row(KEY_ROWS.synth)} accords · ${row(KEY_ROWS.beat)} rythme`}</span>}
      <div className="w-full text-[10px] text-soft">
        Build monte batterie, écho de voix, filtre de basse et arpège jusqu&apos;à la mesure du drop. Break sort batterie et basse, la reprise retombe sur la mesure.
      </div>
    </section>
    </div>
  );
}
