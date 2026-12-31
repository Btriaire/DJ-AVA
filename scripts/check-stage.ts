// The stage show on two pretend decks: what it holds, what it gives back, and that a fader moved by hand wins. npx tsx scripts/check-stage.ts
import assert from "node:assert/strict";
import { StageShow } from "../lib/audio/stageShow";
import type { DJEngine } from "../lib/audio/engine";
import type { Move } from "../lib/liveShow";

const deck = () => ({ name: "x.mp3", stemHash: "", bpm: 120, duration: 200, playbackRate: 1, volumeValue: 1, beatGridOffset: 0, playing: true, stemReady: true, stemsActive: false, stemNames: ["vocals", "drums", "bass", "other"], hotCues: [], stemFilterX: [0, 0, 0, 0], vol: [1, 0.8, 1, 1], send: 0, t: 0,
  position() { return this.t; }, setStemsActive(on: boolean) { this.stemsActive = on; }, stemSettledVol(i: number) { return this.vol[i]; }, rampStemVol(i: number, to: number) { this.vol[i] = to; }, setStemFilter(i: number, x: number) { this.stemFilterX[i] = x; }, setStemDelaySend(_: number, v: number) { this.send = v; }, setStemDelayTime() {}, setStemDelayFeedback() {} });
const a = deck(), b = { ...deck(), playing: false }, eng = { deckA: a, deckB: b, xf: 0.5, lifeSignal: new AbortController().signal, getCrossfade() { return this.xf; } }, s = new StageShow(eng as unknown as DJEngine), raw = s as unknown as { tick(): void; plan(side: string): void };
raw.plan = () => undefined; // the moves are given here, not read
const tick = (t: number) => { a.t = b.t = t; raw.tick(); }, mv = (kind: Move["kind"], at: number, end: number): Move => ({ id: `${kind}-${at}`, kind, at, end, label: kind, why: "" }), heard: string[] = [];
s.setClean(true); s.onDouble = (side, m, on) => heard.push(`${side}${m.at}${on ? "+" : "-"}`);
Object.assign(s.sides.A, { on: true, state: "ready", moves: [mv("drumcut", 10, 12), mv("throw", 20, 22), mv("nobass", 30, 34), mv("double", 50, 60)] });
tick(5); assert.equal(a.stemsActive, false);
tick(8.5); assert.equal(a.stemsActive, true, "stems ready before the move"); assert.equal(a.vol[1], 0.8);
tick(11); assert.equal(a.vol[1], 0, "drums cut"); tick(12.5); assert.equal(a.vol[1], 0.8, "drums back where the DJ had them");
tick(21); assert.equal(a.send, 0.85); tick(23); assert.equal(a.send, 0);
tick(31); assert.equal(a.vol[2], 0); a.vol[2] = 0.5; tick(32); tick(33); assert.equal(a.vol[2], 0.5, "a fader moved by hand wins"); tick(35); assert.equal(a.vol[2], 0.5);
tick(46); assert.deepEqual(heard, []); tick(48); tick(55); tick(61); assert.deepEqual(heard, ["A50+", "A50-"]);
tick(11); a.playing = false; tick(11); assert.equal(a.vol[1], 0.8, "given back on pause"); assert.equal(a.stemsActive, false);
s.sides.A.on = false; a.playing = b.playing = true; a.vol = [1, 1, 1, 1]; tick(70); // two songs, nobody's stage on: one bass, one voice
const pair = (i: number) => [a.vol[i], b.vol[i]].filter((v) => v > 0.5).length; assert.equal(pair(0), 1); assert.equal(pair(2), 1); assert.equal(a.vol[3] + b.vol[3], 2);
b.playing = false; tick(71); assert.deepEqual(a.vol, [1, 1, 1, 1]); assert.deepEqual(b.vol, [1, 0.8, 1, 1]);
console.log("check-stage ok"); process.exit(0);
