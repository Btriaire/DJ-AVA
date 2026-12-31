"use client";
import { Clock, Keys, Place, Sw, Title, type StyleProps } from "../styleParts";
import "./danish.css";

type DkSlide = {
  id: string;
  name: string;
  min: number;
  max: number;
  step: number;
  val: number;
  text: string;
  apply: (v: number) => void;
};

export function Danish({ hifi, s, st, a, deck }: StyleProps) {
  const slides: DkSlide[] = [
    {
      id: "volume",
      name: "Volume",
      min: 0,
      max: 1,
      step: 0.01,
      val: s.volume,
      text: `${Math.round(s.volume * 100)} %`,
      apply: (v: number) => hifi.set({ volume: v }),
    },
    {
      id: "bass",
      name: "Graves",
      min: -10,
      max: 10,
      step: 1,
      val: s.bass,
      text: s.bass > 0 ? `+${s.bass}` : `${s.bass}`,
      apply: (v: number) => hifi.set({ bass: v }),
    },
    {
      id: "treble",
      name: "Aigus",
      min: -10,
      max: 10,
      step: 1,
      val: s.treble,
      text: s.treble > 0 ? `+${s.treble}` : `${s.treble}`,
      apply: (v: number) => hifi.set({ treble: v }),
    },
    {
      id: "balance",
      name: "Balance",
      min: -1,
      max: 1,
      step: 0.1,
      val: s.balance,
      text:
        s.balance === 0
          ? "0"
          : `${s.balance > 0 ? "D" : "G"} ${Math.abs(s.balance).toFixed(1)}`,
      apply: (v: number) => hifi.set({ balance: v }),
    },
  ];

  return (
    <section className="dk" aria-label="Chaîne danoise 1978">
      <div className="dk-body">
        <div className="dk-disc">{deck}</div>
        <div className="dk-side">
          <div className="dk-glass">
            <div className="dk-l1">
              <Title st={st} />
              <Clock st={st} a={a} />
            </div>
            <Place st={st} a={a} className="dk-line">
              <span className="dk-dot" />
            </Place>
          </div>
          <div className="dk-keys">
            <Keys st={st} a={a} />
          </div>
          <div className="dk-slides">
            {slides.map((d) => (
              <label className="dk-row" key={d.id}>
                <span className="dk-name">{d.name}</span>
                <input
                  type="range"
                  min={d.min}
                  max={d.max}
                  step={d.step}
                  value={d.val}
                  aria-label={d.name}
                  onChange={(e) => d.apply(Number(e.target.value))}
                />
                <span className="dk-val">{d.text}</span>
              </label>
            ))}
          </div>
          <div className="dk-sw">
            <Sw k="power" hifi={hifi} s={s} />
            <Sw k="loudness" hifi={hifi} s={s} />
            <Sw k="muting" hifi={hifi} s={s} />
          </div>
        </div>
      </div>
    </section>
  );
}
