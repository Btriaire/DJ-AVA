"use client";

import React, { useCallback, useEffect, useRef } from "react";

interface PlayPadsProps {
  slices: { a: number; b: number }[];
  playing: number | null;
  color: string;
  onDown: (i: number) => void;
  onPick: (i: number) => void;
  onCompare: (which: "orig" | "cur", down: boolean) => void;
  comparing: "orig" | "cur" | null;
}

export function PlayPads({
  slices,
  playing,
  color,
  onDown,
  onPick,
  onCompare,
  comparing,
}: PlayPadsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleKey = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const target = e.currentTarget as HTMLElement;
        const idx = parseInt(target.dataset.padIndex || "", 10);
        if (!Number.isNaN(idx)) onDown(idx);
      }
    },
    [onDown]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= "1" && e.key <= "8") {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < slices.length) onDown(idx);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slices.length, onDown]);

  const pad = (lit: boolean) => ({ className: `hw-pad flex h-[46px] w-[52px] flex-col items-center justify-center gap-0.5 touch-none select-none ${lit ? "hw-pad-hit" : "hw-pad-loaded"}`, style: { ["--rgb" as string]: color } });

  const handleCompareDown = (which: "orig" | "cur") => (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    onCompare(which, true);
  };

  const handleCompareUp = (which: "orig" | "cur") => (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.buttons === 0) onCompare(which, false);
  };

  const handleCompareLeave = (which: "orig" | "cur") => (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.buttons === 0) onCompare(which, false);
  };

  const compareLabel = (which: "orig" | "cur") =>
    which === "orig"
      ? "Maintenir pour écouter l'original"
      : "Maintenir pour écouter la version retouchée";

  return (
    <div ref={containerRef} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="hw-cap">
          Pads de jeu
        </span>
        <span className="text-[10px] text-soft">
          touches 1 à 8 · Maj + clic sélectionne
        </span>
      </div>

      <div className="flex flex-wrap gap-2 items-end">
        {slices.length === 0 ? (
          <span className="text-[11px] text-soft">
            Pas de parties : ouvre une cellule.
          </span>
        ) : (
          slices.map((s, i) => {
            const lit = playing === i;
            return (
              <div key={i} className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  data-pad-index={i}
                  {...pad(lit)}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {}
                    if (e.shiftKey) onPick(i);
                    else onDown(i);
                  }}
                  onKeyDown={handleKey}
                  aria-label={`Jouer la partie ${i + 1} (${s.a.toFixed(2)} à ${s.b.toFixed(2)} s)`}
                  title={`Clic : jouer · Maj + clic : sélectionner cette partie · touche ${i + 1}`}
                >
                  <span className="text-[13px] font-bold leading-none">
                    {i + 1}
                  </span>
                  <span className="text-[10px] font-mono leading-none">
                    {(s.b - s.a).toFixed(2)} s
                  </span>
                </button>
              </div>
            );
          })
        )}

        <div className="w-px h-12 bg-line mx-1" />

        {(["orig", "cur"] as const).map((which) => {
          const lit = comparing === which;
          const label = which === "orig" ? "Orig" : "Ret.";
          return (
            <div key={which} className="flex flex-col items-center gap-1">
              <button
                type="button"
                {...pad(lit)}
                onPointerDown={handleCompareDown(which)}
                onPointerUp={handleCompareUp(which)}
                onPointerCancel={handleCompareUp(which)}
                onPointerLeave={handleCompareLeave(which)}
                aria-label={compareLabel(which)}
              >
                <span className="text-[13px] font-bold leading-none">
                  {label}
                </span>
                <span className="text-[10px] font-mono leading-none">
                  maintenir
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
