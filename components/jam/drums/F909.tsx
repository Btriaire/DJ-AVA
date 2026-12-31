"use client";

import { Fill, Main, Pats, Pick, Run, Steps, VKnob, useMachine, useScreen } from "../drumFrontKit";
import "./F909.css";

export function F909() {
  const { bpm } = useScreen();
  const { m } = useMachine();
  const selected = Number(m.selectedCh ?? 0);
  const bpmText = String(bpm ?? 0).padStart(3, "0").slice(-3);

  return (
    <div className="df df-909">
      <section className="df-side" aria-label="Tempo et affichage">
        <h1 className="df-title">AVA 909</h1>
        <div className="df-screen" aria-label={`Tempo ${bpm} BPM`}>
          <span className="screen-digits">{bpmText}</span>
          <span className="screen-unit">BPM</span>
        </div>
        <div className="tempo-wrap">
          <Main k="tempo" t="TEMPO" s="m" c="kb-noir ks-m main-tempo" />
        </div>
      </section>

      <section className="df-panel" aria-label="Voix">
        <div className="voice w5" data-sel={selected === 0 ? "1" : "0"}>
          <Pick v={0} c="voice-title">BASS DRUM</Pick>
          <div className="voice-knobs">
            <VKnob v={0} k="tune" t="TUNE" s="m" c="kb-ivory ks-m" />
            <VKnob v={0} k="level" t="LEVEL" s="m" c="kb-ivory ks-m" />
            <VKnob v={0} k="tone" t="ATTACK" s="m" c="kb-ivory ks-m" />
            <VKnob v={0} k="decay" t="DECAY" s="m" c="kb-ivory ks-m" />
          </div>
        </div>

        <div className="voice w5" data-sel={selected === 1 ? "1" : "0"}>
          <Pick v={1} c="voice-title">SNARE</Pick>
          <div className="voice-knobs">
            <VKnob v={1} k="tune" t="TUNE" s="m" c="kb-ivory ks-m" />
            <VKnob v={1} k="level" t="LEVEL" s="m" c="kb-ivory ks-m" />
            <VKnob v={1} k="tone" t="TONE" s="m" c="kb-ivory ks-m" />
            <VKnob v={1} k="drive" t="SNAPPY" s="m" c="kb-ivory ks-m" />
          </div>
        </div>

        <div className="voice w3" data-sel={selected === 6 ? "1" : "0"}>
          <Pick v={6} c="voice-title">LOW TOM</Pick>
          <div className="voice-knobs">
            <VKnob v={6} k="tune" t="TUNE" s="s" c="kb-ivory ks-s" />
            <VKnob v={6} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
            <VKnob v={6} k="decay" t="DECAY" s="s" c="kb-ivory ks-s" />
          </div>
        </div>

        <div className="voice w3" data-sel={selected === 3 ? "1" : "0"}>
          <Pick v={3} c="voice-title">RIM SHOT</Pick>
          <div className="voice-knobs">
            <VKnob v={3} k="tune" t="TUNE" s="s" c="kb-ivory ks-s" />
            <VKnob v={3} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
          </div>
        </div>

        <div className="voice w3" data-sel={selected === 2 ? "1" : "0"}>
          <Pick v={2} c="voice-title">HAND CLAP</Pick>
          <div className="voice-knobs">
            <VKnob v={2} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
            <VKnob v={2} k="tone" t="TONE" s="s" c="kb-ivory ks-s" />
          </div>
        </div>

        <div className="voice w3" data-sel={selected === 4 ? "1" : "0"}>
          <Pick v={4} c="voice-title">CLOSED HAT</Pick>
          <div className="voice-knobs">
            <VKnob v={4} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
            <VKnob v={4} k="tune" t="TUNE" s="s" c="kb-ivory ks-s" />
            <VKnob v={4} k="decay" t="DECAY" s="s" c="kb-ivory ks-s" />
          </div>
        </div>

        <div className="voice w5" data-sel={selected === 5 ? "1" : "0"}>
          <Pick v={5} c="voice-title">OPEN HAT</Pick>
          <div className="voice-knobs">
            <VKnob v={5} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
            <VKnob v={5} k="tone" t="TONE" s="s" c="kb-ivory ks-s" />
            <VKnob v={5} k="decay" t="DECAY" s="s" c="kb-ivory ks-s" />
          </div>
        </div>

        <div className="voice w5" data-sel={selected === 7 ? "1" : "0"}>
          <Pick v={7} c="voice-title">CRASH</Pick>
          <div className="voice-knobs">
            <VKnob v={7} k="level" t="LEVEL" s="s" c="kb-ivory ks-s" />
            <VKnob v={7} k="tune" t="TUNE" s="s" c="kb-ivory ks-s" />
            <VKnob v={7} k="decay" t="DECAY" s="s" c="kb-ivory ks-s" />
          </div>
        </div>
      </section>

      <Steps c="main-steps" />

      <section className="df-deck" aria-label="Commandes de lecture">
        <div className="deck-switches">
          <Run c="run" />
          <Fill c="fill">FILL</Fill>
        </div>
        <div className="pats-block">
          <span className="mini-label">PATS</span>
          <Pats c="pats" />
        </div>
        <Main k="volume" t="VOLUME" s="s" c="kb-noir ks-s main-vol" />
        <Main k="swing" t="SWING" s="s" c="kb-noir ks-s main-swing" />
      </section>
    </div>
  );
}
