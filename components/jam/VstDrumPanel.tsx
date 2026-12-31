"use client";
// The drum machine: eight voices with their knobs under the hand, sixteen or thirty-two steps, a kit and three rhythms for each album,
// and the drums of the song on the deck: played again hit for hit with its sounds, or written in the steps.
import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { downloadBlob } from "@/lib/atelier/download";
import type { DJEngine } from "@/lib/audio/engine";
import { DRUM_CHANNELS, DRUM_KITS, DRUM_PATTERNS, drumVstOf, type DrumChannelIdx, type DrumChannelParams, type DrumStep } from "@/lib/audio/vstDrumCore";
import { DM_KIT } from "@/lib/drumVoices";
import { DM_ALBUMS, DM_BEAT_YEAR, dmYear } from "@/lib/vstDepeche";
import { useFrameLoop } from "../frameLoop";
import { useHeldKeys } from "../heldKeys";
import { HwButton } from "../hw/HwButton";
import { HwDial, HwFrame, HwGroup, HwTabs, HwTop } from "../hw/HwFrame";
import { Kv } from "./vstFaceKit";
import { WORLD_BEATS, WORLD_STYLES, WORLD_VOICES, type WorldBeat } from "@/lib/worldBeats";
import { songRef } from "@/lib/audio/vstCuts";
import { MachineProvider } from "./drumFrontKit";
import { F808 } from "./drums/F808";
import { F909 } from "./drums/F909";
import { F606 } from "./drums/F606";
import { FLinn } from "./drums/FLinn";
import { FDmx } from "./drums/FDmx";
import { FDrumulator } from "./drums/FDrumulator";
import { FCr78 } from "./drums/FCr78";
import { FKr55 } from "./drums/FKr55";
import { FDr55 } from "./drums/FDr55";
import { FSp12 } from "./drums/FSp12";
import { FSdsv } from "./drums/FSdsv";
import { F707 } from "./drums/F707";
import { FR8 } from "./drums/FR8";
import { Latency } from "./Latency";
import { DrumLab, StepBench } from "./DrumLab";
import { DrumSimple } from "./DrumSimple";
import { DrumBusPanel, DrumMachines } from "./DrumMachines";
import { Albums, Balance, Keep, StopButton, Tempo, useSongs, Volume } from "./vstTabs";
import "./vstFace.css";
import "./vstPanel.css";
import "./vstDrum.css";
import "./vstFace3.css";
import "./vstDrumSkins.css";
import "./vstPhoto.css";
import "./drumFronts.css";

const TABS = [["song", "Batterie du morceau"], ["beats", "Kits et rythmes"], ["machines", "Vraies machines"], ["lab", "Motifs, cassures, outils"], ["fine", "Réglages et effets"], ["out", "Sortie"]] as const;
type Num = "level" | "tune" | "decay" | "tone" | "drive" | "pan" | "reverb" | "filter" | "echo";
const pc = (x: number) => `${Math.round(x * 100)} %`;
const KNOBS: [Num, string, string, number, number, number, (x: number) => string][] = [ // setting, on the panel, in words, from, to, at rest
  ["level", "LEVEL", "niveau", 0, 1.4, 0.92, pc], ["tune", "TUNE", "hauteur", -12, 12, 0, (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)} demi-tons`], ["decay", "DECAY", "durée", 0.2, 2, 1, pc], ["tone", "TONE", "timbre, sourd ou brillant", 0.25, 2, 1, pc],
];
const FINE: [Num, string, number, number, (x: number) => string][] = [["drive", "Chaleur", 0, 1, pc], ["pan", "Gauche-droite", -1, 1, (x) => (Math.abs(x) < 0.02 ? "centre" : `${Math.round(Math.abs(x) * 100)} % ${x < 0 ? "g." : "d."}`)], ["reverb", "Salle", 0, 1, pc], ["filter", "Filtre", -1, 1, (x) => (Math.abs(x) < 0.02 ? "ouvert" : `${x < 0 ? "sourd" : "mince"} ${Math.round(Math.abs(x) * 100)} %`)], ["echo", "Écho", 0, 1, pc]];
const PADS = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyA", "KeyS", "KeyD", "KeyF"];
type Mode = "level" | "flam" | "prob" | "step";
const MODES: [Mode, string, string][] = [["level", "Frappe", "Un clic : rien, faible, normal, fort"], ["flam", "Roulement", "Un clic : 1, 2, 3 ou 4 coups dans le pas"], ["prob", "Chance", "Un clic : le pas joue toujours, 3 fois sur 4, une sur 2, une sur 4"], ["step", "Régler un pas", "Un clic choisit le pas : hauteur, décalage, condition, tout se règle dessous"]];
// the machines, each with the front of its own; a kit without one (the hits of a song, an album) keeps the front in place
const FRONTS: Record<string, (() => ReactNode) | undefined> = { "808": F808, "909": F909, house: F909, tr606: F606, linn: FLinn, linn9000: FLinn, dmx: FDmx, drumulator: FDrumulator, cr78: FCr78, kr55: FKr55, arpkr: FKr55, dr55: FDr55, sp12: FSp12, sdsv: FSdsv, tr707: F707, tr727: F707, r8: FR8 };
const MACHINES = [["808", "TR-808", "1980"], ["909", "TR-909", "1983"], ["tr606", "TR-606", "1981"], ["tr707", "TR-707", "1985"], ["cr78", "CR-78", "1978"], ["linn", "LinnDrum", "1982"], ["dmx", "DMX", "1981"], ["drumulator", "Drumulator", "1983"], ["sdsv", "SDS-V", "1981"], ["sp12", "SP-1200", "1987"], ["r8", "R-8", "1989"], ["kr55", "KR-55", "1979"], ["dr55", "DR-55", "1980"]] as const;
const FRONT_KEY = "djsynth.drum.front", savedFront = () => { try { return localStorage.getItem(FRONT_KEY) ?? "909"; } catch { return "909"; } };
const HIT = ["silence", "faible", "normal", "fort"];
const said = (s: DrumStep) => (s.level ? `${HIT[s.level]}${s.flam > 1 ? `, ${s.flam} coups` : ""}${s.prob < 100 ? `, ${s.prob} % de chance` : ""}${s.tune ? `, ${s.tune > 0 ? "+" : ""}${s.tune} demi-tons` : ""}${s.shift ? ", décalé" : ""}${s.when ? ", sous condition" : ""}` : HIT[0]);

export function DrumVstPanel({ engine }: { engine: DJEngine }) {
  const m = drumVstOf(engine), [, redo] = useReducer((n: number) => n + 1, 0), root = useRef<HTMLDivElement>(null), seen = useRef(""), step = useRef(-2);
  const [more, setMore] = useState(false), [tab, setTab] = useState<(typeof TABS)[number][0]>("song"), [front, setFront] = useState(savedFront), [all, setAll] = useState(false), [style, setStyle] = useState<string>(WORLD_STYLES[0]), [mode, setMode] = useState<Mode>("level"), [bar, setBar] = useState(0), [at, setAt] = useState<{ ch: DrumChannelIdx; step: number }>({ ch: 0, step: 0 }), [keys, setKeys] = useState(false), [say, setSay] = useState(""), [busy, setBusy] = useState(false), [own, setOwn] = useState(true), [year, setYear] = useState(() => dmYear(m.activeDeck()?.name ?? "") || 1990);
  useEffect(() => {
    const id = setInterval(() => { const d = m.activeDeck(), now = [d?.name, d?.playing, d?.stemReady, Math.round(m.bpm() * 10), m.status(), m.playing, m.follow].join("|"); if (now !== seen.current) { seen.current = now; redo(); } }, 500);
    return () => clearInterval(id);
  }, [m]);
  useFrameLoop(root, () => { const now = m.currentStep; if (now === step.current) return; step.current = now; root.current?.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => el.toggleAttribute("data-now", +el.dataset.step! === now)); }, 24);
  const hit = (ch: DrumChannelIdx, el?: HTMLElement | null) => { m.hit(ch); if (m.rec) redo(); (el ?? root.current?.querySelector<HTMLElement>(`[data-pad="${ch}"]`))?.animate([{ filter: "brightness(1.9)" }, { filter: "none" }], 180); };
  useHeldKeys(keys, (e) => { const i = PADS.indexOf(e.code); if (i < 0 || e.shiftKey) return; hit(i as DrumChannelIdx); return true; });

  const set = (ch: DrumChannelIdx, p: Partial<DrumChannelParams>) => { m.setChannelParam(ch, p); redo(); };
  const press = (ch: DrumChannelIdx, i: number) => {
    const s = m.grid[ch][i];
    if (mode === "step") { setAt({ ch, step: i }); if (!s.level) m.setStep(ch, i, { level: 2 }); redo(); return; }
    if (mode === "level" || !s.level) m.cycleStep(ch, i); else if (mode === "flam") m.setStep(ch, i, { flam: ((s.flam % 4) + 1) as DrumStep["flam"] }); else m.setStep(ch, i, { prob: s.prob <= 25 ? 100 : s.prob - 25 });
    redo();
  };
  const records = (useSongs()?.songs ?? []).slice(0, 60);
  const run = async (job: () => Promise<string | void>, done = "") => { setBusy(true); try { setSay((await job()) || done); } catch (e) { setSay(e instanceof Error ? e.message : "Cela n'a pas marché."); } setBusy(false); redo(); };
  const kit = DRUM_KITS.find((k) => k.id === m.kit), from = bar && m.bars === 2 ? 16 : 0, note = m.status();
  const beat = (p: (typeof DRUM_PATTERNS)[number]) => <HwButton key={p.id} label={p.label} on={m.patternId === p.id} onClick={() => { m.loadPattern(p.id); redo(); }} />;
  const take = (id: string) => { const k = DRUM_KITS.find((x) => x.id === id); if (!k) return; { m.setKit(k.id); if (FRONTS[k.id]) wear(k.id); if (own && DRUM_PATTERNS.some((p) => p.id === k.id)) { m.loadPattern(k.id as never); if (!m.playing && !m.follow) m.togglePlay(); } setSay(k.hint); redo(); } };
  const machine = (k: (typeof DRUM_KITS)[number]) => <HwButton key={k.id} label={`${k.label} ${k.era}`} title={k.hint} on={m.kit === k.id} onClick={() => take(k.id)} />;
  const names = DRUM_CHANNELS.map((c) => WORLD_VOICES[m.kit as keyof typeof WORLD_VOICES]?.[c.idx] ?? c.name), face = FRONTS[m.kit] ? m.kit : kit?.world ? "" : front, Front = FRONTS[face];
  const wear = (id: string) => { setFront(id); try { localStorage.setItem(FRONT_KEY, id); } catch { /* full */ } };
  return (
    <div ref={root} onPointerEnter={() => m.ready()} onFocus={() => m.ready()}>
      <HwFrame label="Boîtes à rythmes">
        <HwTop title="Boîtes à rythmes">
          <span className="hw-screen vx-name dr-kit"><span>{m.bank || (m.kit === "song" ? m.songKit?.name ?? "Kit du morceau" : kit?.label)}</span><em>{m.bank ? "machine enregistrée" : m.kit === "song" ? "ses vrais coups" : kit?.hint}</em></span>
        </HwTop>
        <div className="vx-run">
          <Volume v={m} redo={redo} />
          <button type="button" className="hw-btn hw-go px-4" aria-pressed={m.playing} onClick={() => { m.togglePlay(); redo(); }}>{m.playing ? "Arrêter" : "Lancer le rythme"}</button>
          <StopButton stop={() => { m.stopAll(); setSay(""); redo(); }} what="le rythme et ce qui résonne encore. Le morceau retrouve sa batterie" />
          <HwButton label="Sa batterie, mes sons" title="La machine joue la batterie du morceau coup pour coup, avec ce kit" on={m.follow} onClick={() => { m.setFollow(!m.follow); redo(); }} />
          {more && <HwButton label="Clavier de l'ordinateur" title="A Z E R et Q S D F frappent les huit voix" on={keys} onClick={() => setKeys(!keys)} />}
          <Tempo v={m} redo={redo} />
          {more && <Latency engine={engine} tell={setSay} />}
          <button type="button" className="hw-btn px-4" aria-expanded={more} title="La face d'époque, la grille complète, les huit motifs, les effets, les vraies machines" onClick={() => setMore(!more)}>{more ? "Vue simple" : "Tous les réglages"}</button>
        </div>
        {!more && <DrumSimple m={m} redo={redo} names={names} hit={hit} onKit={take} />}
        {more && <>

        <div className="df-shelf" role="group" aria-label="Choisir la machine">
          {MACHINES.map(([id, t, y]) => <button type="button" key={id} className="hw-btn" data-m={id} aria-pressed={face === id || FRONTS[face] === FRONTS[id]} title={DRUM_KITS.find((k) => k.id === id)?.hint} onClick={() => take(id)}><b>{t}</b><small>{y}</small></button>)}
          <button type="button" className="hw-btn" aria-pressed={!Front} title="Les huit voix et tous leurs réglages sur une seule face" onClick={() => { wear(""); if (FRONTS[m.kit]) m.setKit("violator90"); redo(); }}><b>TR-8090</b><small>complète</small></button>
        </div>
        {Front && <MachineProvider value={{ m, redo, set, hit, press, names, from }}><div className="vf df-wrap" data-vst="drum"><Front /></div></MachineProvider>}
        <div className="vf" data-vst="drum">
          <div className="vf-b dr-body" data-kit={m.kit} data-skin={!Front && kit?.world ? "drums" : undefined} data-under={Front ? "" : undefined}>
            {Front && <button type="button" className="df-all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Replier la grille" : "Ouvrir la grille complète : les huit voix, les motifs, roulements et chances"}</button>}
            {!Front && <>
            <div className="dr-top"><b>{m.kit === "song" || !kit || kit.dm ? "TR-8090" : kit.label}</b><span>{m.kit === "song" || !kit || kit.dm ? "RHYTHM COMPOSER" : `RHYTHM · ${kit.era}`}</span><div className="dr-main">
              <Kv n={m.masterVolume / 1.3} home={() => { m.setMasterVolume(0.9); redo(); }} set={(n) => { m.setMasterVolume(n * 1.3); redo(); }} say={pc(m.masterVolume)} fr="volume général" t="VOLUME" s="l" />
              <Kv n={m.masterDrive} home={() => { m.setMasterDrive(0.2); redo(); }} set={(n) => { m.setMasterDrive(n); redo(); }} say={pc(m.masterDrive)} fr="chaleur de la sortie" t="DRIVE" s="l" />
              <Kv n={m.swing / 0.65} home={() => { m.setSwing(0.12); redo(); }} set={(n) => { m.setSwing(n * 0.65); redo(); }} say={pc(m.swing)} fr="balancement" t="SHUFFLE" s="l" />
            </div></div>
            <div className="dr-voices">
              {DRUM_CHANNELS.map(({ idx: c, color }) => { const p = m.channels[c], name = names[c]; return (
                <section key={c} className="dr-voice" style={{ "--c": color } as CSSProperties} data-off={p.mute || undefined} aria-label={name}>
                  <h4>{name}</h4>
                  <div className="dr-knobs">{KNOBS.map(([k, t, fr, a, z, rest, fmt]) => <Kv key={k} s="s" t={t} name={name} fr={fr} n={(p[k] - a) / (z - a)} say={fmt(p[k])} home={() => set(c, { [k]: rest })} set={(n) => set(c, { [k]: a + n * (z - a) })} />)}</div>
                  <button type="button" className="dr-pad" data-pad={c} aria-label={`Frapper : ${name}`} onPointerDown={(e) => hit(c, e.currentTarget)} onClick={(e) => { if (e.detail === 0) hit(c, e.currentTarget); }} />
                  <span className="dr-ms"><button type="button" aria-pressed={p.mute} aria-label={`Couper ${name}`} onClick={() => set(c, { mute: !p.mute })}>MUTE</button><button type="button" aria-pressed={p.solo} aria-label={`${name} seul`} onClick={() => set(c, { solo: !p.solo })}>SOLO</button></span>
                </section>
              ); })}
            </div></>}
            {(!Front || all) && <div className="dr-grid">
              <div className="dr-bar">
                {["A", "B", "C", "D", "E", "F", "G", "H"].map((l, n) => <button type="button" key={l} aria-pressed={m.cur === n} data-full={m.pats[n].grid.some((r) => r.some((x) => x.level)) || undefined} aria-label={`Motif ${l}`} onClick={() => { m.select(n); setBar(0); redo(); }}>{l}</button>)}
                <i />
                <button type="button" title="Une cassure sur la mesure qui joue" onClick={() => { m.fill(); setSay(m.playing ? "Cassure !" : "Lance le rythme pour l'entendre."); }}>Cassure</button>
                <button type="button" disabled={!m.canUndo} onClick={() => { m.undo(); redo(); }}>Annuler</button><button type="button" disabled={!m.canRedo} onClick={() => { m.redo(); redo(); }}>Rétablir</button>
              </div>
              <div className="dr-bar">
                {MODES.map(([id, t, fr]) => <button type="button" key={id} aria-pressed={mode === id} title={fr} onClick={() => setMode(id)}>{t}</button>)}
                <i />
                <button type="button" aria-pressed={m.bars === 1} onClick={() => { m.setBars(1); setBar(0); redo(); }}>1 mesure</button>
                {[0, 1].map((b) => <button type="button" key={b} aria-pressed={m.bars === 2 && bar === b} onClick={() => { m.setBars(2); setBar(b); redo(); }}>{`Mesure ${b + 1} sur 2`}</button>)}
                <i />
                <button type="button" onClick={() => { m.inventGroove(); redo(); }}>Inventer</button><button type="button" onClick={() => { m.clearAll(); redo(); }}>Vider</button>
              </div>
              {DRUM_CHANNELS.map(({ idx: c, short }) => { const name = names[c]; return (
                <div key={c} className="dr-row" role="group" aria-label={name}><span data-short={short}>{name}</span>
                  {Array.from({ length: 16 }, (_, k) => { const i = from + k, s = m.grid[c][i]; return <button type="button" key={i} className="dr-step" data-step={i} data-q={k >> 2} data-l={s.level} data-x={s.level > 0 && (!!s.tune || !!s.shift || !!s.when) ? "" : undefined} data-out={m.channels[c].len > 0 && i >= m.channels[c].len ? "" : undefined} aria-current={mode === "step" && at.ch === c && at.step === i ? "true" : undefined} data-f={s.flam > 1 && s.level ? s.flam : undefined} style={s.prob < 100 ? { "--p": `${s.prob}%` } as CSSProperties : undefined} aria-label={`${name}, pas ${i + 1} : ${said(s)}`} title={said(s)} onClick={() => press(c, i)} />; })}
                </div>
              ); })}
              {mode === "step" && <StepBench m={m} at={at} redo={redo} />}
            </div>}
          </div>
        </div>

        <HwTabs label="La boîte à rythmes et le morceau" tabs={TABS} value={tab} onChange={setTab} />
        {tab === "song" && (
          <div className="vx-steps3">
            <section className="hw-group"><h4><b>1</b>Quels coups remplacer</h4>
              <div className="vx-who" role="group" aria-label="Quels coups">
                {(["Grosse caisse", "Caisse claire", "Cymbales"] as const).map((t, k) => <button type="button" key={t} className="hw-pad" data-stem="drums" aria-pressed={m.follow && m.replaced[k]} title={m.follow && m.replaced[k] ? "Rend celle du morceau, à chaque coup" : "La machine la joue à la place du morceau"} onClick={() => { if (!m.follow) { for (const j of [0, 1, 2] as const) m.setReplaced(j, true); for (const j of [0, 1, 2] as const) if (j !== k) m.setReplaced(j, false); } else m.setReplaced(k as 0 | 1 | 2, !m.replaced[k]); redo(); }}><b>{t}</b><small>{m.follow && m.replaced[k] ? "la tienne" : "celle du morceau"}</small></button>)}
                <button type="button" className="hw-pad" data-stem="drums" aria-pressed={m.follow && m.replaced.every(Boolean)} title="Toute la batterie, coup pour coup" onClick={() => { const all = m.follow && m.replaced.every(Boolean); if (all) m.setFollow(false); else for (const j of [0, 1, 2] as const) m.setReplaced(j, true); redo(); }}><b>Tout</b><small>{m.follow && m.replaced.every(Boolean) ? "la tienne" : "celle du morceau"}</small></button>
              </div>
              <div className="flex flex-wrap gap-1.5"><HwButton label="Écrire sa batterie dans les pas" title="Recopie la mesure que joue le morceau : tu peux ensuite la changer" onClick={() => { setSay(m.captureDeckDrums()); redo(); }} /></div>
            </section>
            <section className="hw-group"><h4><b>2</b>Par quels sons</h4>
              <div className="flex flex-wrap gap-1.5"><HwButton label="Les vraies frappes du morceau" title="Découpe la grosse caisse, la caisse claire et les cymbales du morceau et les pose sur les huit voix" disabled={busy} on={m.kit === "song"} onClick={() => void run(() => m.useSongKit())} />{DRUM_KITS.filter((k) => !k.dm).map((k) => <HwButton key={k.id} label={k.label} title={k.hint} on={m.kit === k.id} onClick={() => { m.setKit(k.id); redo(); }} />)}</div>
              <Albums year={DM_ALBUMS.find((a) => DM_KIT[a.year] === m.kit)?.year ?? 0} pick={(y) => { m.setKit(DM_KIT[y]); if (!m.follow && !m.playing) m.setFollow(true); redo(); }} />
            </section>
            <section className="hw-group"><h4><b>3</b>Écouter, puis garder</h4>
              <Balance mix={m.mix} right="Machine" off={!m.follow && !m.playing} set={(x) => { m.setMix(x); redo(); }} />
              <Keep v={m} can={(m.follow || m.playing) && !!m.activeDeck()?.stemReady} redo={redo} tell={setSay} />
            </section>
          </div>
        )}
        {tab === "beats" && <>
          <HwGroup title="Batteries et percussions du monde" note="Un clic : le rythme, ses instruments, son tempo et son balancement."><HwTabs label="Style" tabs={WORLD_STYLES.map((w) => [w, w] as const)} value={style} onChange={setStyle} />{(Object.entries(WORLD_BEATS) as [string, WorldBeat][]).filter(([, w]) => w.style === style).map(([id, w]) => <HwButton key={id} label={w.label} title={`${w.bpm} BPM`} on={m.patternId === id} onClick={() => { m.playWorld(id); if (!m.playing && !m.follow) m.togglePlay(); redo(); }} />)}</HwGroup>
          <HwGroup title="Vraies batteries, sans changer le rythme">{DRUM_KITS.filter((k) => k.world).map((k) => <HwButton key={k.id} label={k.label} title={k.hint} on={m.kit === k.id} onClick={() => { m.setKit(k.id); redo(); }} />)}</HwGroup>
          {!!records.length && <HwGroup title="Vraies frappes de tes morceaux">{records.map((s) => <HwButton key={s.hash} label={s.name.replace(/\.\w{2,4}$/, "").replace(/^depeche mode\s*-\s*/i, "").slice(0, 34)} title={`Pose les coups de « ${s.name} » sur les huit voix`} disabled={busy} on={m.kit === "song" && m.songKit?.name === s.name.replace(/\.\w{2,4}$/, "")} onClick={() => void run(async () => m.useSongKit(await songRef(s)))} />)}</HwGroup>}
          <HwGroup title="Machines célèbres">{DRUM_KITS.filter((k) => !k.dm && !k.world).map(machine)}<HwButton label="Avec son rythme" title="Chaque machine arrive avec un rythme à elle, à la place des pas écrits" on={own} onClick={() => setOwn(!own)} /></HwGroup>
          <HwGroup title="Rythmes de machine">{DRUM_PATTERNS.filter((p) => !DM_BEAT_YEAR[p.id] && !(p.id in WORLD_BEATS)).map(beat)}</HwGroup>
          <HwGroup title="Les machines DM" note={own ? "Un clic : la machine et un rythme à elle, prêts à jouer." : "Un clic : la machine, sans toucher à ton rythme."}>{DRUM_KITS.filter((k) => k.acw).map(machine)}</HwGroup>
          <HwGroup title="À la manière DM" note={DRUM_KITS.find((k) => k.id === DM_KIT[year])?.hint}><Albums year={year} pick={setYear} /><HwButton label={`Kit ${DRUM_KITS.find((k) => k.id === DM_KIT[year])?.label}`} on={m.kit === DM_KIT[year]} onClick={() => { m.setKit(DM_KIT[year]); redo(); }} />{DRUM_PATTERNS.filter((p) => p.year === year).map(beat)}</HwGroup>
        </>}
        {tab === "machines" && <DrumMachines m={m} redo={redo} tell={setSay} />}
        {tab === "lab" && <DrumLab m={m} redo={redo} tell={setSay} />}
        {tab === "fine" && <DrumBusPanel m={m} redo={redo} />}
        {tab === "fine" && <div className="dr-fine">{DRUM_CHANNELS.map(({ idx: c, name, color }) => <HwGroup key={c} title={name}>{FINE.map(([k, t, a, z, fmt]) => <HwDial key={k} label={t} size={40} color={color} min={a} max={z} value={m.channels[c][k]} fmt={fmt} onChange={(x) => set(c, { [k]: x })} />)}</HwGroup>)}</div>}
        {tab === "out" && (
          <div className="vx-two">
            <HwGroup title="La boucle"><HwButton label="Fichier WAV" disabled={busy} onClick={() => void run(async () => downloadBlob(await m.exportWav(), "batterie.wav"), "La boucle est dans tes téléchargements.")} />{(["A", "B"] as const).map((s) => <HwButton key={s} label={`Sur la platine ${s}`} disabled={busy} onClick={() => void run(() => m.sendToDeck(s), `La boucle est sur la platine ${s}.`)} />)}<HwButton label="Dans AVA Studio" disabled={busy} onClick={() => void run(() => m.sendToStudio())} /></HwGroup>
            <HwGroup title="Tout le morceau" note="La batterie du morceau, rejouée du début à la fin avec ce kit."><HwButton label="Fichier WAV" disabled={busy || !m.follow} onClick={() => void run(async () => downloadBlob(await m.exportWav(true), "batterie-morceau.wav"), "La piste est dans tes téléchargements.")} /><HwButton label="Dans AVA Studio" disabled={busy || !m.follow} onClick={() => void run(() => m.sendToStudio(true))} /></HwGroup>
          </div>
        )}
        </>}
        <p role="status" className="min-h-[18px] text-[12px] text-ink">{busy ? "Calcul en cours…" : note || say}</p>
      </HwFrame>
    </div>
  );
}
