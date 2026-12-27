// The Scratch module: a second needle on the record of a deck. While it plays, the song goes on in silence; let go,
// the song comes back where it would have been (slip). The scores are in lib/scratchMath.ts, the sound in public/vinyl-worklet.js.
import type { Deck } from "./Deck";
import type { DJEngine } from "./engine";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { cropWav } from "./wavEncode";
import { idbDelBlob, idbGetBlob, idbPutBlob } from "../library";
import { SOUNDS, makeSound, type SoundId } from "../scratchSounds";
import { beatsOf, chain, compile, strongestAttack, technique, type Technique } from "../scratchMath";

export const AIMS = [["attaque", "Attaque", "Le son le plus fort des 4 derniers temps"], ["mesure", "Temps 1", "Le début de la mesure en cours"], ["cue0", "Repère 1", ""], ["cue1", "Repère 2", ""], ["cue2", "Repère 3", ""], ["cue3", "Repère 4", ""]] as const;
export type Aim = (typeof AIMS)[number][0];
export const FADERS = [["ouvert", "Ouvert"], ["transformer", "Transformer"], ["crab", "Crab"]] as const;
export type Fader = (typeof FADERS)[number][0];
const TURN = 1.8; // seconds of song in a turn of the record (33 rpm)
const BACK = 9, AHEAD = 5; // beats of song kept around the needle
const BLOB = "scratchsound__", OWN_MAX = 12;
const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export class Scratch {
  side: "A" | "B" = "A";
  stem = ""; // "" = the whole song, else the name of a stem
  aim: Aim = "attaque";
  speed = 1;
  size = 1;
  over = false; // the song stays under the scratch
  fader: Fader = "ouvert";
  message = "";
  sound = ""; // "" = the song itself, else a sound of ours or of the user
  own: { id: string; name: string }[] = [];
  mine: string[] = []; // the user's own solo, technique by technique
  private sample: { id: string; buf: AudioBuffer; at: number } | null = null;
  active: string | null = null; // the technique, the solo or the hand playing now
  place = 0; // seconds between the needle and its anchor, for the drawing
  private at = 0;
  private node: AudioWorkletNode | null = null;
  private to: AudioNode | null = null;
  private gate: GainNode | null = null;
  private lock: { deck: Deck; speed: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private hand: { deck: Deck; own: boolean; at: number; sec: number; min: number; max: number } | null = null;

  constructor(private engine: DJEngine) {
    onModuleGate("scratch", (open) => { if (open) void this.start(); else this.release(); }, engine.lifeSignal);
    if (moduleOpen("scratch")) void this.start();
    tickEvery(engine, 100, () => this.follow());
  }
  private table = 0; // records on screen (Platines page, Console discs) that can be taken by hand
  atTable(on: boolean): void { this.table += on ? 1 : -1; if (on) void this.start(); else if (!this.table && !moduleOpen("scratch")) this.release(); }
  private async start(): Promise<void> {
    if (this.node) return;
    const ctx = this.engine.ctx;
    let p = loaded.get(ctx);
    if (!p) { p = ctx.audioWorklet.addModule("/vinyl-worklet.js"); loaded.set(ctx, p); }
    try { await p; } catch { loaded.delete(ctx); this.message = "Le scratch n'a pas pu démarrer : ferme puis rouvre le module."; return; }
    if (this.node) return;
    this.node = new AudioWorkletNode(ctx, "vinyl", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    this.node.port.onmessage = ({ data }: MessageEvent<number>) => { this.place = data; };
  }

  // the place of the anchor on the record: where the song was when the needle came down, else where it is
  base(): number { return this.active ? this.at : this.deck.position(); }
  get deck(): Deck { return this.side === "A" ? this.engine.deckA : this.engine.deckB; }
  private stemIndex(): number { const d = this.deck; return this.stem && d.stemsActive && d.stemReady ? d.stemNames.indexOf(this.stem) : -1; }
  put(o: Partial<Pick<Scratch, "side" | "stem" | "aim" | "speed" | "size" | "over" | "fader" | "mine">>): void { this.release(); Object.assign(this, o); }

  // beats of the song that plays (this deck, else the other one, else a free 120)
  private clock(deck: Deck): { beat: number; bps: number; f0: number; from: Deck | null } {
    const other = deck === this.engine.deckA ? this.engine.deckB : this.engine.deckA;
    const from = [deck, other].find((d) => d.playing && d.bpm > 0) ?? null, now = this.engine.ctx.currentTime, f0 = now * this.engine.ctx.sampleRate;
    if (!from) return { beat: 0, bps: (deck.bpm || 120) / 60, f0, from };
    return { beat: ((from.position() - from.beatGridOffset) * from.bpm) / 60, bps: (from.bpm * from.playbackRate) / 60, f0, from };
  }
  // the song around the needle, sent to the audio thread; false when there is nothing to scratch
  private lay(deck: Deck, at: number, own?: AudioBuffer): boolean {
    const i = this.stemIndex(), buf = own ?? (i >= 0 ? deck.getStemBuffer(i) : deck.audioBuffer);
    if (!this.node) { this.message = "Le moteur se prépare : réessaie dans une seconde."; return false; }
    if (!buf) { this.message = deck.name ? "Le morceau finit de charger : réessaie dans un instant." : `Charge un morceau sur le deck ${this.side}.`; return false; }
    const spb = 60 / (deck.bpm || 120), sr = buf.sampleRate, a = Math.max(0, Math.floor((at - BACK * spb) * sr)), b = Math.min(buf.length, Math.ceil((at + AHEAD * spb) * sr));
    const l = buf.getChannelData(0).slice(a, b), r = buf.numberOfChannels > 1 ? buf.getChannelData(1).slice(a, b) : l.slice();
    this.node.port.postMessage({ load: [l, r, at * sr - a] }, [l.buffer, r.buffer]);
    this.message = ""; this.at = at;
    const to = i >= 0 ? deck.stemSliceInput(i) : deck.sliceInput;
    if (to && to !== this.to) { this.node.disconnect(); this.node.connect(to); this.to = to; }
    return true;
  }
  private shut(deck: Deck, when: number): void {
    if (this.over) return;
    const i = this.stemIndex(), gate = (i >= 0 ? deck.stemSliceGate(i) : null) ?? deck.slipGate, g = gate.gain, now = this.engine.ctx.currentTime;
    this.gate = gate;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.setValueAtTime(g.value, Math.max(now, when)); g.linearRampToValueAtTime(0, Math.max(now, when) + 0.004);
  }
  // where the needle goes for a technique
  private anchor(deck: Deck, t: Technique | null): number {
    const pos = deck.position(), spb = 60 / (deck.bpm || 120), off = deck.beatGridOffset;
    if (t?.here) { if (!t.jump || !deck.playing) return pos; const grid = t.jump * spb; return off + Math.floor((pos - off) / grid + 1e-6) * grid; }
    if (this.aim.startsWith("cue")) { const c = deck.hotCues[Number(this.aim[3])]; if (c != null) return c; }
    if (this.aim === "mesure") return Math.max(0, off + Math.floor((pos - off) / (4 * spb) + 1e-6) * 4 * spb);
    const i = this.stemIndex(), buf = i >= 0 ? deck.getStemBuffer(i) : deck.audioBuffer;
    if (!buf) return pos;
    const from = deck.playing ? pos - 4 * spb : pos, hit = strongestAttack(buf.getChannelData(0), buf.sampleRate, from, from + 4 * spb);
    return hit >= 0 ? hit : pos;
  }
  // ---- another sound than the song ----
  async choose(id: string): Promise<void> {
    this.release(); this.sound = id; this.sample = null; this.message = "";
    if (!id) return;
    const ctx = this.engine.ctx;
    try {
      let buf: AudioBuffer;
      if (SOUNDS.some((s) => s[0] === id)) { const pcm = makeSound(id as SoundId, ctx.sampleRate); buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate); buf.copyToChannel(pcm, 0); }
      else { const blob = await idbGetBlob(BLOB + id); if (!blob) throw new Error("missing"); buf = await ctx.decodeAudioData(await blob.arrayBuffer()); }
      if (this.sound === id) this.sample = { id, buf, at: Math.max(0, strongestAttack(buf.getChannelData(0), buf.sampleRate, 0, buf.duration)) };
    } catch { if (this.sound === id) { this.sound = ""; this.message = "Ce son ne se lit plus : le scratch revient au morceau."; } }
  }
  private async keep(name: string, wav: Blob): Promise<void> {
    if (this.own.length >= OWN_MAX) { this.message = `${OWN_MAX} sons au maximum : retires-en un d'abord.`; return; }
    const id = `s${Date.now().toString(36)}`;
    try { await idbPutBlob(BLOB + id, wav); } catch { this.message = "Le stockage est plein : le son n'a pas été gardé."; return; }
    this.own = [...this.own, { id, name: name.slice(0, 24) || "Son" }];
    await this.choose(id);
  }
  async addFile(f: File): Promise<void> {
    if (f.size > 60_000_000) { this.message = "Ce fichier est trop gros (60 Mo au maximum)."; return; }
    let buf: AudioBuffer;
    try { buf = await this.engine.ctx.decodeAudioData(await f.arrayBuffer()); } catch { this.message = "Ce fichier ne se lit pas comme un son."; return; }
    await this.keep(f.name.replace(/\.[^.]+$/, ""), cropWav(buf, 0, Math.min(buf.duration, 10)));
  }
  // the sound under the needle now, kept to scratch it over any other song
  async take(): Promise<void> {
    const deck = this.deck, i = this.stemIndex(), buf = i >= 0 ? deck.getStemBuffer(i) : deck.audioBuffer;
    if (!buf) { this.message = `Charge un morceau sur le deck ${this.side}.`; return; }
    const at = Math.max(0, this.anchor(deck, null) - 0.03);
    await this.keep(`${deck.name || "Son"} ${Math.floor(at / 60)}:${String(Math.floor(at % 60)).padStart(2, "0")}`.slice(-24).trim(), cropWav(buf, at, Math.min(buf.duration, at + 2.5)));
  }
  async drop1(id: string): Promise<void> {
    this.own = this.own.filter((s) => s.id !== id);
    if (this.sound === id) await this.choose("");
    await idbDelBlob(BLOB + id);
  }
  private ready(): boolean { if (!this.sound || this.sample) return true; this.message = "Le son se prépare : réessaie dans une seconde."; return false; }

  private send(what: string, m?: object): void { this.node?.port.postMessage({ do: what, with: m }); }

  press(id: string): boolean {
    const t = technique(id);
    if (!t || !moduleOpen("scratch")) return false;
    this.release();
    if (!this.ready()) return false;
    const deck = this.deck, own = t.here ? null : this.sample; // rolls and brakes are made of the song
    if (!this.lay(deck, own ? own.at : this.anchor(deck, t), own?.buf)) return false;
    const c = this.clock(deck), free = t.once || !c.from, speed = t.page === "slip" ? 1 : this.speed, spb = 60 / (deck.bpm || 120);
    this.send("play", { ...compile(t, spb, t.page === "slip" ? 1 : this.size, 1 / (c.bps * speed)), beat: free ? 0 : c.beat * speed, f0: c.f0, bps: c.bps * speed, once: t.once, jump: t.jump });
    this.lock = free || !c.from ? null : { deck: c.from, speed };
    if (deck.playing) this.shut(deck, 0);
    this.active = id;
    return true;
  }
  // two bars played alone, from the next bar
  solo(id: string, ids: string[]): boolean {
    if (!moduleOpen("scratch")) return false;
    this.release();
    const deck = this.deck;
    if (!this.ready() || !this.lay(deck, this.sample ? this.sample.at : this.anchor(deck, null), this.sample?.buf)) return false;
    const c = this.clock(deck), score = chain(ids), start = c.from ? Math.ceil(c.beat / 4 - 0.02) * 4 : 0, beat = c.from ? Math.min(0, c.beat - start) : 0, spb = 60 / (deck.bpm || 120);
    this.send("play", { ...compile(score, spb, this.size, 1 / c.bps), beat, f0: c.f0, bps: c.bps, once: true });
    if (deck.playing) this.shut(deck, this.engine.ctx.currentTime - beat / c.bps);
    this.active = id;
    this.timer = setTimeout(() => this.release(), ((beatsOf(score) - beat) / c.bps) * 1000);
    return true;
  }
  release(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.lock = null; this.hand = null;
    if (this.active) this.send("stop");
    this.active = null; this.place = 0;
    if (!this.gate) return;
    const g = this.gate.gain, now = this.engine.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(1, now + 0.005);
    this.gate = null;
  }
  // the clock again and again: the song may loop, change tempo or stop
  private follow(): void {
    if (!this.lock) return;
    const { deck, speed } = this.lock;
    if (!deck.playing || !deck.bpm) return;
    this.send("clock", { beat: (((deck.position() - deck.beatGridOffset) * deck.bpm) / 60) * speed, bps: ((deck.bpm * deck.playbackRate) / 60) * speed, f0: this.engine.ctx.currentTime * this.engine.ctx.sampleRate });
  }

  // ---- the record under the hand ----
  // `table`: the record of that turntable, always the song itself
  grab(table?: "A" | "B"): boolean {
    if (table ? !this.table : !moduleOpen("scratch")) return false;
    this.release();
    if (table) this.side = table; else if (!this.ready()) return false;
    const deck = this.deck, own = table ? null : this.sample, at = own ? own.at : deck.position(), end = own ? own.buf.duration : deck.duration;
    if (!this.lay(deck, at, own?.buf)) return false;
    const c = this.clock(deck), t = this.fader === "ouvert" ? null : technique(this.fader), spb = 60 / (deck.bpm || 120);
    this.send("grab", { beat: c.beat, f0: c.f0, bps: c.bps, ...(t ? { open: t.open, len: beatsOf(t) } : {}) });
    this.lock = null;
    if (deck.playing) this.shut(deck, 0);
    this.hand = { deck, own: !!own, at, sec: 0, min: -Math.min(at, (BACK - 0.5) * spb), max: Math.min(end - at, (AHEAD - 0.5) * spb) };
    this.active = "main";
    return true;
  }
  turn(turns: number): void {
    const h = this.hand;
    if (!h) return;
    h.sec = Math.max(h.min, Math.min(h.max, h.sec + turns * TURN));
    this.send("move", h.sec as unknown as object);
  }
  drop(): void {
    const h = this.hand;
    this.release();
    if (h && !h.own && !h.deck.playing) h.deck.seek(h.at + h.sec); // a stopped record stays where the hand left it
  }

  snapshot(): Record<string, unknown> { const { side, aim, speed, size, over, fader, stem, sound, own, mine } = this; return { side, aim, speed, size, over, fader, stem, sound, own, mine }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    if (o.side === "A" || o.side === "B") this.side = o.side;
    if (AIMS.some((a) => a[0] === o.aim)) this.aim = o.aim as Aim;
    if (FADERS.some((f) => f[0] === o.fader)) this.fader = o.fader as Fader;
    if (typeof o.speed === "number" && [0.5, 1, 2].includes(o.speed)) this.speed = o.speed;
    if (typeof o.size === "number" && o.size >= 0.5 && o.size <= 2) this.size = o.size;
    if (typeof o.over === "boolean") this.over = o.over;
    if (typeof o.stem === "string") this.stem = o.stem;
    if (Array.isArray(o.own)) this.own = o.own.filter((s) => typeof s?.id === "string" && typeof s?.name === "string").slice(0, OWN_MAX);
    if (Array.isArray(o.mine)) this.mine = o.mine.filter((id) => technique(id)).slice(0, 16);
    if (typeof o.sound === "string" && o.sound) void this.choose(o.sound);
  }
}
export const scratch = perEngine((engine) => new Scratch(engine), "djsynth.scratch.v1");
