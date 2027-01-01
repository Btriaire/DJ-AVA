"use client";
// Client view of a synthesized sample desk; all logic lives in useSample.
import { useState } from "react";
import type { VstInstance } from "@/lib/audio/vstCore";
import type { Recipe } from "@/lib/keptSounds";
import { WaveEditor } from "../atelier/WaveEditor";
import { HwButton } from "../hw/HwButton";
import { useSample, OPS, noteFr } from "./useSample";
import "./sampleDesk.css";

export function SampleDesk({ v, redo, tell, changed }: { v: VstInstance; redo: () => void; tell: (s: string) => void; changed?: (r: Recipe | undefined) => void }) {
  const d = useSample(v, redo, tell, changed);
  const [tab, setTab] = useState(0);
  const [keepOpen, setKeepOpen] = useState(false);
  const [keepName, setKeepName] = useState("");
  const dur = d.buf?.duration ?? 0;
  const [view, setView] = useState<{ a: number; b: number } | null>(null);
  const [seenDur, setSeenDur] = useState(dur);
  if (seenDur !== dur) {
    setSeenDur(dur);
    setView(null);
  }
  const busy = d.busy.length > 0;
  const has = d.buf !== null;
  const group = OPS[tab] ?? OPS[0];
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  const hasFiles = (dt: DataTransfer | null) => !!dt && dt.types.includes("Files");

  const setSpan = (a0: number, b0: number) => {
    if (!has) return;
    const a = clamp(Math.min(a0, b0), 0, dur);
    const b = clamp(Math.max(a0, b0), 0, dur);
    if (b - a <= 0.0001) return;
    if (b - a >= dur - 0.001) setView(null);
    else setView({ a, b });
  };

  const zoomBy = (f: number) => {
    if (!has) return;
    const cur = view ?? { a: 0, b: dur };
    const mid = (cur.a + cur.b) / 2;
    const halfMin = Math.min(dur / 2, Math.max(0.0025, dur / 2000));
    let half = ((cur.b - cur.a) / 2) * f;
    half = Math.max(halfMin, Math.min(dur / 2, half));
    let a = mid - half;
    let b = mid + half;
    if (a < 0) {
      b -= a;
      a = 0;
    }
    if (b > dur) {
      a -= b - dur;
      b = dur;
    }
    a = clamp(a, 0, dur);
    b = clamp(b, 0, dur);
    if (b - a >= dur - 0.001) setView(null);
    else setView({ a, b });
  };

  const zoomSel = () => {
    if (!d.sel) return;
    setSpan(d.sel.a, d.sel.b);
  };

  const setSelEdge = (edge: "a" | "b", raw: string) => {
    if (!has || raw.trim() === "") return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const v0 = clamp(n, 0, dur);
    const a = edge === "a" ? v0 : (d.sel?.a ?? 0);
    const b = edge === "b" ? v0 : (d.sel?.b ?? dur);
    d.setSel(a <= b ? { a, b } : { a: b, b: a });
  };

  const selA = d.sel ? d.sel.a : 0;
  const selB = d.sel ? d.sel.b : dur;

  return (
    <section
      className="sd hw-group"
      aria-label="Échantillon"
      onDragOver={(e) => {
        if (!hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        if (!hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        e.stopPropagation();
        const f = e.dataTransfer.files.item(0);
        if (!f) return;
        const n = f.name.toLowerCase();
        if (n.endsWith(".mid") || n.endsWith(".midi")) return;
        d.load(f);
      }}
    >
      <div className="sd-top">
        <strong>{d.name}</strong>
        <small>
          {d.own ? "Échantillon de ce synthé" : "La note du synthé, enregistrée pour toi : la première retouche la met à la place des oscillateurs"}
        </small>
        <button type="button" className="hw-btn hw-go px-4" aria-pressed={d.hearing} onClick={() => d.hear()} disabled={!has && !d.hearing} title={d.hearing ? "Arrêter l'écoute" : "Écouter l'échantillon"}>
          {d.hearing ? "Stop" : "Écouter"}
        </button>
        <HwButton label="Annuler" onClick={() => d.undo()} disabled={!d.canUndo || busy} />
        <HwButton label="Rétablir" onClick={() => d.again()} disabled={!d.canRedo || busy} />
        <HwButton label="Revenir à l'original" onClick={() => d.home()} disabled={!d.canUndo || busy} />
        <label className="hw-btn sd-open">
          Ouvrir un fichier audio
          <input
            className="sd-file"
            type="file"
            accept="audio/*"
            disabled={busy}
            onChange={(e) => {
              const f = e.currentTarget.files?.item(0) ?? null;
              e.currentTarget.value = "";
              if (f) d.load(f);
            }}
          />
        </label>
        <HwButton label="Exporter en WAV" onClick={() => d.save()} disabled={!has || busy} />
        <HwButton label="Garder ce son" onClick={() => setKeepOpen((o) => !o)} disabled={!has || busy} />
      </div>

      {keepOpen && (
        <form
          className="sd-keep"
          onSubmit={(e) => {
            e.preventDefault();
            const n = keepName.trim();
            if (!n) return;
            d.keep(n);
            setKeepOpen(false);
            setKeepName("");
          }}
        >
          <input
            className="vx-find"
            type="text"
            maxLength={40}
            value={keepName}
            onChange={(e) => setKeepName(e.currentTarget.value)}
            placeholder="Nom du son"
            aria-label="Nom du son"
            required
          />
          <button type="submit" className="hw-btn" disabled={busy || !has}>
            Garder
          </button>
        </form>
      )}

      {d.zones.length > 1 && (
        <div className="sd-zones" role="group" aria-label="Notes de l'instrument">
          {d.zones.map((z, i) => (
            <button type="button" key={`${z}-${i}`} className="hw-btn sd-zone" aria-pressed={d.zone === i} onClick={() => d.setZone(i)}>
              {z}
            </button>
          ))}
          <HwButton label="Toutes les notes" on={d.all} onClick={() => d.setAll(!d.all)} />
        </div>
      )}

      <div className="sd-wave">
        {d.buf ? (
          <WaveEditor
            buf={d.buf}
            sel={d.sel}
            onSel={d.setSel}
            playhead={d.playhead}
            marks={d.marks}
            part={d.loop}
            view={view}
            color="var(--sk-led)"
            height={150}
            label={d.name || "Échantillon"}
          />
        ) : (
          <div className="sd-blank" style={{ height: 150 }} role="img" aria-label="Aucun échantillon">
            {d.busy || "Aucun échantillon"}
          </div>
        )}
      </div>

      <div className="sd-pos">
        <HwButton label="Tout" onClick={() => d.setSel({ a: 0, b: dur })} disabled={!has} />
        <HwButton label="Zoom sur la sélection" onClick={zoomSel} disabled={!has || !d.sel} />
        <HwButton label="Zoom +" onClick={() => zoomBy(0.5)} disabled={!has} />
        <HwButton label="Zoom −" onClick={() => zoomBy(2)} disabled={!has} />
        <HwButton label="Tout voir" onClick={() => setView(null)} disabled={!has || view === null} />
        <label>
          De
          <input
            type="number"
            step={0.01}
            min={0}
            max={dur}
            value={+selA.toFixed(3)}
            disabled={!has}
            onChange={(e) => setSelEdge("a", e.currentTarget.value)}
          />
        </label>
        <label>
          À
          <input
            type="number"
            step={0.01}
            min={0}
            max={dur}
            value={+selB.toFixed(3)}
            disabled={!has}
            onChange={(e) => setSelEdge("b", e.currentTarget.value)}
          />
        </label>
        <span className="sd-dur">{dur.toFixed(2)} s</span>
        <span className="sd-note" title="La touche qui joue le son à sa vraie hauteur">
          <button type="button" className="hw-btn sd-step" onClick={() => d.setRoot(d.root - 1)} disabled={!has} aria-label="Note précédente">
            −
          </button>
          <span>Note : {noteFr(d.root)}</span>
          <button type="button" className="hw-btn sd-step" onClick={() => d.setRoot(d.root + 1)} disabled={!has} aria-label="Note suivante">
            +
          </button>
        </span>
      </div>

      <div className="sd-tabs prep-seg" role="group" aria-label="Retouches">
        {OPS.map((g, i) => (
          <button type="button" key={g.id} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {g.label}
          </button>
        ))}
      </div>

      {group && (
        <>
          <p className="sd-say">{group.say}</p>
          <div className="sd-ops">
            {group.ops.map(([id, label, title]) => (
              <button key={id} type="button" className="hw-btn" title={title} disabled={busy || !has || (id === "paste" && !d.clip)} onClick={() => void d.run(id)}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      <p className="sd-stat" role="status">
        {d.busy}
      </p>
    </section>
  );
}
