"use client";

import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { tenebresPeur } from "@/lib/audio/tenebresPeur";
import type { ScareKind } from "@/lib/tenebresPeur";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwPad } from "../hw/HwPad";
import { HwGroup as Group, HwDial as Dial } from "../hw/HwFrame";

// Sursauts déclenchables à la demande
const SCARES: ReadonlyArray<{ label: string; kind: ScareKind; hue: number }> = [
  { label: "Souffle", kind: "sursaut-souffle", hue: 275 },
  { label: "Cri", kind: "sursaut-cri", hue: 330 },
  { label: "Coup", kind: "sursaut-coup", hue: 20 },
];

export function TenebresPeurTab({ engine }: { engine: DJEngine }) {
  // Le moteur partagé n'est pas sollicité par cet onglet
  void engine;

  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 400);
    return () => clearInterval(id);
  }, []);

  const m = tenebresPeur(engine);
  const s = m.s;
  const running = m.running();

  return (
    <section role="tabpanel" aria-label="Peur" className="flex flex-col gap-4">
      <Group
        title="Tension"
        note="Plus la tension monte, plus le cœur s'accélère et les sursauts se rapprochent."
      >
        <Dial
          label="Tension"
          skin="black"
          value={s.tension}
          min={0}
          max={1}
          def={0.3}
          fmt={(v) => `${Math.round(v * 100)} %`}
          onChange={(v) => m.set({ tension: v })}
        />
      </Group>

      <Group title="Couches">
        <HwButton label="Cœur" on={s.heart} onClick={() => m.set({ heart: !s.heart })} />
        <HwButton label="Infrasons" on={s.infra} onClick={() => m.set({ infra: !s.infra })} />
        <HwButton label="Cloches" on={s.bells} onClick={() => m.set({ bells: !s.bells })} />
        <HwButton
          label="Chuchotis"
          on={s.whispers}
          onClick={() => m.set({ whispers: !s.whispers })}
        />
        <HwButton label="Sursauts" on={s.scares} onClick={() => m.set({ scares: !s.scares })} />
        <HwButton label="Auto" on={s.auto} onClick={() => m.set({ auto: !s.auto })} />
        <Dial
          label="Niveau"
          skin="chrome"
          value={s.level}
          min={0}
          max={1}
          def={0.8}
          fmt={(v) => `${Math.round(v * 100)} %`}
          onChange={(v) => m.set({ level: v })}
        />
      </Group>

      <Group title="Lancer">
        <HwButton
          label={running ? "Arrêter" : "Démarrer"}
          on={running}
          onClick={() => {
            if (running) m.stop();
            else m.start();
          }}
        />
        {SCARES.map((p) => (
          <HwPad
            key={p.kind}
            label={p.label}
            sub="sursaut"
            hue={p.hue}
            glow="off"
            playing={false}
            ariaLabel={`Déclencher le sursaut ${p.label}`}
            onDown={() => m.scare(p.kind)}
          />
        ))}
      </Group>

      <HwLcd
       
        cols={20}
        label="Peur"
        lines={[running ? "EN COURS" : "SILENCE", `TENSION ${Math.round(s.tension * 100)} %`]}
      />
    </section>
  );
}
