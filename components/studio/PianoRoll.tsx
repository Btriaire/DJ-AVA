"use client";
// The piano roll of the studio, as on a beat maker's desk: click to write a note, drag it, pull its end, right click to erase it.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { voiceNotes } from "@/lib/audio/jamVoiceNotes";
import { toBuffer } from "@/lib/studioClient";
import { cleanRoll, HIGH, hzOf, invent, layRoll, LOW, renderRoll, scaleOf, tone, toRoll, twiceRoll, VOICES, type Roll, type RollNote, type RollVoice } from "@/lib/studioRoll";
import type { StemsReady } from "@/lib/studioStems";
import { PIANO_CODES, useHeldKeys } from "../heldKeys";
import { keyLabel } from "../jam/jamKeys";
import { NAMES } from "../jam/MiniKeys";
import { PatternKeys, useLoop, usePast, type PanelOf } from "./pattern";

const SAVE = "djsynth.aceroll.v1", ROW = 16, ROWS = Array.from({ length: HIGH - LOW + 1 }, (_, i) => HIGH - i), BLACK = [1, 3, 6, 8, 10];
const read = (key: string | null | undefined): Roll => { // the first time, a melody in the key of the song: there is something to hear at once
  try { const kept = localStorage.getItem(SAVE); if (kept) return cleanRoll(JSON.parse(kept)); } catch { /* unreadable: as the first time */ }
  return { bars: 2, voice: "pluck", tune: 0, notes: invent("melody", key, 0.5, 2, 1) };
};
const nameOf = (m: number) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const under = (l: RollNote[], x: number, midi: number) => l.findLast((n) => n.midi === midi && x >= n.at && x < n.at + n.len);
const once = (l: RollNote[]) => l.filter((n, i) => !l.some((m, k) => k > i && m.at === n.at && m.midi === n.midi)); // never the same note twice
const loose = (l: RollNote[]) => l.map((n) => (n.on ? { ...n, on: false } : n));

type Mine = (n: RollNote) => boolean;
interface Grab { kind: "move" | "end" | "erase" | "box" | "force" | "pick"; x: number; midi: number; was: RollNote[]; mine: Mine; note: RollNote | null }
interface Props extends PanelOf<Roll> { songKey: string | null | undefined; stems: StemsReady[]; sourceAt: number; first: () => number; shown: boolean } // first: where a pattern would be laid now

export function PianoRoll({ songKey, stems, sourceAt, first, shown, busy, taken, on, setOn, linked, onFree, onLay, onSync, ...loop }: Props) {
  const { ctx, out, grid } = loop, { now: roll, past, change: write, live: over, undo, settle } = usePast<Roll>(() => read(songKey), taken), [heardAt, setHeardAt] = useState<number | null>(null); // heardAt: where the notes taken from the song were played
  const [held, setHeld] = useState(false), [box, setBox] = useState<{ x0: number; x1: number; y0: number; y1: number } | null>(null);
  const [rub, setRub] = useState(false), [inKey, setInKey] = useState(true), [chords, setChords] = useState(false), [letters, setLetters] = useState(false), [octave, setOctave] = useState(60), [cur, setCur] = useState({ at: 0, midi: 60 }), [len, setLen] = useState(2), [say, setSay] = useState(""), [wait, setWait] = useState(false);
  const area = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), cursor = useRef<HTMLElement>(null), grab = useRef<Grab | null>(null), now = useRef<RollNote[]>([]), sync = useRef(onSync);
  const size = roll.bars * 16, scale = useMemo(() => scaleOf(songKey), [songKey]), notes = roll.notes, home = `${NAMES[scale.home]}${/^[A-G][#♯b♭]?\s*m/i.test(songKey ?? "") ? " mineur" : " majeur"}`;

  // ---- what is heard: not a drag that is not over, nor the notes picked
  const score = JSON.stringify(cleanRoll(held ? past.at(-1) : roll));
  const make = useCallback((beat: number) => { const r: Roll = JSON.parse(score); return renderRoll(r, beat, ctx.sampleRate, true); }, [score, ctx]);
  const place = useLoop({ ...loop, from: loop.from ?? heardAt }, on, make, (at) => line.current?.style.setProperty("--at", String(at)));
  const laid = useCallback((r: Roll): [string, (beat: number, bars: number) => ReturnType<typeof layRoll>, Roll] => [`Piano roll · ${VOICES.find(([k]) => k === r.voice)![1]}`, (beat, bars) => layRoll(r, beat, bars, ctx.sampleRate), r], [ctx]);
  useEffect(() => { sync.current = onSync; });
  useEffect(() => { try { localStorage.setItem(SAVE, score); } catch { /* full: it still plays */ } sync.current(...laid(JSON.parse(score))); }, [score, laid]);
  const ping = (midi: number, steps = 2, vel = 0.8) => { // one note at once; gives back what stops it
    void ctx.resume();
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = toBuffer(ctx, tone(roll.voice, hzOf(midi, roll.tune), vel, (steps * grid().beat) / 4, ctx.sampleRate)); s.connect(g); g.connect(out); s.start(); s.onended = () => g.disconnect();
    return () => g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  };

  // ---- changes, each one can be undone
  const change = (p: Partial<Roll>) => write((r) => ({ ...r, ...p })), live = (f: (l: RollNote[]) => RollNote[]) => over((r) => { const l = f(r.notes); return l === r.notes ? r : { ...r, notes: l }; });
  const shift = (l: RollNote[], mine: Mine, dx: number, dy: number, fit = inKey) => { // together, never out of the grid
    const m = l.filter(mine);
    if (!m.length) return l;
    const x = clamp(dx, -Math.min(...m.map((n) => n.at)), size - Math.max(...m.map((n) => n.at + n.len))), y = clamp(dy, LOW - Math.min(...m.map((n) => n.midi)), HIGH - Math.max(...m.map((n) => n.midi)));
    return x || y ? l.map((n) => (mine(n) ? { ...n, at: n.at + x, midi: y && fit ? Math.max(LOW, scale.fit(n.midi + y)) : n.midi + y } : n)) : l;
  };
  const fresh = (at: number, midi: number): RollNote[] => { const m = inKey ? Math.max(LOW, scale.fit(midi)) : midi; return (chords ? scale.chord(m) : [m]).filter((k) => k <= HIGH).map((k) => ({ at, len: Math.min(len, size - at), midi: k, vel: 0.8 })); };
  const some = notes.some((n) => n.on), picked: Mine = (n) => !some || !!n.on, turn = (dy: number) => change({ notes: once(shift(notes, picked, 0, dy, false)) });

  // ---- the mouse
  const cell = (e: PointerEvent) => { const r = area.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * size, midi: clamp(HIGH - Math.floor((e.clientY - r.top) / ROW), LOW, HIGH), edge: (8 * size) / r.width }; };
  const begin = (g: Grab, l: RollNote[]) => { grab.current = { ...g, was: l }; setHeld(true); change({ notes: l }); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button === 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = cell(e), n = under(notes, c.x, c.midi) ?? null, at = clamp(Math.floor(c.x), 0, size - 1), g: Grab = { kind: "move", x: c.x, midi: c.midi, was: notes, mine: (x) => x === n, note: n };
    setCur({ at: n?.at ?? at, midi: c.midi }); setSay("");
    if (rub || e.button === 2 || e.ctrlKey) return begin({ ...g, kind: "erase" }, n ? notes.filter((x) => x !== n) : notes);
    if (e.shiftKey || e.metaKey) { grab.current = { ...g, kind: n ? "pick" : "box" }; return live((l) => l.map((x) => (n ? (x === n ? { ...x, on: !x.on } : x) : x))); }
    if (n) { setLen(n.len); if (!on) ping(n.midi, 2, n.vel); return begin({ ...g, kind: n.at + n.len - c.x < Math.min(c.edge, n.len / 3) ? "end" : "move", mine: n.on ? (x) => !!x.on : g.mine }, n.on ? notes : loose(notes)); }
    const made = fresh(at, c.midi);
    if (!on) made.forEach((m) => ping(m.midi));
    begin({ ...g, x: at + 0.5, midi: made[0].midi, mine: (x) => made.includes(x), note: made[0] }, [...loose(notes), ...made]);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current, c = cell(e);
    if (!g || g.kind === "pick" || g.kind === "force") return;
    const dx = Math.round(c.x - g.x);
    if (g.kind === "erase") live((l) => { const n = under(l, c.x, c.midi); return n ? l.filter((x) => x !== n) : l; });
    else if (g.kind === "box") { const b = { x0: Math.min(g.x, c.x), x1: Math.max(g.x, c.x), y0: Math.min(g.midi, c.midi), y1: Math.max(g.midi, c.midi) }; setBox(b); live(() => g.was.map((n) => ({ ...n, on: n.at < b.x1 && n.at + n.len > b.x0 && n.midi >= b.y0 && n.midi <= b.y1 }))); }
    else if (g.kind === "end") { live(() => g.was.map((n) => (g.mine(n) ? { ...n, len: clamp(n.len + dx, 1, size - n.at) } : n))); if (g.note) setLen(clamp(g.note.len + dx, 1, 16)); }
    else {
      const l = shift(g.was, g.mine, dx, c.midi - g.midi), k = g.note ? g.was.indexOf(g.note) : -1, m = l[k]?.midi;
      live(() => l);
      if (m !== undefined && m !== now.current[k]?.midi && !on) ping(m);
    }
  };
  const force = (e: PointerEvent<HTMLDivElement>) => { // the strength of the notes that start here
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * size - 0.5, vel = clamp(+(1 - (e.clientY - r.top) / r.height).toFixed(2), 0.1, 1);
    live((l) => { const at = l.reduce((b, n) => (Math.abs(n.at - x) < Math.abs(b - x) ? n.at : b), Infinity); return Math.abs(at - x) > 1 ? l : l.map((n) => (n.at === at && (!some || n.on) ? { ...n, vel } : n)); });
  };
  const drop = () => { // a drag that changed nothing leaves nothing to undo
    const g = grab.current;
    grab.current = null; setBox(null); setHeld(false);
    if (g && g.kind !== "box" && g.kind !== "pick") { settle((a, b) => JSON.stringify(cleanRoll(a)) === JSON.stringify(cleanRoll(b))); live((l) => { const o = once(l); return o.length === l.length ? l : o; }); }
  };

  // ---- the keyboard: a cursor on the grid
  const keys = (e: KeyboardEvent) => {
    const n = under(notes, cur.at, cur.midi), mine: Mine = (x) => (some ? !!x.on : x === n), dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0, cmd = e.metaKey || e.ctrlKey;
    const edit = (l: RollNote[]) => { if (l !== notes) change({ notes: once(l) }); }, louder = e.key === "+" || e.key === "=" ? 0.1 : e.key === "-" ? -0.1 : 0;
    setSay("");
    if (cmd && e.key === "z") undo();
    else if (cmd && e.key === "a") live((l) => l.map((x) => ({ ...x, on: true })));
    else if (cmd) return;
    else if (e.altKey && (dx || dy)) { const l = shift(notes, mine, dx, dy), k = n ? notes.indexOf(n) : -1; edit(l); if (l[k]) setCur({ at: l[k].at, midi: l[k].midi }); }
    else if (e.shiftKey && dx) edit(notes.map((x) => (mine(x) ? { ...x, len: clamp(x.len + dx, 1, size - x.at) } : x)));
    else if (dx || dy) setCur({ at: clamp(cur.at + dx, 0, size - 1), midi: clamp(cur.midi + dy, LOW, HIGH) });
    else if (e.key === "Enter") { if (n) edit(notes.filter((x) => x !== n)); else { const l = fresh(cur.at, cur.midi); if (!on) l.forEach((x) => ping(x.midi)); setCur({ at: cur.at, midi: l[0].midi }); edit([...notes, ...l]); } }
    else if (e.key === "Delete" || e.key === "Backspace") edit(notes.filter((x) => !mine(x)));
    else if (louder) edit(notes.map((x) => (mine(x) ? { ...x, vel: +clamp(x.vel + louder, 0.1, 1).toFixed(2) } : x)));
    else if (e.key === "Escape") live(loose);
    else if (e.key === " ") setOn(!on);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  useHeldKeys(letters && shown, (e) => { // the letters of the computer play; while the loop turns, what is played is written
    if (e.shiftKey) return;
    if (e.code === "KeyZ" || e.code === "KeyX") { setOctave((o) => clamp(o + (e.code === "KeyZ" ? -12 : 12), 24, 72)); return true; }
    const key = PIANO_CODES.indexOf(e.code), at = on ? Math.round(place() * size) % size : 0, t = ctx.currentTime;
    if (key < 0) return;
    const made = fresh(at, octave + key), stops = made.map((n) => ping(n.midi, 16));
    return () => { const len = clamp(Math.round((ctx.currentTime - t) / (grid().beat / 4)), 1, size - at); stops.forEach((f) => f()); if (on) write((r) => ({ ...r, notes: once([...r.notes, ...made.map((n) => ({ ...n, len }))]) })); };
  });

  // ---- the notes in sight
  const reveal = useCallback((l: RollNote[]) => { const el = view.current, m = l.map((n) => n.midi).sort((a, b) => a - b); if (el) el.scrollTop = 20 + (HIGH - (m[m.length >> 1] ?? 60)) * ROW - (el.clientHeight - 76) / 2; }, []);
  useEffect(() => { now.current = notes; });
  useEffect(() => { if (shown) reveal(now.current); }, [shown, reveal]);
  useEffect(() => { if (document.activeElement === area.current) cursor.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [cur]);

  // ---- a starting point
  const fill = async (what: string) => {
    const { beat } = grid(), at = first(), go = (l: RollNote[], voice: RollVoice, p: Partial<Roll> = {}, heard: number | null = null) => { onFree(); setHeardAt(heard); change({ notes: l, voice, ...p }); reveal(l); }; // something new: a track already laid keeps its notes
    if (what === "empty") return go([], roll.voice);
    if (what === "melody" || what === "arp" || what === "line") return go(invent(what === "line" ? "bass" : what, songKey, beat, roll.bars, Date.now() % 1e6), what === "line" ? "bass" : "pluck");
    const s = stems[0], sung = what === "vocals", list = sung ? "pitch" : "notes";
    if (!s) return;
    setWait(true); setSay("Je lis les notes du morceau…");
    try {
      const get = async (more: string) => (await (await fetch(`/api/stems/${list}?hash=${s.hash}&model=${s.model}${s.qs}${more}`)).json())[list];
      const d = (await get("&read=1")) ?? (await get("")); // read once and for all when they never were
      const step = d.hop * 4, l = toRoll(sung ? voiceNotes(d.contour, step).map((n) => [n.k0 * step, n.k1 * step, n.midi, 0.9]) : d[what] ?? [], at + sourceAt, beat, roll.bars, what !== "other"); // the contour keeps one point in four
      if (!l.length) return setSay("Rien n'est joué à cet endroit : place la tête de lecture, ou choisis un passage, plus loin.");
      go(l, sung ? "lead" : what === "bass" ? "bass" : "keys", d.tuning ? { tune: Math.round(d.tuning * 100) } : {}, at);
      setSay(`${l.length} notes du morceau, à changer comme tu veux. Coupe la piste d'origine (M) pour n'entendre que les tiennes.`);
    } catch { setSay("Les notes de ce morceau ne se lisent pas."); } finally { setWait(false); }
  };

  const at = under(notes, cur.at, cur.midi), pct = (x: number) => `${(x / size) * 100}%`;
  const stripes = useMemo(() => `linear-gradient(${ROWS.slice(0, 12).map((m, i) => { const c = `var(--${m % 12 === scale.home ? "home" : scale.has(m) ? "in" : "off"})`; return `${c} ${i * ROW}px ${(i + 1) * ROW - 1}px, var(--line) ${(i + 1) * ROW - 1}px ${(i + 1) * ROW}px`; }).join()})`, [scale]);
  return (
    <div className="lg-rack">
      <div className="lg-row">
        <PatternKeys on={on} setOn={setOn} linked={linked} busy={busy || !notes.length} onFree={onFree} onLay={() => onLay(...laid(cleanRoll(roll)), heardAt)} />
        <label className="lg-line">Son <select className="prep-input lg-field" value={roll.voice} onChange={(e) => change({ voice: e.target.value as RollVoice })}>{VOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="lg-line">Longueur <select className="prep-input lg-field" value={roll.bars} onChange={(e) => { const bars = +e.target.value; change({ bars, notes: notes.filter((n) => n.at < bars * 16).map((n) => ({ ...n, len: Math.min(n.len, bars * 16 - n.at) })) }); }}>{[1, 2, 4, 8].map((b) => <option key={b} value={b}>{b} mesure{b > 1 ? "s" : ""}</option>)}</select></label>
        <label className="lg-line">Partir de <select className="prep-input lg-field" value="" disabled={wait} onChange={(e) => void fill(e.target.value)}><option value="">Choisir…</option>
          <optgroup label={stems.length ? "Le morceau, à cet endroit" : "Le morceau : sépare d'abord ses stems"}>{([["bass", "Sa basse"], ["other", "Sa mélodie et ses accords"], ["vocals", "L'air chanté"]] as const).map(([k, l]) => <option key={k} value={k} disabled={!stems.length}>{l}</option>)}</optgroup>
          <optgroup label="Une idée nouvelle"><option value="melody">Mélodie</option><option value="arp">Arpège</option><option value="line">Basse</option></optgroup><option value="empty">Page blanche</option></select></label>
      </div>
      <div className="lg-row lg-rolltools" role="group" aria-label="Outils des notes">
        <button type="button" className="hw-btn lg-key" aria-pressed={!rub} onClick={() => setRub(false)}>Crayon</button><button type="button" className="hw-btn lg-key" aria-pressed={rub} onClick={() => setRub(true)}>Gomme</button>
        <button type="button" className="hw-btn lg-key" aria-pressed={inKey} title="Aucune fausse note : ce que tu écris tombe toujours dans la gamme du morceau" onClick={() => setInKey(!inKey)}>Rester en {home}</button>
        <button type="button" className="hw-btn lg-key" aria-pressed={chords} title="Chaque clic pose un accord de trois notes" onClick={() => setChords(!chords)}>Accords</button>
        <button type="button" className="hw-btn lg-key" aria-pressed={letters} title="Les lettres de l'ordinateur jouent (Z et X, ou W et X en AZERTY, changent d'octave). Pendant l'écoute, ce que tu joues s'écrit." onClick={() => setLetters(!letters)}>Jouer au clavier</button>
        <span className="lg-line">{some ? "Notes choisies" : "Tout"}
          {([[-12, "Octave −", "Une octave plus bas"], [-1, "−1", "Un demi-ton plus bas"], [1, "+1", "Un demi-ton plus haut"], [12, "Octave +", "Une octave plus haut"]] as const).map(([d, l, t]) => <button key={d} type="button" className="hw-btn lg-key" title={t} aria-label={t} disabled={!notes.length} onClick={() => turn(d)}>{l}</button>)}</span>
        <button type="button" className="hw-btn lg-key" disabled={roll.bars > 4 || !notes.length} title="Le motif deux fois de suite, pour en varier la fin" onClick={() => write(twiceRoll)}>Doubler</button>
        <button type="button" className="hw-btn lg-key" disabled={!past.length} onClick={undo}>Annuler</button>
        <label className="lg-line" title="Pour suivre un morceau qui n'est pas accordé à 440 Hz">Accordage <input type="range" min={-50} max={50} step={1} value={roll.tune} onChange={(e) => change({ tune: +e.target.value })} onDoubleClick={() => change({ tune: 0 })} /><output>{roll.tune > 0 ? "+" : ""}{roll.tune}</output></label>
      </div>
      <div className="lg-roll" ref={view} style={{ "--n": size } as CSSProperties}>
        <span className="lg-rollcorner" /><div className="lg-bars" aria-hidden="true">{Array.from({ length: roll.bars * 4 }, (_, i) => <span key={i} data-bar={i % 4 === 0 || undefined} style={{ left: pct(i * 4) }}>{i % 4 ? `${Math.floor(i / 4) + 1}.${(i % 4) + 1}` : Math.floor(i / 4) + 1}</span>)}</div>
        <div className="lg-pianokeys" aria-hidden="true">{ROWS.map((m) => <span key={m} data-black={BLACK.includes(m % 12) || undefined} data-midi={m} onPointerDown={() => ping(m, 4)}>{letters && m >= octave && m < octave + PIANO_CODES.length ? <kbd>{keyLabel(PIANO_CODES[m - octave])}</kbd> : m % 12 === 0 && nameOf(m)}</span>)}</div>
        <div className="lg-area" ref={area} role="application" tabIndex={0} aria-label={`Grille des notes, ${notes.length} écrites`} aria-describedby="lg-rollhelp" data-rub={rub || undefined} style={{ height: ROWS.length * ROW, backgroundImage: `linear-gradient(90deg, var(--bar) 1px, transparent 1px), linear-gradient(90deg, var(--beat) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px), ${stripes}`, backgroundSize: `${pct(16)} 100%, ${pct(4)} 100%, ${pct(1)} 100%, 100% ${ROW * 12}px` }}
          onPointerDown={down} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onContextMenu={(e) => e.preventDefault()} onKeyDown={keys}>
          {notes.map((n, i) => <span key={i} className="lg-n" data-on={n.on || undefined} style={{ left: pct(n.at), width: pct(n.len), top: (HIGH - n.midi) * ROW, "--v": n.vel } as CSSProperties}>{n.len > 1 && nameOf(n.midi)}</span>)}
          {box && <i className="lg-box" style={{ left: pct(box.x0), width: pct(box.x1 - box.x0), top: (HIGH - box.y1) * ROW, height: (box.y1 - box.y0 + 1) * ROW }} />}
          <i className="lg-cur" ref={cursor} style={{ left: pct(cur.at), width: pct(1), top: (HIGH - cur.midi) * ROW }} />
          {on && <i className="lg-now" ref={line} />}
        </div>
        <span className="lg-rollcorner lg-rollforce">Force</span>
        <div className="lg-force" title="Tire une barre pour changer la force de la note" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin({ kind: "force", x: 0, midi: 0, was: notes, mine: picked, note: null }, notes); force(e); }} onPointerMove={(e) => { if (grab.current?.kind === "force") force(e); }} onPointerUp={drop} onPointerCancel={drop}>
          {notes.map((n, i) => <i key={i} data-on={n.on || undefined} style={{ left: pct(n.at), height: `${n.vel * 100}%` }} />)}
        </div>
      </div>
      <p className="lg-note" aria-live="polite">{say || (at ? `${nameOf(at.midi)}, mesure ${Math.floor(at.at / 16) + 1}, temps ${Math.floor((at.at % 16) / 4) + 1} : dure ${at.len / 4} temps, force ${Math.round(at.vel * 100)} %.` : `${nameOf(cur.midi)}, mesure ${Math.floor(cur.at / 16) + 1}, temps ${Math.floor((cur.at % 16) / 4) + 1} : rien d'écrit.`)}</p>
      <p className="lg-note" id="lg-rollhelp">Clique pour écrire une note, glisse-la, tire son bout droit pour l&apos;allonger, clic droit pour l&apos;effacer ; Maj et glisser en choisit plusieurs. Au clavier : flèches, Entrée pour écrire ou effacer, Alt et flèches pour déplacer, Maj et flèches pour la durée, + et − pour la force, Espace pour écouter.</p>
    </div>
  );
}
