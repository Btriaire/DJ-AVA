"use client";
import { Drivers } from "../HifiSpeakers";
import { Clock, Keys, Leds, Place, Sw, Title, Tone, Vol, type StyleProps } from "../styleParts";
import "./blaster.css";

export function Blaster({ hifi, s, st, a, deck }: StyleProps) {
  const labels = ["100", "330", "1k", "3,3k", "10k"];
  const setBand = (k: number, v: number) => {
    hifi.set({ bands: s.bands.map((b, i) => ((i >> 1) === k ? v : b)) });
  };

  return (
    <section className="bb" aria-label="Radiocassette 1986">
      <div className="bb-antenna" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="bb-handle" aria-hidden="true">
        <span className="bb-clamp" />
        <span className="bb-clamp" />
      </div>

      <div className="bb-body">
        <span className="bb-screw bb-screw-tl" aria-hidden="true" />
        <span className="bb-screw bb-screw-tr" aria-hidden="true" />
        <span className="bb-screw bb-screw-bl" aria-hidden="true" />
        <span className="bb-screw bb-screw-br" aria-hidden="true" />

        <div className="bb-top">
          <div className="bb-power">
            <Sw k="power" hifi={hifi} s={s} />
          </div>

          <div className="bb-eq" role="group" aria-label="Égaliseur graphique">
            {labels.map((label, k) => (
              <div className="bb-slider" key={label}>
                <input
                  type="range"
                  className="hf-slide"
                  aria-label={`Égaliseur ${label} hertz`}
                  min={-12}
                  max={12}
                  step={1}
                  value={s.bands[2 * k] ?? 0}
                  onChange={(e) => setBand(k, Number(e.currentTarget.value))}
                />
                <span className="bb-slider-name">{label}</span>
              </div>
            ))}
          </div>

          <div className="bb-balance">
            <Tone k="balance" hifi={hifi} s={s} size={48} />
          </div>

          <div className="bb-vol">
            <Vol hifi={hifi} s={s} size={96} />
          </div>

          <div className="bb-loud">
            <Sw k="loudness" hifi={hifi} s={s} />
          </div>
        </div>

        <div className="bb-spk bb-spk-l">
          <div className="bb-frame">
            <div className="bb-drivers">
              <Drivers
                hifi={hifi}
                live={st.playing}
                side="l"
                parts={[["tweeter", "tweeter"], ["woofer", "woofer"]]}
              />
            </div>
          </div>
        </div>

        <div className="bb-mid">
          <div className="bb-brand-row">
            <span className="bb-brand">STEREO</span>
            <span className="bb-sub">4 HAUT-PARLEURS</span>
          </div>

          <Place st={st} a={a} className="bb-tuner">
            <span className="bb-band">FM</span>
            <div className="bb-dial">
              {["88", "92", "96", "100", "104", "108"].map((n) => (
                <span className="bb-freq" key={n}>
                  {n}
                </span>
              ))}
              <span className="bb-needle" />
            </div>
          </Place>

          <div className="bb-lcd">
            <Title st={st} />
            <Clock st={st} a={a} />
          </div>

          <div className="bb-leds">
            <Leds hifi={hifi} n={12} />
          </div>

          <div className="bb-door">{deck}</div>

          <div className="bb-keys">
            <Keys st={st} a={a} />
          </div>
        </div>

        <div className="bb-spk bb-spk-r">
          <div className="bb-frame">
            <div className="bb-drivers">
              <Drivers
                hifi={hifi}
                live={st.playing}
                side="r"
                parts={[["tweeter", "tweeter"], ["woofer", "woofer"]]}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
