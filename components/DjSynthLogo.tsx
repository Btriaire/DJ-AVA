"use client";
import { setDjLive, useDjLive } from "@/lib/djLive";
import { FORCE_LABEL } from "@/lib/djForce";

// The DJ-SYNTH sign of the console: lit, with moving bars, only while the intelligent DJ really works (a move was just
// made, or the stems of a song are in use). A click switches it on or off.
const BARS = [0.55, 0.9, 0.7, 1, 0.65, 0.85, 0.5];

export function DjSynthLogo() {
  const live = useDjLive(), on = live.on, lit = on && (!!live.action || live.stems > 0);
  const state = !on ? "éteint" : lit ? "en action" : "en veille";
  return (
    <button
      type="button"
      onClick={() => setDjLive({ on: !on })}
      aria-pressed={on}
      aria-label={`Logo DJ-Synth : DJ intelligent ${state}. Cliquer pour ${on ? "l'éteindre" : "l'allumer"}.`}
      title={on ? `DJ intelligent ${state} (force ${live.force}, ${FORCE_LABEL[live.force]}). Cliquer pour l'éteindre.` : "DJ intelligent éteint. Cliquer pour l'allumer."}
      className="hw-screen block w-full px-2.5 py-2"
    >
      <style>{`
        @keyframes djlogo-bar { 0%,100% { transform: scaleY(.35); } 50% { transform: scaleY(1); } }
        @media (prefers-reduced-motion: no-preference) { .djlogo-bar { transform-origin: 50% 100%; animation: djlogo-bar 1.1s ease-in-out infinite; } }
      `}</style>
      <span className={`block text-[18px] font-bold ${lit ? "text-led" : "text-ink"}`}>DJ-SYNTH</span>
      <span aria-hidden className="mx-auto my-1.5 flex h-3 w-24 items-end justify-between">
        {BARS.map((h, i) => <i key={i} className={`w-2.5 ${lit ? "djlogo-bar bg-led" : "bg-lane"}`} style={{ height: `${h * 100}%`, animationDelay: `${i * 0.13}s` }} />)}
      </span>
      <span className="flex items-center justify-center gap-2 text-[11px] text-soft">DJ {state}{on && <span className="font-mono">{live.force}/5</span>}</span>
    </button>
  );
}
