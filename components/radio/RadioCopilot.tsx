"use client";
// Radio-AVA Copilot & interactive Style Guide: describe a vibe in plain French, hear any style live, or compare two styles.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../prep/parts";
import {
  blendStyleGuides,
  copilotRecommend,
  findStyleGuide,
  STYLE_GUIDES,
  type CopilotMoment,
  type CopilotPlan,
  type StyleGuide,
} from "@/lib/radioCopilot";
import { compareStyles, StylePreviewPlayer } from "@/lib/stylePreview";
import { pickDifferentStyle } from "@/lib/uiHelpers";

export interface RadioCopilotProps {
  libraryArtists: string[];
  locked: boolean;
  onLaunchPlan: (plan: CopilotPlan, fast: boolean) => void;
  onCustomizePlan: (plan: CopilotPlan) => void;
}

const MOMENTS: readonly { id: CopilotMoment; label: string }[] = [
  { id: "party", label: "Soirée" },
  { id: "chill", label: "Apéro / Chill" },
  { id: "sport", label: "Sport" },
  { id: "dinner", label: "Dîner" },
  { id: "focus", label: "Focus / Zen" },
  { id: "retro", label: "Années 80" },
];

const DURATIONS = [30, 45, 60, 90, 120] as const;
const fmtMin = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60}`);

function VinylDisc({ hue, size = 76, label, spinning = false }: { hue: number; size?: number; label: string; spinning?: boolean }) {
  return (
    <div
      className={`ra-vinyl shrink-0 ${spinning ? "motion-safe:animate-spin" : ""}`}
      style={{ width: size, height: size, ["--h" as string]: hue, animationDuration: spinning ? "4s" : undefined }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" width={size} height={size}>
        <circle cx="40" cy="40" r="38" fill="oklch(0.16 0.02 var(--h))" stroke="oklch(0.55 0.12 var(--h))" strokeWidth="2" />
        <circle cx="40" cy="40" r="31" fill="none" stroke="oklch(0.32 0.05 var(--h))" strokeWidth="1" />
        <circle cx="40" cy="40" r="24" fill="none" stroke="oklch(0.32 0.05 var(--h))" strokeWidth="1" />
        <circle cx="40" cy="40" r="15" fill="oklch(0.74 0.16 var(--h))" />
        <circle cx="40" cy="40" r="3.5" fill="oklch(0.14 0.01 250)" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function EnergyMeter({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Énergie ${level} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className="inline-block h-2.5 w-1.5 rounded-xs"
          style={{ background: n <= level ? "var(--sk-led)" : "var(--sk-line)" }}
        />
      ))}
    </span>
  );
}

export function RadioCopilot({ libraryArtists, locked, onLaunchPlan, onCustomizePlan }: RadioCopilotProps) {
  const [query, setQuery] = useState("");
  const [moment, setMoment] = useState<CopilotMoment | undefined>("party");
  const [energy, setEnergy] = useState<1 | 2 | 3 | undefined>(undefined);
  const [durationMin, setDurationMin] = useState<number>(60);
  const [pickedStyle, setPickedStyle] = useState<string>("house");
  const [compareWith, setCompareWith] = useState<string>("");
  const [blendOverride, setBlendOverride] = useState<CopilotPlan | null>(null);
  const [removedArtists, setRemovedArtists] = useState<string[]>([]);
  const [energyFilter, setEnergyFilter] = useState<"all" | "soft" | "mid" | "club">("all");
  const [playingStyle, setPlayingStyle] = useState<string | null>(null);
  const playerRef = useRef<StylePreviewPlayer | null>(null);

  useEffect(() => () => { playerRef.current?.stop(); }, []);

  const stopListen = () => {
    playerRef.current?.stop();
    setPlayingStyle(null);
  };

  const toggleListen = (key: string) => {
    const p = (playerRef.current ??= new StylePreviewPlayer());
    if (playingStyle === key) {
      stopListen();
      return;
    }
    setPlayingStyle(key);
    p.play(key, 6, () => setPlayingStyle((cur) => (cur === key ? null : cur)));
  };

  const launchClean = (targetPlan: CopilotPlan, fast: boolean) => {
    stopListen();
    onLaunchPlan(targetPlan, fast);
  };

  const customizeClean = (targetPlan: CopilotPlan) => {
    stopListen();
    onCustomizePlan(targetPlan);
  };

  const autoPlan = useMemo(
    () => copilotRecommend(query, { moment, energy, durationMin, libraryArtists }),
    [query, moment, energy, durationMin, libraryArtists],
  );

  const rawPlan = blendOverride ?? autoPlan;
  const plan = useMemo(() => {
    if (!removedArtists.length) return rawPlan;
    const kept = rawPlan.artists.filter((a) => !removedArtists.includes(a));
    return kept.length ? { ...rawPlan, artists: kept } : rawPlan;
  }, [rawPlan, removedArtists]);

  const activeGuide: StyleGuide = findStyleGuide(pickedStyle);
  const comparedGuide: StyleGuide | null = compareWith && compareWith !== activeGuide.key ? findStyleGuide(compareWith) : null;
  const comparison = comparedGuide ? compareStyles(activeGuide, comparedGuide) : null;

  const visibleGuides = useMemo(
    () =>
      STYLE_GUIDES.filter((g) => {
        if (energyFilter === "soft") return g.energy <= 2;
        if (energyFilter === "mid") return g.energy === 3;
        if (energyFilter === "club") return g.energy >= 4;
        return true;
      }),
    [energyFilter],
  );

  const selectStyle = (g: StyleGuide) => {
    setPickedStyle(g.key);
    setBlendOverride(null);
    setRemovedArtists([]);
    setQuery(g.label);
    setMoment(undefined);
  };

  const triggerBlend = (a: StyleGuide, b: StyleGuide) => {
    setRemovedArtists([]);
    setBlendOverride(blendStyleGuides(a, b, durationMin));
  };

  const rollSurprise = () => {
    const picked = pickDifferentStyle(STYLE_GUIDES, activeGuide.key);
    setPickedStyle(picked.key);
    setBlendOverride(null);
    setRemovedArtists([]);
    setMoment(undefined);
    setQuery(picked.label);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Copilote Radio-AVA */}
      <section className="hw-panel flex flex-col gap-3.5 p-4" aria-label="Copilote Radio-AVA">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white">Copilote Radio-AVA</h2>
            <p className="text-xs text-neutral-400">
              Dis simplement ce que tu veux écouter : le copilote choisit le style, les artistes, la durée et le mix DJ.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" className="hw-btn px-2.5 text-xs" disabled={locked} onClick={rollSurprise} title="Laisse le copilote te surprendre avec un style">
              Surprends-moi
            </button>
            {blendOverride && (
              <button type="button" className="hw-btn px-2.5 text-xs" onClick={() => setBlendOverride(null)}>
                Réinitialiser
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon name="search" size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              className="prep-input min-h-10 w-full pl-9 pr-8 text-xs sm:text-sm"
              placeholder="Tape un artiste (ex : Depeche Mode) ou un style (ex : House 1h, Techno 132 BPM)…"
              aria-label="Décris la radio que tu veux écouter"
              value={query}
              disabled={locked}
              onChange={(e) => {
                setQuery(e.target.value);
                setBlendOverride(null);
                setRemovedArtists([]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !locked && plan.artists.length > 0) {
                  e.preventDefault();
                  launchClean(plan, false);
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="hw-flat absolute right-1.5 top-1/2 -translate-y-1/2 p-1"
                aria-label="Effacer la demande"
                onClick={() => {
                  setQuery("");
                  setBlendOverride(null);
                  setRemovedArtists([]);
                }}
              >
                <Icon name="x" size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Simple visual 1-click selectors */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Moment">
            <span className="hw-cap mr-1">Moment</span>
            {MOMENTS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`hw-btn px-2.5 text-xs ${moment === m.id && !blendOverride ? "hw-btn-on" : ""}`}
                aria-pressed={moment === m.id && !blendOverride}
                disabled={locked}
                onClick={() => {
                  setMoment(m.id);
                  setQuery("");
                  setBlendOverride(null);
                  setRemovedArtists([]);
                }}
              >
                {m.label}
              </button>
            ))}
            {libraryArtists.length >= 2 && (
              <button
                type="button"
                className={`hw-btn px-2.5 text-xs ${moment === "library" && !blendOverride ? "hw-btn-on" : ""}`}
                aria-pressed={moment === "library" && !blendOverride}
                disabled={locked}
                onClick={() => {
                  setMoment("library");
                  setQuery("");
                  setBlendOverride(null);
                  setRemovedArtists([]);
                }}
              >
                Ma bibliothèque
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Énergie">
            <span className="hw-cap mr-1">Énergie</span>
            {([[1, "Doux"], [2, "Groovy"], [3, "Club"]] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                className={`hw-btn px-2 text-xs ${energy === v ? "hw-btn-on" : ""}`}
                aria-pressed={energy === v}
                disabled={locked}
                onClick={() => {
                  setEnergy(energy === v ? undefined : v);
                  setBlendOverride(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Durée">
            <span className="hw-cap mr-1">Durée</span>
            {DURATIONS.map((m) => (
              <button
                key={m}
                type="button"
                className={`hw-btn px-2 text-xs ${durationMin === m ? "hw-btn-on" : ""}`}
                aria-pressed={durationMin === m}
                disabled={locked}
                onClick={() => {
                  setDurationMin(m);
                  if (blendOverride && blendOverride.blendStyle) {
                    setBlendOverride(blendStyleGuides(blendOverride.style, blendOverride.blendStyle, m));
                  }
                }}
              >
                {fmtMin(m)}
              </button>
            ))}
          </div>
        </div>

        {/* Live Copilot Proposal Card */}
        <div
          className="ra-proposal hw-panel"
          style={{ borderLeft: `4px solid oklch(0.76 0.15 ${plan.style.hue})` }}
        >
          <div className="flex flex-wrap items-start gap-4">
            <button
              type="button"
              className="group relative shrink-0 rounded-full"
              title={playingStyle === plan.style.key ? "Arrêter l'extrait" : `Écouter le groove ${plan.style.label} (${plan.style.bpmRange})`}
              aria-label={`Écouter le groove ${plan.style.label}`}
              onClick={() => toggleListen(plan.style.key)}
            >
              <VinylDisc hue={plan.style.hue} size={132} label={plan.title} spinning={playingStyle === plan.style.key} />
              <span className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/85 text-white shadow-lg">
                <Icon name={playingStyle === plan.style.key ? "pause" : "play"} size={15} />
              </span>
            </button>

            <div className="min-w-0 flex-1 basis-[240px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hw-cap">Proposition du copilote</span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-neutral-200">{plan.style.bpmRange}</span>
                <EnergyMeter level={plan.style.energy} />
                <button
                  type="button"
                  className={`hw-btn inline-flex items-center gap-1 px-2 text-[11px] ${playingStyle === plan.style.key ? "hw-btn-on" : ""}`}
                  onClick={() => toggleListen(plan.style.key)}
                >
                  <Icon name={playingStyle === plan.style.key ? "pause" : "play"} size={11} />
                  <span>{playingStyle === plan.style.key ? "Stop" : "Écouter le style"}</span>
                </button>
              </div>
              <h3 className="mt-0.5 text-lg font-black text-white">
                {plan.title} · {fmtMin(plan.durationMin)}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-200">{plan.explanation}</p>
              <p className="mt-1 text-[11px] text-neutral-400">
                <strong className="text-neutral-200">Mix DJ :</strong> {plan.djSummary}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Artistes retenus">
                {plan.artists.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-black/25 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-neutral-100"
                  >
                    {name}
                    {plan.artists.length > 1 && (
                      <button
                        type="button"
                        className="hw-flat p-0.5"
                        aria-label={`Retirer ${name}`}
                        title={`Retirer ${name} de cette proposition`}
                        onClick={() => setRemovedArtists((prev) => [...prev, name])}
                      >
                        <Icon name="x" size={11} />
                      </button>
                    )}
                  </span>
                ))}
                {removedArtists.length > 0 && (
                  <button
                    type="button"
                    className="hw-btn px-2 text-[11px]"
                    onClick={() => setRemovedArtists([])}
                    title="Remettre les artistes retirés dans la proposition"
                  >
                    Rétablir ({removedArtists.length})
                  </button>
                )}
              </div>

              {/* Quick conversational steering pills */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]" role="group" aria-label="Ajuster en 1 clic">
                <span className="hw-cap mr-0.5">Ajuster</span>
                <button
                  type="button"
                  className="hw-btn px-2 text-[11px]"
                  disabled={locked}
                  onClick={() => {
                    setEnergy(1);
                    setMoment("chill");
                    setQuery("");
                    setBlendOverride(null);
                  }}
                >
                  Plus doux
                </button>
                <button
                  type="button"
                  className="hw-btn px-2 text-[11px]"
                  disabled={locked}
                  onClick={() => {
                    setEnergy(3);
                    setMoment("party");
                    setQuery("");
                    setBlendOverride(null);
                  }}
                >
                  Plus club
                </button>
                {durationMin < 120 && (
                  <button
                    type="button"
                    className="hw-btn px-2 text-[11px]"
                    disabled={locked}
                    onClick={() => {
                      const next = DURATIONS.find((d) => d > durationMin) ?? 120;
                      setDurationMin(next);
                      if (blendOverride?.blendStyle) setBlendOverride(blendStyleGuides(blendOverride.style, blendOverride.blendStyle, next));
                    }}
                  >
                    Plus long
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:min-w-[205px]">
              {plan.soloArtist && (
                <button
                  type="button"
                  className="hw-go flex min-h-11 items-center justify-center gap-2 px-4 text-xs font-bold"
                  disabled={locked}
                  onClick={() =>
                    launchClean(
                      {
                        ...plan,
                        title: `100% ${plan.soloArtist}`,
                        artists: [plan.soloArtist!],
                        prefsPatch: { ...plan.prefsPatch, mode: "artists", soloSets: true },
                      },
                      false,
                    )
                  }
                >
                  <Icon name="play" size={14} />
                  <span>100% {plan.soloArtist}</span>
                </button>
              )}
              <button
                type="button"
                className={plan.soloArtist ? "hw-btn flex min-h-10 items-center justify-center gap-2 px-4 text-xs font-bold" : "hw-go flex min-h-11 items-center justify-center gap-2 px-4 text-xs font-bold"}
                disabled={locked || plan.artists.length === 0}
                onClick={() => launchClean(plan, false)}
              >
                <Icon name="play" size={15} />
                <span>Lancer cette radio</span>
              </button>
              <button
                type="button"
                className="hw-btn flex min-h-9 items-center justify-center gap-1.5 px-3 text-xs"
                disabled={locked || plan.artists.length === 0}
                title="Démarre tout de suite sans attendre l'analyse BPM/tonalité"
                onClick={() => launchClean(plan, true)}
              >
                <Icon name="bolt" size={13} />
                <span>Lancer en instantané</span>
              </button>
              <button
                type="button"
                className="hw-btn min-h-8 px-3 text-[11px]"
                disabled={locked}
                title="Charge cette proposition dans le mode expert pour affiner chaque réglage"
                onClick={() => customizeClean(plan)}
              >
                Affiner en mode expert
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Style Guide + Instant Groove Audio + 2-Style Comparator */}
      <section className="hw-panel flex flex-col gap-3 p-4" aria-label="Guide des styles musicaux">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white">Mieux connaître les styles</h2>
            <p className="text-xs text-neutral-400">
              Clique sur un style pour lire sa fiche, écoute son groove en direct, ou compare deux styles avant de les fusionner.
            </p>
          </div>
          <div className="prep-seg inline-flex" role="group" aria-label="Filtrer les styles par énergie">
            {([["all", "Tous"], ["soft", "Doux"], ["mid", "Groovy"], ["club", "Club"]] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className="px-2.5 text-xs font-bold"
                aria-pressed={energyFilter === k}
                onClick={() => setEnergyFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Style Detail Card */}
        <div
          className="ra-guide-detail hw-panel"
          style={{ borderLeft: `4px solid oklch(0.76 0.15 ${activeGuide.hue})` }}
        >
          <div className="flex flex-wrap items-start gap-4">
            <button
              type="button"
              className="group relative shrink-0 rounded-full"
              title={playingStyle === activeGuide.key ? "Arrêter l'extrait" : `Écouter un extrait ${activeGuide.label}`}
              aria-label={`Écouter le groove ${activeGuide.label}`}
              onClick={() => toggleListen(activeGuide.key)}
            >
              <VinylDisc hue={activeGuide.hue} size={120} label={activeGuide.label} spinning={playingStyle === activeGuide.key} />
              <span className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-black/85 text-white shadow-lg">
                <Icon name={playingStyle === activeGuide.key ? "pause" : "play"} size={14} />
              </span>
            </button>
            <div className="min-w-0 flex-1 basis-[240px] space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-white">{activeGuide.label}</h3>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-neutral-200">{activeGuide.bpmRange}</span>
                <EnergyMeter level={activeGuide.energy} />
                <span className="text-[11px] text-neutral-400">{activeGuide.moment}</span>
              </div>
              <p className="text-xs text-neutral-200">
                <strong className="text-white">Son &amp; rythme :</strong> {activeGuide.signature}
              </p>
              <p className="text-xs text-neutral-300">
                <strong className="text-white">Conseil DJ :</strong> {activeGuide.djTip}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="hw-cap mr-1">Artistes repères</span>
                {activeGuide.artists.map((artist) => (
                  <button
                    key={artist}
                    type="button"
                    className="hw-btn px-2 text-[11px]"
                    disabled={locked}
                    title={`Demander au copilote une radio « Comme ${artist} »`}
                    onClick={() => {
                      setBlendOverride(null);
                      setRemovedArtists([]);
                      setMoment(undefined);
                      setQuery(`Comme ${artist}`);
                    }}
                  >
                    {artist}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="hw-cap mr-1">Se marie bien avec</span>
                {activeGuide.mixWith.map((k) => {
                  const other = findStyleGuide(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      className="hw-btn px-2 text-[11px]"
                      disabled={locked}
                      title={`Fusionner ${activeGuide.label} et ${other.label} dans le copilote`}
                      onClick={() => triggerBlend(activeGuide, other)}
                    >
                      + Fusionner {other.label}
                    </button>
                  );
                })}
                <select
                  className="prep-input h-7 px-2 text-[11px]"
                  aria-label={`Comparer ${activeGuide.label} avec un autre style`}
                  value={compareWith}
                  onChange={(e) => setCompareWith(e.target.value)}
                >
                  <option value="">Comparer avec…</option>
                  {STYLE_GUIDES.filter((s) => s.key !== activeGuide.key).map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label} ({s.bpmRange})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                className={`hw-btn flex items-center justify-center gap-1.5 px-3 text-xs ${playingStyle === activeGuide.key ? "hw-btn-on" : ""}`}
                onClick={() => toggleListen(activeGuide.key)}
              >
                <Icon name={playingStyle === activeGuide.key ? "pause" : "play"} size={13} />
                <span>{playingStyle === activeGuide.key ? "Arrêter l'extrait" : "Écouter le groove"}</span>
              </button>
              <button
                type="button"
                className="hw-go flex items-center justify-center gap-1.5 px-3.5 text-xs font-bold"
                disabled={locked}
                onClick={() => launchClean(copilotRecommend(activeGuide.label, { durationMin }), false)}
              >
                <Icon name="play" size={13} />
                <span>Lancer {activeGuide.label}</span>
              </button>
              <button
                type="button"
                className="hw-btn px-3 text-xs"
                disabled={locked}
                onClick={() => selectStyle(activeGuide)}
              >
                Mettre dans le copilote
              </button>
            </div>
          </div>

          {/* 2-Style Side-by-Side Comparison */}
          {comparedGuide && comparison && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-black/25 p-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-xs text-white">
                    {activeGuide.label} ({activeGuide.bpmRange}) ↔ {comparedGuide.label} ({comparedGuide.bpmRange})
                  </strong>
                  <span
                    className="rounded px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      background:
                        comparison.verdict === "ideal"
                          ? "oklch(0.35 0.11 155)"
                          : comparison.verdict === "bridge"
                            ? "oklch(0.38 0.11 80)"
                            : "oklch(0.35 0.12 25)",
                      color: "#fff",
                    }}
                  >
                    {comparison.label} · Δ {comparison.bpmDelta} BPM
                  </span>
                </div>
                <p className="text-xs text-neutral-300">{comparison.tip}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className={`hw-btn px-2.5 text-xs ${playingStyle === comparedGuide.key ? "hw-btn-on" : ""}`}
                  onClick={() => toggleListen(comparedGuide.key)}
                >
                  {playingStyle === comparedGuide.key ? "Stop" : `Écouter ${comparedGuide.label}`}
                </button>
                <button
                  type="button"
                  className="hw-go px-3 text-xs font-bold"
                  disabled={locked}
                  onClick={() => triggerBlend(activeGuide, comparedGuide)}
                >
                  Fusionner les 2
                </button>
                <button type="button" className="hw-flat p-1" aria-label="Fermer le comparateur" onClick={() => setCompareWith("")}>
                  <Icon name="x" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Visual Style Tiles with instant groove preview */}
        <div className="ra-style-grid">
          {visibleGuides.map((g) => {
            const on = g.key === activeGuide.key;
            const playing = playingStyle === g.key;
            return (
              <div
                key={g.key}
                className={`ra-style-tile hw-panel ${on ? "ra-style-on" : ""}`}
                style={{ ["--h" as string]: g.hue }}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  aria-pressed={on}
                  onClick={() => setPickedStyle(g.key)}
                >
                  <VinylDisc hue={g.hue} size={84} label={g.label} spinning={playing} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <strong className="truncate text-xs font-black text-white">{g.label}</strong>
                      <EnergyMeter level={g.energy} />
                    </div>
                    <div className="font-mono text-[10px] text-neutral-400">{g.bpmRange}</div>
                    <div className="truncate text-[10px] text-neutral-400">{g.moment}</div>
                  </div>
                </button>
                <button
                  type="button"
                  className={`hw-flat shrink-0 p-1.5 ${playing ? "text-led" : ""}`}
                  aria-label={playing ? `Arrêter l'extrait ${g.label}` : `Écouter ${g.label}`}
                  title={playing ? "Arrêter l'extrait" : `Écouter le groove ${g.label}`}
                  onClick={() => toggleListen(g.key)}
                >
                  <Icon name={playing ? "pause" : "play"} size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
