"use client";
import { type CSSProperties } from "react";
import { Drivers } from "../HifiSpeakers";
import { Clock, Keys, Place, Sw, Title, Tone, Vol, type StyleProps } from "../styleParts";
import "./cabinet.css";

export function Cabinet({ hifi, s, st, a, deck }: StyleProps) {
  const cities: readonly (readonly string[])[] = [
    ["Paris", "Lyon", "Bruxelles", "Genève"],
    ["Londres", "Vienne", "Rome", "Madrid"],
    ["Oslo", "Athènes", "Tunis", "Lisbonne"],
  ];
  const spines: readonly number[] = [78, 86, 72, 90, 80, 68, 88, 74, 84, 70, 92, 76, 86, 80];

  return (
    <section className="mb" aria-label="Meuble radio 1962">
      <div className="mb-lid" aria-hidden="true" />

      <div className="mb-well">
        <div className="mb-slot" aria-hidden="true">
          {spines.map((h, i) => (
            <i key={i} style={{ "--h": h } as CSSProperties} />
          ))}
        </div>
        <div className="mb-deck">{deck}</div>
        <div className="mb-slot" aria-hidden="true">
          {spines.map((h, i) => (
            <i key={i} style={{ "--h": h } as CSSProperties} />
          ))}
        </div>
      </div>

      <div className="mb-front">
        <div className="mb-cloth">
          <Drivers
            hifi={hifi}
            live={st.playing}
            side="l"
            parts={[["medium", "medium-noir"], ["woofer", "woofer"]]}
          />
        </div>

        <div className="mb-mid">
          <Place st={st} a={a} className="mb-dial">
            <div className="mb-cities">
              {cities.map((row) => (
                <div className="mb-line" key={row.join("-")}>
                  {row.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              ))}
            </div>
            <i className="mb-needle" />
          </Place>

          <div className="mb-info">
            <div className="mb-eye" aria-hidden="true" />
            <div className="mb-title">
              <Title st={st} />
            </div>
            <Clock st={st} a={a} />
          </div>

          <div className="mb-keys">
            <Keys st={st} a={a} />
          </div>

          <div className="mb-row">
            <Vol hifi={hifi} s={s} size={92} />
            <div className="mb-tones">
              <Tone k="bass" hifi={hifi} s={s} size={48} />
              <Tone k="treble" hifi={hifi} s={s} size={48} />
            </div>
            <Sw k="power" hifi={hifi} s={s} />
          </div>
        </div>

        <div className="mb-cloth">
          <Drivers
            hifi={hifi}
            live={st.playing}
            side="r"
            parts={[["medium", "medium-noir"], ["woofer", "woofer"]]}
          />
        </div>
      </div>

      <div className="mb-legs" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
    </section>
  );
}
