"use client";

import React from "react";

type IconId =
  | "echo"
  | "reverb"
  | "dub"
  | "tape"
  | "freeze"
  | "wash"
  | "echoout"
  | "sweep"
  | "wobble"
  | "flanger"
  | "phaser"
  | "vowel"
  | "ring"
  | "crush"
  | "gate"
  | "roll"
  | "brake"
  | "reverse"
  | "pump"
  | "pan"
  | "scatter"
  | "mash"
  | "halftime"
  | "double"
  | "noise"
  | "build"
  | "rise"
  | "pitch";

const iconMap: Record<IconId, () => React.ReactNode> = {
  echo: () => (
    <>
      <path d="M 6 12 A 6 6 0 0 1 18 12" />
      <path d="M 8 12 A 4 4 0 0 1 16 12" />
      <path d="M 10 12 A 2 2 0 0 1 14 12" />
    </>
  ),
  reverb: () => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M 7 12 Q 9 8 11 12 T 15 12 T 19 12" />
    </>
  ),
  dub: () => (
    <>
      <path d="M 4 10 L 8 8 L 8 16 L 4 14 Z" />
      <path d="M 12 10 A 4 4 0 0 1 12 14" />
      <path d="M 15 8 A 6 6 0 0 1 15 16" />
    </>
  ),
  tape: () => (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="16" cy="12" r="2" />
    </>
  ),
  freeze: () => (
    <>
      <line x1="12" y1="4" x2="12" y2="20" />
      <line x1="5" y1="8" x2="19" y2="16" />
      <line x1="5" y1="16" x2="19" y2="8" />
    </>
  ),
  wash: () => (
    <>
      <path d="M 4 12 Q 6 8 8 12 T 12 12" />
      <line x1="14" y1="10" x2="20" y2="10" />
      <line x1="14" y1="14" x2="20" y2="14" />
    </>
  ),
  echoout: () => (
    <>
      <path d="M 4 12 A 4 4 0 0 1 12 12" />
      <path d="M 6 12 A 2 2 0 0 1 10 12" />
      <path d="M 14 12 L 20 12 M 18 10 L 20 12 L 18 14" />
    </>
  ),
  sweep: () => (
    <>
      <path d="M 4 8 L 10 8 L 18 16" />
    </>
  ),
  wobble: () => (
    <>
      <path d="M 4 12 Q 7 6 10 12 T 16 12 T 20 12" />
    </>
  ),
  flanger: () => (
    <>
      <path d="M 4 12 Q 7 8 10 12 T 16 12 T 20 12" />
      <path d="M 4 14 Q 7 10 10 14 T 16 14 T 20 14" />
    </>
  ),
  phaser: () => (
    <>
      <path d="M 4 12 Q 7 8 10 12 L 12 12 Q 15 8 18 12 L 20 12" />
    </>
  ),
  vowel: () => (
    <>
      <ellipse cx="12" cy="12" rx="6" ry="8" />
    </>
  ),
  ring: () => (
    <>
      <circle cx="9" cy="12" r="4" />
      <circle cx="15" cy="12" r="4" />
    </>
  ),
  crush: () => (
    <>
      <path d="M 4 16 L 8 16 L 8 12 L 12 12 L 12 8 L 16 8 L 16 4 L 20 4" />
    </>
  ),
  gate: () => (
    <>
      <path d="M 4 16 L 4 8 L 8 8 L 8 16 L 12 16 L 12 8 L 16 8 L 16 16 L 20 16" />
    </>
  ),
  roll: () => (
    <>
      <line x1="6" y1="8" x2="6" y2="16" />
      <line x1="12" y1="8" x2="12" y2="16" />
      <line x1="18" y1="8" x2="18" y2="16" />
    </>
  ),
  brake: () => (
    <>
      <path d="M 4 6 Q 12 6 16 16 L 20 16" />
    </>
  ),
  reverse: () => (
    <>
      <path d="M 16 12 L 8 12 M 10 8 L 8 12 L 10 16" />
      <path d="M 8 12 A 4 4 0 0 0 16 12" />
    </>
  ),
  pump: () => (
    <>
      <path d="M 4 8 L 12 16 L 20 8" />
    </>
  ),
  pan: () => (
    <>
      <path d="M 4 12 L 8 12 M 6 10 L 8 12 L 6 14" />
      <path d="M 20 12 L 16 12 M 18 10 L 16 12 L 18 14" />
    </>
  ),
  scatter: () => (
    <>
      <circle cx="6" cy="8" r="1" />
      <circle cx="12" cy="14" r="1" />
      <circle cx="18" cy="6" r="1" />
      <circle cx="16" cy="18" r="1" />
    </>
  ),
  mash: () => (
    <>
      <rect x="4" y="4" width="6" height="6" />
      <rect x="14" y="14" width="6" height="6" />
      <rect x="14" y="4" width="6" height="6" />
      <rect x="4" y="14" width="6" height="6" />
    </>
  ),
  halftime: () => (
    <>
      <line x1="6" y1="18" x2="18" y2="6" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="16" cy="16" r="1.5" />
    </>
  ),
  double: () => (
    <>
      <path d="M 8 8 L 12 4 L 16 8" />
      <path d="M 8 16 L 12 12 L 16 16" />
    </>
  ),
  noise: () => (
    <>
      <path d="M 4 18 L 6 14 L 8 16 L 10 10 L 12 12 L 14 6 L 16 8 L 18 4 L 20 6" />
    </>
  ),
  build: () => (
    <>
      <line x1="6" y1="16" x2="6" y2="12" />
      <line x1="12" y1="16" x2="12" y2="8" />
      <line x1="18" y1="16" x2="18" y2="4" />
    </>
  ),
  rise: () => (
    <>
      <path d="M 12 20 L 12 4 M 8 8 L 12 4 L 16 8" />
    </>
  ),
  pitch: () => (
    <>
      <path d="M 10 16 L 10 6 L 16 4 L 16 14" />
      <circle cx="8" cy="16" r="2" />
      <path d="M 18 10 L 18 4 M 16 6 L 18 4 L 20 6" />
    </>
  ),
};

export function FxIcon({ id, size = 18 }: { id: string; size?: number }) {
  const renderIcon = iconMap[id as IconId];
  const children = renderIcon ? renderIcon() : <circle cx="12" cy="12" r="4" />;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
