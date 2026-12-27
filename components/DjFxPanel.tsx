"use client";
import { useEffect, useRef, useState } from "react";
import { HwKnob } from "./hw/HwKnob";
import { HwLcd } from "./hw/HwLcd";
import { HwButton } from "./hw/HwButton";
import { FxIcon } from "./hw/FxIcon";
import { FxXyPad } from "./FxXyPad";
import { FXRack, FX_LIST, FX_META, BEAT_LABELS, type FxName } from "@/lib/audio/FXRack";
import { FX_FAMILIES, familyOf } from "@/lib/audio/fxFamilies";

type FxMode = "auto" | "lock" | "hold";

const MODE_TITLES: Record<FxMode, string> = {
  auto: "Auto : effets trigger à maintenir, autres basculent au clic",
  lock: "Verrou : tout bascule au clic",
  hold: "Maintien : tout est à maintenir",
};

export function DjFxPanel({ rack }: { rack: FXRack }) {
  const [selected, setSelected] = useState<FxName>(FX_LIST[0].id);
  const [mode, setMode] = useState<FxMode>("auto");
  const [, forceUpdate] = useState(0);
  const [levels, setLevels] = useState<Record<FxName, number>>(
    FX_LIST.reduce((acc, fx) => ({ ...acc, [fx.id]: fx.trigger ? 1 : 0.85 }), {} as Record<FxName, number>)
  );
  const heldFx = useRef<Set<FxName>>(new Set());

  useEffect(() => {
    try {
      const saved = localStorage.getItem("djsynth.fxMode") as FxMode | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate client-only init (avoids SSR hydration mismatch)
      if (saved) setMode(saved);
    } catch {}
  }, []);

  useEffect(() => {
    const handleBlur = () => {
      heldFx.current.forEach((id) => rack.setWet(id, 0));
      heldFx.current.clear();
    };
    window.addEventListener("blur", handleBlur);
    return () => {
      handleBlur();
      window.removeEventListener("blur", handleBlur);
    };
  }, [rack]);

  const activeCount = FX_LIST.filter((fx) => rack.getWet(fx.id) > 0).length;
  const meta = FX_META.get(selected)!;
  const wet = rack.getWet(selected);
  const isActive = wet > 0;

  const setModeTo = (m: FxMode) => {
    setMode(m);
    try {
      localStorage.setItem("djsynth.fxMode", m);
    } catch {}
  };

  const handleFxPress = (id: FxName, e: React.PointerEvent | React.KeyboardEvent) => {
    const fxMeta = FX_META.get(id)!;
    const isTrigger = fxMeta.trigger;
    const shouldHold = mode === "hold" || (mode === "auto" && isTrigger);

    if (shouldHold) {
      rack.setWet(id, levels[id]);
      heldFx.current.add(id);
      if ("pointerId" in e) {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
      }
    } else {
      rack.setWet(id, rack.getWet(id) > 0 ? 0 : levels[id]);
    }
    setSelected(id);
    forceUpdate((n) => n + 1);
  };

  const handleFxRelease = (id: FxName) => {
    if (heldFx.current.has(id)) {
      rack.setWet(id, 0);
      heldFx.current.delete(id);
      forceUpdate((n) => n + 1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, id: FxName) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
    handleFxPress(id, e);
  };

  const handleKeyUp = (e: React.KeyboardEvent, id: FxName) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
    handleFxRelease(id);
  };

  const bpm = rack.getBpm();
  const lcdLines = [
    `Tempo ${bpm.toFixed(1)}  ${activeCount} actif${activeCount > 1 ? "s" : ""}`,
    `${meta.label} ${isActive ? "ON " + Math.round(wet * 100) + "%" : "PRET"}`.slice(0, 22),
  ];

  const selectedFamily = familyOf(selected);

  return (
    <div className="flex flex-col gap-2">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="hw-title2">
          DJ FX
        </h2>
        <HwLcd lines={lcdLines} cols={22} label="État des effets" />
        <div className="flex items-center gap-1.5">
          <span className="hw-cap">Jeu</span>
          <HwButton label="Auto" on={mode === "auto"} onClick={() => setModeTo("auto")} title={MODE_TITLES.auto} />
          <HwButton label="Verrou" on={mode === "lock"} onClick={() => setModeTo("lock")} title={MODE_TITLES.lock} />
          <HwButton label="Maintien" on={mode === "hold"} onClick={() => setModeTo("hold")} title={MODE_TITLES.hold} />
        </div>
        <HwButton
          label="Tout off"
          color="oklch(0.7 0.2 28)"
          disabled={activeCount === 0}
          onClick={() => {
            rack.resetAll();
            forceUpdate((n) => n + 1);
          }}
        />
      </div>

      {/* Family blocks */}
      <div className="grid gap-2 md:grid-cols-2">
        {FX_FAMILIES.map((family) => {
          const familyFxs = family.ids
            .map((id) => FX_LIST.find((fx) => fx.id === id))
            .filter((fx): fx is (typeof FX_LIST)[number] => fx !== undefined);
          if (familyFxs.length === 0) return null;
          return (
            <div
              key={family.id}
              className="hw-group p-2"
            >
              <div className="mb-1.5 flex items-baseline gap-2">
                <span className="hw-cap">
                  {family.label}
                </span>
                <span className="text-[11px] text-soft">
                  {family.hint}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {familyFxs.map((fx) => {
                  const fxActive = rack.getWet(fx.id) > 0;
                  const level = (fxActive ? wet : levels[fx.id]) * 100;
                  return (
                    <button
                      key={fx.id}
                      type="button"
                      className={`hw-pad flex h-[58px] w-[74px] flex-col items-center justify-center gap-1 touch-none select-none ${selected === fx.id ? "outline-2 outline-offset-1 outline-ink" : ""}`}
                      style={{ ["--rgb" as string]: fx.color }}
                      onPointerDown={(e) => handleFxPress(fx.id, e)}
                      onPointerUp={() => handleFxRelease(fx.id)}
                      onPointerCancel={() => handleFxRelease(fx.id)}
                      onLostPointerCapture={() => handleFxRelease(fx.id)}
                      onKeyDown={(e) => handleKeyDown(e, fx.id)}
                      onKeyUp={(e) => handleKeyUp(e, fx.id)}
                      aria-pressed={fxActive}
                      title={fx.title + (fx.trigger ? " (à maintenir)" : "")}
                    >
                      <FxIcon id={fx.id} size={18} />
                      <span className="text-[11px] font-bold leading-none">{fx.label}</span>
                      {fx.trigger && (
                        <span className="text-[10px] leading-none">maintenir</span>
                      )}
                      {/* Level bar */}
                      <span
                        className="h-[2px] w-full rounded-full"
                        style={{
                          background: fx.color,
                          width: `${level}%`,
                          opacity: fxActive ? 1 : 0.35 }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected effect panel */}
      <div
        className="relative flex flex-col gap-3 p-3"
        style={{
          background: "var(--sk-well)",
          border: "1px solid var(--sk-rim)",
          borderLeft: `3px solid ${meta.color}`,
          boxShadow: "inset 0 1px 3px rgba(0,0,0,0.5)" }}
      >
        <div className="flex items-center gap-2">
          <span style={{ color: meta.color }}><FxIcon id={selected} size={22} /></span>
          <h3 className="hw-cap">
            {meta.label}
          </h3>
          <span
            className="text-[11px] text-soft"
          >
            {selectedFamily.label}
          </span>
          <span className="text-[11px]" style={{ color: "var(--sk-soft)" }}>
            {meta.title}
          </span>
        </div>

        {meta.beat !== null && (
          <div className="flex items-center gap-1.5">
            <span className="hw-cap">Division</span>
            {BEAT_LABELS.map((label, i) => (
              <HwButton
                key={i}
                label={label}
                on={rack.getBeat(selected) === i}
                color={meta.color}
                onClick={() => {
                  rack.setBeat(selected, i);
                  forceUpdate((n) => n + 1);
                }}
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end justify-around gap-3">
          <HwKnob
            label="Niveau"
            value={isActive ? wet : levels[selected]}
            min={0}
            max={1}
            defaultValue={levels[selected]}
            size={60}
            skin="black"
            color={meta.color}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => {
              setLevels((prev) => ({ ...prev, [selected]: v }));
              if (isActive) rack.setWet(selected, v);
              forceUpdate((n) => n + 1);
            }}
          />
          {meta.p1 && (
            <HwKnob
              label={meta.p1.label}
              value={rack.getParam(selected, "p1")}
              min={0}
              max={1}
              defaultValue={meta.p1.def}
              size={60}
              skin="black"
              color={meta.color}
              format={meta.p1.fmt}
              onChange={(v) => {
                rack.setParam(selected, "p1", v);
                forceUpdate((n) => n + 1);
              }}
            />
          )}
          {meta.p2 && (
            <HwKnob
              label={meta.p2.label}
              value={rack.getParam(selected, "p2")}
              min={0}
              max={1}
              defaultValue={meta.p2.def}
              size={60}
              skin="black"
              color={meta.color}
              format={meta.p2.fmt}
              onChange={(v) => {
                rack.setParam(selected, "p2", v);
                forceUpdate((n) => n + 1);
              }}
            />
          )}
        </div>

        {meta.p1 && meta.p2 && (
          <FxXyPad
            x={rack.getParam(selected, "p1")}
            y={rack.getParam(selected, "p2")}
            color={meta.color}
            labelX={meta.p1.label}
            labelY={meta.p2.label}
            fmtX={meta.p1.fmt}
            fmtY={meta.p2.fmt}
            defX={meta.p1.def}
            defY={meta.p2.def}
            onChange={(x, y) => {
              rack.setParam(selected, "p1", x);
              rack.setParam(selected, "p2", y);
              forceUpdate((n) => n + 1);
            }}
          />
        )}

        {!meta.p1 && !meta.p2 && (
          <p className="text-[11px]" style={{ color: "var(--sk-soft)" }}>
            Tiens le pad pour inverser les derniers {meta.title.toLowerCase()}
          </p>
        )}
      </div>
    </div>
  );
}
