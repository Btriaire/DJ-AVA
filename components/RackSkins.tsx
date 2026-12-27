"use client";
import { useEffect, useRef, useState } from "react";
import { SKINS, moduleDef, skinOf, type RackState } from "@/lib/moduleCatalog";
import { HwButton } from "./hw/HwButton";
import { HwKnob } from "./hw/HwKnob";

// The wardrobe of the rack: every skin shown on a small rack drawn with the real parts, for all the racks or for one module.
export function RackSkins({ rack, put, open, onClose }: { rack: RackState; put: (o: Partial<RackState>) => void; open: string[]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [who, setWho] = useState("");
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  const mine = who ? rack.skins[who] : undefined, worn = who ? (mine ?? "") : rack.skin;
  const choose = (id: string) => {
    if (!who) return put({ skin: id, skins: {} });
    const { [who]: _old, ...rest } = rack.skins; void _old;
    put({ skins: id === mine ? rest : { ...rest, [who]: id } });
  };
  return (
    <dialog ref={box} className="rs" aria-label="Skins des racks" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="rs-in">
        <header className="hw-plate">
          <h2>Skins des racks</h2>
          <label>Habiller <select className="prep-input px-2" value={who} onChange={(e) => setWho(e.target.value)}><option value="">tous les racks</option>{open.map((id) => <option key={id} value={id}>{moduleDef(id)?.name}</option>)}</select></label>
          <label><input type="checkbox" checked={rack.skinDecks} onChange={(e) => put({ skinDecks: e.target.checked })} /> Aussi les decks et la table</label>
          <button type="button" className="hw-btn ml-auto px-3" onClick={() => put({ skins: Object.fromEntries(open.map((id) => [id, SKINS[Math.floor(Math.random() * (SKINS.length - 1))].id])) })}>Au hasard</button>
          <button type="button" className="hw-btn px-3" onClick={onClose}>Fermer</button>
        </header>
        <p>{who ? `Seul ${moduleDef(who)?.name} change. Clique encore sur son skin pour qu'il reprenne celui du rack.` : "Le skin choisi s'applique tout de suite à tous les modules."}</p>
        <div className="rs-list">
          {SKINS.filter((k) => !who || k.id !== "melange").map((k) => (
            <div key={k.id} className="rs-card" data-worn={worn === k.id ? "" : undefined}>
              <div className="rs-show" aria-hidden inert>
                {(k.id === "melange" ? ["mix", "remix", "voix", "jouer"].map((g) => ({ mix: "gel", remix: "dance", voix: "jamvox", jouer: "acid" })[g]!).map((m) => skinOf({ skin: "melange", skins: {} }, m)) : [k.id === "technic" ? undefined : k.id]).map((s, j, l) => (
                  <div key={j} className="mr-mod" data-rs={s} style={{ ["--g" as string]: "oklch(0.8 0.1 70)" }}>
                    {l.length === 1 && <div className="mr-bar hw-plate"><b>{k.name}</b></div>}
                    <div className="hw-panel rs-face">{l.length === 1 ? <><HwKnob label="" value={0.7} min={0} max={1} size={44} quiet onChange={() => {}} /><HwKnob label="" value={0.3} min={0} max={1} size={44} quiet onChange={() => {}} /><HwButton label="Kick" on onClick={() => {}} /><HwButton label="Clap" onClick={() => {}} /></> : <HwKnob label="" value={0.6} min={0} max={1} size={30} quiet onChange={() => {}} />}</div>
                  </div>
                ))}
              </div>
              <button type="button" aria-pressed={worn === k.id} onClick={() => choose(k.id)}><strong>{k.name}</strong><span>{k.what}</span></button>
            </div>
          ))}
        </div>
      </div>
    </dialog>
  );
}
