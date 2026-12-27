"use client";
import { useEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import { DRUM_VOICES, DRUM_KITS, DRUM_PRESETS, KIT_INFO, type DrumVoice } from "@/lib/audio/DrumMachine";
import { PAD_VOICES, REPEAT_DIVISIONS, padHit, repeatSeconds, startRepeat, stepKind, type PadMode } from "@/lib/drumPads";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { HwKnob } from "./hw/HwKnob";
import { HwLcd } from "./hw/HwLcd";
import { HwButton } from "./hw/HwButton";
import { HwPad } from "./hw/HwPad";
import { VuPair } from "./hw/VuMeter";
import { DjFxPanel } from "./DjFxPanel";
import { DrumSongGroove } from "./DrumSongGroove";
import { DrumPicker } from "./DrumPicker";
import { microStems } from "@/lib/audio/microStems";
import { DRUM_PATTERNS, rankPatterns, rotateRows, rowsFromGroove, swingFromSong } from "@/lib/drumFromSong";
import { recreate } from "@/lib/microRhythm";
import type { DrumRows } from "@/lib/audio/DrumMachine";
import { DrumStepGrid } from "./DrumStepGrid";
import { kickGridOffset, needsGridFix } from "@/lib/gridFromKicks";

const ACCENT = "var(--sk-led)";
const HUE: Record<DrumVoice, number> = { kick: 40, snare: 85, clap: 60, hatc: 230, hato: 190, tom: 300, rim: 130, perc: 85 };
const ascii = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const pad2 = (n: number) => String(n).padStart(2, "0");

export function DrumMachinePanel({ engine }: { engine: DJEngine }) {
  const [, setV] = useState(0);
  const force = () => setV((n) => n + 1);
  const [sel, setSel] = useState<DrumVoice>("kick");
  const [cur, setCur] = useState(-1);
  const [mode, setMode] = useState<PadMode>("play");
  const [levels16, setLevels16] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [division, setDivision] = useState(3);
  const [info, setInfo] = useState<string | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [fxOpen, setFxOpen] = useState(false);
  const infoTimer = useRef<number | null>(null);
  const stopRepeat = useRef<(() => void) | null>(null);
  const m = engine.drums;
  const levels = stereoMeter(engine).levels;
  // the rhythm read from the song's drum stem (the same reading as the Beat Lab), written into the machine with its swing
  const song = microStems(engine);
  const [applied, setApplied] = useState<number | null>(null);
  const [before, setBefore] = useState<{ rows: DrumRows; swing: number } | null>(null);
  const songStatus: "none" | "working" | "ready" = song.status === "working" ? "working" : song.sections.length > 0 || song.status === "ready" || song.status === "empty" ? "ready" : "none";
  const applySong = (i: number) => {
    const sec = song.sections[i];
    if (!sec) return;
    if (!before) setBefore({ rows: { ...m.rows }, swing: m.swing });
    m.setRows(rowsFromGroove(sec.groove));
    m.setSwing(swingFromSong(song.swing));
    setApplied(i);
    setPatternId(null);
    save();
    say(i === 0 ? "RYTHME DU MORCEAU" : `VARIANTE ${i}`);
    force();
  };
  // a pattern from the bank (the machine's own, or one of the Beat Lab's): the song's rhythm can be undone the same way
  const [patternId, setPatternId] = useState<string | null>(null);
  // shift: steps that put the pattern in phase with the song (a pattern proposed for the song), 0 from the plain list
  const applyPattern = (id: string, shift = 0) => {
    const pat = DRUM_PATTERNS.find((x) => x.id === id);
    if (!pat) return;
    if (!before) setBefore({ rows: { ...m.rows }, swing: m.swing });
    if (pat.from === "machine" && shift === 0) { m.loadPreset(pat.id); if (!engine.masterDeck() && pat.bpm) m.setManualBpm(pat.bpm); }
    else m.setRows(rotateRows(pat.rows, shift));
    setPatternId(id);
    setApplied(null);
    save();
    say(ascii(pat.name).slice(0, 16));
    force();
  };
  const ranked = song.sections.length > 0 ? rankPatterns(recreate(song.sections[0].groove, "fidele"), 8) : [];
  const matches = ranked.map(({ pattern, score }) => ({ id: pattern.id, name: pattern.from === "machine" ? `${pattern.name} (boîte)` : pattern.name, score, from: pattern.from })); // the machine and the Beat Lab both have a Minimal, a Reggaeton...
  const applyMatch = (id: string) => applyPattern(id, ranked.find((x) => x.pattern.id === id)?.shift ?? 0);

  // replacing the song's drums: the drums stem of the master deck goes down, the machine plays the song's rhythm in its place, in step with the deck
  const [replacing, setReplacing] = useState(false);
  const [mix, setMix] = useState(1);
  const replaced = useRef<{ deck: ReturnType<typeof engine.masterDeck>; stem: number; vol: number } | null>(null);
  const drumDeck = engine.masterDeck() ?? engine.deckA;
  const drumStem = drumDeck.stemReady ? drumDeck.stemNames.indexOf("drums") : -1;
  const replace = (on: boolean) => {
    if (on) {
      if (drumStem < 0) { say("PAS DE STEM DRUMS"); return; }
      replaced.current = { deck: drumDeck, stem: drumStem, vol: drumDeck.stemSettledVol(drumStem) };
      if (applied === null && patternId === null && song.sections.length > 0) applySong(0);
      drumDeck.rampStemVol(drumStem, replaced.current.vol * (1 - mix), 0.4);
      if (!m.running) m.toggle();
      setReplacing(true);
      say("BATTERIE REMPLACEE");
    } else {
      const r = replaced.current;
      if (r?.deck) r.deck.rampStemVol(r.stem, r.vol, 0.4);
      replaced.current = null;
      if (m.running) m.toggle();
      setReplacing(false);
      say("BATTERIE RENDUE");
    }
    force();
  };
  const setReplaceMix = (v: number) => {
    setMix(v);
    const r = replaced.current;
    if (r?.deck) r.deck.rampStemVol(r.stem, r.vol * (1 - v), 0.08);
  };
  // leaving the module gives the song its drums back
  useEffect(() => () => { const r = replaced.current; if (r?.deck) r.deck.rampStemVol(r.stem, r.vol, 0.3); }, []);

  const undoSong = () => {
    if (!before) return;
    m.setRows(before.rows);
    m.setSwing(before.swing);
    setBefore(null);
    setApplied(null);
    setPatternId(null);
    save();
    say("MOTIF D'AVANT");
    force();
  };

  const save = () => {
    try { localStorage.setItem("djsynth.drums.v1", JSON.stringify(m.exportState())); } catch { /* storage blocked: the settings last the session */ }
  };
  const say = (text: string) => {
    setInfo(text);
    if (infoTimer.current !== null) window.clearTimeout(infoTimer.current);
    infoTimer.current = window.setTimeout(() => setInfo(null), 1600);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem("djsynth.drums.v1");
      if (raw) m.importState(JSON.parse(raw));
    } catch { /* first launch or a corrupt value: the defaults stay */ }
    const t0 = setTimeout(force, 0);
    m.listen((i) => setCur(i));
    const interval = setInterval(force, 400);
    return () => {
      clearTimeout(t0);
      clearInterval(interval);
      m.listen(null);
      stopRepeat.current?.();
      m.stop();
    };
  }, [m]);

  const press = (pad: number) => {
    const h = padHit(pad, sel, levels16);
    m.hit(h.voice, h.vel);
    setFlash(pad);
    window.setTimeout(() => setFlash(null), 130);
    if (!levels16) setSel(h.voice);
    say(`PAD${pad2(pad + 1)} VEL ${pad2(Math.round(h.vel * 99))}`);
    return h;
  };
  const down = (pad: number) => {
    if (mode === "steps") {
      m.cycleStep(sel, pad);
      save();
      force();
      return;
    }
    const h = press(pad);
    if (repeat) {
      stopRepeat.current?.();
      stopRepeat.current = startRepeat((v) => m.hit(h.voice, v), repeatSeconds(m.bpm, division), h.vel);
    }
  };
  const up = () => {
    stopRepeat.current?.();
    stopRepeat.current = null;
  };

  const kitIdx = Math.max(0, DRUM_KITS.findIndex((k) => k.id === m.kit));
  const presetIdx = Math.max(0, DRUM_PRESETS.findIndex((p) => p.rows.kick === m.rows.kick && p.rows.snare === m.rows.snare && p.rows.hatc === m.rows.hatc));
  const presetName = DRUM_PRESETS.findIndex((p) => p.rows.kick === m.rows.kick && p.rows.snare === m.rows.snare && p.rows.hatc === m.rows.hatc) >= 0 ? DRUM_PRESETS[presetIdx].name : "PERSO";
  const synced = !!engine.masterDeck();
  const voiceLabel = DRUM_VOICES.find((v) => v.id === sel)?.label ?? sel;
  const line1 = `${ascii(DRUM_KITS[kitIdx].label)} ${ascii(presetName)}`.slice(0, 9).padEnd(9) + ` ${synced ? "EXT" : String(Math.round(m.bpm)).padStart(3)}BPM`;
  const line2 = info ?? (mode === "steps" ? `EDIT ${voiceLabel}`.slice(0, 16) : `VOIX ${voiceLabel} NIV ${Math.round(m.vLevel[sel] * 80)}`.slice(0, 16));

  const gridFixData = song.allHits.length > 0 ? kickGridOffset(song.allHits.filter((h) => h.kind === "kick").map((h) => h.start), drumDeck.bpm, drumDeck.beatGridOffset) : null;
  const fixGrid = () => { if (!gridFixData) return; drumDeck.setGridOffset(gridFixData.offset); say("GRILLE RECALEE"); force(); };

  return (
    <div className="hw-panel relative flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-3">
        {/* Top bar */}
        <div className="flex flex-wrap items-center gap-2">
          <HwLcd label="Boîte à rythmes" lines={[line1, line2]} />
          <HwButton label={m.running ? "Stop" : "Start"} on={m.running} onClick={() => { m.toggle(); force(); }} />
          <HwButton label="Suivre" on={synced} title="Allumé : la platine maître commande le tempo" disabled onClick={() => {}} />
          {!synced && (
            <div className="flex items-center gap-1">
              <HwButton label="-" onClick={() => { m.setManualBpm(m.clock.manualBpm - 1); force(); }} title="Tempo moins un" />
              <HwButton label="+" onClick={() => { m.setManualBpm(m.clock.manualBpm + 1); force(); }} title="Tempo plus un" />
            </div>
          )}
          <div className="ml-auto"><VuPair getLevels={levels} width={260} /></div>
        </div>

        <DrumSongGroove status={songStatus} sections={song.sections} swingPct={Math.round(song.swing * 200)} applied={applied} canUndo={before !== null} onApply={applySong} onUndo={undoSong}
          replacing={replacing} canReplace={drumStem >= 0} onReplace={replace} mix={mix} onMix={setReplaceMix}
          matches={matches} current={patternId} onPattern={applyMatch} color={ACCENT}
          gridFix={needsGridFix(gridFixData) && gridFixData ? { steps: gridFixData.shiftSteps } : null} onGridFix={fixGrid} />

        <DrumPicker kits={DRUM_KITS} kit={m.kit} onKit={(id) => { const k = DRUM_KITS.find((x) => x.id === id); if (!k) return; m.setKit(k.id); save(); say(`KIT ${ascii(k.label)}`); force(); }}
          patterns={DRUM_PATTERNS.map((x) => ({ id: x.id, name: x.name, from: x.from }))} pattern={patternId} onPattern={applyPattern} color={ACCENT} />

        {/* SON row */}
        <div className="flex flex-wrap items-end gap-3">
          <HwKnob label="Swing" skin="black" size={56} min={0} max={0.6} value={m.swing} defaultValue={0} format={(v) => `${Math.round(50 + (v / 0.6) * 25)} %`} onChange={(v) => { m.setSwing(v); save(); force(); }} />
          <HwKnob label="Niveau" skin="black" size={56} numbers min={0} max={1.5} value={m.level} defaultValue={0.9} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { m.setLevel(v); save(); force(); }} />
          <div className="w-px self-stretch bg-[oklch(0.4_0.02_60/0.5)]" />
          <div className="flex flex-col gap-1.5">
            <span className="hw-cap">Voix : {voiceLabel}</span>
            <div className="flex gap-3">
              <HwKnob label="Niveau voix" skin="black" size={56} min={0} max={1.5} value={m.vLevel[sel]} defaultValue={1} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { m.setVoiceLevel(sel, v); save(); force(); }} />
              <HwKnob label="Accord" skin="black" size={56} min={-1} max={1} value={m.vTune[sel]} defaultValue={0} format={(v) => `${Math.round(v * 6)} dt`} onChange={(v) => { m.setVoiceTune(sel, v); save(); force(); }} />
              <HwKnob label="Durée" skin="black" size={56} min={-1} max={1} value={m.vDecay[sel]} defaultValue={0} format={(v) => `x${(2 ** v).toFixed(2)}`} onChange={(v) => { m.setVoiceDecay(sel, v); save(); force(); }} />
            </div>
          </div>
        </div>

        {/* Pattern and Mutes */}
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1 min-w-[300px]">
            <DrumStepGrid
              voices={DRUM_VOICES}
              rows={m.rows}
              current={cur}
              running={m.running}
              selected={sel}
              hue={HUE}
              onToggle={(v, i) => { m.cycleStep(v as DrumVoice, i); save(); force(); }}
              muted={m.mute}
            onMute={(v) => { const id = v as DrumVoice; m.setMute(id, !m.mute[id]); save(); force(); }}
            onSelect={(v) => { setSel(v as DrumVoice); say(`VOIX ${DRUM_VOICES.find((x) => x.id === v)?.label ?? v}`); }}
            />
          </div>
        </div>

        {/* Pads and Controls */}
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid max-w-[300px] grid-cols-4 gap-2" role="group" aria-label="Pads">
            {Array.from({ length: 16 }).map((_, i) => {
              const h = padHit(i, sel, levels16);
              const stepCh = mode === "steps" ? m.rows[sel][i] : undefined;
              const kind = mode === "steps" ? stepKind(stepCh) : flash === i ? "accent" : "off";
              const voice = mode === "steps" ? sel : h.voice;
              return (
                <HwPad
                  key={i}
                  label={mode === "steps" ? pad2(i + 1) : levels16 ? pad2(Math.round(h.vel * 99)) : (DRUM_VOICES.find((v) => v.id === h.voice)?.label ?? h.voice)}
                  sub={mode === "steps" ? (kind === "accent" ? "accent" : kind === "hit" ? "coup" : "vide") : levels16 ? "force" : i < 8 ? "doux" : "fort"}
                  hue={HUE[voice]}
                  glow={kind}
                  playing={cur === i && m.running}
                  selected={mode === "play" && !levels16 && PAD_VOICES[i % 8] === sel}
                  ariaLabel={mode === "steps" ? `Pas ${i + 1} de ${voice}` : `Pad ${i + 1}, ${h.voice}`}
                  onDown={() => down(i)}
                  onUp={up}
                />
              );
            })}
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="hw-cap">Pads</span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1.5">
                  <HwButton label="Jeu" on={mode === "play"} onClick={() => setMode("play")} title="Les pads jouent les sons" />
                  <HwButton label="Pas" on={mode === "steps"} onClick={() => setMode("steps")} title="Les pads sont les 16 pas de la voix choisie : appuie pour allumer, accentuer, éteindre" />
                </div>
                <div className="flex items-center gap-1.5">
                  <HwButton label="Repeat" on={repeat} onClick={() => setRepeat(!repeat)} title="Un pad maintenu se répète à la division choisie, de plus en plus doucement" />
                  <HwButton label={REPEAT_DIVISIONS[division].label} on={false} onClick={() => setDivision((d) => (d + 1) % REPEAT_DIVISIONS.length)} title="Division de la répétition" />
                </div>
                <HwButton label="16 niveaux" on={levels16} onClick={() => setLevels16(!levels16)} title="Les 16 pads jouent la voix choisie, de doux à fort" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="hw-cap">Performance</span>
              <div className="flex gap-2">
                <div onPointerDown={() => { m.setFill(true); force(); }} onPointerUp={() => { m.setFill(false); force(); }} onPointerCancel={() => { m.setFill(false); force(); }} onPointerLeave={() => { m.setFill(false); force(); }}><HwButton label="Fill" on={m.fill} title="Maintiens pour un remplissage" onClick={() => {}} /></div>
                <div onPointerDown={() => { m.setBreak(true); force(); }} onPointerUp={() => { m.setBreak(false); force(); }} onPointerCancel={() => { m.setBreak(false); force(); }} onPointerLeave={() => { m.setBreak(false); force(); }}><HwButton label="Break" on={m.breakMode} title="Maintiens pour couper le rythme" onClick={() => {}} /></div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="hw-cap">Motif</span>
              <div className="flex gap-2">
                <HwButton label="Aléa" onClick={() => { m.randomize(); save(); force(); }} />
                <HwButton label="Vider" onClick={() => { m.clear(); save(); force(); }} />
                <HwButton label="Quantifier" on={m.quantizeHits} onClick={() => { m.setQuantize(!m.quantizeHits); force(); }} title="Les coups joués à la main tombent sur la grille" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="hw-cap">Effets</span>
              <div className="flex"><HwButton label={fxOpen ? "Replier" : "Déplier"} on={fxOpen} onClick={() => setFxOpen(!fxOpen)} /></div>
            </div>

            <p className="text-[10px] leading-snug text-soft">{KIT_INFO[m.kit]}</p>
          </div>
        </div>

        {fxOpen && <div className="hw-recess p-2"><DjFxPanel rack={m.fx} /></div>}
      </div>
    </div>
  );
}
