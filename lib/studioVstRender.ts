// Offline stereo VST renderer + lightweight Standard MIDI File (.mid) parser for AVA Music Studio multitrack integration.
import { buildKarplusBuffer, buildOrganWave } from "./audio/vstCore";
import {
  BASE_PARAMS,
  PATTERN_PRESETS,
  camelotToScale,
  presetsFor,
  type ArpMode,
  type ArpRate,
  type PatternPresetId,
  type VstKind,
  type VstParams,
} from "./vstPresets";
import type { Stereo } from "./studioSong";

export interface MidiNoteEvent {
  startBeat: number;
  durBeat: number;
  midi: number;
  vel: number;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// Parse Standard MIDI File (.mid) note-on / note-off events into beat-based notes
export function parseMidiFile(buf: ArrayBuffer): MidiNoteEvent[] {
  const view = new DataView(buf);
  if (buf.byteLength < 14) return [];
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== "MThd") return [];
  const division = view.getUint16(12, false);
  const ppq = division > 0 && (division & 0x8000) === 0 ? division : 480;

  const notes: MidiNoteEvent[] = [];
  let pos = 8 + view.getUint32(4, false);
  while (pos + 8 <= buf.byteLength) {
    const id = String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3));
    const len = view.getUint32(pos + 4, false);
    pos += 8;
    const end = Math.min(buf.byteLength, pos + len);
    if (id !== "MTrk") {
      pos = end;
      continue;
    }
    let tick = 0;
    let running = 0;
    const open = new Map<number, { start: number; vel: number }>();
    while (pos < end) {
      // Variable-length delta time
      let delta = 0;
      while (pos < end) {
        const b = view.getUint8(pos++);
        delta = (delta << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      tick += delta;
      if (pos >= end) break;
      let status = view.getUint8(pos);
      if (status >= 0x80) {
        pos++;
        if (status < 0xf0) running = status;
      } else {
        status = running;
      }
      const hi = status & 0xf0;
      if (hi === 0x90 || hi === 0x80) {
        if (pos + 2 > end) break;
        const note = view.getUint8(pos++);
        const vel = view.getUint8(pos++);
        const isOn = hi === 0x90 && vel > 0;
        if (isOn) {
          open.set(note, { start: tick, vel: vel / 127 });
        } else {
          const prev = open.get(note);
          if (prev) {
            open.delete(note);
            notes.push({
              startBeat: prev.start / ppq,
              durBeat: Math.max(0.12, (tick - prev.start) / ppq),
              midi: note,
              vel: prev.vel,
            });
          }
        }
      } else if (hi === 0xa0 || hi === 0xb0 || hi === 0xe0) {
        pos += 2;
      } else if (hi === 0xc0 || hi === 0xd0) {
        pos += 1;
      } else if (status === 0xff) {
        if (pos + 2 > end) break;
        pos++; // meta type
        let mLen = 0;
        while (pos < end) {
          const b = view.getUint8(pos++);
          mLen = (mLen << 7) | (b & 0x7f);
          if ((b & 0x80) === 0) break;
        }
        pos += mLen;
      } else if (status === 0xf0 || status === 0xf7) {
        let sLen = 0;
        while (pos < end) {
          const b = view.getUint8(pos++);
          sLen = (sLen << 7) | (b & 0x7f);
          if ((b & 0x80) === 0) break;
        }
        pos += sLen;
      } else {
        break;
      }
    }
    pos = end;
  }
  return notes.sort((a, b) => a.startBeat - b.startBeat).slice(0, 512);
}

const RATE_BEATS: Record<ArpRate, number> = { "1/4": 1, "1/8": 0.5, "1/16": 0.25, "3/16": 0.75 };

export async function renderVstTrackStereo(opts: {
  vst: VstKind;
  presetId: string;
  bpm: number;
  bars: number;
  camelot?: string;
  patternId: PatternPresetId;
  arpMode: ArpMode;
  arpRate: ArpRate;
  midiNotes?: MidiNoteEvent[] | null;
  sampleRate?: number;
}): Promise<Stereo> {
  const sr = opts.sampleRate ?? 44100;
  const bpm = Math.max(55, Math.min(200, opts.bpm || 124));
  const beatSec = 60 / bpm;
  const totalBeats = Math.max(4, opts.bars * 4);
  const totalSec = totalBeats * beatSec + 0.4;
  const off = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const preset = presetsFor(opts.vst).find((x) => x.id === opts.presetId) ?? presetsFor(opts.vst)[0];
  const p: VstParams = { ...BASE_PARAMS, ...(preset?.params ?? {}) };

  const bus = off.createGain();
  bus.gain.value = 0.74 * p.volume;
  const comp = off.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  bus.connect(comp).connect(off.destination);

  // Build note event list from MIDI file OR BPM-synced Camelot pattern
  const events: MidiNoteEvent[] = [];
  if (opts.midiNotes && opts.midiNotes.length > 0) {
    const loopBeats = Math.max(4, Math.ceil((opts.midiNotes[opts.midiNotes.length - 1].startBeat + 0.5) / 4) * 4);
    for (let rep = 0; rep * loopBeats < totalBeats; rep++) {
      for (const n of opts.midiNotes) {
        const st = rep * loopBeats + n.startBeat;
        if (st < totalBeats) events.push({ ...n, startBeat: st });
      }
    }
  } else {
    const sc = camelotToScale(opts.camelot);
    const pat = PATTERN_PRESETS[opts.patternId].steps;
    const stepBeats = RATE_BEATS[opts.arpRate];
    const totalSteps = Math.floor(totalBeats / stepBeats);
    for (let s = 0; s < totalSteps; s++) {
      const cell = pat[s % 16];
      if (!cell.active) continue;
      const deg = cell.degree % sc.intervals.length;
      const root = sc.rootMidi + sc.intervals[deg] + cell.oct * 12;
      const vel = cell.accent ? 0.92 : 0.68;
      const durBeat = stepBeats * (cell.slide ? 1.12 : 0.8);
      if (opts.arpMode === "chord") {
        const third = sc.rootMidi + sc.intervals[(deg + 2) % sc.intervals.length] + (deg + 2 >= sc.intervals.length ? 12 : 0);
        const fifth = sc.rootMidi + sc.intervals[(deg + 4) % sc.intervals.length] + (deg + 4 >= sc.intervals.length ? 12 : 0);
        events.push({ startBeat: s * stepBeats, durBeat, midi: root, vel: vel * 0.85 });
        events.push({ startBeat: s * stepBeats, durBeat, midi: third, vel: vel * 0.72 });
        events.push({ startBeat: s * stepBeats, durBeat, midi: fifth, vel: vel * 0.72 });
      } else {
        let note = root;
        if (opts.arpMode === "up") note = root + (s % 3 === 1 ? 7 : s % 3 === 2 ? 12 : 0);
        else if (opts.arpMode === "down") note = root + (s % 3 === 0 ? 12 : s % 3 === 1 ? 7 : 0);
        else if (opts.arpMode === "updown") note = root + [0, 7, 12, 7][s % 4];
        events.push({ startBeat: s * stepBeats, durBeat, midi: note, vel });
      }
    }
  }

  const organWave = opts.vst === "organ" ? buildOrganWave(off, p.drawbars) : null;
  for (const ev of events) {
    const when = ev.startBeat * beatSec;
    const dur = Math.max(0.05, ev.durBeat * beatSec);
    const freq = midiHz(ev.midi + p.octave * 12);

    const flt = off.createBiquadFilter();
    flt.type = p.filterMode;
    flt.Q.value = Math.min(16, p.resonance);
    flt.frequency.setValueAtTime(Math.max(70, p.cutoff), when);
    flt.frequency.linearRampToValueAtTime(Math.min(18000, p.cutoff + p.envDepth * ev.vel), when + Math.max(0.003, p.attack));
    flt.frequency.exponentialRampToValueAtTime(Math.max(70, p.cutoff), when + dur);

    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.36 * ev.vel, when + Math.max(0.003, p.attack));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur + Math.min(0.32, p.release));

    if (opts.vst === "pluck") {
      const src = off.createBufferSource();
      src.buffer = buildKarplusBuffer(off, freq, p.damping, p.brightness, dur + 0.35);
      src.connect(flt).connect(g).connect(bus);
      src.start(when);
    } else if (opts.vst === "fm8") {
      const car = off.createOscillator();
      const mod = off.createOscillator();
      car.frequency.setValueAtTime(freq, when);
      mod.frequency.setValueAtTime(freq * p.fmRatio, when);
      const fg = off.createGain();
      fg.gain.setValueAtTime(Math.max(1, p.fmIndex * ev.vel), when);
      fg.gain.exponentialRampToValueAtTime(1, when + Math.max(0.04, p.fmDecay));
      mod.connect(fg).connect(car.frequency);
      car.connect(flt).connect(g).connect(bus);
      car.start(when);
      mod.start(when);
      car.stop(when + dur + 0.3);
      mod.stop(when + dur + 0.3);
    } else {
      const osc = off.createOscillator();
      if (organWave) osc.setPeriodicWave(organWave);
      else osc.type = p.wave === "square" ? "square" : p.wave === "triangle" ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(freq, when);
      osc.connect(flt).connect(g).connect(bus);
      osc.start(when);
      osc.stop(when + dur + 0.3);
    }
  }

  const rendered = await off.startRendering();
  return [rendered.getChannelData(0), rendered.getChannelData(1)];
}
