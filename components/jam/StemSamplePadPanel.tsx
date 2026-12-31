"use client";
import { useEffect, useReducer, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { LIVE_BARS, LIVE_COLS, PAD_COLS, stemSamplePad } from "@/lib/audio/stemSamplePad";
import { HwKnob as Knob } from "../hw/HwKnob";
import { PAD_KEYS, PAD_ROW_COLORS, SamplePadButton, usePadKeys } from "./SamplePadButton";
import SoundLibrary from "./SoundLibrary";
import { StemRowStrip } from "./StemRowStrip";
import { PadWave } from "./PadWave";
import { soundBank } from "@/lib/audio/soundBankRuntime";
import { PadFxPanel } from "./PadFxPanel";
import { ReleasePicker } from "./ReleasePicker";
import { PadTrim, RepeatsPicker } from "./PadTrim";
import { smartEqGains } from "@/lib/padEq";

const C = "var(--sk-led)";
// a name typed in place: Enter or leaving the field keeps it, Escape drops it, an empty name brings the automatic one back
function NameField({ value, onSave, onClose, className }: { value: string; onSave: (v: string) => void; onClose: () => void; className?: string }) {
  const [v, setV] = useState(value);
  return (
    <input
      autoFocus
      value={v}
      maxLength={24}
      aria-label="Nouveau nom"
      onChange={(e) => setV(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => { if (e.key === "Enter") { onSave(v); onClose(); } else if (e.key === "Escape") onClose(); }}
      onBlur={() => { onSave(v); onClose(); }}
      className={`prep-input px-1.5 ${className ?? ""}`}
    />
  );
}

const STEM_FR: Record<string, string> = { drums: "Batterie", bass: "Basse", other: "Autre", vocals: "Voix", guitar: "Guitare", piano: "Piano" };

export function StemSamplePadPanel({ engine }: { engine: DJEngine }) {
  const m = stemSamplePad(engine);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const rows = m.rows();
  const [keys, setKeys] = useState(false);
  const [renaming, setRenaming] = useState(false); // RENOMMER: a click on a pad or a stem name edits it instead of playing it
  const [editing, setEditing] = useState<string | null>(null); // "stem" or "stem@start" being edited
  const [liveMsg, setLiveMsg] = useState<string | null>(null); // why the last LIVE capture could not be made
  const [saving, setSaving] = useState<string | null>(null); // "stem:col" of the pad being saved to the library
  const [fxRow, setFxRow] = useState(""); // the row whose effects are shown next to the pads // the computer keyboard plays the pads (rows 1-5, A-T, Q-G, W-B)
  usePadKeys(keys, rows.length, (r, col, down) => { const row = rows[r]; if (row?.pads[col]) { m.press(row.stem, col, down); bump(); } });
  const total = Object.values(m.samples ?? {}).reduce((acc, pool) => acc + pool.length, 0); // the whole pool, not only the pads shown

  useEffect(() => {
    const interval = setInterval(bump, 250);
    return () => clearInterval(interval);
  }, []);

  const set = (fn: () => void) => {
    fn();
    bump();
  };

  const fmt = (t: number) => {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  type Row = ReturnType<typeof m.rows>[number];
  // every cell can save its sample to the library and recall a saved one
  const cellBar = (row: Row, col: number) => {
    const pad = row.pads[col];
    const cellKey = `${row.stem}:${col}`;
    if (saving === cellKey && pad) {
      return (
        <NameField
          className="w-full text-[12px]"
          value={m.padLabel(row.stem, pad)}
          onSave={(v) => {
            setSaving(null);
            void m.saveFromPad(row.stem, col, v).then((why) => {
              setLiveMsg(why ?? "Son sauvé dans la bibliothèque");
              bump();
            });
          }}
          onClose={() => setSaving(null)}
        />
      );
    }
    return (
      <div className="flex gap-1">
        <button
          type="button"
          disabled={!pad || !!pad.sound}
          onClick={() => setSaving(cellKey)}
          aria-label={`Sauver la cellule ${col + 1} (${STEM_FR[row.stem] ?? row.stem}) dans la bibliothèque`}
          className="hw-btn flex-1 px-1"
        >
          Sauver
        </button>
        <select
          value=""
          disabled={m.sounds.metas.length === 0}
          aria-label={`Rappeler un son sur la cellule ${col + 1} (${STEM_FR[row.stem] ?? row.stem})`}
          title="Rappeler un son de la bibliothèque sur cette cellule"
          className="hw-btn min-w-0 flex-1 px-1"
          onChange={(e) => {
            const id = e.target.value;
            if (id) {
              void m.placeSound(row.stem, col, id).then((why) => {
                setLiveMsg(why);
                bump();
              });
            }
          }}
        >
          <option value="">Rappel</option>
          {m.sounds.metas.map((s) => (
            <option key={s.id} value={s.id}>
              {`${s.name} · ${STEM_FR[s.stem] ?? s.stem}`}
            </option>
          ))}
        </select>
      </div>
    );
  };
  // one pad: a found or LIVE sample, or an empty pad that takes a LIVE sample
  const padCell = (row: Row, r: number, col: number) => {
              const pad = row.pads[col];
              const on = m.isOn(row.stem, col);
              if (!pad) {
                const blocked = m.liveBlocked(row.stem);
                return (
                  <button
                    key={col}
                    type="button"
                    disabled={!!blocked && !m.sounds.armed}
                    onClick={() => {
                      // an armed sound takes priority: place it instead of capturing live audio
                      const armedId = m.sounds.armed;
                      if (armedId) {
                        void m.placeSound(row.stem, col, armedId).then((why) => {
                          setLiveMsg(why);
                          bump();
                        });
                        return;
                      }
                      const why = m.captureLive(row.stem, col);
                      setLiveMsg(why);
                      if (why) setTimeout(() => setLiveMsg(null), 3500);
                      bump();
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("application/x-dj-sound");
                      if (!id) return;
                      void m.placeSound(row.stem, col, id).then((why) => {
                        setLiveMsg(why);
                        bump();
                      });
                    }}
                    className="aspect-square w-full min-w-[48px] rounded border border-dashed border-line text-[13px] font-bold hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
                    title={blocked ?? (m.sounds.armed
                      ? `Place le son choisi sur ce pad du stem ${STEM_FR[row.stem] ?? row.stem}`
                      : `Prend les ${m.liveBars} dernière(s) mesure(s) jouée(s) du stem ${STEM_FR[row.stem] ?? row.stem} (seul) et les met en boucle sur ce pad`)}
                    aria-label={m.sounds.armed
                      ? `Placer le son choisi sur ce pad du stem ${STEM_FR[row.stem] ?? row.stem}`
                      : `Échantillonner en direct ${m.liveBars} mesure(s) du stem ${STEM_FR[row.stem] ?? row.stem} sur ce pad`}
                  >
                    {m.sounds.armed ? "+ Placer ici" : "Live"}
                  </button>
                );
              }
              const live = m.isLive(row.stem, col);
              return (
                <div key={col} className="relative">
                <SamplePadButton
                  key={col}
                  label={m.padLabel(row.stem, pad)}
                  info={pad.kind === "loop" ? `${pad.bars} mes. · ${fmt(pad.start)}` : `${(pad.end - pad.start).toFixed(1)} s · ${fmt(pad.start)}`}
                  kind={pad.kind}
                  color={PAD_ROW_COLORS[r % PAD_ROW_COLORS.length]}
                  on={on}
                  keyLabel={keys ? PAD_KEYS[r]?.[col]?.label : undefined}
                  spectrum={m.spectrumOf(row.stem, pad)}
                  wave={(() => { const smp = m.sampleOf(row.stem, pad); return smp ? <PadWave buffer={smp.buffer} start={smp.start} end={smp.end} color={PAD_ROW_COLORS[r % PAD_ROW_COLORS.length]} on={on} trim={m.trimOf(row.stem, col)} progress={() => m.progressOf(row.stem, col)} /> : null; })()}
                  onPress={(down) => { m.press(row.stem, col, down); bump(); }}
                />
                {renaming && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center rounded bg-black/55 p-1.5">
                    {editing === `${row.stem}@${pad.start}` ? (
                      <NameField className="w-full text-[13px]" value={m.padLabel(row.stem, pad)} onSave={(v) => { m.renamePad(row.stem, pad, v); bump(); }} onClose={() => setEditing(null)} />
                    ) : (
                      <button type="button" onClick={() => setEditing(`${row.stem}@${pad.start}`)} className="hw-btn px-2" aria-label={`Renommer le pad ${m.padLabel(row.stem, pad)}`}>Renommer</button>
                    )}
                  </div>
                )}
                {!pad.sound && m.deck().duration > 0 && (() => {
                  // where this cell sits in the song, and the part of it that plays (after the trim)
                  const d = m.deck().duration;
                  const [t0, t1] = m.trimOf(row.stem, col);
                  const a = pad.start + t0 * (pad.end - pad.start);
                  const b = pad.start + t1 * (pad.end - pad.start);
                  const pc = (x: number) => `${((x / d) * 100).toFixed(2)}%`;
                  const c = PAD_ROW_COLORS[r % PAD_ROW_COLORS.length];
                  return (
                    <div className="relative mx-2 mt-1 h-1.5 rounded-full bg-white/10" title={`Joue ${fmt(a)} à ${fmt(b)} du morceau`} aria-label={`Partie jouée : ${fmt(a)} à ${fmt(b)} du morceau`} role="img">
                      <div className="absolute inset-y-0 rounded-full bg-white/25" style={{ left: pc(pad.start), width: `max(2px, ${pc(pad.end - pad.start)})` }} />
                      <div className="absolute inset-y-0 rounded-full" style={{ left: pc(a), width: `max(2px, ${pc(b - a)})`, background: c }} />
                    </div>
                  );
                })()}
                <PadTrim
                  value={m.trimOf(row.stem, col)}
                  steps={m.trimSteps(row.stem, col)}
                  color={PAD_ROW_COLORS[r % PAD_ROW_COLORS.length]}
                  label={`${STEM_FR[row.stem] ?? row.stem} ${col + 1}`}
                  onChange={(t) => { m.setTrimOf(row.stem, col, t); bump(); }}
                />

                {live && (
                  <button
                    type="button"
                    onClick={() => { m.clearLive(row.stem, col); bump(); }}
                    className="hw-flat absolute right-1 top-1 z-10 bg-well"
                    title="Retirer ce sample live (le pad redevient vide)"
                    aria-label={`Retirer le sample live du pad ${col + 1} (${STEM_FR[row.stem] ?? row.stem})`}
                  >
                    ×
                  </button>
                )}
                </div>
              );
  };

  return (
    <section className="hw-panel @container flex flex-col gap-3 p-3" aria-label="Stem Sample Pad">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="hw-title2">Stem Sample Pad</h3>
        <button
          className={`hw-btn px-2 ${m.side === "A" ? "hw-btn-on" : ""}`}
         
          aria-pressed={m.side === "A"}
          onClick={() => set(() => m.side = "A")}
        >
          A
        </button>
        <button
          className={`hw-btn px-2 ${m.side === "B" ? "hw-btn-on" : ""}`}
         
          aria-pressed={m.side === "B"}
          onClick={() => set(() => m.side = "B")}
        >
          B
        </button>
        <span className="ml-auto text-[11px] text-neutral-300">
          {m.status === "idle" ? "Charge un morceau préparé (stems) sur la platine" :
           m.status === "loading" ? "Recherche des samples…" :
           m.status === "error" ? "Pas de samples : prépare les stems du morceau" :
           `${rows.length} stems · ${total} samples${m.deep ? " · analyse approfondie" : " · Préparation > Stems Pad pour une analyse approfondie"}`}
        </span>
      </div>
      <p className="text-[11px] leading-snug text-neutral-300">
        Les samples sont trouvés à la préparation dans chaque stem : des boucles sur les mesures qui se répètent vraiment, et des coups coupés dans les petits blancs. Une rangée par stem, cinq pads. Les boucles partent calées sur la grille ; les coups partent au double croche.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="hw-cap">Calage</span>
          <button
            className={`hw-btn px-2 ${m.quant === 0 ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.quant === 0}
            onClick={() => set(() => m.quant = 0)}
          >
            Immédiat
          </button>
          <button
            className={`hw-btn px-2 ${m.quant === 1 ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.quant === 1}
            onClick={() => set(() => m.quant = 1)}
          >
            Temps
          </button>
          <button
            className={`hw-btn px-2 ${m.quant === 4 ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.quant === 4}
            onClick={() => set(() => m.quant = 4)}
          >
            Mesure
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="hw-cap">Boucles</span>
          <button
            className={`hw-btn px-2 ${!m.hold ? "hw-btn-on" : ""}`}
           
            aria-pressed={!m.hold}
            onClick={() => set(() => m.hold = false)}
          >
            Bascule
          </button>
          <button
            className={`hw-btn px-2 ${m.hold ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.hold}
            onClick={() => set(() => (m.hold = true))}
          >
            Tenir
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Knob
            label="Niveau"
            value={m.level}
            min={0}
            max={1.2}
            defaultValue={0.9}
            size={40}
            format={(v: number) => `${Math.round(v * 100)} %`}
            onChange={(v: number) => { m.setLevel(v); bump(); }}
          />
        </div>
        <button
          type="button"
          aria-pressed={m.normalize}
          className={`hw-btn px-2 ${m.normalize ? "hw-btn-on" : ""}`}
         
          onClick={() => { m.setNormalize(!m.normalize); bump(); }}
          title="Tous les pads au même volume, quel que soit leur stem (la batterie ne couvre plus les nappes) ; écart corrigé jusqu'à ±12 dB"
        >
          Normaliser
        </button>
        <button
          type="button"
          className="hw-go px-2"
         
          onClick={() => { m.refresh(); bump(); }}
          title="Met d'autres boucles et coups trouvés dans le morceau sur tous les pads, en live (ce qui joue continue)"
        >
          Rafraîchir
        </button>
        <div className="flex items-center gap-2" title="Sur un pad vide, Live prend les dernières mesures jouées de ce stem (seul) et en fait une boucle calée sur la grille">
          <span className="hw-cap">Live</span>
          {LIVE_BARS.map((n) => (
            <button
              key={n}
              className={`hw-btn px-2 ${m.liveBars === n ? "hw-btn-on" : ""}`}
             
              aria-pressed={m.liveBars === n}
              onClick={() => set(() => (m.liveBars = n))}
            >
              {n} mes.
            </button>
          ))}
        </div>
        <ReleasePicker value={m.release} color={C} onChange={(v) => { m.setRelease(v); bump(); }} />
        <button
          className="hw-btn px-2"
          onClick={() => m.stopAll()}
        >
          Tout arrêter
        </button>
        <button
          type="button"
          aria-pressed={m.autoKeep}
          onClick={() => {
            m.setAutoKeep(!m.autoKeep);
            bump();
          }}
          className={`hw-btn px-2 ${m.autoKeep ? "hw-btn-on" : ""}`}
         
          title="Range automatiquement dans la bibliothèque les samples détectés affichés sur les pads (étiquette auto), une seule fois chacun"
        >
          Garder auto
        </button>
        <button
          type="button"
          aria-pressed={keys}
          onClick={() => setKeys((k) => !k)}
          className={`hw-btn px-2 ${keys ? "hw-btn-on" : ""}`}
         
          title="Joue les pads au clavier de l'ordinateur : rangées 1 à 5, A à T, Q à G, W à B"
        >
          Clavier
        </button>
        <button
          type="button"
          aria-pressed={renaming}
          onClick={() => { setRenaming((r) => !r); setEditing(null); }}
          className={`hw-btn px-2 ${renaming ? "hw-btn-on" : ""}`}
         
          title="Donne ton nom à un stem ou à un pad : clique-le, tape, Entrée. Les noms sont gardés pour ce morceau ; un nom vide remet celui d'origine."
        >
          Renommer
        </button>
      </div>
      
      {liveMsg && <p className="text-[11px] font-bold text-warn" aria-live="polite">{liveMsg}</p>}
      <div className="flex flex-col gap-3 @[1000px]:flex-row @[1000px]:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {rows.map((row, r) => (
          <div key={row.stem} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              {renaming && editing === row.stem ? (
                <NameField className="w-36 text-[11px]" value={m.stemLabel(row.stem, STEM_FR[row.stem] ?? row.stem)} onSave={(v) => { m.renameStem(row.stem, v); bump(); }} onClose={() => setEditing(null)} />
              ) : renaming ? (
                <button type="button" onClick={() => setEditing(row.stem)} className="hw-btn px-1.5" title="Renommer ce stem" aria-label={`Renommer le stem ${m.stemLabel(row.stem, STEM_FR[row.stem] ?? row.stem)}`}>{m.stemLabel(row.stem, STEM_FR[row.stem] ?? row.stem)}</button>
              ) : (
                <span className="text-[11px] font-bold">{m.stemLabel(row.stem, STEM_FR[row.stem] ?? row.stem)}</span>
              )}
              <RepeatsPicker compact value={m.repeatsOf(row.stem)} color={PAD_ROW_COLORS[r % PAD_ROW_COLORS.length]} onChange={(n) => { m.setRepeats(row.stem, n); bump(); }} />
              {m.pagesOf(row.stem) > 1 && (
                <button
                  type="button"
                  onClick={() => { m.refresh(row.stem); bump(); }}
                  className="hw-btn px-1.5"
                 
                  title="Met d'autres boucles et coups de ce stem sur ses pads (ce qui joue continue)"
                >
                  Page {m.pageOf(row.stem)}/{m.pagesOf(row.stem)}
                </button>
              )}
            </div>
            {/* big pads over the whole width: the 8 of a stem (5 found, 3 LIVE) on one row when the module is wide,
                else two rows of 4, always filling the space left by the effects */}
            <StemRowStrip engine={engine} stem={row.stem} label={m.stemLabel(row.stem, STEM_FR[row.stem] ?? row.stem)} color={PAD_ROW_COLORS[r % PAD_ROW_COLORS.length]} />
            <div className="grid grid-cols-4 gap-3 @[1500px]:grid-cols-8">
              {Array.from({ length: PAD_COLS + LIVE_COLS }).map((_, col) => (
                <div key={col} className="flex min-w-0 flex-col gap-1">
                  {padCell(row, r, col)}
                  {cellBar(row, col)}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {rows.length > 0 && (() => {
        const cur = rows.some((r) => r.stem === fxRow) ? fxRow : rows[0].stem;
        const f = m.fxOf(cur);
        return (
          <div className="w-[380px] max-w-full shrink-0">
          <PadFxPanel
            stems={rows.map((r, i) => ({ stem: r.stem, label: m.stemLabel(r.stem, STEM_FR[r.stem] ?? r.stem), color: PAD_ROW_COLORS[i % PAD_ROW_COLORS.length] }))}
            current={cur}
            onCurrent={(st) => setFxRow(st)}
            fx={{ on: { ...f.on }, amount: { ...f.amount } }}
            mods={{ ...m.modsOf(cur) }}
            onFx={(id, on) => { m.setFx(cur, id, on); bump(); }}
            onAmount={(id, a) => { m.setFxAmount(cur, id, a); bump(); }}
            onMod={(k, on) => { m.setMod(cur, k, on); bump(); }}
            onReset={() => { m.resetFx(cur); bump(); }}
            eq={{
              gains: m.fxOf(cur).eqGains(),
              onGain: (i, db) => { m.fxOf(cur).setEq(i, db); bump(); },
              onAuto: async () => {
                const bands = await m.fxOf(cur).measureBands(1500);
                if (!bands.some((b) => Number.isFinite(b) && b > -90)) return null; // nothing plays on this row yet
                const g = smartEqGains(cur, bands);
                g.forEach((db, i) => m.fxOf(cur).setEq(i, db));
                bump();
                return g;
              },
              onEqReset: () => { m.fxOf(cur).resetEq(); bump(); } }}
          />
          </div>
        );
      })()}
      </div>
      <SoundLibrary runtime={soundBank(engine)} targetBpm={m.deck().bpm} />
    </section>
  );
}

