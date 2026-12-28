"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { accentOf, fullRows, isWide, moduleDef, shown, skinOf, stemsRequirement } from "@/lib/moduleCatalog";
import type { RackControl } from "./useRack";
import { ModuleHelp } from "./ModuleHelp";
import { RackSkins } from "./RackSkins";
import "./moduleRack.css";
import "./rackSkins.css";

// The rack under the decks: a bar with every open module, then the modules themselves, each with its handle.
// A folded module stays mounted and keeps playing: it only leaves the page.
export function ModuleRack({ nodes, control, onClose, onAdd, top }: { nodes: Record<string, ReactNode>; control: RackControl; onClose: (id: string) => void; onAdd: () => void; top?: (visible: string[]) => ReactNode }) {
  const { rack, put, fold, goTo, grip, drag } = control, open = (id: string) => !!nodes[id];
  const all = rack.order.filter(open), seen = shown(rack, open), full = fullRows(rack, seen), key = seen.join();
  const [skins, setSkins] = useState(false), [here, setHere] = useState(""), bar = useRef<HTMLDivElement>(null), at = rack.single ? seen[0] : here;
  useEffect(() => { const b = bar.current, c = b?.querySelector<HTMLElement>("[aria-current]"); if (b && c) b.scrollLeft = c.offsetLeft - b.offsetLeft - (b.clientWidth - c.offsetWidth) / 2; }, [at]); // the bar follows the page
  useEffect(() => {
    const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setHere(e.target.id.slice(4)); }), { rootMargin: "-20% 0px -70% 0px" });
    key.split(",").forEach((id) => { const el = document.getElementById(`mod-${id}`); if (el) o.observe(el); });
    return () => o.disconnect();
  }, [key]);

  return (
    <>
      <nav className="mr-nav" aria-label="Modules ouverts">
        <div className="mr-chips" ref={bar}>
          {all.map((id) => {
            const hid = !seen.includes(id);
            return <button key={id} type="button" className={`mr-chip hw-btn ${!hid && (rack.single || here === id) ? "hw-btn-on" : ""}`} data-hid={hid ? "" : undefined} aria-current={!hid && (rack.single || here === id) ? "true" : undefined} style={{ "--g": accentOf(id) } as CSSProperties} title={hid ? `Afficher ${moduleDef(id)?.name}` : `Aller à ${moduleDef(id)?.name}`} onClick={() => goTo(id)}>{moduleDef(id)?.name}</button>;
          })}
          {!all.length && <span className="mr-none">Aucun module ouvert.</span>}
        </div>
        <div className="mr-tools">
          {all.length > 1 && <button type="button" className={`hw-btn ${rack.single ? "hw-btn-on" : ""}`} aria-pressed={rack.single} title="N'afficher qu'un module, et passer de l'un à l'autre avec la barre" onClick={() => put({ single: !rack.single, focus: seen.includes(here) ? here : seen[0] ?? "" })}>Un à la fois</button>}
          {all.length > 1 && !rack.single && <button type="button" className="hw-btn" title="Les modules réduits continuent de jouer" onClick={() => put({ folded: seen.length ? all : [] })}>{seen.length ? "Tout réduire" : "Tout afficher"}</button>}
          <button type="button" className="hw-btn" onClick={() => setSkins(true)}>Skins</button>
          <button type="button" className="hw-go" onClick={onAdd}>Ajouter un module</button>
        </div>
      </nav>
      {skins && <RackSkins rack={rack} put={put} open={all} onClose={() => setSkins(false)} />}
      {top?.(seen)}
      <div className="mr-grid">
        {all.map((id) => {
          const d = moduleDef(id), hid = !seen.includes(id), wide = isWide(rack, id), stemReq = stemsRequirement(id);
          return (
            <div key={id} id={`mod-${id}`} data-rackmod={id} data-rs={skinOf(rack, id)} hidden={hid} className="mr-mod" data-full={full.has(id) ? "" : undefined} data-drag={drag?.id === id ? "" : undefined} data-over={drag?.over === id ? "" : undefined} style={{ "--g": accentOf(id) } as CSSProperties}>
              <header className="mr-bar hw-plate">
                <button type="button" className="mr-grip" {...grip(id, open)} title="Glisse sur un autre module pour prendre sa place, ou flèches du clavier" aria-label={`Déplacer ${d?.name}`}>
                  <svg viewBox="0 0 10 16" aria-hidden><path d="M2 2h2v2H2zM6 2h2v2H6zM2 7h2v2H2zM6 7h2v2H6zM2 12h2v2H2zM6 12h2v2H6z" fill="currentColor" /></svg>
                  <b>{d?.name}</b>
                  {stemReq === "required" && <em className="mr-stem-pill" data-req title="Ce module nécessite la séparation des stems du morceau">STEMS REQUIS</em>}
                  {stemReq === "enhanced" && <em className="mr-stem-pill" title="Ce module exploite les stems lorsqu'ils sont préparés">STEMS +</em>}
                  <span>{d?.what}</span>
                </button>
                <ModuleHelp id={id} inline />
                <button type="button" className="mr-wide hw-btn" aria-pressed={wide} title={wide ? "Le mettre à côté d'un autre module" : "Lui donner toute la largeur"} onClick={() => put((s) => ({ wide: { ...s.wide, [id]: !wide } }))}>{wide ? "Demi-largeur" : "Pleine largeur"}</button>
                {!rack.single && <button type="button" className="hw-btn" title="Le ranger dans la barre : il continue de jouer" onClick={() => fold(id, true)}>Réduire</button>}
                <button type="button" className="hw-btn" title="Fermer ce module : il se tait" aria-label={`Fermer ${d?.name}`} onClick={() => onClose(id)}>Fermer</button>
              </header>
              <div className="mr-body @container">{nodes[id]}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
