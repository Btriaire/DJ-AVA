"use client";
// Compositeur: a new song in the spirit of a playlist, or the song of a deck remade in another style or carried on.
// ACE-Step writes and restyles, AudioCraft carries on. Everything is computed on this Mac.
import { useEffect, useMemo, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { loadLibrary } from "@/lib/library";
import { create, extract, stopCreation } from "@/lib/musicGenClient";
import { CHIPS, ENGINES, promptOf, REMAKE_MAX, waitText, type GenEngine } from "@/lib/musicGenPlan";
import { barStart, keyOf, presetsOf, type GenPreset } from "@/lib/musicGenPresets";
import { STEM_FR } from "@/lib/atelier/types";
import type { Deck } from "@/lib/audio/Deck";
import { HwFrame, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { HwSeg } from "../hw/HwSeg";
import { clock, FR, KEYS, keyFr, LANGS, MadeList, nextNumber, REMIX, useMade } from "./made";
import "./maker.css";

const CARRY = "carry";
const NEAR = { free: 0.12, known: 0.24, close: 0.38 } as const; // calibrated for ACE-Step 1.5 turbo (3..6 steps)
const STEM_PROMPT_HINT: Record<string, string> = {
  mix: "inspired by the full track groove and energy",
  inst: "re-imagined over the instrumental arrangement",
  drums: "built around the drum groove and rhythm",
  bass: "built around the bassline and low-end groove",
  vocals: "inspired by the vocal phrasing and melody",
  other: "built around the harmonic synths and chords",
  guitar: "inspired by the guitar riff and texture",
  piano: "built around the piano harmony",
};

function resolveDeckSource(ctx: AudioContext, deck: Deck, stemChoice: string): AudioBuffer | null {
  if (stemChoice === "mix" || !deck.stemReady) return deck.audioBuffer;
  if (stemChoice === "inst") {
    const bufs: AudioBuffer[] = [];
    for (let i = 0; i < deck.stemNames.length; i++) {
      if (deck.stemNames[i] === "vocals") continue;
      const b = deck.getStemBuffer(i);
      if (b) bufs.push(b);
    }
    if (!bufs.length) return deck.audioBuffer;
    const len = Math.max(...bufs.map((b) => b.length));
    const sr = bufs[0].sampleRate;
    const ch = Math.max(...bufs.map((b) => b.numberOfChannels));
    const out = ctx.createBuffer(ch, len, sr);
    for (let c = 0; c < ch; c++) {
      const dst = out.getChannelData(c);
      for (const b of bufs) {
        const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        for (let i = 0; i < src.length; i++) dst[i] += src[i];
      }
      let peak = 0;
      for (let i = 0; i < len; i++) { const a = Math.abs(dst[i]); if (a > peak) peak = a; }
      if (peak > 0.98) { const g = 0.95 / peak; for (let i = 0; i < len; i++) dst[i] *= g; }
    }
    return out;
  }
  const idx = deck.stemIndex(stemChoice);
  return idx >= 0 ? (deck.getStemBuffer(idx) ?? deck.audioBuffer) : deck.audioBuffer;
}

export function MakerPanel({ engine, onLibraryChange }: { engine: DJEngine; onLibraryChange: () => void }) {
  const [want, setWant] = useState<"new" | "remix">("new");
  const [lib, setLib] = useState(loadLibrary), presets = useMemo(() => presetsOf(lib.playlists, lib.tracks), [lib]);
  const [from, setFrom] = useState(""), [words, setWords] = useState<string[]>(["house"]), [bpm, setBpm] = useState(124), [camelot, setCamelot] = useState(""), [text, setText] = useState("");
  const [seconds, setSeconds] = useState(60), [best, setBest] = useState(false), [sung, setSung] = useState(false), [lyrics, setLyrics] = useState(""), [language, setLanguage] = useState("fr"), [fine, setFine] = useState(false);
  const [inspireDeck, setInspireDeck] = useState<"none" | "A" | "B">("none");
  const [stemSource, setStemSource] = useState<string>("mix");
  const [side, setSide] = useState<"A" | "B">("A"), [style, setStyle] = useState("techno"), [near, setNear] = useState<keyof typeof NEAR>("known"), [long, setLong] = useState(30);
  const [, tick] = useState(0);
  // the playlists are read again each time the pointer comes in: a set changed in another tab is there
  const box = useMade("maker", engine, onLibraryChange), { gen, say, setSay } = box;
  const deckA = engine.deckA, deckB = engine.deckB, deck = (want === "remix" ? side : inspireDeck === "B" ? "B" : "A") === "A" ? deckA : deckB;
  const activeDeck = want === "remix" ? (side === "A" ? deckA : deckB) : inspireDeck === "none" ? null : (inspireDeck === "A" ? deckA : deckB);
  useEffect(() => { const id = setInterval(() => { if (!document.hidden) tick((x) => x + 1); }, 1000); return () => clearInterval(id); }, []); // the decks: what is loaded, what plays

  const choose = (p: GenPreset) => { setFrom(p.id); setWords(p.words); if (p.bpm) setBpm(p.bpm); setCamelot(p.camelot); setSay(""); };
  const syncFromDeck = (d: Deck) => {
    if (d.effectiveBPM || d.bpm) setBpm(Math.round(d.effectiveBPM || d.bpm));
    if (d.effectiveKey?.camelot) setCamelot(d.effectiveKey.camelot);
  };

  const carry = style === CARRY, tool: GenEngine = want === "remix" ? (carry ? "musicgen" : "ace") : best ? "flash" : "ace", ready = gen.installed?.[tool] ?? false, buf = deck.audioBuffer, spirit = presets.find((p) => p.id === from);
  const fullDur = buf ? Math.min(REMAKE_MAX, Math.max(10, Math.floor(buf.duration))) : 120;
  const length = want === "new" ? seconds : carry ? Math.min(20, long || 15) : long === 0 ? fullDur : long, prompt = promptOf(words, text);
  const stemLabel = (k: string) => k === "mix" ? "Mix complet" : k === "inst" ? "Instrumental (sans voix)" : (STEM_FR[k] ?? k);
  const go = () => {
    box.hush();
    if (want === "new") {
      const refDeck = inspireDeck === "A" ? deckA : inspireDeck === "B" ? deckB : null;
      const refBuf = refDeck ? resolveDeckSource(engine.ctx, refDeck, stemSource) : null;
      const at = refDeck ? refDeck.position() : 0;
      const refClip = refBuf ? extract(refBuf, Math.max(0, Math.min(at, Math.max(0, refBuf.duration - 20))), Math.min(refBuf.duration, Math.max(0, Math.min(at, Math.max(0, refBuf.duration - 20))) + 24)) : null;
      const stemHint = refDeck ? STEM_PROMPT_HINT[stemSource] ?? "" : "";
      const fullPrompt = [prompt, stemHint].filter(Boolean).join(", ");
      const title = refDeck
        ? `Inspiré ${refDeck.name}${stemSource !== "mix" ? ` (${stemLabel(stemSource)})` : ""} ${nextNumber()}`
        : `${spirit ? `Esprit ${spirit.name}` : words.map((w) => FR.get(w) ?? w).join(", ")} ${nextNumber()}`.trim();
      return void create("maker", title, { engine: tool, prompt: fullPrompt, lyrics: sung ? lyrics : "", language, bpm, key: keyOf(camelot), seconds, strength: refClip ? NEAR[near] : 0 }, refClip);
    }
    if (!buf) return;
    const srcBuf = resolveDeckSource(engine.ctx, deck, stemSource) ?? buf;
    const at = deck.position(), tempo = Math.round(deck.effectiveBPM || deck.bpm || 0);
    // carry on: the ten seconds before the needle. Restyle: from the bar under the needle; near the end, the last stretch of the song
    const a = carry ? Math.max(0, at - 10) : Math.min(barStart(at, deck.bpm, deck.beatGridOffset), Math.max(0, srcBuf.duration - length)), b = carry ? Math.max(at, Math.min(5, srcBuf.duration)) : Math.min(srcBuf.duration, a + length);
    const stemTag = stemSource !== "mix" ? ` [${stemLabel(stemSource)}]` : "";
    const remixPrompt = carry ? `same groove, same instruments, evolving, ${STEM_PROMPT_HINT[stemSource] ?? ""}` : [style, STEM_PROMPT_HINT[stemSource]].filter(Boolean).join(", ");
    void create("maker", `${deck.name}${stemTag} · ${carry ? "suite" : FR.get(style) ?? style}`, { engine: tool, prompt: remixPrompt, lyrics: "", language: "unknown", bpm: tempo, key: keyOf(deck.effectiveKey?.camelot ?? ""), seconds: length, strength: NEAR[near] }, extract(srcBuf, a, b));
  };
  const can = ready && !gen.busy && (want === "new" ? !!prompt : !!buf);
  const status = gen.mine ? (gen.pct ? `${gen.name} : ${gen.pct} %` : "Le moteur se prépare…") : gen.busy ? "Une création est déjà en cours." : gen.installed && !ready ? `${ENGINES[tool].name} n'est pas installé sur ce Mac.` : want === "remix" && !buf ? `Charge un morceau sur le deck ${side}.` : gen.msg || say || "Tu peux continuer à mixer pendant le calcul.";

  return (
    <HwFrame label="Compositeur">
      <div className="mk" onPointerEnter={() => setLib(loadLibrary())}>
        <HwTop title="Compositeur">
          <div className="mk-want" role="group" aria-label="Que veux-tu faire">
            <button type="button" className="hw-btn" aria-pressed={want === "new"} onClick={() => setWant("new")}>Nouveau morceau</button>
            <button type="button" className="hw-btn" aria-pressed={want === "remix"} onClick={() => setWant("remix")}>Remixer un deck</button>
          </div>
        </HwTop>

        {want === "new" ? (
          <>
            <div className="mk-head"><h4>S&apos;inspirer du morceau / stem en cours (optionnel)</h4></div>
            <div className="mk-row">
              <HwSeg
                label="Deck"
                value={inspireDeck}
                onChange={(v) => {
                  const next = v as "none" | "A" | "B";
                  setInspireDeck(next);
                  setStemSource("mix");
                  if (next === "A" && deckA.audioBuffer) syncFromDeck(deckA);
                  if (next === "B" && deckB.audioBuffer) syncFromDeck(deckB);
                }}
                options={[
                  ["none", "Libre"],
                  ["A", deckA.audioBuffer ? `Deck A (${deckA.name.slice(0, 18)})` : "Deck A (vide)"],
                  ["B", deckB.audioBuffer ? `Deck B (${deckB.name.slice(0, 18)})` : "Deck B (vide)"],
                ]}
              />
              {activeDeck?.audioBuffer && (
                <>
                  <HwSeg
                    label="Source"
                    value={stemSource}
                    onChange={setStemSource}
                    options={[
                      ["mix", "Mix complet"],
                      ...(activeDeck.stemReady
                        ? [
                            ["inst", "Instrumental"] as const,
                            ...activeDeck.stemNames.map((n) => [n, STEM_FR[n] ?? n] as const),
                          ]
                        : []),
                    ]}
                  />
                  <HwSeg label="Fidélité" value={near} onChange={setNear} options={[["free", "Libre"], ["known", "Reconnaissable"], ["close", "Proche"]]} />
                </>
              )}
              {activeDeck?.audioBuffer && !activeDeck.stemReady && (
                <p className="mk-note">Prépare les stems de ce morceau pour pouvoir t&apos;inspirer uniquement de sa batterie, basse ou voix.</p>
              )}
            </div>

            <div className="mk-head"><h4>Dans l&apos;esprit de quelle playlist ?</h4></div>
            {presets.length ? (
              <div className="mk-lists">
                {presets.map((p) => (
                  <button key={p.id} type="button" className="hw-pad" aria-pressed={from === p.id} onClick={() => choose(p)}>
                    {p.art ? <img src={p.art} alt="" loading="lazy" /> : <i aria-hidden="true" />}
                    <span><strong>{p.name}</strong><small>{p.words.map((w) => FR.get(w) ?? w).join(", ")}</small><small>{[p.bpm && `${p.bpm} BPM`, p.camelot, `${p.count} titre${p.count > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}</small></span>
                  </button>
                ))}
              </div>
            ) : <p className="mk-note">Aucune playlist pour l&apos;instant. Crée un set dans « Sets », ou choisis un style ci-dessous.</p>}
            {spirit?.guessed && <p className="mk-note">Le style de « {spirit.name} » est deviné d&apos;après son tempo : corrige-le dans « Affiner » si besoin.</p>}
            <div className="mk-row">
              <HwSeg label="Moteur" value={best ? "1" : "0"} onChange={(v) => { setBest(v === "1"); setSeconds((s) => (v === "1" ? Math.max(60, s) : Math.min(300, s))); }} options={[["0", "AVA Rapide"], ["1", "AVA Studio (soigné)"]]} />
              <HwSeg label="Durée" value={String(seconds)} onChange={(v) => setSeconds(+v)} options={ENGINES[best ? "flash" : "ace"].lengths.map((s) => [String(s), clock(s)] as const)} />
              <HwSeg label="Voix" value={sung ? "1" : "0"} onChange={(v) => setSung(v === "1")} options={[["0", "Instrumental"], ["1", "Chanté"]]} />
              <HwButton label="Affiner" on={fine || !presets.length} title="Style, humeur, tempo et tonalité" onClick={() => setFine(!fine)} />
              <p className="mk-sum">{words.map((w) => FR.get(w) ?? w).join(", ") || "Aucun style"} · {bpm} BPM{camelot && ` · ${keyFr(camelot)}`}</p>
            </div>
            {best && <p className="mk-note">Mode AVA Studio : plus abouti que AVA Rapide, mais plus long à calculer.</p>}
            {sung && (
              <div className="mk-sung">
                <textarea className="prep-input" rows={4} maxLength={2000} value={lyrics} onChange={(e) => setLyrics(e.target.value)} aria-label="Paroles" placeholder={"[Verse]\nLes paroles du couplet\n[Chorus]\nCelles du refrain"} />
                <select className="prep-input" value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Langue des paroles">{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
            )}
            {(fine || !presets.length) && (
              <div className="mk-fine">
                {CHIPS.map(([group, all]) => (
                  <div key={group} role="group" aria-label={group}><b>{group}</b>{all.map(([fr, en]) => <button key={en} type="button" className="hw-btn" aria-pressed={words.includes(en)} onClick={() => setWords((w) => (w.includes(en) ? w.filter((x) => x !== en) : [...w, en]))}>{fr}</button>)}</div>
                ))}
                <div><b>Réglages</b>
                  <label>Tempo <input className="prep-input" type="number" min={60} max={200} value={bpm} onChange={(e) => setBpm(Math.max(0, Math.min(300, +e.target.value || 0)))} /></label>
                  <label>Tonalité <select className="prep-input" value={camelot} onChange={(e) => setCamelot(e.target.value)}><option value="">Libre</option>{KEYS.map((k) => <option key={k} value={k}>{keyFr(k)}</option>)}</select></label>
                  <input className="prep-input mk-text" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Précise en quelques mots" placeholder="Précise si tu veux, plutôt en anglais : rolling bass, vinyl crackle…" />
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="mk-decks" role="group" aria-label="Deck à remixer">
              {([["A", deckA], ["B", deckB]] as const).map(([l, d]) => <button key={l} type="button" className="hw-pad" aria-pressed={side === l} onClick={() => { setSide(l); setStemSource("mix"); }}><b>{l}</b><span>{d.audioBuffer ? d.name : "Vide"}<small>{d.audioBuffer ? `à partir de ${Math.floor(d.position() / 60)}:${String(Math.floor(d.position() % 60)).padStart(2, "0")}${d.bpm ? ` · ${d.bpm.toFixed(0)} BPM` : ""}${d.stemReady ? ` · ${d.stemNames.length} stems` : ""}` : "Charge un morceau"}</small></span></button>)}
            </div>
            {deck.audioBuffer && (
              <div className="mk-row">
                <HwSeg
                  label="Piste à remixer"
                  value={stemSource}
                  onChange={setStemSource}
                  options={[
                    ["mix", "Mix complet"],
                    ...(deck.stemReady
                      ? [
                          ["inst", "Instrumental"] as const,
                          ...deck.stemNames.map((n) => [n, STEM_FR[n] ?? n] as const),
                        ]
                      : []),
                  ]}
                />
                {!deck.stemReady && <p className="mk-note">Sépare les stems de ce deck pour remixer seulement la voix, la basse ou la batterie.</p>}
              </div>
            )}
            <div className="mk-head"><h4>Qu&apos;est-ce qu&apos;il devient ?</h4></div>
            <div className="mk-styles">
              {REMIX.map(([en, fr, h]) => <button key={en} type="button" className="hw-pad" aria-pressed={style === en} style={{ ["--h" as string]: h }} onClick={() => setStyle(en)}>{fr}</button>)}
              <button type="button" className="hw-pad mk-carry" aria-pressed={carry} onClick={() => setStyle(CARRY)}>Prolonger<small>AudioCraft invente la suite du passage</small></button>
            </div>
            <div className="mk-row">
              {carry
                ? <HwSeg label="Durée ajoutée" value={String(Math.min(20, long))} onChange={(v) => setLong(+v)} options={ENGINES.musicgen.lengths.map((s) => [String(s), clock(s)] as const)} />
                : <><HwSeg label="Durée du passage" value={String(long)} onChange={(v) => setLong(+v)} options={[...ENGINES.ace.lengths.map((s) => [String(s), clock(s)] as const), ["0", buf ? `Tout (${Math.floor(fullDur / 60)}:${String(fullDur % 60).padStart(2, "0")})` : "Tout"]]} />
                  <HwSeg label="Ressemblance" value={near} onChange={setNear} options={[["free", "Libre"], ["known", "Reconnaissable"], ["close", "Proche"]]} /></>}
              <p className="mk-sum">{carry ? "Repart des dix secondes avant la tête de lecture, en mono." : "Refait le passage qui commence à la tête de lecture. Les paroles d'origine ne sont pas gardées."}</p>
            </div>
          </>
        )}

        <div className="mk-go">
          {gen.mine ? <button type="button" className="hw-btn mk-make" onClick={stopCreation}>Arrêter</button> : <button type="button" className="hw-go mk-make" disabled={!can} onClick={go}>{want === "new" ? "Créer" : carry ? "Prolonger" : "Remixer"}<small>environ {waitText(tool, length)}</small></button>}
          <div className="mk-say">
            <p role="status">{status}</p>
            {gen.mine && <div className="mk-bar" role="progressbar" aria-label="Création" aria-valuemin={0} aria-valuemax={100} aria-valuenow={gen.pct}><i style={{ width: `${gen.pct}%` }} /></div>}
          </div>
        </div>

        <MadeList box={box} />
      </div>
    </HwFrame>
  );
}
