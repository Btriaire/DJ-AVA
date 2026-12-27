// The phone as a DJ surface (idea of OpenEffector, medeiros-ts/open-effector, MIT): it arms an effect, then plays it with a finger.
// Its buttons and faders are those of the MIDI controller (lib/audio/djMidi.ts); here are the link, the effect pad, the stems and the gel.
import type { DJEngine } from "./engine";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { ACTIONS, djMidi } from "./djMidi";
import { copilot, deckOf, type SideId } from "./copilot";
import { FX_META, type FxName } from "./fxTypes";
import { gel } from "./gel";

import { FADERS, PHONE_FX, STEM_MODES, keeps, type Msg, type PhoneState, type StemMode } from "./remoteShared";

// what a phone sent, or null: it comes from the network, nothing is trusted
export function readMsg(o: unknown): Msg | null {
  if (!Array.isArray(o) || typeof o[0] !== "string" || !Number.isFinite(o[1])) return null;
  const cut = (n: unknown) => Math.max(0, Math.min(1, Number.isFinite(n) ? (n as number) : 0)), id = o[0];
  const ok = ACTIONS.some((a) => a.id === id && a.kind !== "wheel") || id === "gel" || id === "gelpass"
    || (/^[AB]\.(fx|mode):/.test(id) && (PHONE_FX.some((f) => id.endsWith(`.fx:${f.id}`)) || STEM_MODES.some((m) => id.endsWith(`.mode:${m[0]}`))));
  return ok ? [id, cut(o[1]), cut(o[2])] : null;
}

export class Remote {
  phones = 0;
  room = "";
  message = "";
  urls: string[] = [];
  private link: EventSource | null = null;
  private sent = "";
  private sending = false;
  private saved = new Map<SideId, { mode: StemMode; names: string; vols: number[] }>();
  private playing = new Set<string>(); // effects held by a finger

  constructor(private e: DJEngine) {
    onModuleGate("phone", (open) => { if (open) void this.open(); else this.close(); }, e.lifeSignal);
    if (moduleOpen("phone")) void this.open();
    e.lifeSignal.addEventListener("abort", () => this.close(), { once: true });
    tickEvery(e, 200, () => void this.report());
  }
  // a new secret each time: the old links stop working
  async open(): Promise<void> {
    this.close();
    const room = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, "-").replace(/\//g, "_");
    this.room = room;
    try {
      const { ips } = (await (await fetch("/api/remote")).json()) as { ips: string[] };
      if (this.room !== room) return;
      const local = ["localhost", "127.0.0.1"].includes(location.hostname);
      this.urls = (local ? ips.map((ip) => `http://${ip}:${location.port || 80}`) : [location.origin]).map((o) => `${o}/telephone#${room}`);
      this.message = this.urls.length ? "" : "Ce Mac n'est sur aucun réseau : connecte-le au Wi-Fi puis clique « Nouveau code ».";
    } catch { this.message = "Le lien n'a pas pu s'ouvrir : clique « Nouveau code »."; return; }
    const es = new EventSource(`/api/remote?role=app&room=${room}`);
    this.link = es;
    es.onmessage = ({ data }) => {
      const o = JSON.parse(data) as { phones?: number; m?: unknown };
      if (typeof o.phones === "number") { if (o.phones < this.phones) this.letGo(); this.phones = o.phones; this.sent = ""; }
      if (Array.isArray(o.m)) for (const x of o.m.slice(0, 20)) { const m = readMsg(x); if (m) this.act(m); }
    };
    es.onerror = () => { if (this.phones) this.letGo(); this.phones = 0; };
  }
  close(): void { this.link?.close(); this.link = null; this.phones = 0; this.room = ""; this.urls = []; this.letGo(); for (const s of [...this.saved.keys()]) this.stems(s, null); }
  // a phone that leaves must not leave its effects on
  private letGo(): void { for (const id of this.playing) deckOf(this.e, id[0] as SideId).setFxWet(id.slice(5) as FxName, 0); this.playing.clear(); }

  act([id, v, x = 0]: Msg): void {
    const e = this.e, side = id[0] as SideId;
    if (id === "gel") { if (v) { const g = gel(e), i = [0, 1, 2, 3].find((k) => g.on(k)); if (i !== undefined) { g.stop(i); g.empty(i); } else { const free = [0, 1, 2, 3].find((k) => !g.clouds[k]) ?? 3; g.empty(free); void g.press(free, this.front()); } } return; }
    if (id === "gelpass") { if (v) { const g = gel(e); if (g.pass) g.cancel(); else void g.cross(); } return; }
    if (id.slice(1, 5) === ".fx:") {
      const d = deckOf(e, side), fx = id.slice(5) as FxName;
      if (v > 0) { this.playing.add(id); d.setFxParam(fx, "p1", x); } else this.playing.delete(id);
      return d.setFxWet(fx, v);
    }
    if (id.slice(1, 7) === ".mode:") { if (v) { const m = id.slice(7) as StemMode; this.stems(side, this.modeOf(side) === m ? null : m); } return; }
    djMidi(e).act(id, v, v > 0.5);
  }
  private front(): SideId { return this.e.getCrossfade() <= 0.5 ? "A" : "B"; }
  private modeOf(s: SideId): StemMode | null { const k = this.saved.get(s); return k && k.names === this.sign(s) ? k.mode : null; }
  private sign(s: SideId): string { const d = deckOf(this.e, s); return `${d.name}|${d.stemNames.join()}|${d.stemsActive}`; }
  private stems(s: SideId, mode: StemMode | null): void {
    const d = deckOf(this.e, s), had = this.modeOf(s) ? this.saved.get(s)! : null;
    if (!had) this.saved.delete(s);
    if (!d.stemsActive || !d.stemReady) return;
    const vols = had?.vols ?? d.stemNames.map((_, i) => d.stemVol[i] ?? 1);
    d.stemNames.forEach((n, i) => d.rampStemVol(i, !mode || keeps(mode, n) ? vols[i] : 0, 0.08));
    if (mode) this.saved.set(s, { mode, names: this.sign(s), vols }); else this.saved.delete(s);
  }
  state(): PhoneState {
    const e = this.e, m = djMidi(e), one = (s: SideId) => {
      const d = deckOf(e, s);
      return { name: d.name, on: d.playing, bpm: Math.round(d.effectiveBPM * 10) / 10, at: d.duration ? Math.round((d.position() / d.duration) * 200) / 200 : 0, stems: d.stemsActive && d.stemReady, mode: this.modeOf(s), f: FADERS.map((f) => Math.round(m.valueOf(`${s}.${f}`) * 100) / 100) };
    };
    const c = copilot(e), g = moduleOpen("gel") ? gel(e) : null;
    return { xf: Math.round(e.getCrossfade() * 100) / 100, hasGel: !!g, busy: g?.pass ? "gelpass" : c.blend ? "mix" : c.armed ? "wait" : g && [0, 1, 2, 3].some((i) => g.on(i)) ? "gel" : "", d: { A: one("A"), B: one("B") } };
  }
  private async report(): Promise<void> {
    if (!this.phones || !this.room || this.sending) return;
    const m = JSON.stringify(this.state());
    if (m === this.sent) return;
    this.sending = true;
    try { await fetch("/api/remote", { method: "POST", body: JSON.stringify({ room: this.room, role: "app", m: JSON.parse(m) }) }); this.sent = m; } catch { /* next time */ }
    this.sending = false;
  }
}
export const remote = perEngine((e) => new Remote(e));

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`remote: ${what}`); };
  must(readMsg(["A.volume", 7])![1] === 1 && readMsg(["A.fx:echo", 0.5, -3])![2] === 0, "values held between 0 and 1");
  must([null, {}, ["nope", 1], ["A.volume", "1"], ["A.volume", NaN], ["A.fx:brake", 1], ["C.fx:echo", 1], ["A.wheel", 1]].every((x) => readMsg(x) === null), "unknown orders refused");
  must(PHONE_FX.every((f) => FX_META.get(f.id)?.p1), "the finger has something to move");
  must(FADERS.every((f) => ACTIONS.some((a) => a.id === `A.${f}` && a.kind === "fader")) && ["play", "cue", "sync"].every((f) => ACTIONS.some((a) => a.id === `B.${f}`)), "the phone and the controller share their actions");
  must(keeps("voice", "vocals") && !keeps("voice", "bass") && !keeps("nobeat", "drums"), "stems");
}
