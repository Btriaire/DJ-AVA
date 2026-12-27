import { useEffect, useRef, useState } from "react";
import { ModulePresetBar } from "./ModulePresetBar";
import type { DJEngine } from "@/lib/audio/engine";
import { DRUM_KITS } from "@/lib/drumKits";
import { PAD_SLICES, PAD_SOURCES, ECHO_DIVS, SLICE_DIVS, DRUM_NAMES, type PadBank, type PadSettings } from "@/lib/audio/SamplePad";
import { HwKnob as Knob } from "./hw/HwKnob";
import { useHeldKeys } from "./heldKeys";
import { keyLabel } from "./jam/jamKeys";

type Props = {
  engine: DJEngine;
};

const KEY_IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false, false, true, false, true];
const PAD_CODES = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma"];
const ECHO_LABELS = ["1/4", "1/2", "1", "2"];

export const DJKeyboard = ({ engine }: Props) => {
  const [settings, setSettings] = useState<PadSettings>(engine.keyPad.settings);
  const [activeMask, setActiveMask] = useState(0);
  const [lastEffect, setLastEffect] = useState("");
  const [keySource, setKeySource] = useState(engine.getKeySource());
  const [bank, setBank] = useState<PadBank>("slices");
  const [currentStep, setCurrentStep] = useState(-1);
  const [dropUntil, setDropUntil] = useState<number | null>(null);
  const [showStop, setShowStop] = useState(false);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const measureIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const toggleBank = () => {
    const next: PadBank = bank === "slices" ? "drums" : "slices";
    engine.keyPad.setBank(next);
    setBank(next);
  };

  // a kit loads in the background: the status line follows it
  useEffect(() => {
    engine.keyPad.setKitListener(() => setSettings({ ...engine.keyPad.settings }));
    return () => engine.keyPad.setKitListener(null);
  }, [engine]);

  const setSetting = (key: keyof PadSettings, value: number | boolean) => {
    engine.keyPad.set(key, value);
    setSettings({ ...settings, [key]: value });
  };

  // Shift: the slice is played backwards
  const handlePadDown = (slice: number, backwards: boolean) => {
    if (backwards) engine.keyPad.set("reverse", true);
    engine.keyPad.trigger(slice);
    if (bank === "drums") setLastEffect(DRUM_NAMES[slice]);
    if (backwards) engine.keyPad.set("reverse", settings.reverse);
  };

  useHeldKeys(true, (e) => {
    const slice = PAD_CODES.indexOf(e.code);
    if (e.repeat && !e.code.startsWith("Arrow")) return slice !== -1 || e.code.startsWith("Digit");
    if (slice !== -1) { handlePadDown(slice, e.shiftKey); return () => engine.keyPad.release(slice); }
    switch (e.code) {
      case "Digit1": setSetting("reverse", !settings.reverse); break;
      case "Digit2": setSetting("hold", !settings.hold); break;
      case "Digit3": setSetting("echo", settings.echo ? 0 : 0.5); break;
      case "Digit4": setSetting("filter", settings.filter === 1 ? 0.25 : 1); break;
      case "Digit5": setSetting("gate", !settings.gate); break;
      case "Digit6":
        engine.keyPad.dropHQ();
        setLastEffect("DROP HQ");
        setDropUntil(Date.now() + 2500);
        setTimeout(() => setDropUntil(null), 2500);
        break;
      case "Digit7": engine.keyPad.impact(); setLastEffect("IMPACT"); break;
      case "Digit8": engine.keyPad.brake(1); setLastEffect("FREIN 1 TEMPS"); break;
      case "Digit9": engine.keyPad.scratch(); setLastEffect("SCRATCH"); break;
      case "Digit0":
        engine.keyPad.stopAll();
        setLastEffect("TOUT ARRÊTER");
        setShowStop(true);
        setTimeout(() => setShowStop(false), 500);
        break;
      case "ArrowUp": setSetting("pitch", Math.min(settings.pitch + 1, 12)); break;
      case "ArrowDown": setSetting("pitch", Math.max(settings.pitch - 1, -12)); break;
      case "ArrowLeft": setSetting("echoDiv", Math.max(settings.echoDiv - 1, 0)); break;
      case "ArrowRight": setSetting("echoDiv", Math.min(settings.echoDiv + 1, ECHO_DIVS.length - 1)); break;
      default: return false;
    }
    return true;
  });

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      let mask = 0;
      let hasActive = false;
      for (let i = 0; i < PAD_SLICES; i++) {
        if (engine.keyPad.isActive(i)) {
          mask |= 1 << i;
          hasActive = true;
        }
      }
      setActiveMask(mask);
      setShowStop(hasActive && settings.hold);
    }, 50);

    measureIntervalRef.current = setInterval(() => {
      const deck = keySource === "A" ? engine.deckA : engine.deckB;
      if (!deck.fxClock()?.playing) {
        setCurrentStep(-1);
        return;
      }

      const bpm = deck.fxClock()?.bpm ?? deck.bpm;
      const spb = 60 / bpm;
      const position = deck.position();
      const beatOffset = deck.beatGridOffset;
      const barStart = beatOffset + Math.floor((position - beatOffset) / (4 * spb)) * 4 * spb;
      const sliceSec = spb * SLICE_DIVS[engine.keyPad.settings.sliceDiv].beats;
      const step = Math.floor((position - barStart) / sliceSec);
      setCurrentStep(Math.max(0, step) % PAD_SLICES);
    }, 50);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (measureIntervalRef.current) clearInterval(measureIntervalRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- engine decks and keyPad are stable; keep the interval lifecycle unchanged
  }, [keySource, settings.hold]);

  const handlePadUp = (slice: number) => {
    engine.keyPad.release(slice);
  };

  const renderKey = (slice: number) => {
    const isActive = (activeMask & (1 << slice)) !== 0;
    const isBlack = KEY_IS_BLACK[slice];

    const whiteKeysBefore = KEY_IS_BLACK.slice(0, slice).filter(b => !b).length;
    const whiteWidth = 100 / 9.3; // 9 touches blanches + marge pour la 16e touche noire
    const leftPosition = isBlack ? whiteKeysBefore * whiteWidth - whiteWidth * 0.3 : whiteKeysBefore * whiteWidth;

    return (
      <div
        key={slice}
        className={`absolute ${isBlack ? "z-10" : ""} cursor-pointer transition-all`}
        style={{
          left: `${leftPosition}%`,
          width: isBlack ? `${whiteWidth * 0.6}%` : `${whiteWidth}%`,
          height: isBlack ? "62%" : "100%",
          background: isBlack
            ? "linear-gradient(to bottom, #2a2a2e, #050506)"
            : "linear-gradient(to bottom, #f8f7f2, #d9d6cc)",
          borderRadius: "0 0 4px 4px",
          transform: "none",
          border: isActive ? `2px solid var(--sk-led)` : "none",
          boxShadow: "0 2px 4px rgba(0,0,0,0.3)"
        }}
        onPointerDown={(e) => handlePadDown(slice, e.shiftKey)}
        onPointerUp={() => handlePadUp(slice)}
        onPointerLeave={() => handlePadUp(slice)}
      >
        <div className="absolute top-1 left-1 right-1 h-px bg-white/20 rounded-full"></div>
        <div className="absolute bottom-1 left-1 right-1 h-px bg-black/20 rounded-full"></div>
        {!isBlack && (
          <div className="absolute bottom-1 left-1 right-1 text-[11px] font-bold text-center text-[oklch(0.25_0_0)]">
            <div>{keyLabel(PAD_CODES[slice])}</div>
            <div>{bank === "drums" ? DRUM_NAMES[slice] : slice + 1}</div>
          </div>
        )}
        {isBlack && (
          <div className="absolute bottom-1 left-1 right-1 text-[11px] font-bold text-center text-white">
            {keyLabel(PAD_CODES[slice])}
          </div>
        )}
      </div>
    );
  };

  const renderMeasureBar = () => (
    <div className="flex gap-0.5 mb-2">
      {Array.from({ length: 16 }, (_, i) => (
        <div
          key={i}
          className={`h-1 w-1 rounded-sm ${currentStep === i ? "bg-white" : "bg-neutral-700"}`}
        ></div>
      ))}
    </div>
  );

  const renderLCD = () => {
    const pitchText = settings.pitch === 0 ? "PITCH 0" : `PITCH ${settings.pitch > 0 ? "+" : ""}${settings.pitch}`;
    const modeText = settings.hold ? "MAINTIEN" : "";
    const bankText = bank === "drums" ? "BATTERIE" : "TRANCHES";

    return (
      <div className="hw-screen font-mono text-sm p-1 mb-2 text-led">
        <div className="truncate">{lastEffect || "PRÊT"}</div>
        <div className="truncate text-[10px]">
          {bankText} · {pitchText} {modeText && `· ${modeText}`}
        </div>
        <div className="flex gap-0.5 mt-1">
          {Array.from({ length: 16 }, (_, i) => {
            const isActive = (activeMask & (1 << i)) !== 0;
            return (
              <div
                key={i}
                className="h-1 w-1 rounded-sm"
                style={{ backgroundColor: isActive ? "var(--sk-led)" : "#1e293b" }}
              ></div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full @[640px]:grid @[640px]:grid-cols-[minmax(0,1fr)_230px] gap-3">
      <div className="p-4 space-y-4 rounded-lg">
        <ModulePresetBar engine={engine} id="djkeys" label="DJ Keys" onApplied={() => setSettings({ ...engine.keyPad.settings })} />
        <div className="hw-recess p-2 rounded-lg text-[11px] leading-snug text-neutral-300">
          <b className="text-neutral-100">Comment jouer :</b> lance un morceau sur la platine, puis <b className="text-neutral-100">maintiens une touche</b>. Chaque touche = un temps, à partir de la mesure en cours : les 16 touches couvrent 4 mesures (réglable avec Tranche). Tant que tu tiens la touche, ce temps se répète en rythme et, avec Remplace, la platine se tait ; lâche et le morceau reprend. Enchaîne plusieurs touches pour refaire le groove. Source : prends les tranches dans un seul stem (batterie, voix…).
        </div>
        <div className="hw-recess grid gap-3 p-2 @[860px]:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
          <div className="min-w-0">
          {renderLCD()}
          {renderMeasureBar()}

          <div className="relative h-44 w-full overflow-hidden rounded-b-md" style={{ maxWidth: 430 }}>
            {Array.from({ length: PAD_SLICES }, (_, i) => renderKey(i))}
          </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1">
              <span className="hw-cap w-[58px]">Source</span>
              {PAD_SOURCES.map((source, i) => (
                <button
                  key={source.id}
                  className={`hw-btn px-2 ${settings.source === i ? "hw-btn-on" : ""}`}
                  aria-pressed={settings.source === i}
                  onClick={() => setSetting("source", i)}
                  title={i === 0 ? "Tranches prises dans le morceau entier" : `Tranches prises dans le stem ${source.label.toLowerCase()} seul`}
                >
                  {source.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="hw-cap w-[58px]">Jeu</span>
            <button
              className={`hw-btn px-2 ${settings.onHits ? "hw-btn-on" : ""}`}
              aria-pressed={settings.onHits}
              onClick={() => setSetting("onHits", !settings.onHits)}
              title="Chaque touche part sur un des prochains vrais coups du morceau (batterie, notes, voix) et dure jusqu'au suivant, au lieu d'une grille fixe"
            >
              Sur les coups
            </button>
            <button
              className={`hw-btn px-2 ${settings.quant ? "hw-btn-on" : ""}`}
              aria-pressed={settings.quant}
              onClick={() => setSetting("quant", !settings.quant)}
              title="Une touche attend la prochaine double croche (le prochain temps pour une phrase) : on peut jouer large et rester en rythme"
            >
              Au temps
            </button>
            <button
              className={`hw-btn px-2 ${settings.replace ? "hw-btn-on" : ""}`}
              onClick={() => setSetting("replace", !settings.replace)}
              aria-pressed={settings.replace}
              title="La platine (ou le stem choisi en Source) se tait pendant que tu joues : la touche remplace la musique, puis la musique revient quand tu lâches"
            >
              Remplace
            </button>
            <button
              className={`hw-btn px-2 ${settings.reverse ? "hw-btn-on" : ""}`}
              onClick={() => setSetting("reverse", !settings.reverse)}
              aria-pressed={settings.reverse}
              title="Joue chaque tranche à l'envers"
            >
              À l&apos;envers
            </button>
            <button
              className={`hw-btn px-2 ${settings.hold ? "hw-btn-on" : ""} ${showStop && settings.hold ? "animate-pulse" : ""}`}
              onClick={() => setSetting("hold", !settings.hold)}
              aria-pressed={settings.hold}
              title="Une touche continue après l'avoir lâchée ; appuie encore pour l'arrêter"
            >
              Maintien
            </button>
            <button
              className={`hw-btn px-2 ${bank === "drums" ? "hw-btn-on" : ""}`}
              onClick={toggleBank}
              aria-pressed={bank === "drums"}
              title="Remplace les tranches du morceau par 16 sons de batterie"
            >
              Batterie
            </button>
            </div>
            {bank === "drums" && (
              <div className="flex flex-col gap-1">
                <select
                  aria-label="Sons de la batterie"
                  className="hw-btn px-2"
                  value={settings.kit}
                  onChange={(e) => setSetting("kit", Number(e.target.value))}
                >
                  <option value={0}>Sons synthétiques</option>
                  {DRUM_KITS.map((k, i) => (
                    <option key={k.id} value={i + 1}>{k.label} · {k.style}</option>
                  ))}
                </select>
                {engine.keyPad.kitStatus() && (
                  <div className="text-[10px] text-soft" aria-live="polite">{engine.keyPad.kitStatus()}</div>
                )}
              </div>
            )}
            {(() => {
              const deck = keySource === "A" ? engine.deckA : engine.deckB;
              if (settings.source > 0 && !(deck.stemsActive && deck.stemReady)) {
                return <div className="text-[10px] text-soft" aria-live="polite">Stems non joués sur cette platine : les tranches viennent du morceau entier.</div>;
              } else if (PAD_SOURCES[settings.source]?.id === "phrases") {
                return <div className="text-[10px] text-soft" aria-live="polite">{deck.stemMap?.voice?.length ? "Chaque touche = une phrase chantée, à partir de la mesure en cours." : "Voix pas encore analysée : les touches restent sur la grille."}</div>;
              } else if (settings.onHits && !deck.stemNotes) {
                return <div className="text-[10px] text-soft" aria-live="polite">Coups du morceau pas encore analysés : les touches restent sur la grille.</div>;
              } else if (settings.onHits) {
                return <div className="text-[10px] text-soft" aria-live="polite">Chaque touche = un vrai coup, à partir du début de la mesure.</div>;
              }
              return null;
            })()}

          <div className="flex flex-wrap items-center gap-1">
            <span className="hw-cap w-[58px]">Platine</span>
            <button
              className={`hw-btn px-2 ${keySource === "A" ? "hw-btn-on" : ""}`}
              onClick={() => { engine.setKeySource("A"); setKeySource("A"); }}
            >
              Platine A
            </button>
            <button
              className={`hw-btn px-2 ${keySource === "B" ? "hw-btn-on" : ""}`}
              onClick={() => { engine.setKeySource("B"); setKeySource("B"); }}
            >
              Platine B
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="hw-cap w-[58px]">Effets</span>
            <button
              className={`hw-btn px-2 ${dropUntil ? "animate-pulse" : ""}`}
              onClick={() => {
                engine.keyPad.dropHQ();
                setLastEffect("Drop HQ");
                setDropUntil(Date.now() + 2500);
                setTimeout(() => setDropUntil(null), 2500);
              }}
              title="Remontée inversée de 4 mesures jusqu'au drop"
            >
              {dropUntil ? "Drop en cours" : "Drop HQ"}
            </button>
            <button
              className="hw-btn px-2"
              onClick={() => { engine.keyPad.impact(); setLastEffect("Impact"); }}
              title="Coup de basse et bruit"
            >
              Impact
            </button>
            <button
              className="hw-btn px-2"
              onClick={() => { engine.keyPad.brake(1); setLastEffect("Frein 1 temps"); }}
              title="Ralentit le son jusqu'à l'arrêt, sur 1 temps"
            >
              Frein 1 temps
            </button>
            <button
              className="hw-btn px-2"
              onClick={() => { engine.keyPad.scratch(); setLastEffect("Scratch"); }}
              title="Effet scratch sur la dernière tranche jouée"
            >
              Scratch
            </button>
            <button
              className={`hw-btn px-2 ${activeMask !== 0 || showStop ? "animate-pulse" : ""}`}
              data-danger
              onClick={() => {
                engine.keyPad.stopAll();
                setLastEffect("Tout arrêter");
                setShowStop(true);
                setTimeout(() => setShowStop(false), 500);
              }}
              title="Coupe tous les sons, écho compris"
            >
              Stop
            </button>
          </div>
          </div>
        </div>
      </div>

      <div className="hw-recess p-3 flex flex-col space-y-3">
        <div className="mx-auto grid grid-cols-[auto_auto] gap-x-1 text-[10px]">
          <span className="col-span-2 text-center">Transpo</span>
          <input
            type="range"
            aria-label="Transposition" className="hw-cfader fd-rest h-32"
            min="-12"
            max="12"
            step="1"
            value={settings.pitch}
            onChange={(e) => setSetting("pitch", Number(e.target.value))}
            onPointerUp={() => setSetting("pitch", 0)}
            title="Transpose les tranches de ±12 demi-tons ; revient à 0 au relâchement"
          />
          <span className="flex flex-col justify-between py-[5px]" aria-hidden><i className="not-italic">+12</i><i className="not-italic">0</i><i className="not-italic">−12</i></span>
        </div>

        <div className="grid grid-cols-2 justify-items-center gap-3">
          <Knob
            label="Filtre"
            value={settings.filter}
            min={0}
            max={1}
            defaultValue={0.5}
            size={48}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setSetting("filter", v)}
          />
          <Knob
            label="Écho"
            value={settings.echo}
            min={0}
            max={1}
            defaultValue={0.5}
            size={48}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setSetting("echo", v)}
          />
          <Knob
            label="Division"
            value={settings.echoDiv}
            min={0}
            max={3}
            defaultValue={1}
            size={48}
            format={(v) => ECHO_LABELS[v]}
            onChange={(v) => setSetting("echoDiv", Math.round(v))}
          />
          <Knob
            label="Tranche"
            value={settings.sliceDiv}
            min={0}
            max={SLICE_DIVS.length - 1}
            defaultValue={2}
            size={48}
            format={(v) => SLICE_DIVS[Math.round(v)].label}
            onChange={(v) => setSetting("sliceDiv", Math.round(v))}
          />
          <Knob
            label="Vol"
            value={settings.volume}
            min={0}
            max={1.5}
            defaultValue={0.8}
            size={48}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setSetting("volume", v)}
          />
          <Knob
            label="Reverb"
            value={settings.reverb}
            min={0}
            max={1}
            defaultValue={0.35}
            size={48}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setSetting("reverb", v)}
          />
        </div>
      </div>
    </div>
  );
};
