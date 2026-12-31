"use client";
import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { GROUPS, MODULES, PICKED, SETUPS, findModules, stemsRequirement, type ModuleDef } from "@/lib/moduleCatalog";
import type { ModuleLayout } from "./useModules";
import "./moduleRack.css";

const WHERE = { rack: "", deck: "Sur chaque deck", mixer: "Dans le mixer", studio: "AVA Studio" };

// The chooser: ready-made layouts on top, then every module sorted by what one wants to do
export default memo(function ModulePicker({ layout, onClose }: { layout: ModuleLayout; onClose: () => void }) {
  const { modules: active, mine, canUndo, toggle: onToggle, apply: onSetup, load: onMine, save: onSave, remove: onDelete, undo: onUndo } = layout, { favs } = layout.rack.rack, onStar = layout.rack.star;
  const onGo = (id: string) => { onClose(); layout.go(id); };
  const box = useRef<HTMLDialogElement>(null), listBox = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(""), [pick, setPick] = useState("tous"), [name, setName] = useState("");
  useEffect(() => { const d = box.current; d?.showModal(); return () => d?.close(); }, []);
  const count = (f: (m: ModuleDef) => boolean) => PICKED.filter(f).length, on = (m: ModuleDef) => !!active[m.key];
  const filter = (m: ModuleDef) => pick === "tous" || (pick === "favoris" ? favs.includes(m.key) : pick === "ouverts" ? on(m) : pick === "stems" ? stemsRequirement(m.key) === "required" : m.group === pick);
  const found = findModules(q).filter((m) => q.trim() || filter(m)); // a search looks everywhere
  const sections = q.trim() ? [{ id: "q", label: `${found.length} résultat${found.length > 1 ? "s" : ""}`, hint: "", accent: "oklch(0.95 0.008 260)", mods: found }] : GROUPS.map((g) => ({ ...g, mods: found.filter((m) => m.group === g.id) })).filter((g) => g.mods.length);
  const choose = (id: string) => { setPick(id); setQ(""); listBox.current?.scrollTo(0, 0); };
  const side = (id: string, label: string, n: string, accent?: string) => <button key={id} type="button" aria-pressed={!q.trim() && pick === id} style={{ "--g": accent } as CSSProperties} onClick={() => choose(id)}>{label}<small title={accent && n ? "Modules ouverts" : undefined}>{n}</small></button>;

  return (
    <dialog ref={box} className="mp" aria-label="Modules" onClose={onClose} onMouseDown={(e) => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose(); } }}>
      <div className="mp-head hw-plate">
        <h2>Modules</h2>
        <input className="prep-input" type="search" autoFocus aria-label="Chercher un module" placeholder="Cherche un nom ou un usage : voix, écho, transition…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="mp-btn hw-btn" onClick={onClose}>Fermer</button>
      </div>
      <div className="mp-setups" role="group" aria-label="Dispositions toutes prêtes">
        {canUndo && <button type="button" className="mp-btn hw-btn" onClick={onUndo}>Revenir à avant</button>}
        {SETUPS.map((s) => <div key={s.id} className="mp-setup"><button type="button" title={s.open.length ? `Ouvre ${s.open.map((k) => MODULES.find((m) => m.key === k)?.name).join(", ")}, et ferme le reste` : "Ferme tous les modules"} onClick={() => onSetup(s.open)}><b>{s.name}</b><span>{s.what}</span></button></div>)}
        {mine.map((t) => <div key={t.id} className="mp-setup"><button type="button" title="Retrouver cette disposition" onClick={() => onMine(t)}><b>{t.name}</b><span>Ma disposition</span></button><button type="button" className="mp-del" aria-label={`Supprimer la disposition ${t.name}`} onClick={() => onDelete(t.id)}>Suppr.</button></div>)}
        <form className="mp-save" onSubmit={(e) => { e.preventDefault(); onSave(name); setName(""); }}>
          <input className="prep-input" aria-label="Nom de ma disposition" placeholder="Nom de ma disposition" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="mp-btn hw-btn">Garder celle-ci</button>
        </form>
      </div>
      <div className="mp-groups" role="group" aria-label="Trier les modules">
        {side("tous", "Tous", String(PICKED.length))}
        {side("ouverts", "Ouverts", String(count(on)))}
        {side("favoris", "Favoris", String(favs.length))}
        {side("stems", "Nécessite Stems", String(count((m) => stemsRequirement(m.key) === "required")), "oklch(0.80 0.16 55)")}
        {GROUPS.map((g) => { const n = count((m) => m.group === g.id && on(m)); return side(g.id, g.label, n ? String(n) : "", g.accent); })}
      </div>
      <div className="mp-list" ref={listBox}>
        {!found.length && <p className="mr-none">{q.trim() ? "Aucun module ne correspond." : pick === "favoris" ? "Clique l'étoile d'un module pour le retrouver ici." : "Aucun module ouvert."}</p>}
        {sections.map((g) => (
          <section key={g.id} style={{ "--g": g.accent } as CSSProperties}>
            <h3>{g.label}<small>{g.hint}</small></h3>
            <div className="mp-cards">
              {g.mods.map((m) => {
                const is = on(m), accent = GROUPS.find((x) => x.id === m.group)!.accent, fav = favs.includes(m.key), stemReq = stemsRequirement(m.key);
                return (
                  <div key={m.key} className="mp-card" data-on={is ? "" : undefined} data-stems={stemReq ?? undefined} style={{ "--g": accent } as CSSProperties}>
                    <button type="button" className="mp-toggle" aria-pressed={is} title={is ? "Fermer ce module" : "Ouvrir ce module"} onClick={() => onToggle(m.key)}>
                      <span className="mp-pic">
                        <img src={`/module-thumbs/${m.key}.jpg`} alt="" loading="lazy" decoding="async" draggable={false} />
                        {stemReq === "required" && <em className="mp-stem-tag" data-req>STEMS REQUIS</em>}
                        {stemReq === "enhanced" && <em className="mp-stem-tag">STEMS +</em>}
                      </span>
                      <span className="mp-txt"><b>{m.name}</b><span>{m.what}</span></span>
                    </button>
                    <button type="button" className="mp-star" aria-pressed={fav} aria-label={`${fav ? "Retirer des" : "Mettre en"} favoris : ${m.name}`} onClick={() => onStar(m.key)}><svg viewBox="0 0 20 20" aria-hidden><path d="M10 2l2.5 5.2 5.7.8-4.1 4 1 5.7L10 15l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg></button>
                    <div className="mp-foot"><i>{is ? `Ouvert${WHERE[m.place] ? ` · ${WHERE[m.place].toLowerCase()}` : ""}` : WHERE[m.place]}</i>{is && m.place === "rack" && <button type="button" aria-label={`Aller à ${m.name}`} onClick={() => onGo(m.key)}>Y aller</button>}</div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </dialog>
  );
}, (a, b) => a.layout.modules === b.layout.modules && a.layout.rack.rack === b.layout.rack.rack && a.layout.mine === b.layout.mine && a.layout.canUndo === b.layout.canUndo); // the page redraws 60 times a second while a song plays: the chooser only when a choice changes
