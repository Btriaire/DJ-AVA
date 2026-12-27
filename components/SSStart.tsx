"use client";

import { HwButton } from "./hw/HwButton";

const STEM_LABELS: Record<string, string> = {
  drums: "Batterie",
  bass: "Basse",
  vocals: "Voix",
  other: "Autres",
  guitar: "Guitare",
  piano: "Piano",
};

function stemLabel(raw: string): string {
  return STEM_LABELS[raw] ?? raw;
}

function PlayIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  );
}

interface StepProps {
  num: number;
  title: string;
  help: string;
  done: boolean;
  children: React.ReactNode;
}

function Step({ num, title, help, done, children }: StepProps) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="hw-cap flex items-center gap-2"><i aria-hidden="true" className="hw-lamp" data-on={done || undefined} />{num} · {title}</h4>
      <p className="text-[11px] text-soft">{help}</p>
      <div className="flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

export function SSStart(props: {
  loaded: string | null;
  decks: { side: "A" | "B"; name: string | null; stems: string[]; playing: boolean }[];
  onDeck: (side: "A" | "B") => void;
  onStem: (side: "A" | "B", i: number) => void;
  onCapture: (bars: number) => void;
  onFile: () => void;
  listening: boolean;
  onListen: () => void;
  mode: "keys" | "pads" | "seq";
  onMode: (m: "keys" | "pads" | "seq") => void;
}) {
  const {
    loaded,
    decks,
    onDeck,
    onStem,
    onCapture,
    onFile,
    listening,
    onListen,
    mode,
    onMode,
  } = props;

  const anyPlaying = decks.some((d) => d.playing);

  return (
    <div
      className="hw-group p-3"
    >
      <div className="grid gap-3 lg:grid-cols-3">
        <Step
          num={1}
          title="Choisis un son"
          help={
            loaded
              ? `Chargé : ${loaded}`
              : "Un morceau, un de ses stems, quelques mesures capturées ou un fichier."
          }
          done={loaded !== null}
        >
          {decks.map((deck) =>
            deck.name ? (
              <div key={deck.side} className="flex flex-col gap-1">
                <span className="hw-cap">
                  Platine {deck.side}
                </span>
                <HwButton
                  label="Tout le morceau"
                  onClick={() => onDeck(deck.side)}
                />
                {deck.stems.map((stem, i) => (
                  <HwButton
                    key={i}
                    label={stemLabel(stem)}
                    onClick={() => onStem(deck.side, i)}
                  />
                ))}
              </div>
            ) : (
              <p key={deck.side} className="text-[11px] text-soft">
                Platine {deck.side} vide : charge un morceau sur la platine
              </p>
            )
          )}
          <div className="flex flex-col gap-1">
            <span className="hw-cap">
              Capturer
            </span>
            <div className="flex gap-1">
              <HwButton
                label="1 mes."
                onClick={() => onCapture(1)}
                disabled={!anyPlaying}
                title="Prend les dernières mesures entendues sur la platine (elle doit jouer)"
              />
              <HwButton
                label="2 mes."
                onClick={() => onCapture(2)}
                disabled={!anyPlaying}
                title="Prend les dernières mesures entendues sur la platine (elle doit jouer)"
              />
              <HwButton
                label="4 mes."
                onClick={() => onCapture(4)}
                disabled={!anyPlaying}
                title="Prend les dernières mesures entendues sur la platine (elle doit jouer)"
              />
            </div>
          </div>
          <div className="flex"><HwButton label="Fichier…" onClick={onFile} /></div>
        </Step>

        <Step
          num={2}
          title="Écoute-le"
          help={loaded ? "Le son entier, une fois." : "D'abord un son (étape 1)."}
          done={loaded !== null}
        >
          <button
            type="button"
            onClick={onListen}
            disabled={!loaded}
            aria-pressed={listening}
            className="hw-go flex min-h-11 items-center gap-2 self-start px-6"
          >
            {listening ? <StopIcon /> : <PlayIcon />}
            {listening ? "Arrêter" : "Écouter"}
          </button>
        </Step>

        <Step
          num={3}
          title="Joue-le"
          help="Pads : 16 tranches du son. Clavier : touches A à K, comme un piano. Séquence : un motif en boucle."
          done={false}
        >
          <div className="flex flex-wrap gap-1.5">
          <HwButton
            label="Pads"
            onClick={() => onMode("pads")}
            on={mode === "pads"}
          />
          <HwButton
            label="Clavier"
            onClick={() => onMode("keys")}
            on={mode === "keys"}
          />
          <HwButton
            label="Séquence"
            onClick={() => onMode("seq")}
            on={mode === "seq"}
          />
          </div>
          <p className="text-[11px] text-soft">
            Les pads et le clavier sont juste en dessous.
          </p>
        </Step>
      </div>
    </div>
  );
}
