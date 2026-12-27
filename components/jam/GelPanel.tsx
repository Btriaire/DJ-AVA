"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { SOURCES, SPANS, gel } from "@/lib/audio/gel";
import { leadSide, otherOf, type SideId } from "@/lib/audio/copilot";
import { ENTERS, LEAVES } from "@/lib/gelMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";
import "./github.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function GelPanel({ engine }: { engine: DJEngine }) {
  const m = gel(engine);
  const [, setN] = useState(0);
  const [pick, setPick] = useState<SideId | null>(null);
  const bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 100); return () => clearInterval(id); }, []);
  const put = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  const lead = leadSide(engine), side = pick ?? lead, p = m.pass, making = m.busy.has(4), why = m.why();
  const step = !p ? "" : p.k < LEAVES ? "Le morceau s'efface dans la nappe" : p.k < ENTERS ? (p.semis ? `La nappe glisse de ${p.semis > 0 ? "+" : ""}${p.semis} demi-tons` : "La nappe tient la salle") : `Le deck ${p.to} est parti`;
  return (
    <HwFrame label="Gel">
      <HwTop title="Gel"><span className="text-[12px] text-soft">L&apos;instant que tu entends devient une nappe qui ne finit jamais</span></HwTop>
      <div className="gel-pads">
        {m.clouds.slice(0, 4).map((c, i) => (
          <div key={i}>
            <button type="button" className="hw-pad gel-pad" aria-pressed={m.on(i)} data-full={c ? "" : undefined} disabled={m.busy.has(i)} onClick={() => void m.press(i, side)}>
              <strong>{m.busy.has(i) ? "Je gèle…" : c ? (m.on(i) ? "Joue" : "Prête") : "Geler"}</strong><span>{c ? c.name : `Prend le deck ${side} maintenant`}</span>
            </button>
            {c && <button type="button" className="hw-btn gel-x" aria-label={`Vider la nappe ${i + 1}`} onClick={() => { m.empty(i); bump(); }}>Vider</button>}
          </div>
        ))}
      </div>
      <div role="status" className="min-h-[18px] text-[12px] text-warn">{m.message}</div>
      <div className="duo flex flex-wrap items-center gap-3">
        <button type="button" className="hw-go duo-go" aria-pressed={!!p} disabled={making || (!p && !!why)} onClick={() => { if (p) m.cancel(); else void m.cross(); bump(); }}>
          {p && <i className="gel-run" style={{ width: `${p.k * 100}%` }} />}
          <strong>{making ? "Je prépare la nappe…" : p ? `Vers le deck ${p.to} : ${Math.round(p.k * 100)} %` : `Passer au deck ${otherOf(lead)} par le gel`}</strong><span>{p ? `${step}. Clique pour arrêter la nappe` : "Pour deux morceaux qui ne vont ni en tempo ni en tonalité"}</span>
        </button>
        <span className="text-[12px] text-ink">{!p && !making ? why : ""}</span>
      </div>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
        <HwGroup title="Quoi geler" note={m.mode === "geler" ? "Un instant, tenu sans fin." : "Les 2 dernières mesures, ralenties : ça bouge encore."}>
          <HwButton label="Un instant" on={m.mode === "geler"} onClick={() => put({ mode: "geler" })} /><HwButton label="Un passage étiré" on={m.mode === "etirer"} onClick={() => put({ mode: "etirer" })} />
          {(["A", "B"] as const).map((s) => <HwButton key={s} label={`Deck ${s}`} on={side === s} onClick={() => setPick(pick === s ? null : s)} />)}
        </HwGroup>
        <HwGroup title="Dans quel son" note="La batterie gelée devient du souffle : prépare les stems pour l'enlever.">{SOURCES.map(([id, name]) => <HwButton key={id} label={name} on={m.source === id} onClick={() => put({ source: id })} />)}</HwGroup>
        <HwGroup title="Couleur">
          <HwDial label="Volume" size={50} value={m.level} def={0.8} fmt={pct} onChange={(v) => put({ level: v })} />
          <HwDial label="Clarté" size={50} value={m.tone} def={0.75} fmt={pct} onChange={(v) => put({ tone: v })} />
          <HwDial label="Octave" size={50} value={m.octave} def={0.25} fmt={pct} onChange={(v) => put({ octave: v })} />
          <HwDial label="Ton" size={50} value={m.tune} min={-12} max={12} def={0} detents={25} fmt={(v) => `${v > 0 ? "+" : ""}${Math.round(v)}`} onChange={(v) => put({ tune: Math.round(v) })} />
        </HwGroup>
        <HwGroup title="Le passage" note={`${m.span} secondes`}>{SPANS.map(([v, name]) => <HwButton key={v} label={name} on={m.span === v} disabled={!!p} onClick={() => put({ span: v })} />)}<HwButton label="Glisser vers la tonalité" on={m.slide} title="La nappe change doucement de hauteur pour arriver dans la tonalité du morceau suivant" onClick={() => put({ slide: !m.slide })} /></HwGroup>
      </div>
    </HwFrame>
  );
}
