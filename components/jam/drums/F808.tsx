"use client";
import { Main, VKnob, Pick, Run, Pats, Fill, Clear, Steps, VOICES } from "../drumFrontKit";
import "./F808.css";

const CODES = ["BD", "SD", "CP", "RS", "CH", "OH", "LT", "CY"];

export function F808() {

  return (
    <div className="df df-808">
      <div className="df-808-top">
        <div className="df-808-brand">
          <span className="df-808-title">RHYTHM COMPOSER</span>
          <span className="df-808-ava">AVA 808</span>
        </div>
      </div>

      <div className="df-808-main">
        <section className="df-808-left" aria-label="Master">
          <div className="df-808-main-item df-808-main-tempo">
            <Main k="tempo" s="xl" t="TEMPO" />
          </div>
          <div className="df-808-main-item df-808-main-volume">
            <Main k="volume" s="l" t="MASTER VOLUME" />
          </div>
          <div className="df-808-main-item df-808-main-swing">
            <Main k="swing" s="m" t="SHUFFLE" />
          </div>
        </section>

        <section className="df-808-voices" aria-label="Voices">
          {VOICES.map((v, i) => (
            <div className="df-808-voice" key={v}>
              <div className="df-808-code">{CODES[i]}</div>
              <VKnob v={v} k="level" t="LEVEL" s="s" c="df-808-vk df-808-vk-level" />
              <VKnob v={v} k="tone" t="TONE" s="s" c="df-808-vk" />
              <VKnob v={v} k="decay" t="DECAY" s="s" c="df-808-vk" />
              <VKnob v={v} k="tune" t="TUNE" s="s" c="df-808-vk" />
              <Pick v={v} c="df-808-pick">PAS</Pick>
            </div>
          ))}
        </section>
      </div>

      <div className="df-808-bottom">
        <div className="df-808-transport">
          <Run c="df-808-run" on="START/STOP" off="START/STOP" />
          <Pats c="df-808-pats" />
          <Fill c="df-808-fill">FILL</Fill>
          <Clear c="df-808-clear">CLEAR</Clear>
        </div>
        <Steps c="df-808-steps" />
      </div>
    </div>
  );
}
