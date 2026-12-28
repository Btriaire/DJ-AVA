"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { MAX_PARTS, PLAYERS, STACKS, answering, kontra, type Part } from "@/lib/audio/kontra";
import { jamModules } from "@/lib/audio/jamModules";
import { moduleOpen } from "@/lib/audio/moduleGate";
import { midiName } from "@/lib/audio/theory";
import { INSTRUMENTS, instrument } from "@/lib/sampleFont";
import { droppedFiles, importFiles, openFolder, openKontra, ownId, useOwnInstruments, type OwnList } from "@/lib/ownInstruments";
import { PIANO_CODES as TYPED, useHeldKeys } from "../heldKeys";
import { HwDial, HwFrame, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { HwSeg } from "../hw/HwSeg";
import { Field } from "./Field";
import { keyLabel } from "./jamKeys";
import "./mutable.css";
import "./kontra.css";

const COLORS = [
  "oklch(0.8 0.11 238)",
  "oklch(0.79 0.12 22)",
  "oklch(0.85 0.13 165)",
  "oklch(0.81 0.12 305)",
  "oklch(0.84 0.14 75)",
  "oklch(0.78 0.14 345)",
], LAMP = "oklch(0.88 0.06 238)";
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`);
const BLACK = [1, 3, 6, 8, 10];
const pct = (v: number) => `${Math.round(v * 100)} %`, sec = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`), pan = (v: number) => (Math.abs(v) < 0.02 ? "centre" : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? "G" : "D"}`);
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), hueOf = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h % 360; };

interface Shelf { key: string; name: string; badge: string; own: boolean; items: { id: string; label: string }[] }
function shelves(own: OwnList | null): Shelf[] {
  const out = new Map<string, Shelf>(), put = (key: string, name: string, badge: string, mine: boolean, item: Shelf["items"][number]) => { if (!out.has(key)) out.set(key, { key, name, badge, own: mine, items: [] }); out.get(key)!.items.push(item); };
  for (const i of own?.list ?? []) {
    const top = i.format === "SoundFont" ? i.file.split("/").pop()!.replace(/\.sf2$/i, "") : i.file.includes("/") ? i.file.split("/")[0] : "Mon dossier";
    put(`own:${i.format === "SoundFont" ? i.file : top}`, top, { SFZ: "SFZ", DecentSampler: "DECENT", Hydrogen: "KIT", SoundFont: "SF2" }[i.format], true, { id: ownId(i), label: i.label });
  }
  for (const i of INSTRUMENTS) put(i.family, i.family, "DJS", false, i);
  return [...out.values()];
}

export function KontraPanel({ engine }: { engine: DJEngine }) {
  const m = kontra(engine), own = useOwnInstruments(), all = useMemo(() => shelves(own), [own]);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  const [mine, setMine] = useState(false), [open, setOpen] = useState<string | null>(null), [q, setQ] = useState(""), [say, setSay] = useState(""), [over, setOver] = useState(false), [typing, setTyping] = useState(false), [base, setBase] = useState(36);
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null), was = useRef(true), last = useRef("");
  useEffect(() => { // drawn only while something moves
    const id = setInterval(() => { const busy = m.voices > 0 || m.held.size > 0 || m.why() !== last.current || m.parts.some((p) => p.ready && !p.voice.ready() && !p.voice.failed); if (busy || was.current) setN((n) => n + 1); was.current = busy; last.current = m.why(); }, 70);
    return () => clearInterval(id);
  }, [m]);

  const shift = (d: number) => setBase((b) => Math.max(12, Math.min(60, b + d)));
  useHeldKeys(typing, (e) => {
    if (e.shiftKey) return;
    if (e.code === "KeyZ" || e.code === "KeyX") { shift(e.code === "KeyZ" ? -12 : 12); return true; }
    const i = TYPED.indexOf(e.code), key = base + 12 + i; if (i < 0) return;
    m.down(key); bump();
    return () => { m.up(key); bump(); };
  });
  const bring = async (list: { path: string; file: File }[]) => {
    setSay("Copie en cours…");
    try { setSay(await importFiles(list, (d, t) => setSay(`Copie ${d} sur ${t}…`))); setMine(true); setOpen(null); } catch (e) { setSay((e as Error).message); }
  };
  const drop = (e: DragEvent) => { if (!e.dataTransfer.types.includes("Files")) return; e.preventDefault(); setOver(false); void droppedFiles(e.dataTransfer).then(bring).catch(() => setSay("Ce dépôt ne se lit pas.")); };
  const picked = (el: HTMLInputElement) => { const list = [...(el.files ?? [])].map((file) => ({ path: file.webkitRelativePath || file.name, file })); el.value = ""; if (list.length) void bring(list); };

  const shown = all.filter((s) => s.own === mine), shelf = shown.find((s) => s.key === open) ?? (shown.length === 1 ? shown[0] : null), words = plain(q).split(/\s+/).filter(Boolean);
  const found = words.length ? all.flatMap((s) => s.items.map((i) => ({ ...i, from: s.name }))).filter((i) => words.every((w) => plain(`${i.label} ${i.from}`).includes(w))).slice(0, 150) : null;
  const now = m.parts[m.picked], memory = Math.round(m.parts.reduce((n, p) => n + p.voice.megabytes, 0));
  const list = (items: { id: string; label: string; from?: string }[]) => (
    <ul className="kt-list">{items.map((i) => <li key={i.id}><button type="button" aria-pressed={now?.id === i.id} onClick={() => { m.choose(i.id); bump(); }}>{i.label}{i.from && <span>{i.from}</span>}</button></li>)}</ul>
  );
  // the neighbour in the same shelf
  const step = (i: number, d: number) => { const items = all.find((s) => s.items.some((x) => x.id === m.parts[i].id))?.items; if (!items) return; m.pick(i); m.choose(items[(items.findIndex((x) => x.id === m.parts[i].id) + d + items.length) % items.length].id); bump(); };

  const synth = jamModules(engine).synth, bySynth = synth.voice === "kontra";
  const said = bySynth ? (!moduleOpen("jamsynth") ? "Ouvre le module Synth : ses accords joueront Kontra." : synth.mode === "off" ? "Choisis un jeu dans Synth (arpège, accords…) : il jouera Kontra." : "Synth joue tes instruments empilés.")
    : m.by === "me" ? "Le clavier, les lettres ou ton clavier MIDI." : m.why() || { bass: "Tes instruments remplacent la basse du morceau.", other: "Tes instruments remplacent la mélodie du morceau.", both: "Tes instruments remplacent la basse et la mélodie du morceau." }[m.by];
  return (
    <HwFrame label="Kontra">
      <div className="kt" data-over={over || undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={drop}>
        <HwTop title="Kontra">
          <dl className="kt-meters"><div><dt>Voix</dt><dd>{m.voices}</dd></div><div><dt>Mémoire</dt><dd>{memory} Mo</dd></div></dl>
          <div className="ml-auto flex flex-wrap gap-2">
            <HwButton label="Lettres" on={typing} title="Jouer avec les lettres de l'ordinateur ; Z et X (W et X en AZERTY) changent d'octave" onClick={() => setTyping(!typing)} />
            <HwButton label="Clavier MIDI" on={m.midi} title="Ton clavier MIDI joue Kontra au lieu du Synthé, pédale comprise" onClick={() => { m.listenMidi(!m.midi); bump(); }} />
            <HwButton label="Tonalité" on={m.inKey} title="Chaque touche tombe sur une note du morceau en cours" onClick={() => { m.toggleKey(); bump(); }} />
            <HwButton label="Tout couper" onClick={() => { m.panic(); bump(); }} />
          </div>
        </HwTop>

        <div className="kt-by">
          <HwSeg label="Joué par" options={[...PLAYERS, ["synth", "Synth"]]} value={bySynth ? "synth" : m.by} onChange={(v) => { synth.playKontra(v === "synth"); m.follow(v === "synth" ? "me" : v); bump(); }} />
          <p role="status">{said}</p>
        </div>

        <div className="kt-work">
          <section className="kt-lib" aria-label="Bibliothèque">
            <input type="search" className="prep-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un instrument" aria-label="Chercher un instrument" />
            {found ? (found.length ? list(found) : <p>Aucun instrument de ce nom.</p>) : <>
              <div className="prep-seg kt-tabs">
                <button type="button" aria-pressed={!mine} onClick={() => { setMine(false); setOpen(null); }}>DJSynth <span>{INSTRUMENTS.length}</span></button>
                <button type="button" aria-pressed={mine} onClick={() => { setMine(true); setOpen(null); }}>Les miens <span>{own?.list.length ?? 0}</span></button>
              </div>
              {shown.length > 0 && <div className="kt-tiles">{shown.map((s) => <button key={s.key} type="button" aria-pressed={shelf?.key === s.key} style={{ "--h": hueOf(s.name) } as CSSProperties} onClick={() => setOpen(s.key)}><em>{s.badge}</em><strong>{s.name}</strong><span>{s.items.length}</span></button>)}</div>}
              {shelf ? <><h4>{shelf.name}<span>{shelf.items.length}</span></h4>{list(shelf.items)}</>
                : !mine && <><h4>Prêts à jouer</h4><ul className="kt-list">{STACKS.map((s, i) => <li key={s.name}><button type="button" onClick={() => { m.stack(i); bump(); }}>{s.name}<span>{s.what}</span></button></li>)}</ul></>}
              {mine && <div className="kt-bring">
                {!own?.list.length && <p>Dépose ici un instrument SFZ, SoundFont (SF2), DecentSampler ou une batterie Hydrogen. Un zip convient aussi. On en trouve de gratuits sur <a href="https://sfzinstruments.github.io/" target="_blank" rel="noreferrer">SFZ Instruments</a>, <a href="https://www.pianobook.co.uk/" target="_blank" rel="noreferrer">Pianobook</a> et <a href="https://freepats.zenvoid.org/" target="_blank" rel="noreferrer">FreePats</a>.</p>}
                <div><HwButton label="Ajouter un fichier" onClick={() => files.current?.click()} /><HwButton label="Ajouter un dossier" onClick={() => folder.current?.click()} /><HwButton label="Ouvrir le dossier" onClick={() => void openFolder().catch((e: Error) => setSay(e.message))} />{own?.app && <HwButton label="Lancer KONTRA" title="L'application KONTRA, à part : donne-lui le même dossier pour y retrouver tes instruments" onClick={() => void openKontra().catch((e: Error) => setSay(e.message))} />}</div>
                {!!own?.unread.length && <p>Pas lisible ici : {own.unread.slice(0, 5).join(", ")}.</p>}
              </div>}
            </>}
            <p role="status" className={say ? "mu-say" : "sr-only"}>{say}</p>
            <input ref={files} type="file" multiple hidden accept=".sfz,.sf2,.dspreset,.zip,.dslibrary,.h2drumkit" onChange={(e) => picked(e.currentTarget)} />
            <input ref={folder} type="file" multiple hidden {...{ webkitdirectory: "" }} onChange={(e) => picked(e.currentTarget)} />
          </section>

          <section className="kt-rack" aria-label="Instruments empilés">
            {m.parts.map((p, i) => <PartRow key={i} p={p} i={i} canDup={m.parts.length < MAX_PARTS} on={i === m.picked} pick={() => { m.pick(i); bump(); }} put={(o) => { m.put(i, o); bump(); }} step={(d) => step(i, d)} dup={() => { m.duplicate(i); bump(); }} remove={() => { m.remove(i); bump(); }} load={() => { void m.load(p); was.current = true; bump(); }} hit={(k, on) => { if (on) m.down(k, 0.9); else m.up(k); bump(); }} />)}
            {!m.parts.length && <p className="kt-empty">Choisis un instrument dans la bibliothèque, ou un ensemble « Prêts à jouer ». Tu peux en empiler jusqu&apos;à {MAX_PARTS}.</p>}
            {m.parts.length > 0 && m.parts.length < MAX_PARTS && <button type="button" className="hw-btn kt-add" onClick={() => { m.add({ id: now.id }); bump(); }}>Empiler un autre instrument ({m.parts.length}/{MAX_PARTS})</button>}
          </section>
        </div>
        <Keys m={m} base={base} shift={shift} letters={typing} touched={() => setTyping(true)} bump={bump} />
      </div>
    </HwFrame>
  );
}

function PartRow({ p, i, canDup, on, pick, put, step, dup, remove, load, hit }: { p: Part; i: number; canDup: boolean; on: boolean; pick: () => void; put: (o: Partial<Part>) => void; step: (d: number) => void; dup: () => void; remove: () => void; load: () => void; hit: (key: number, on: boolean) => void }) {
  const name = instrument(p.id)?.label ?? "Instrument inconnu", ready = p.voice.ready(), pads = on ? p.voice.pads() : [];
  const state = p.voice.failed ? p.voice.message || "indisponible, le réseau est peut-être coupé" : ready ? p.voice.message : p.ready ? `chargement ${p.voice.total ? Math.round((100 * p.voice.done) / p.voice.total) : 0} %` : "se charge à la première note";
  const draw = (c: CanvasRenderingContext2D, w: number, h: number) => { // the map of the sounds: keys across, velocity up; the ones just struck light up
    const t = performance.now(), k = w / 128;
    c.fillStyle = "oklch(0.3 0.01 255)"; for (let n = 0; n < 128; n += 12) c.fillRect(n * k, 0, 1, h);
    c.fillStyle = COLORS[i]; c.strokeStyle = "oklch(0.13 0.01 255)";
    const heat = new Map<number, number>(); for (const [n, at] of p.ring) { const v = 1 - (t - at) / 900; if (v <= 0) p.ring.delete(n); else heat.set(n, v); }
    for (const z of p.voice.zones()) {
      let v = 0; for (const [n, x] of heat) if (n >= z.lokey && n <= z.hikey) v = Math.max(v, x);
      const x = z.lokey * k, y = h * (1 - (z.hivel + 1) / 128), zw = Math.max(2, (z.hikey - z.lokey + 1) * k), zh = Math.max(2, ((z.hivel - z.lovel + 1) / 128) * h);
      c.globalAlpha = 0.28 + 0.72 * v; c.fillRect(x, y, zw, zh); c.globalAlpha = 1; c.strokeRect(x + 0.5, y + 0.5, zw - 1, zh - 1);
    }
    c.globalAlpha = 0.72; c.fillStyle = "oklch(0.12 0.01 255)"; const lo = (p.lo + p.semis) * k, hi = (p.hi + p.semis + 1) * k; c.fillRect(0, 0, lo, h); c.fillRect(hi, 0, w - hi, h); c.globalAlpha = 1;
  };
  return (
    <article className="kt-part" data-on={on || undefined} data-quiet={p.mute || undefined} style={{ "--c": COLORS[i] } as CSSProperties} aria-label={`Instrument ${i + 1} : ${name}`}>
      <header>
        <button type="button" className="kt-name" aria-expanded={on} onClick={pick}><strong>{name}</strong><span data-bad={p.voice.failed || undefined}>{state || (p.lo === 0 && p.hi === 127 ? "tout le clavier" : `${midiName(p.lo)} à ${midiName(p.hi)}`)}</span></button>
        <button type="button" className="hw-btn kt-key" aria-label="Instrument précédent" onClick={() => step(-1)}><Chevron left /></button>
        <button type="button" className="hw-btn kt-key" aria-label="Instrument suivant" onClick={() => step(1)}><Chevron /></button>
        <HwDial label="Niveau" size={38} max={1.5} value={p.level} def={0.8} fmt={pct} color={COLORS[i]} onChange={(level) => put({ level })} />
        <button type="button" className="hw-btn kt-key" aria-pressed={p.solo} aria-label="Solo" onClick={() => put({ solo: !p.solo })}>S</button>
        <button type="button" className="hw-btn kt-key" aria-pressed={p.mute} aria-label="Muet" onClick={() => put({ mute: !p.mute })}>M</button>
        {canDup && <button type="button" className="hw-btn kt-key" title="Dupliquer cet instrument en couche stéréo détunée" aria-label={`Dupliquer ${name}`} onClick={dup}>+2</button>}
        <button type="button" className="hw-btn kt-key" aria-label={`Retirer ${name}`} onClick={remove}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" /></svg></button>
      </header>
      {on && <div className="kt-body">
        {ready ? <Field label={`Carte des sons de ${name} : les touches de gauche à droite, la force de bas en haut`} height={84} draw={draw} /> : <button type="button" className="hw-btn kt-load" disabled={!!p.ready && !p.voice.failed} onClick={load}>{p.ready && !p.voice.failed ? state : "Charger maintenant"}</button>}
        {pads.length > 0 && <div className="kt-pads">{pads.map((d) => <button key={d.midi} type="button" className="hw-pad" onPointerDown={() => hit(d.midi - p.semis, true)} onPointerUp={() => hit(d.midi - p.semis, false)} onPointerLeave={() => hit(d.midi - p.semis, false)} onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) { hit(d.midi - p.semis, true); hit(d.midi - p.semis, false); } }}>{d.label}</button>)}</div>}
        <div className="kt-dials">
          <HwDial label="De" size={44} max={127} value={p.lo} def={0} fmt={(v) => midiName(Math.round(v))} color={COLORS[i]} onChange={(lo) => put({ lo: Math.round(lo) })} />
          <HwDial label="À" size={44} max={127} value={p.hi} def={127} fmt={(v) => midiName(Math.round(v))} color={COLORS[i]} onChange={(hi) => put({ hi: Math.round(hi) })} />
          <HwDial label="Hauteur" size={44} min={-24} max={24} detents={49} value={p.semis} def={0} fmt={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}`} color={COLORS[i]} onChange={(semis) => put({ semis: Math.round(semis) })} />
          <HwDial label="Detune" size={44} min={-50} max={50} value={p.detune} def={0} fmt={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}c`} color={COLORS[i]} onChange={(detune) => put({ detune: Math.round(detune) })} />
          <HwDial label="Attaque" size={44} max={2} value={p.attack} def={0} fmt={sec} color={COLORS[i]} onChange={(attack) => put({ attack })} />
          <HwDial label="Relâche" size={44} max={4} value={p.release} def={0} fmt={(v) => `+${sec(v)}`} color={COLORS[i]} onChange={(release) => put({ release })} />
          <HwDial label="Côté" size={44} min={-1} max={1} value={p.pan} def={0} fmt={pan} color={COLORS[i]} onChange={(v) => put({ pan: v })} />
          <HwDial label="Filtre" size={44} min={200} max={16000} value={p.cutoff} def={16000} fmt={hz} color={COLORS[i]} onChange={(cutoff) => put({ cutoff: Math.round(cutoff) })} />
          <HwDial label="Réso" size={44} min={0.5} max={12} value={p.res} def={0.8} fmt={(v) => v.toFixed(1)} color={COLORS[i]} onChange={(res) => put({ res })} />
          <HwDial label="Drive" size={44} min={0} max={1} value={p.drive} def={0} fmt={pct} color={COLORS[i]} onChange={(drive) => put({ drive })} />
          <HwDial label="Reverb" size={44} min={0} max={1} value={p.reverb} def={0.15} fmt={pct} color={COLORS[i]} onChange={(reverb) => put({ reverb })} />
          <HwDial label="Delay" size={44} min={0} max={1} value={p.delay} def={0} fmt={pct} color={COLORS[i]} onChange={(delay) => put({ delay })} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <HwSeg
            label="Vélocité"
            value={p.velCurve}
            options={[["soft", "Doux"], ["normal", "Normal"], ["punch", "Punch"]]}
            onChange={(velCurve) => put({ velCurve: velCurve as Part["velCurve"] })}
          />
        </div>
      </div>}
    </article>
  );
}

const Chevron = ({ left = false }: { left?: boolean }) => <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d={left ? "M8 1.5L3.5 6 8 10.5" : "M4 1.5L8.5 6 4 10.5"} fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;

// the keyboard: each key wears the colour of the instrument that answers it, the rails above show every zone
function Keys({ m, base, shift, letters, touched, bump }: { m: ReturnType<typeof kontra>; base: number; shift: (d: number) => void; letters: boolean; touched: () => void; bump: () => void }) {
  const fingers = useRef(new Map<number, number>()), OCT = 5, W = 100 / (OCT * 7 + 1), keys = Array.from({ length: OCT * 12 + 1 }, (_, i) => base + i);
  useEffect(() => { const f = fingers.current; return () => { for (const k of f.values()) m.up(k); f.clear(); }; }, [m]);
  const play = (e: PointerEvent<HTMLDivElement>) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-k]"), k = el && e.currentTarget.contains(el) ? Number(el.dataset.k) : null, had = fingers.current.get(e.pointerId);
    if (k === had) return;
    if (had !== undefined) m.up(had);
    if (k === null) fingers.current.delete(e.pointerId); else { const b = el!.getBoundingClientRect(); fingers.current.set(e.pointerId, k); m.down(k, 0.35 + 0.65 * Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))); }
    bump();
  };
  const lift = (e: PointerEvent) => { const k = fingers.current.get(e.pointerId); fingers.current.delete(e.pointerId); if (k !== undefined) { m.up(k); bump(); } };
  const x = (n: number) => { let w = 0; for (let i = base; i < n; i++) if (!BLACK.includes(i % 12)) w++; return w * W; };
  const rail = (p: Part) => { const lo = Math.max(base, p.lo), hi = Math.min(base + OCT * 12, p.hi); return lo > hi ? null : { left: `${x(lo)}%`, width: `${Math.max(W / 2, x(hi + 1) - x(lo))}%` }; };
  return (
    <div className="kt-bed">
      <button type="button" className="hw-btn kt-key" aria-label="Octave plus bas" onClick={() => shift(-12)}><Chevron left /></button>
      <div className="kt-keys">
        <div className="kt-rails" aria-hidden="true">{m.parts.map((p, i) => { const r = rail(p); return <i key={i}>{r && <b style={{ ...r, background: COLORS[i], opacity: p.mute ? 0.3 : 1 }} />}</i>; })}</div>
        <div className="kt-row" role="group" aria-label={`Clavier, ${midiName(base)} à ${midiName(base + OCT * 12)}`} onPointerDown={(e) => { touched(); play(e); }} onPointerMove={(e) => { if (fingers.current.has(e.pointerId)) play(e); }} onPointerUp={lift} onPointerCancel={lift} onPointerLeave={lift}>
          {keys.map((k) => { const black = BLACK.includes(k % 12), who = answering(m.parts, k)[0], t = letters ? TYPED[k - base - 12] : undefined; return (
            <div key={k} data-k={k} className={`${black ? "hw-key-b" : "hw-key-w"} ${m.sounds(k) ? "is-down" : ""}`} data-zone={who ? "" : undefined} style={{ "--led": who ? COLORS[m.parts.indexOf(who)] : LAMP, left: `${x(k) - (black ? W * 0.31 : 0)}%`, width: `${black ? W * 0.62 : W}%` } as CSSProperties}>
              {t && <span>{keyLabel(t)}</span>}{!black && k % 12 === 0 && <small>{midiName(k)}</small>}
            </div>
          ); })}
        </div>
      </div>
      <button type="button" className="hw-btn kt-key" aria-label="Octave plus haut" onClick={() => shift(12)}><Chevron /></button>
    </div>
  );
}
