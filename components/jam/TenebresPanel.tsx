"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { tenebres } from "@/lib/audio/tenebres";
import { THUNDERS, TENEBRES_PRESETS, type ThunderKind } from "@/lib/tenebresBank";
import { ROOM_CHOICES, SOURCE_CHOICES } from "@/lib/tenebresOptions";
import { VOICES } from "@/lib/tenebresVoices";
import { PIPE_TUNES, isPipeBank } from "@/lib/tenebresPipes";
import { CORNEMUSE_BANKS } from "@/lib/audio/tenebresCornemuse";
import { BASS_VOICES } from "@/lib/tenebresBass";
import { MARCH_PATTERNS } from "@/lib/tenebresMarch";
import { HwSeg } from "../hw/HwSeg";
import { setRoutesFor, hasRoutesFor } from "../RhythmLinks";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { HwPad } from "../hw/HwPad";
import { HwFrame, HwTop, HwGroup as Group, HwDial as Dial, HwArrow, HwCrt, HwTabs } from "../hw/HwFrame";
import { JamHelp } from "./JamHelp";
import { TenebresNappesTab } from "./TenebresNappesTab";
import { TenebresPeurTab } from "./TenebresPeurTab";
import { TenebresStemsTab } from "./TenebresStemsTab";

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

function distanceText(value: number) {
  const zone = value < 0.15 ? "proche" : value < 0.6 ? "moyen" : "loin";
  return `${zone} ${pct(value)}`;
}



export function TenebresPanel({ engine }: { engine: DJEngine }) {
  const m = tenebres(engine);
  const [, setTick] = useState(0);
  const [tab, setTab] = useState("orage");

  const bump = () => setTick((n) => n + 1);

  useEffect(() => {
    const id = setInterval(() => bump(), 400);
    return () => clearInterval(id);
  }, []);

  const presetIndex = TENEBRES_PRESETS.findIndex((p) => p.id === m.preset);
  const preset = presetIndex >= 0 ? TENEBRES_PRESETS[presetIndex] : null;
  const presetLine1 = preset
    ? `${String(presetIndex + 1).padStart(2, "0")} ${preset.label.toUpperCase()}`
    : "-- PERSO";
  const presetLine2 = preset ? preset.hint.slice(0, 24) : "réglage à toi";

  const goPreset = (delta: number) => {
    const total = TENEBRES_PRESETS.length;
    const current = TENEBRES_PRESETS.findIndex((p) => p.id === m.preset);
    const next =
      current < 0
        ? delta > 0
          ? 0
          : total - 1
        : (current + delta + total) % total;
    m.usePreset(TENEBRES_PRESETS[next].id);
    bump();
  };

  const lastKind = m.lastKindPlayed();
  const lastThunder = lastKind
    ? THUNDERS.find((t) => t.id === lastKind)
    : null;
  const lastLabel = lastThunder ? lastThunder.label.toUpperCase() : "AUCUN COUP";
  const nextAuto = m.nextAutoIn();
  const nextAutoText =
    nextAuto === null ? "EN ATTENTE" : `${Math.ceil(nextAuto)} S`;
  const autoText = m.s.autoStorm
    ? `ORAGE AUTO : PROCHAIN COUP DANS ${nextAutoText}`
    : "ORAGE AUTO : COUPE";

  return (
<HwFrame label="Ténébreux">
      <HwTop title="Ténébreux">
        <div className="flex items-center gap-1.5" role="group" aria-label="Ambiance">
          <HwArrow dir={-1} label="Ambiance précédente" onClick={() => goPreset(-1)} />
          <HwLcd lines={[presetLine1, presetLine2]} cols={24} label="Ambiance" />
          <HwArrow dir={1} label="Ambiance suivante" onClick={() => goPreset(1)} />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <HwButton
            label="Silence"
            onClick={() => {
              m.stopAll();
              bump();
            }}
          />
          <HwButton
            label="RAZ"
            onClick={() => {
              m.reset();
              bump();
            }}
          />
        </div>
      </HwTop>

      <JamHelp>
        {"Quatre onglets : Orage propose cinq tonnerres en plusieurs versions, jamais la même deux fois de suite, et la distance les rend plus sourds, réverbérés et en retard, avec l'orage auto ; Basse réunit cinq voix graves reliées à la basse du morceau via « Lier à la basse du morceau », les notes du clavier et des liaisons rythmiques à activer ; Marche offre quatre cadences synthétisées avec Démarrer/Arrêter, tempo et « Suivre le morceau » pour caler le tempo ; Voix rassemble chants, cris, hurlements, foule et angoisse, avec « Cris auto ». Les sons sont des enregistrements libres lorsqu'ils sont présents, sinon des sons synthétisés."}
      </JamHelp>

      <HwCrt height={74}>
        <div className="font-mono text-[11px] uppercase">
          ORAGE : {lastLabel} · {m.playing()} EN COURS
        </div>
        <>
          <div className="font-mono text-[11px] uppercase">
            {autoText}
          </div>
          <div className="font-mono text-[11px] uppercase">
            {`VRAIS SONS : ${m.realCount() + m.voiceCount()} SUR 11`}
          </div>
        </>
      </HwCrt>

      <HwTabs
        label="Pages de Ténébreux"
        tabs={[
          ["orage", "Orage"],
          ["basse", "Basse"],
          ["marche", "Marche"],
["voix", "Voix"],
          ["cornemuse", "Cornemuse"],
          ["nappes", "Nappes"],
          ["stems", "Stems"],
          ["peur", "Peur"],
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "orage" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Group title="Lancer un tonnerre">
            <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5">
              {THUNDERS.map((t, index) => {
                const active = m.lastKindPlayed() === t.id;
                return (
                  <HwPad
                    key={t.id}
                    label={t.label}
                    sub={`${t.variants} versions`}
                    hue={25 + 12 * index}
                    glow={active ? "hit" : "off"}
                    playing={active && m.playing() > 0}
                    ariaLabel={`Lancer ${t.label}`}
                    onDown={() => {
                      m.trigger(t.id as ThunderKind);
                      bump();
                    }}
                  />
                );
              })}
            </div>
          </Group>

          <Group title="Son" note={ROOM_CHOICES.find((r) => r.id === m.o.room)?.hint}>
            <div className="flex w-full flex-col gap-2">
              <HwSeg
                label="Source"
                value={m.o.source}
                options={SOURCE_CHOICES.map((c) => [c.id, c.label] as const)}
                onChange={(id) => { m.setOptions({ source: id }); bump(); }}
              />
              <HwSeg
                label="Salle"
                value={m.o.room}
                options={ROOM_CHOICES.map((c) => [c.id, c.label] as const)}
                onChange={(id) => { m.setOptions({ room: id }); bump(); }}
              />
            </div>
            <Dial
              label="Variation"
              skin="cream"
              value={m.o.vary}
              min={0}
              max={1}
              def={0.5}
              fmt={pct}
              onChange={(v) => { m.setOptions({ vary: v }); bump(); }}
            />
          </Group>
          <Group title="Ciel">
            <div className="flex flex-wrap items-end gap-4">
              <Dial
                skin="red"
                value={m.s.level}
                min={0}
                max={1}
                def={0.8}
                fmt={(v) => pct(v)}
                onChange={(v) => {
                  m.set({ level: v });
                  bump();
                }}
                label="Niveau"
              />
              <Dial
                skin="black"
                value={m.s.distance}
                min={0}
                max={1}
                def={0.3}
                fmt={(v) => distanceText(v)}
                onChange={(v) => {
                  m.set({ distance: v });
                  bump();
                }}
                label="Distance"
              />
              <Dial
                skin="cream"
                value={m.s.intensity}
                min={0}
                max={1}
                def={0.7}
                fmt={(v) => pct(v)}
                onChange={(v) => {
                  m.set({ intensity: v });
                  bump();
                }}
                label="Intensité"
              />
              <Dial
                skin="black"
                value={m.s.rain}
                min={0}
                max={1}
                def={0}
                fmt={(v) => pct(v)}
                onChange={(v) => {
                  m.set({ rain: v });
                  bump();
                }}
                label="Pluie"
              />
              <div className="flex items-end">
                <HwButton
                  label="Orage auto"
                  on={m.s.autoStorm}
                  onClick={() => {
                    m.set({ autoStorm: !m.s.autoStorm });
                    bump();
                  }}
                />
              </div>
              <Dial
                skin="chrome"
                value={m.s.autoEverySec}
                min={5}
                max={120}
                def={20}
                fmt={(v) => `${Math.round(v)} s`}
                onChange={(v) => {
                  m.set({ autoEverySec: Math.round(v) });
                  bump();
                }}
                label="Fréquence"
              />
            </div>
          </Group>
        </div>
      )}

      {tab === "basse" && (
        <div
          role="tabpanel"
          aria-label="Basse"
          className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
        >
          <Group
            title="Caractère"
            note={BASS_VOICES.find((x) => x.id === m.b.voice)?.hint}
          >
            <div className="flex w-full flex-col gap-2">
              <HwSeg
                label="Voix grave"
                value={m.b.voice}
                options={BASS_VOICES.map((x) => [x.id, x.label] as const)}
                onChange={(id) => {
                  m.setBass({ voice: id });
                  bump();
                }}
              />
              <div className="grid w-full grid-cols-4 gap-2 sm:grid-cols-8">
                {[
                  { midi: 28, nom: "Mi" },
                  { midi: 31, nom: "Sol" },
                  { midi: 33, nom: "La" },
                  { midi: 36, nom: "Do" },
                  { midi: 38, nom: "Ré" },
                  { midi: 40, nom: "Mi" },
                  { midi: 43, nom: "Sol" },
                  { midi: 45, nom: "La" },
                ].map((n) => (
                  <HwPad
                    key={n.midi}
                    label={n.nom}
                    sub="grave"
                    hue={10}
                    glow="off"
                    ariaLabel={`Jouer la note ${n.nom}`}
                    onDown={() => {
                      m.playBass(n.midi, 0.9, 0.9);
                      bump();
                    }}
                  />
                ))}
              </div>
            </div>
          </Group>
          <Group
            title="Son et liaison"
            note="La basse du morceau (détectée dans ses stems) joue cette voix grave, tant que les liaisons rythmiques sont actives."
          >
            <div className="flex w-full flex-wrap items-end gap-2">
              <Dial
                label="Octave"
                skin="black"
                value={m.b.octave}
                min={-2}
                max={0}
                def={0}
                detents={3}
                fmt={(v) => `${Math.round(v)} oct`}
                onChange={(v) => {
                  m.setBass({ octave: Math.round(v) });
                  bump();
                }}
              />
              <Dial
                label="Rugosité"
                skin="red"
                value={m.b.roughness}
                min={0}
                max={1}
                def={0.5}
                fmt={pct}
                onChange={(v) => {
                  m.setBass({ roughness: v });
                  bump();
                }}
              />
              <Dial
                label="Descente"
                skin="cream"
                value={m.b.glide}
                min={0}
                max={1}
                def={0.3}
                fmt={pct}
                onChange={(v) => {
                  m.setBass({ glide: v });
                  bump();
                }}
              />
              <Dial
                label="Niveau"
                skin="chrome"
                value={m.b.level}
                min={0}
                max={1}
                def={0.8}
                fmt={pct}
                onChange={(v) => {
                  m.setBass({ level: v });
                  bump();
                }}
              />
              <HwButton
                label="Lier à la basse du morceau"
                on={hasRoutesFor("tenebres-bass")}
                title="La basse détectée dans les stems du morceau joue cette voix grave"
                onClick={() => {
                  setRoutesFor(
                    engine,
                    "tenebres-bass",
                    hasRoutesFor("tenebres-bass")
                      ? null
                      : [{ source: "bass", kind: "plugin", arg: "tenebres-bass", amount: 0.8 }]
                  );
                  bump();
                }}
              />
            </div>
          </Group>
        </div>
      )}

      {tab === "marche" && (
        <div
          role="tabpanel"
          aria-label="Marche"
          className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
        >
          <Group
            title="Rythmique"
            note={MARCH_PATTERNS.find((p) => p.id === m.m.pattern)?.hint}
          >
            <div className="flex w-full flex-col gap-2">
              <HwSeg
                label="Motif"
                value={m.m.pattern}
                options={MARCH_PATTERNS.map((x) => [x.id, x.label] as const)}
                onChange={(id) => {
                  m.setMarch({ pattern: id });
                  bump();
                }}
              />
              <div className="grid w-full grid-cols-8 gap-1.5">
                {Array.from({ length: 16 }, (ignored, i) => {
                  const pas = m.marchRunning() && m.marchCurrentStep() === i;
                  const temps = i % 4 === 0;
                  return (
                    <div
                      key={i}
                      className={
                        pas
                          ? "h-5 rounded-sm border border-warn/70 bg-warn/80"
                          : temps
                            ? "h-5 rounded-sm border border-white/25 bg-white/10"
                            : "h-5 rounded-sm border border-white/15 bg-white/5"
                      }
                    />
                  );
                })}
              </div>
              <HwLcd
               
                cols={20}
                label="Marche"
                lines={[
                  m.marchRunning() ? "MARCHE  EN COURS" : "MARCHE  ARRETEE",
                  `PAS ${String(m.marchCurrentStep() + 1).padStart(2, "0")}/16  ${Math.round(
                    m.marchBpm(),
                  )} BPM`,
                ]}
              />
            </div>
          </Group>
          <Group
            title="Cadence et jeu"
            note="Les tambours sont synthétisés. Ils suivent le tempo du morceau en mode « Suivre le morceau »."
          >
            <div className="flex w-full flex-wrap items-end gap-2">
              <Dial
                label="Tempo"
                skin="chrome"
                value={m.m.bpm}
                min={40}
                max={200}
                def={100}
                fmt={(v) => `${Math.round(v)} bpm`}
                onChange={(v) => {
                  m.setMarch({ bpm: Math.round(v) });
                  bump();
                }}
              />
              <Dial
                label="Humain"
                skin="cream"
                value={m.m.humanize}
                min={0}
                max={1}
                def={0.25}
                fmt={pct}
                onChange={(v) => {
                  m.setMarch({ humanize: v });
                  bump();
                }}
              />
              <Dial
                label="Niveau"
                skin="black"
                value={m.m.level}
                min={0}
                max={1}
                def={0.7}
                fmt={pct}
                onChange={(v) => {
                  m.setMarch({ level: v });
                  bump();
                }}
              />
              <HwButton
                label={m.marchRunning() ? "Arrêter" : "Démarrer"}
                on={m.marchRunning()}
                onClick={() => {
                  if (m.marchRunning()) {
                    m.stopMarch();
                  } else {
                    m.startMarch();
                  }
                  bump();
                }}
              />
              <HwButton
                label="Suivre le morceau"
                on={m.m.follow}
                onClick={() => {
                  m.setMarch({ follow: !m.m.follow });
                  bump();
                }}
                title="Aligne la marche sur la grille rythmique du morceau"
              />
            </div>
          </Group>
        </div>
      )}

      {tab === "cornemuse" && (
        <div role="tabpanel" aria-label="Cornemuse" className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Group title="Air" note={PIPE_TUNES.find((t) => t.id === m.pp.tune)?.hint}>
            <HwSeg
              label="Voix"
              value={m.pp.bank}
              options={[["synth", "Synthese"] as [string, string], ...CORNEMUSE_BANKS.map((b) => [b.id, b.label] as [string, string])]}
              onChange={(id) => { if (isPipeBank(id)) { m.setPipes({ bank: id }); bump(); } }}
            />
            <HwSeg
              label="Mélodie"
              value={m.pp.tune}
              options={PIPE_TUNES.map((t) => [t.id, t.label] as const)}
              onChange={(id) => {
                m.setPipes({ tune: id });
                bump();
              }}
            />
            <HwButton
              label="Bourdon"
              on={m.pp.drone}
              onClick={() => {
                m.setPipes({ drone: !m.pp.drone });
                bump();
              }}
            />
            <HwButton
              label="Suivre le morceau"
              on={m.pp.follow}
              onClick={() => {
                m.setPipes({ follow: !m.pp.follow });
                bump();
              }}
            />
            <HwLcd
             
              cols={20}
              label="Cornemuse"
              lines={[
                (PIPE_TUNES.find((t) => t.id === m.pp.tune)?.label ?? "").toUpperCase(),
                m.pipesRunning() ? `NOTE ${String(m.pipesIndex() + 1).padStart(2, "0")}` : "ARRET",
              ]}
            />
          </Group>
          <Group title="Jeu">
            <HwButton
              label={m.pipesRunning() ? "Arrêter" : "Jouer l'air"}
              on={m.pipesRunning()}
              onClick={() => {
                if (m.pipesRunning()) {
                  m.pipesStop();
                } else {
                  m.pipesStart();
                }
                bump();
              }}
            />
            <Dial
              label="Racine"
              skin="black"
              value={m.pp.root}
              min={0}
              max={11}
              detents={12}
              def={0}
              fmt={(v) => ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"][Math.round(v)] ?? ""}
              onChange={(v) => {
                m.setPipes({ root: Math.round(v) });
                bump();
              }}
            />
            <Dial
              label="Niveau"
              skin="red"
              value={m.pp.level}
              min={0}
              max={1}
              def={0.7}
              fmt={pct}
              onChange={(v) => {
                m.setPipes({ level: v });
                bump();
              }}
            />
            <Dial
              label="Souffle"
              skin="cream"
              value={m.pp.breath}
              min={0}
              max={1}
              def={0.3}
              fmt={pct}
              onChange={(v) => {
                m.setPipes({ breath: v });
                bump();
              }}
            />
          </Group>
        </div>
      )}
      {tab === "voix" && (
        <div role="tabpanel" aria-label="Voix" className="grid gap-2.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Group title="Lancer une voix" note="Chaque pad joue une version différente, jamais deux fois la même de suite.">
            <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5">
              {VOICES.map((v, index) => (
                <HwPad
                  key={v.id}
                  label={v.label}
                  sub={`${v.variants} versions`}
                  hue={330 + 14 * index}
                  glow={m.lastVoicePlayed() === v.id ? "hit" : "off"}
                  playing={false}
                  ariaLabel={`Lancer ${v.label}`}
                  onDown={() => {
                    m.triggerVoice(v.id);
                    bump();
                  }}
                />
              ))}
            </div>
          </Group>
          <Group title="Réglages des voix" note={"La distance, l'intensité et le niveau de l'onglet Orage s'appliquent aussi aux voix."}>
            <Dial
              label="Grave"
              skin="black"
              value={m.v.grave}
              min={0}
              max={1}
              def={0.3}
              fmt={pct}
              onChange={(valeurGrave) => {
                m.setVoice({ grave: valeurGrave });
                bump();
              }}
            />
            <HwButton
              label="Cris auto"
              on={m.v.autoCries}
              onClick={() => {
                m.setVoice({ autoCries: !m.v.autoCries });
                bump();
              }}
            />
            <Dial
              label="Fréquence"
              skin="chrome"
              value={m.v.criesEverySec}
              min={5}
              max={120}
              def={25}
              fmt={(valeurSec) => `${Math.round(valeurSec)} s`}
              onChange={(valeurSec) => {
                m.setVoice({ criesEverySec: Math.round(valeurSec) });
                bump();
              }}
            />
          </Group>
        </div>
      )}
      {tab === "nappes" && <TenebresNappesTab engine={engine} />}
      {tab === "stems" && <TenebresStemsTab engine={engine} />}
      {tab === "peur" && <TenebresPeurTab engine={engine} />}
    </HwFrame>
  );
}
