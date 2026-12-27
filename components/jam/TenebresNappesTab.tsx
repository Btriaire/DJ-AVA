"use client";

import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { tenebresNappes } from "@/lib/audio/tenebresNappes";
import { NAPPES, cutoffHz } from "@/lib/tenebresNappes";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwPad } from "../hw/HwPad";
import { HwGroup as Group, HwDial as Dial } from "../hw/HwFrame";

// Forme minimale attendue pour une entrée de NAPPES.
type NappeEntry = { id: string; label: string; hue: number; seconds?: number };

const nappes = NAPPES as unknown as readonly NappeEntry[];

// Durée affichée sous la pastille : mm:ss, ou "boucle" si la nappe tourne sans fin.
function subNappe(e: NappeEntry): string {
  const s = e.seconds;
  if (typeof s !== "number" || !Number.isFinite(s) || s <= 0) return "boucle";
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

function pct(v: number): string {
  return `${Math.round(v * 100)} %`;
}

export function TenebresNappesTab({ engine }: { engine: DJEngine }) {
  const [, setTick] = useState(0);
  const bump = () => setTick(n => n + 1);

  useEffect(() => {
    const id = setInterval(bump, 400);
    return () => clearInterval(id);
  }, []);

  const m = tenebresNappes(engine);

  const courant = m.currentId();
  const actif = m.playing();
  const courantLabel = nappes.find(n => n.id === courant)?.label ?? "Aucune";

  // Une même pastille lance ou coupe la nappe.
  const onPad = (id: string) => {
    if (courant === id && actif) m.stop();
    else void m.play(id);
    bump();
  };

  return (
    <section
      role="tabpanel"
      aria-label="Nappes"
      className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="grid gap-2.5">
        <Group title="Nappes" note="Une pastille lance la nappe ; la même pastille la coupe.">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {nappes.map(n => {
              const selection = courant === n.id;
              return (
                <HwPad
                  key={n.id}
                  label={n.label}
                  sub={subNappe(n)}
                  hue={n.hue}
                  glow={selection ? "hit" : "off"}
                  playing={selection && actif}
                  ariaLabel={`Nappe ${n.label}`}
                  onDown={() => onPad(n.id)}
                />
              );
            })}
          </div>
        </Group>

        <Group title="Son">
          <div className="grid gap-2 sm:grid-cols-2">
            <Dial
              label="Volume"
              skin="cream"
              value={m.s.volume}
              min={0}
              max={1}
              def={0.6}
              fmt={pct}
              onChange={v => {
                m.set({ volume: v });
                bump();
              }}
            />
            <Dial
              label="Fondu"
              skin="black"
              value={m.s.fadeSec}
              min={0}
              max={12}
              def={4}
              fmt={v => `${v.toFixed(1)} s`}
              onChange={v => {
                m.set({ fadeSec: v });
                bump();
              }}
            />
            <Dial
              label="Filtre"
              skin="chrome"
              value={m.s.cutoff}
              min={0}
              max={1}
              def={1}
              fmt={v => `${Math.round(cutoffHz(v))} Hz`}
              onChange={v => {
                m.set({ cutoff: v });
                bump();
              }}
            />
            <Dial
              label="Réverbe"
              skin="black"
              value={m.s.reverb}
              min={0}
              max={1}
              def={0.3}
              fmt={pct}
              onChange={v => {
                m.set({ reverb: v });
                bump();
              }}
            />
            <Dial
              label="Transposition"
              skin="cream"
              value={m.s.pitch}
              min={-12}
              max={12}
              def={0}
              fmt={v => {
                const d = Math.round(v);
                return d === 0 ? "0 dt" : `${d > 0 ? "+" : ""}${d} dt`;
              }}
              onChange={v => {
                m.set({ pitch: Math.round(v) });
                bump();
              }}
            />
          </div>
        </Group>
      </div>

      <div className="grid gap-2.5">
        <Group title="Enchaînement">
          <div className="grid gap-2 sm:grid-cols-2">
            <HwButton
              label="Boucle"
              on={m.s.loop}
              onClick={() => {
                m.set({ loop: !m.s.loop });
                bump();
              }}
            />
            <HwButton
              label="Enchaîner"
              on={m.s.chain}
              onClick={() => {
                m.set({ chain: !m.s.chain });
                bump();
              }}
            />
          </div>
          <Dial
            label="Durée"
            skin="chrome"
            value={m.s.chainSec}
            min={10}
            max={600}
            def={60}
            fmt={v => `${Math.round(v)} s`}
            onChange={v => {
              m.set({ chainSec: Math.round(v) });
              bump();
            }}
          />
        </Group>

        <Group title="Arrêt">
          <HwButton
            label="Arrêter"
            on={false}
            onClick={() => {
              m.stop();
              bump();
            }}
          />
        </Group>

        <HwLcd
         
          cols={20}
          label="Nappes"
          lines={[
            courantLabel,
            actif ? "En cours" : "Silence",
            `FILTRE ${Math.round(cutoffHz(m.s.cutoff))} Hz`,
          ]}
        />
      </div>
    </section>
  );
}
