// The synthesizer that doubles the chords of the song during a move of the stage (lib/audio/stageShow.ts): eight bars made ahead from the notes read at preparation, played on the melody's own channel.
import type { DJEngine } from "./engine";
import { stageShow, type SideId } from "./stageShow";
import { songToCtx } from "./stemJam";
import type { Move } from "../liveShow";
import { keyOfNotes, renderLayer, type Layer } from "../studioVstRender";

const PAD: Layer = { vst: "solina", preset: "", from: "chords", play: "chord", pattern: "house", octave: 0 };
const ready = new WeakSet<DJEngine>();
export function stageDouble(engine: DJEngine): void {
  if (ready.has(engine)) return; ready.add(engine);
  const on: Partial<Record<SideId, { stop: () => void }>> = {};
  stageShow(engine).onDouble = (side: SideId, m: Move, start: boolean) => {
    on[side]?.stop(); delete on[side]; if (!start) return;
    const d = side === "A" ? engine.deckA : engine.deckB, notes = d.stemNotes, i = d.stemNames.indexOf("other"); if (!notes || i < 0 || !(d.bpm > 0)) return; // no notes read: the song keeps its own chords
    let src: AudioBufferSourceNode | null = null, g: GainNode | null = null, gone = false;
    const stop = () => { gone = true; if (!src || !g) return; const t = engine.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.06); src.stop(t + 0.4); const old = g; src.onended = () => old.disconnect(); };
    on[side] = { stop };
    void renderLayer(PAD, { notes, voice: null, tuning: (notes.tuning ?? 0) + d.keyShift - (d.keyLock ? 12 * Math.log2(d.playbackRate) : 0), key: keyOfNotes(notes) }, { at: m.at, sec: m.end - m.at, end: d.duration, beat: 60 / d.bpm, phase: d.beatGridOffset, key: d.key?.camelot, shift: 0 }, engine.ctx.sampleRate).then((s) => {
      const to = d.stemInput(i); if (gone || !s || !to || !d.playing) return;
      const now = engine.ctx.currentTime, late = Math.max(0, d.position() + 0.05 - m.at), b = engine.ctx.createBuffer(2, s[0].length, engine.ctx.sampleRate); if (late > (m.end - m.at) / 2) return;
      s.forEach((c, k) => b.copyToChannel(c as Float32Array<ArrayBuffer>, k));
      src = engine.ctx.createBufferSource(); g = engine.ctx.createGain(); src.buffer = b; src.playbackRate.value = d.playbackRate; // ponytail: the speed of the deck is taken at the start, not followed while it is bent
      const at = Math.max(now + 0.02, songToCtx(d, m.at)); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.55, at + 0.4); src.connect(g).connect(to); src.start(at, late);
    }, () => undefined);
  };
}
