// The Gel module: the instant under the needle becomes a pad that never ends (PaulStretch, @arraypress/paulstretch, MIT).
// It can hold the room between two songs that go together neither in tempo nor in key.
import type { DJEngine } from "./engine";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { copilot, deckOf, leadSide, otherOf, type SideId } from "./copilot";
import { stemSwap } from "./stemSwap";
import { ENTERS, LEAVES, passage, semisTo } from "../gelMath";

export const SOURCES = [["nodrums", "Sans batterie"], ["all", "Tout le morceau"], ["vocals", "Voix"], ["other", "Synthés et nappes"]] as const;
export type Source = (typeof SOURCES)[number][0];
export const SPANS = [[8, "Court"], [14, "Moyen"], [24, "Long"]] as const;
export type GelMode = "geler" | "etirer";
interface Cloud { buf: AudioBuffer; name: string }
interface Voice { gain: GainNode; low: AudioBufferSourceNode; high: AudioBufferSourceNode; octave: GainNode }
const LAST = 4; // the slot of the passage, after the four pads

export class Gel {
  mode: GelMode = "geler";
  source: Source = "nodrums";
  level = 0.8;
  tone = 0.75;
  octave = 0.25;
  tune = 0;
  span = 14;
  slide = true; // during a passage the pad slides to the key of the next song
  message = "";
  clouds: (Cloud | null)[] = [null, null, null, null, null];
  busy = new Set<number>();
  pass: { to: SideId; k: number; semis: number } | null = null;
  private run: { from: SideId; t0: number; xf0: number; left: boolean; entered: boolean; name: string } | null = null;
  private voices: (Voice | null)[] = [null, null, null, null, null];
  private worker: Worker | null = null;
  private jobs = new Map<number, (d: { l?: Float32Array<ArrayBuffer>; r?: Float32Array<ArrayBuffer> }) => void>();
  private n = 0;
  private gen = 0;
  private bus: GainNode;
  private filter: BiquadFilterNode;

  constructor(private e: DJEngine) {
    this.bus = e.ctx.createGain(); this.filter = e.ctx.createBiquadFilter();
    this.filter.type = "lowpass"; this.filter.Q.value = 0.5;
    this.filter.connect(this.bus); this.bus.connect(e.mixInput);
    this.apply();
    onModuleGate("gel", (open) => { if (!open) this.quiet(); }, e.lifeSignal);
    e.lifeSignal.addEventListener("abort", () => { this.worker?.terminate(); this.worker = null; }, { once: true });
    tickEvery(e, 25, () => this.tick());
  }
  put(o: Partial<Pick<Gel, "mode" | "source" | "level" | "tone" | "octave" | "tune" | "span" | "slide">>): void { Object.assign(this, o); this.apply(); }
  private apply(): void {
    const t = this.e.ctx.currentTime;
    this.bus.gain.setTargetAtTime(this.level, t, 0.03);
    this.filter.frequency.setTargetAtTime(250 * Math.pow(72, this.tone), t, 0.03);
    this.voices.forEach((v, i) => { v?.octave.gain.setTargetAtTime(this.octave, t, 0.05); if (v && i !== LAST) this.pitch(v, this.tune, 0.05); });
  }
  private pitch(v: Voice, semis: number, tc: number): void { for (const s of [v.low, v.high]) s.detune.setTargetAtTime(semis * 100, this.e.ctx.currentTime, tc); }
  on(i: number): boolean { return !!this.voices[i]; }

  // the passage of song under the needle: one beat to freeze it, two bars to stretch it
  private take(side: SideId): { l: Float32Array; r: Float32Array; sampleRate: number } | null {
    const d = deckOf(this.e, side), stems = d.stemsActive && d.stemReady && this.source !== "all";
    const names = this.source === "nodrums" ? d.stemNames.filter((s) => s !== "drums") : [this.source as string];
    const bufs = stems ? names.map((s) => d.getStemBuffer(d.stemIndex(s))).filter((b): b is AudioBuffer => !!b) : [];
    if (!bufs.length && d.audioBuffer) bufs.push(d.audioBuffer);
    if (!bufs.length) { this.message = d.name ? "Le morceau finit de charger : réessaie dans un instant." : `Charge un morceau sur le deck ${side}.`; return null; }
    const sr = bufs[0].sampleRate, len = Math.round(sr * (60 / (d.bpm || 120)) * (this.mode === "geler" ? 2 : 8));
    const b = Math.min(bufs[0].length, Math.max(len, Math.round(d.position() * sr))), a = Math.max(0, b - len);
    const l = new Float32Array(b - a), r = new Float32Array(b - a);
    for (const x of bufs) { const xl = x.getChannelData(0), xr = x.numberOfChannels > 1 ? x.getChannelData(1) : xl; for (let i = a; i < b; i++) { l[i - a] += xl[i] ?? 0; r[i - a] += xr[i] ?? 0; } }
    this.message = !stems && this.source !== "all" ? "Sans stems prêts, c'est tout le morceau qui est gelé : la batterie devient du souffle." : "";
    return { l, r, sampleRate: sr };
  }
  private async render(i: number, side: SideId): Promise<boolean> {
    const src = this.take(side);
    if (!src || this.busy.has(i)) return false;
    this.busy.add(i);
    const name = deckOf(this.e, side).name, id = ++this.n;
    const out = await new Promise<{ l?: Float32Array<ArrayBuffer>; r?: Float32Array<ArrayBuffer> }>((done) => {
      if (!this.worker) {
        this.worker = new Worker(new URL("./gelWorker.ts", import.meta.url));
        this.worker.onmessage = ({ data }) => { this.jobs.get(data.id)?.(data); this.jobs.delete(data.id); };
        this.worker.onerror = () => { for (const f of this.jobs.values()) f({}); this.jobs.clear(); this.worker?.terminate(); this.worker = null; };
      }
      this.jobs.set(id, done);
      this.worker.postMessage({ id, mode: this.mode, ...src }, [src.l.buffer, src.r.buffer]);
    });
    this.busy.delete(i);
    if (!out.l || !out.r) { this.message = "Le gel n'a pas pu se calculer : réessaie."; return false; }
    const buf = this.e.ctx.createBuffer(2, out.l.length, src.sampleRate);
    buf.copyToChannel(out.l, 0); buf.copyToChannel(out.r, 1);
    this.clouds[i] = { buf, name };
    return true;
  }
  private start(i: number, rise: number): void {
    const c = this.clouds[i], ctx = this.e.ctx;
    if (!c || this.voices[i]) return;
    const gain = ctx.createGain(), octave = ctx.createGain(), low = ctx.createBufferSource(), high = ctx.createBufferSource(), semis = i === LAST ? 0 : this.tune;
    gain.gain.value = 0; octave.gain.value = this.octave; high.playbackRate.value = 2;
    for (const s of [low, high]) { s.buffer = c.buf; s.loop = true; s.detune.value = semis * 100; }
    low.connect(gain); high.connect(octave); octave.connect(gain); gain.connect(this.filter);
    low.start(0, Math.random() * c.buf.duration); high.start(0, Math.random() * c.buf.duration);
    if (rise) gain.gain.setTargetAtTime(1, ctx.currentTime, rise);
    this.voices[i] = { gain, octave, low, high };
  }
  stop(i: number, fall = 0.5): void {
    const v = this.voices[i], t = this.e.ctx.currentTime;
    if (!v) return;
    this.voices[i] = null;
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, fall);
    v.low.stop(t + fall * 8); v.high.stop(t + fall * 8);
    v.low.onended = () => v.gain.disconnect();
  }
  // a free pad takes the instant and plays it; a full one starts and stops
  async press(i: number, side: SideId): Promise<void> {
    if (this.voices[i]) return this.stop(i);
    const gen = this.gen;
    if (!this.clouds[i] && !(await this.render(i, side))) return;
    if (gen === this.gen && moduleOpen("gel")) this.start(i, 0.25);
  }
  empty(i: number): void { this.stop(i); this.clouds[i] = null; }
  quiet(): void { this.gen++; this.cancel(); this.voices.forEach((_, i) => this.stop(i, 0.05)); }

  // why the passage cannot start, or ""
  why(): string {
    const e = this.e, s = leadSide(e), lead = deckOf(e, s), inc = deckOf(e, otherOf(s)), c = copilot(e);
    if (stemSwap(e).on || c.hold || c.blend || c.armed) return "Le Copilote ou l'Échange de stems tient déjà les decks.";
    if (!lead.playing) return "Lance d'abord un morceau.";
    if (!inc.name) return `Charge le morceau suivant sur le deck ${otherOf(s)}.`;
    if (inc.playing) return `Le deck ${otherOf(s)} joue déjà : arrête-le, il partira tout seul.`;
    return "";
  }
  async cross(): Promise<void> {
    if (this.pass || this.busy.has(LAST) || !moduleOpen("gel")) return;
    this.message = this.why();
    if (this.message) return;
    const e = this.e, from = leadSide(e), to = otherOf(from), gen = this.gen;
    this.stop(LAST, 0.05);
    if (!(await this.render(LAST, from)) || gen !== this.gen || !moduleOpen("gel")) return;
    const late = this.why(); // the decks may have changed while the pad was made
    if (late) { this.message = late; return; }
    this.start(LAST, 0);
    this.pass = { to, k: 0, semis: this.slide ? semisTo(deckOf(e, from).effectiveKey?.camelot, deckOf(e, to).effectiveKey?.camelot) : 0 };
    this.run = { from, t0: e.ctx.currentTime, xf0: e.getCrossfade(), left: false, entered: false, name: deckOf(e, to).name };
  }
  cancel(): void { this.pass = null; this.run = null; this.stop(LAST, 0.8); }
  private tick(): void {
    const p = this.pass, r = this.run, v = this.voices[LAST];
    if (!p || !r || !v) return;
    const e = this.e, lead = deckOf(e, r.from), inc = deckOf(e, p.to), k = (e.ctx.currentTime - r.t0) / this.span, w = passage(k), goal = p.to === "B" ? 1 : 0;
    if (inc.name !== r.name) { this.message = "Passage arrêté : le morceau suivant a changé."; return this.cancel(); }
    p.k = Math.min(1, k);
    v.gain.gain.setTargetAtTime(w.pad, e.ctx.currentTime, 0.04);
    if (!r.left) {
      e.setCrossfade(r.xf0 + (goal - r.xf0) * w.xf);
      if (k >= LEAVES + 0.02) { r.left = true; e.setCrossfade(goal); lead.pause(); }
    }
    if (p.semis) this.pitch(v, p.semis * w.slide, 0.04);
    if (!r.entered && k >= ENTERS) { r.entered = true; if (!inc.playing) { inc.seek(inc.hotCues[0] ?? Math.max(0, inc.beatGridOffset)); inc.play(true); } }
    if (k >= 1) { this.pass = null; this.run = null; this.stop(LAST, 0.2); }
  }

  snapshot(): Record<string, unknown> { return { mode: this.mode, source: this.source, level: this.level, tone: this.tone, octave: this.octave, span: this.span, slide: this.slide }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (o?.mode === "geler" || o?.mode === "etirer") this.mode = o.mode;
    if (SOURCES.some((s) => s[0] === o?.source)) this.source = o!.source as Source;
    for (const k of ["level", "tone", "octave"] as const) { const v = o?.[k]; if (typeof v === "number" && v >= 0 && v <= 1) this[k] = v; }
    if (SPANS.some((s) => s[0] === o?.span)) this.span = o!.span as number;
    if (typeof o?.slide === "boolean") this.slide = o.slide;
  }
}
export const gel = perEngine((e) => new Gel(e), "djsynth.gel.v1", (g) => g.put({}));
