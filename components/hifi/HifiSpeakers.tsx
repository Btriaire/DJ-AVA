"use client";

import { useRef } from "react";
import type { BoxId, Hifi } from "@/lib/audio/hifi";
import { useFrames } from "./parts";

export const DRIVERS: Record<
  BoxId,
  {
    model: string;
    parts: readonly (readonly [
      "tweeter" | "medium" | "woofer" | "corne" | "membrane" | "event",
      string,
    ])[];
  }
> = {
  noyer: {
    model: "AVA SB-7000",
    parts: [
      ["tweeter", "tweeter"],
      ["medium", "medium"],
      ["woofer", "woofer"],
    ],
  },
  studio: {
    model: "AVA 4343",
    parts: [
      ["corne", "corne"],
      ["medium", "medium-blanc"],
      ["woofer", "woofer-blanc"],
      ["event", ""],
    ],
  },
  proche: {
    model: "AVA NS-10",
    parts: [
      ["tweeter", "tweeter"],
      ["woofer", "woofer-blanc"],
    ],
  },
  panneau: {
    model: "AVA ESL-57",
    parts: [["membrane", ""]],
  },
  colonne: {
    model: "AVA CX-100",
    parts: [
      ["medium", "medium-noir"],
      ["tweeter", "tweeter"],
      ["medium", "medium-noir"],
      ["medium", "medium-noir"],
      ["medium", "medium-noir"],
    ],
  },
  pavillon: {
    model: "AVA K-400",
    parts: [
      ["corne", "corne"],
      ["woofer", "woofer"],
      ["event", ""],
    ],
  },
  neon: {
    model: "AVA MX-90",
    parts: [
      ["tweeter", "tweeter"],
      ["medium", "medium-kevlar"],
      ["woofer", "woofer-kevlar"],
      ["event", ""],
    ],
  },
};

export type Part = (typeof DRIVERS)[BoxId]["parts"][number];

// how much each kind of driver may grow, and the band of hifi.cones() that pushes it. A horn and a vent do not move.
const REACH: Partial<Record<Part[0], readonly [band: 0 | 1 | 2, reach: number]>> = { woofer: [0, 0.1], medium: [1, 0.04], tweeter: [2, 0.02], membrane: [0, 0.03] };

// the drivers of one side, moved by the sound of that side
export function Drivers({ hifi, live, side, parts }: { hifi: Hifi; live: boolean; side: "l" | "r"; parts: readonly Part[] }) {
  const cones = useRef<(HTMLElement | null)[]>([]), still = useRef(false);
  useFrames(() => {
    if (!live && still.current) return;
    still.current = !live;
    const out = hifi.cones();
    parts.forEach(([kind], i) => {
      const el = cones.current[i], r = REACH[kind];
      if (el && r) el.style.transform = live ? `${kind === "membrane" ? "scaleX" : "scale"}(${(1 + r[1] * out[r[0] + (side === "l" ? 0 : 3)]).toFixed(4)})` : "none";
    });
  }, 60);
  return parts.map(([kind, img], i) => {
    const style = img ? { backgroundImage: `url(/hifi/${img}.webp)` } : undefined;
    return <i key={`${kind}-${i}`} className={`hf-drv hf-${kind}`} style={style}><b ref={(el) => { cones.current[i] = el; }} style={style} /></i>;
  });
}

export function HifiSpeaker({ hifi, live, side, box }: { hifi: Hifi; live: boolean; side: "l" | "r"; box: BoxId }) {
  const { model, parts } = DRIVERS[box];
  return <div className="hf-speaker" data-box={box} aria-hidden="true"><div className="hf-baffle"><Drivers hifi={hifi} live={live} side={side} parts={parts} /><em>{model}</em></div></div>;
}
