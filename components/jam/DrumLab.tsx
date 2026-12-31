"use client";
// Workbench of the drum machine: every tool that acts on the patterns.
import { useState, type CSSProperties } from "react";
import { HwButton } from "../hw/HwButton";
import { HwDial, HwGroup } from "../hw/HwFrame";
import { downloadBlob } from "@/lib/atelier/download";
import { DRUM_CHANNELS, type DrumChannelIdx, type DrumStep, type VstDrumInstance, type VoiceTool } from "@/lib/audio/vstDrumCore";
import { FILLS, WHENS, type FillKind, type When } from "@/lib/drumTools";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const RATES: [number, string][] = [[1, "1/16"], [2, "1/32"], [1.5, "Triolets"], [4, "1/64"]];
const SPEEDS: [0.5 | 1 | 2, string][] = [[0.5, "Demi-vitesse"], [1, "Vitesse normale"], [2, "Double vitesse"]];
const TOOLS: [VoiceTool, string, string][] = [
  ["left", "Avancer", "Tout un pas plus tôt"],
  ["right", "Retarder", "Tout un pas plus tard"],
  ["back", "À l'envers", "Lit la voix de la fin au début"],
  ["twice", "Deux fois plus vite", "Le motif de la voix en moitié moins de pas"],
  ["half", "Deux fois plus lent", "Le motif de la voix étiré sur deux fois plus de pas"],
  ["less", "Moins de coups", "Enlève un coup, les plus faibles d'abord"],
  ["more", "Plus de coups", "Ajoute un coup là où il manque"],
  ["human", "Humain", "Décale et adoucit un peu les coups"],
  ["straight", "Tout droit", "Remet chaque coup sur son pas"],
  ["clear", "Vider", "Efface la voix"],
];
const AUTOFILL: [0 | 4 | 8 | 16, string][] = [[0, "Jamais"], [4, "Toutes les 4 mesures"], [8, "Toutes les 8"], [16, "Toutes les 16"]];

export function DrumLab({ m, redo, tell }: { m: VstDrumInstance; redo: () => void; tell: (s: string) => void }) {
  const [voice, setVoice] = useState<DrumChannelIdx>(0);
  const [hits, setHits] = useState(4);
  const [turn, setTurn] = useState(0);
  const [rollAt, setRollAt] = useState(1);

  const curCh = DRUM_CHANNELS.find((c) => c.idx === voice) ?? DRUM_CHANNELS[0];
  const full = m.pats.map((p) => p.grid.some((row) => row.some((s) => s.level > 0)));
  // hold helpers: roll the voice while pressed, release on any end
  const rollOn = (ch: DrumChannelIdx) => { m.setRoll(ch, rollAt); if (!m.playing) tell("Lance le rythme pour entendre le roulement."); redo(); };
  const spread = (n: number, t: number) => { if (n === hits && t === turn) return; setHits(n); setTurn(t); m.euclid(voice, n, t); redo(); };
  const rollOff = () => { m.setRoll(null); redo(); };

  return (
    <div className="dr-lab">
      <HwGroup title="Motifs" note="Huit motifs. Clique pour écrire dedans, puis enchaîne-les.">
        <div className="dr-pats">
          {LETTERS.map((L, i) => {
            const on = m.cur === i;
            const live = m.head?.pat === i;
            return (
              <button key={L} type="button" className="dr-pat" title={`Motif ${L}`} aria-pressed={on} aria-label={`Motif ${L}, ${full[i] ? "écrit" : "vide"}`} data-full={full[i] ? "1" : undefined} data-live={live ? "1" : undefined} onClick={() => { m.select(i); redo(); }}>{L}</button>
            );
          })}
        </div>
        <div className="dr-line">
          <HwButton label="Copier vers le suivant" title="Copie le motif affiché dans le suivant, puis l'affiche" onClick={() => { const from = m.cur; const to = (from + 1) % 8; m.copyTo(to); m.select(to); tell(`Motif ${LETTERS[from]} copié en ${LETTERS[to]}.`); redo(); }} />
        </div>
        <div className="dr-chain-line">
          <span className="dr-lbl">Enchaînement</span>
          <ol className="dr-chain">
            {m.chain.length ? m.chain.map((n, k) => <li key={k}>{LETTERS[n]}</li>) : <li className="dr-chain-empty">Ajoute au moins deux motifs.</li>}
          </ol>
        </div>
        <div className="dr-line">
          <HwButton label={`Ajouter ${LETTERS[m.cur]}`} title="Ajoute le motif affiché à la fin de l'enchaînement" disabled={m.chain.length >= 16} onClick={() => { m.toggleChain(m.cur); redo(); }} />
          <HwButton label="Jouer l'enchaînement" on={m.chained} disabled={m.chain.length < 2} onClick={() => { m.setChained(!m.chained); redo(); }} />
          <HwButton label="Effacer" disabled={m.chain.length === 0} onClick={() => { m.clearChain(); redo(); }} />
        </div>
      </HwGroup>

      <HwGroup title="Cassures" note="Une cassure remplace la deuxième moitié de la mesure.">
        <div className="dr-line">
          {FILLS.map(([kind, label, hint]: [FillKind, string, string]) => (
            <HwButton key={kind} label={label} title={hint} on={m.fillKind === kind} onClick={() => { m.fill(kind); redo(); tell(`Cassure : ${label}.`); }} />
          ))}
        </div>
        <div className="dr-line" role="group" aria-label="Cassure automatique">
          {AUTOFILL.map(([n, label]) => (
            <HwButton key={n} label={label} on={m.autoFill === n} onClick={() => { Object.assign(m, { autoFill: n }); redo(); }} />
          ))}
        </div>
      </HwGroup>

      <HwGroup title="Roulement à tenir" note="Garde le doigt dessus : la voix roule tant que tu tiens.">
        <div className="dr-line" role="group" aria-label="Vitesse du roulement">
          {RATES.map(([d, label]) => (
            <HwButton key={d} label={label} on={rollAt === d} onClick={() => { setRollAt(d); }} />
          ))}
        </div>
        <div className="dr-holds">
          {DRUM_CHANNELS.map((c) => (
            <button
              key={c.idx}
              type="button"
              className="dr-hold"
              style={{ "--c": c.color, touchAction: "none" } as CSSProperties}
              title={c.name}
              aria-label={`Roulement ${c.name}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); rollOn(c.idx); }}
              onPointerUp={rollOff}
              onPointerCancel={rollOff}
              onLostPointerCapture={rollOff}
              onBlur={rollOff}
              onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); rollOn(c.idx); } }}
              onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); rollOff(); } }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </HwGroup>

      <HwGroup title="Une voix" note="Une voix plus courte que le motif tourne en décalé des autres.">
        <div className="dr-picks" role="group" aria-label="Quelle voix">
          {DRUM_CHANNELS.map((c) => (
            <button key={c.idx} type="button" className="dr-pick" title={c.name} aria-pressed={voice === c.idx} style={{ "--c": c.color } as CSSProperties} onClick={() => { setVoice(c.idx); redo(); }}>{c.short}</button>
          ))}
        </div>
        <div className="dr-line">
          {TOOLS.map(([k, label, hint]) => (
            <HwButton key={k} label={label} title={hint} onClick={() => { m.tool(voice, k); redo(); tell(`${label} : ${curCh.name}.`); }} />
          ))}
        </div>
        <div className="dr-line">
          <HwButton label="Copier la voix" title="Garde le motif de cette voix de côté" onClick={() => { m.copyRow(voice); redo(); tell(`Voix ${curCh.name} copiée.`); }} />
          <HwButton label="Coller la voix" title="Remplace le motif de cette voix par celui copié" disabled={!m.canPaste} onClick={() => { m.pasteRow(voice); redo(); tell(`Voix collée : ${curCh.name}.`); }} />
        </div>
        <div className="dr-line">
          <HwDial label="Coups répartis" size={44} color={curCh.color} min={0} max={16} detents={17} value={hits} fmt={(x) => String(Math.round(x))} onChange={(x) => spread(Math.round(x), turn)} />
          <HwDial label="Rotation" size={44} color={curCh.color} min={0} max={15} detents={16} value={turn} fmt={(x) => String(Math.round(x))} onChange={(x) => spread(hits, Math.round(x))} />
          <HwDial label="Longueur propre" size={44} color={curCh.color} min={0} max={32} detents={33} value={m.channels[voice].len} fmt={(x) => (Math.round(x) ? `${Math.round(x)} pas` : "du motif")} onChange={(x) => { m.setChannelParam(voice, { len: Math.round(x) }); redo(); }} />
        </div>
      </HwGroup>

      <HwGroup title="Jouer et écrire">
        <div className="dr-line">
          <HwButton label="Enregistrer mes frappes" title="Les pads et le clavier s'écrivent dans les pas pendant que le rythme tourne" on={m.rec} onClick={() => { Object.assign(m, { rec: !m.rec }); if (m.rec) tell(m.playing ? "Frappe : chaque coup s'écrit sur le pas le plus proche." : "Lance le rythme, puis frappe les pads."); redo(); }} />
          <HwButton label="Humaniser tout" title="Décale et adoucit un peu toutes les voix" onClick={() => { m.humaneAll(0.5); redo(); }} />
          <HwButton label="Tout recaler" title="Remet chaque coup exactement sur son pas" onClick={() => { m.humaneAll(0); redo(); }} />
          <HwButton label="Fichier MIDI" title="Le motif à l'écran, pour un autre logiciel" onClick={() => { downloadBlob(m.midi(), "batterie.mid"); tell("Le fichier MIDI est dans tes téléchargements."); }} />
        </div>
        <div className="dr-line" role="group" aria-label="Vitesse">{SPEEDS.map(([x, label]) => <HwButton key={x} label={label} on={m.speed === x} onClick={() => { Object.assign(m, { speed: x }); redo(); }} />)}</div>
        <div className="dr-line" role="group" aria-label="Mélanger avec un autre motif"><span className="dr-lbl">Mélanger avec</span>{LETTERS.map((L, n) => (n === m.cur ? null : <HwButton key={L} label={L} title={`Prend un coup sur deux environ dans le motif ${L}`} disabled={!full[n]} onClick={() => { m.mixWith(n, 0.5); redo(); tell(`Un peu du motif ${L} dans ${LETTERS[m.cur]}.`); }} />))}</div>
      </HwGroup>
    </div>
  );
}

const FORCE = ["silence", "faible", "normal", "fort"];
// one step, set to the hair
export function StepBench({ m, at, redo }: { m: VstDrumInstance; at: { ch: DrumChannelIdx; step: number }; redo: () => void }) {
  const s = m.grid[at.ch][at.step], c = DRUM_CHANNELS[at.ch], put = (p: Partial<DrumStep>) => { m.setStep(at.ch, at.step, p); redo(); };
  return (
    <div className="dr-bench" role="group" aria-label={`${c.name}, pas ${at.step + 1}`}>
      <b>{c.name}<br />pas {at.step + 1}</b>
      <HwDial label="Force" size={40} color={c.color} min={0} max={3} detents={4} value={s.level} fmt={(x) => FORCE[Math.round(x)]} onChange={(x) => put({ level: Math.round(x) as DrumStep["level"] })} />
      <HwDial label="Coups" size={40} color={c.color} min={1} max={4} detents={4} value={s.flam} fmt={(x) => String(Math.round(x))} onChange={(x) => put({ flam: Math.round(x) as DrumStep["flam"] })} />
      <HwDial label="Chance" size={40} color={c.color} min={5} max={100} value={s.prob} fmt={(x) => `${Math.round(x)} %`} onChange={(x) => put({ prob: Math.round(x) })} />
      <HwDial label="Hauteur" size={40} color={c.color} min={-12} max={12} detents={25} value={s.tune ?? 0} fmt={(x) => `${x > 0 ? "+" : ""}${Math.round(x)} demi-tons`} onChange={(x) => put({ tune: Math.round(x) })} />
      <HwDial label="Décalage" size={40} color={c.color} min={-0.45} max={0.45} value={s.shift ?? 0} fmt={(x) => (Math.abs(x) < 0.01 ? "sur le pas" : `${Math.round(Math.abs(x) * 100)} % ${x < 0 ? "avant" : "après"}`)} onChange={(x) => put({ shift: Math.abs(x) < 0.01 ? 0 : x })} />
      <label><span>Quand il joue</span><select className="vx-find" value={s.when ?? ""} onChange={(e) => put({ when: e.target.value as When })}>{WHENS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    </div>
  );
}
