"use client";

import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { tenebresStems } from "@/lib/audio/tenebresStems";
import { CATEGORIES, TONES, type DarkCategory } from "@/lib/tenebresStemBank";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwPad } from "../hw/HwPad";
import { HwGroup as Group } from "../hw/HwFrame";

// Libellés français des catégories de stems
const LABELS: Record<DarkCategory, string> = {
  impact: "Impact",
  basse: "Basse",
  voix: "Voix",
  nappe: "Nappe",
};

// Teintes des pastilles, une par catégorie
const HUES: Record<DarkCategory, number> = {
  impact: 20,
  basse: 260,
  voix: 330,
  nappe: 200,
};

// Le banc expose ses tonalités ; on garde le lien explicite avec elles
void TONES;

export function TenebresStemsTab({ engine }: { engine: DJEngine }) {
  // Le moteur partagé n'est pas sollicité par cet onglet
  void engine;

  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 400);
    return () => clearInterval(id);
  }, []);

  const m = tenebresStems(engine);
  const status = m.status();
  const bump = () => setTick((t) => t + 1);

  return (
    <section role="tabpanel" aria-label="Stems" className="flex flex-col gap-4">
      <Group
        title="Sons des stems"
        note="Chaque pastille joue une tranche du stem correspondant, assombrie et ralentie. Les stems exigent un morceau préparé dans Préparation."
      >
        {CATEGORIES.map((cat) => (
          <HwPad
            key={cat}
            label={LABELS[cat]}
            sub={m.available(cat) ? "stem prêt" : "stem absent"}
            hue={HUES[cat]}
            glow="off"
            playing={false}
            ariaLabel={`Jouer le stem ${LABELS[cat]}`}
            onDown={() => {
              m.play(cat);
              bump();
            }}
          />
        ))}
      </Group>

      <Group title="Platine">
        <HwLcd
         
          cols={20}
          label="Stems"
          lines={[
            status.deck ? `PLATINE ${status.deck}` : "AUCUNE PLATINE",
            status.stems.length ? status.stems.join(" ") : "AUCUN STEM PRÊT",
          ]}
        />
      </Group>

      <Group title="Réglages">
        <HwButton
          label="Arrêter"
          on={status.stems.length > 0}
          onClick={() => {
            m.stop();
            bump();
          }}
        />
      </Group>
    </section>
  );
}
