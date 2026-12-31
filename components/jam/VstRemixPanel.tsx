"use client";
// « Remix DM »: choose an album, press once: the song on the deck is played by its machines.
import { useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { DRUM_KITS, DRUM_PATTERNS } from "@/lib/audio/vstDrumCore";
import { remixOf, ROLES } from "@/lib/audio/vstRemix";
import { DM_KIT } from "@/lib/drumVoices";
import { DM_ALBUMS } from "@/lib/vstDepeche";
import { VST_META } from "@/lib/vstPresets";
import { useFrameLoop } from "../frameLoop";
import { HwButton } from "../hw/HwButton";
import { HwArrow, HwFrame, HwTop } from "../hw/HwFrame";
import { Fade, Keep, StopButton, Tempo } from "./vstTabs";
import "./vstPanel.css";

export function VstRemixPanel({ engine }: { engine: DJEngine }) {
  const x = remixOf(engine), [, redo] = useReducer((n: number) => n + 1, 0), root = useRef<HTMLDivElement>(null), seen = useRef("");
  const [say, setSay] = useState("");
  useEffect(() => { void x.loadReal().then(redo, () => {}); }, [x]);
  useEffect(() => {
    const id = setInterval(() => { const moved = x.look(), now = [x.title(), x.status(), x.live, Math.round(x.parts.bass.bpm() * 10), x.parts.bass.camelot(), ...ROLES.map((r) => x.nameOf(r.id) + x.sourceOf(r.id))].join("|"); if (moved || now !== seen.current) { seen.current = now; redo(); } }, 500);
    return () => clearInterval(id);
  }, [x]);
  useFrameLoop(root, () => root.current?.querySelectorAll<HTMLElement>("[data-vu]").forEach((el) => { const r = el.dataset.vu as (typeof ROLES)[number]["id"]; el.style.scale = `${x.live && x.on[r] ? (r === "drums" ? x.drums : x.parts[r]).readVuLevel().rms.toFixed(3) : 0} 1`; }), 20);
  const album = DM_ALBUMS.find((a) => a.year === x.year)!, kit = DRUM_KITS.find((k) => k.id === DM_KIT[x.year])!, song = x.title().replace(/\.\w{2,4}$/, "");
  return (
    <div ref={root}>
      <HwFrame label="Remix DM">
        <HwTop title="Remix DM"><span className="hw-screen vx-deck">{song || "Charge un morceau sur la platine"}</span></HwTop>
        <div className="rx-albums" role="group" aria-label="Album">
          {DM_ALBUMS.map((a) => <button type="button" key={a.year} className="hw-btn" aria-pressed={a.year === x.year} style={{ "--c": a.color } as CSSProperties} onClick={() => { x.setAuto(false); x.album(a.year); redo(); }}><b>{a.year}</b><span>{a.title}</span></button>)}
        </div>
        <div className="vx-run">
          <button type="button" className="hw-btn hw-go px-5" aria-pressed={x.live} onClick={() => { if (x.live) x.stop(); else x.start(); redo(); }}>{x.live ? "Retour à l'original" : `Jouer avec ${album.title}`}</button>
          <StopButton stop={() => { x.stopAll(); setSay(""); redo(); }} what="toutes les machines et leurs échos. Le morceau redevient l'original" />
          <HwButton label="Album du morceau" title="Choisit tout seul l'album quand la chanson est l'une des leurs" on={x.auto} onClick={() => { x.setAuto(!x.auto); redo(); }} />
          <HwButton label="Vrais sons" title={x.owned.length ? `Les notes et les frappes sont découpées dans tes ${x.owned.length} morceaux DM. Éteint : les synthés de l'album` : "Prépare les stems d'un de tes morceaux DM : ses vraies notes joueront ici"} disabled={!x.owned.length} on={x.real && !!x.owned.length} onClick={() => { x.setReal(!x.real); redo(); }} />
          <Tempo v={x.parts.bass} redo={() => { const s = x.parts.bass.sync; x.sync(s); redo(); }} />
        </div>
        <div className="rx-parts">
          {ROLES.map((r) => { const drums = r.id === "drums", beat = drums && x.pick.drums ? DRUM_PATTERNS.find((p) => p.id === x.beats()[x.pick.drums - 1])?.label : "", v = r.id === "drums" ? null : x.parts[r.id]; return (
            <section key={r.id} className="hw-group rx-part" data-on={x.on[r.id] || undefined} style={{ "--c": album.color } as CSSProperties} aria-label={r.name}>
              <button type="button" className="hw-btn rx-on" aria-pressed={x.on[r.id]} title={r.what} onClick={() => { x.toggle(r.id); redo(); }}>{r.name}</button>
              <div className="rx-sound"><HwArrow dir={-1} label={`${r.name} : son précédent`} onClick={() => { x.step(r.id, -1); redo(); }} /><span className="hw-screen"><b>{drums ? beat || "Sa batterie" : x.nameOf(r.id)}</b><em>{x.sourceOf(r.id) ? `Vrai son : ${x.sourceOf(r.id)}` : v ? VST_META[v.vst].title : `Kit ${kit.label}`}</em><i data-vu={r.id} /></span><HwArrow dir={1} label={`${r.name} : son suivant`} onClick={() => { x.step(r.id, 1); redo(); }} /></div>
              {r.id === "seq" ? <label className="vx-fade"><span>Volume</span><input type="range" min={0} max={60} value={Math.round(x.mix.seq * 100)} aria-label="Volume de la séquence" onChange={(e) => { x.setMix("seq", +e.target.value / 100); redo(); }} /></label>
                : <Fade name={`${r.name} : dosage entre l'original et la machine`} right="Machine" value={x.mix[r.id]} set={(n) => { x.setMix(r.id, n); redo(); }} />}
            </section>
          ); })}
        </div>
        <Keep v={x} can={x.live && !!x.activeDeck()?.stemReady} redo={redo} tell={setSay} />
        <p role="status" className="min-h-[18px] text-[12px] text-ink">{say || x.status()}</p>
      </HwFrame>
    </div>
  );
}
