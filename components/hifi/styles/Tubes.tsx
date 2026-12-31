"use client";
import { Needle } from "../HifiAmp";
import { Clock, Keys, Place, Sw, Title, Tone, Vol, type StyleProps } from "../styleParts";
import "./tubes.css";

export function Tubes({ hifi, s, st, a, deck }: StyleProps) {
  const parts = [
    { id: "trafo-gauche", kind: "trafo" },
    { id: "petite-gauche-1", kind: "small" },
    { id: "petite-gauche-2", kind: "small" },
    { id: "tube-1", kind: "tube" },
    { id: "tube-2", kind: "tube" },
    { id: "tube-3", kind: "tube" },
    { id: "tube-4", kind: "tube" },
    { id: "petite-droite-1", kind: "small" },
    { id: "petite-droite-2", kind: "small" },
    { id: "trafo-droite", kind: "trafo" },
  ] as const;

  return (
    <section className="tb" aria-label="Ampli à lampes" data-on={s.power ? "true" : "false"}>
      <div className="tb-shelf">
        <div className="tb-deck">{deck}</div>
      </div>

      <div className="tb-amp">
        <div className="tb-top" aria-hidden="true">
          {parts.map((p) => {
            if (p.kind === "trafo") {
              return (
                <div className="tb-trafo" key={p.id}>
                  <span className="tb-plaque">AVA 300B</span>
                </div>
              );
            }
            const small = p.kind === "small";
            return (
              <div className={small ? "tb-lamp tb-small" : "tb-lamp tb-tube"} key={p.id}>
                <span className="tb-glass">
                  <span className="tb-getter" />
                  <span className="tb-plate" />
                  <span className="tb-halo" />
                  <span className="tb-fil" />
                </span>
                <span className="tb-base" />
              </div>
            );
          })}
        </div>

        <div className="tb-chassis">
          <div className="tb-grid">
            <div className="tb-col tb-left">
              <Vol hifi={hifi} s={s} size={118} />
            </div>

            <div className="tb-col tb-mid">
              <div className="tb-needles">
                <Needle side="Gauche" hifi={hifi} s={s} />
                <Needle side="Droite" hifi={hifi} s={s} />
              </div>
              <div className="tb-keys">
                <Keys st={st} a={a} />
              </div>
            </div>

            <div className="tb-col tb-right">
              <div className="tb-tones">
                <Tone k="bass" hifi={hifi} s={s} size={48} />
                <Tone k="treble" hifi={hifi} s={s} size={48} />
                <Tone k="balance" hifi={hifi} s={s} size={48} />
              </div>
              <div className="tb-switches">
                <Sw k="power" hifi={hifi} s={s} />
                <Sw k="direct" hifi={hifi} s={s} />
                <Sw k="loudness" hifi={hifi} s={s} />
              </div>
            </div>
          </div>
          <span className="tb-wood" aria-hidden="true" />
        </div>
      </div>

      <div className="tb-strip">
        <Place st={st} a={a} className="tb-line">
          <span className="tb-line-fill" />
        </Place>
        <span className="tb-title">
          <Title st={st} />
        </span>
        <span className="tb-clock">
          <Clock st={st} a={a} />
        </span>
      </div>
    </section>
  );
}
