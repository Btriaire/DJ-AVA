// Web MIDI input. Tuned for the Arturia MiniLab
// (MkII / MiniLab 3) factory template, but works with any class-compliant USB
// MIDI keyboard:
// what a message plays is decided in midiKeys.ts and midiPlay.ts; this file only knows the devices.
//
// Web MIDI needs a secure context: it works on https:// and on http://localhost
// (so the local dev server is fine) but NOT over a plain LAN IP. Chrome/Edge
// support it; Safari only since 18.4.
import type { Synth } from "./Synth";

// Minimal local typings so we don't depend on the (still non-standard) global
// Web MIDI lib types being present.
interface MidiMessage {
  data: Uint8Array | null;
}
interface MidiInputLike {
  id: string;
  name: string | null;
  onmidimessage: ((e: MidiMessage) => void) | null;
}
interface MidiAccessLike {
  inputs: { forEach: (cb: (input: MidiInputLike) => void) => void };
  onstatechange: ((e: unknown) => void) | null;
}
const KEPT = "djsynth.midi.on";
type RequestMIDIAccess = (opts?: { sysex?: boolean }) => Promise<MidiAccessLike>;

// The ordered list of synth params the encoders map onto, in bind order. Turn
// 8 different knobs and they light up cutoff → reso → attack → … → detune.
const CC_TARGETS = [
  "cutoff",
  "reso",
  "attack",
  "decay",
  "sustain",
  "release",
  "lfo",
  "detune",
] as const;

export interface MidiState {
  supported: boolean;
  enabled: boolean;
  devices: string[];
}

export class MidiManager {
  private synth: Synth;
  private access: MidiAccessLike | null = null;
  private inputs: MidiInputLike[] = [];

  readonly state: MidiState = { supported: false, enabled: false, devices: [] };
  // last note activity, for a blinking "MIDI" LED in the UI
  lastNoteAt = 0;
  lastNote = -1;
  lastWasPad = false;
  play: ((data: Uint8Array) => boolean) | null = null; // the instruments (midiPlay.ts): zones, pads, knobs
  intercept: ((data: Uint8Array) => boolean) | null = null; // the DJ controller (djMidi.ts) takes its controls first

  keys: { on(note: number, vel: number): void; off(note: number): void; pedal(on: boolean): void } | null = null; // a module that asked for the keyboard (Kontra) plays instead of the Synth

  private listeners = new Set<() => void>();

  constructor(synth: Synth) {
    this.synth = synth;
    this.state.supported =
      typeof navigator !== "undefined" && "requestMIDIAccess" in navigator;
  }

  // connected last time: again at once, without a click
  resume(): void { try { if (localStorage.getItem(KEPT) === "1") void this.enable(); } catch { /* storage blocked */ } }
  private keep(on: boolean): void { try { localStorage.setItem(KEPT, on ? "1" : "0"); } catch { /* storage blocked */ } }

  // subscribe a UI listener; returns an unsubscribe fn
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }

  async enable(): Promise<void> {
    if (!this.state.supported || this.access) return;
    const req = (navigator as unknown as { requestMIDIAccess?: RequestMIDIAccess })
      .requestMIDIAccess;
    if (!req) return;
    try {
      const access = await req.call(navigator, { sysex: false });
      this.access = access;
      access.onstatechange = () => this.rebind();
      this.rebind();
      this.state.enabled = true;
      this.keep(true);
      this.emit();
    } catch {
      this.state.enabled = false;
      this.emit();
    }
  }

  disable(): void {
    this.keep(false);
    for (const inp of this.inputs) inp.onmidimessage = null;
    this.inputs = [];
    if (this.access) this.access.onstatechange = null;
    this.access = null;
    this.state.enabled = false;
    this.state.devices = [];
    this.emit();
  }

  toggle(): void {
    if (this.state.enabled) this.disable();
    else void this.enable();
  }

  // (re)attach to every connected input and refresh the device-name list
  private rebind(): void {
    if (!this.access) return;
    for (const inp of this.inputs) inp.onmidimessage = null;
    this.inputs = [];
    const names: string[] = [];
    this.access.inputs.forEach((inp) => {
      inp.onmidimessage = (e) => this.onMessage(e);
      this.inputs.push(inp);
      names.push(inp.name || "MIDI");
    });
    this.state.devices = names;
    this.emit();
  }

  private flash(note: number, pad: boolean) {
    this.lastNote = note;
    this.lastWasPad = pad;
    this.lastNoteAt = performance.now();
    this.emit();
  }

  private onMessage(e: MidiMessage): void {
    const data = e.data;
    if (!data || data.length < 2) return;
    if (this.intercept?.(data)) return;
    const status = data[0] & 0xf0;
    const channel = data[0] & 0x0f;
    const d1 = data[1];
    const d2 = data.length > 2 ? data[2] : 0;
    const isPad = channel === 9; // MIDI channel 10 (0-indexed) = Arturia pads

    if (this.keys && (status === 0x90 || status === 0x80 || (status === 0xb0 && d1 === 64))) {
      if (status === 0xb0) this.keys.pedal(d2 >= 64); else if (status === 0x90 && d2 > 0) { this.keys.on(d1, d2 / 127); this.flash(d1, false); } else this.keys.off(d1);
      return;
    }
    if (status === 0x90 && d2 > 0) this.flash(d1, isPad);
    this.play?.(data);
  }

  // an encoder (0..1) onto the synth: the eight settings, in the order of the knobs
  turn(slot: number, v: number): string | null {
    const target = CC_TARGETS[slot];
    switch (target) {
      default:
        return null;
      case "cutoff":
        this.synth.setCutoff(80 * Math.pow(150, v)); // 80 Hz .. 12 kHz, log
        break;
      case "reso":
        this.synth.setReso(v * 25);
        break;
      case "attack":
        this.synth.attack = v * 1.5;
        break;
      case "decay":
        this.synth.decay = v * 2;
        break;
      case "sustain":
        this.synth.sustain = v;
        break;
      case "release":
        this.synth.release = 0.01 + v * 2;
        break;
      case "lfo":
        this.synth.setLfo(v * 3000);
        break;
      case "detune":
        this.synth.setDetune(v * 40);
        break;
    }
    return target;
  }
}
