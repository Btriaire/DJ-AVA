"use client";
import { Needle } from "../HifiAmp";
import { Clock, Keys, Place, Sw, Title, Tone, Vol, type StyleProps } from "../styleParts";
import "./receiver.css";

export function Receiver({ hifi, s, st, a, deck }: StyleProps) {
  const fm = ["88", "90", "92", "94", "96", "98", "100", "102", "104", "106", "108"] as const;
  const am = ["54", "60", "70", "80", "100", "120", "160"] as const;

  return (
    <section className="rv" aria-label="Receiver 1974">
      <div className="rv-deck">{deck}</div>

      <div className="rv-case">
        <div className="rv-glass">
          <div className="rv-meters">
            <div className="rv-meter">
              <Needle side="Gauche" hifi={hifi} s={s} />
            </div>
            <div className="rv-meter">
              <Needle side="Droite" hifi={hifi} s={s} />
            </div>
          </div>

          <Place st={st} a={a} className="rv-dial">
            <div className="rv-scale">
              <span className="rv-scale-name">FM</span>
              <div className="rv-scale-items">
                {fm.map((n) => (
                  <span className="rv-scale-item" key={n}>{n}</span>
                ))}
              </div>
            </div>

            <div className="rv-scale">
              <span className="rv-scale-name">AM</span>
              <div className="rv-scale-items">
                {am.map((n) => (
                  <span className="rv-scale-item" key={n}>{n}</span>
                ))}
              </div>
            </div>

            <i className="rv-needle" />
          </Place>

          <div className="rv-info">
            <span className="rv-stereo" data-on={st.playing ? "" : undefined}>STÉRÉO</span>
            <div className="rv-title-line">
              <Title st={st} />
            </div>
            <div className="rv-time">
              <Clock st={st} a={a} />
            </div>
          </div>
        </div>

        <div className="rv-panel">
          <div className="rv-top">
            <Sw k="power" hifi={hifi} s={s} />
            <div className="rv-tones">
              <Tone k="bass" hifi={hifi} s={s} size={48} />
              <Tone k="treble" hifi={hifi} s={s} size={48} />
              <Tone k="balance" hifi={hifi} s={s} size={48} />
            </div>
            <div className="rv-keys">
              <Keys st={st} a={a} />
            </div>
          </div>

          <div className="rv-switches">
            <Sw k="loudness" hifi={hifi} s={s} />
            <Sw k="direct" hifi={hifi} s={s} />
            <Sw k="muting" hifi={hifi} s={s} />
            <Sw k="subsonic" hifi={hifi} s={s} />
          </div>

          <div className="rv-vol">
            <Vol hifi={hifi} s={s} size={132} />
          </div>
        </div>
      </div>
    </section>
  );
}
