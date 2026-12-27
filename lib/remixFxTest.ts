// Fixed contract of the transitions: each style's span and curve, the limits that protect the voice, and the automatic choice
import { BEATS_LABEL, TRANS_BEATS, TRANS_STYLES, clampBeats, frameAt, ownBeats, overlapSec, span, suggest, type TransStyle } from "./remixFx";

export function remixFxTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
  const real = TRANS_STYLES.filter((s) => s.id !== "auto").map((s) => s.id) as TransStyle[];
  check(TRANS_STYLES.length === 9 && TRANS_STYLES.every((s) => s.label && s.hint) && TRANS_BEATS.every((b) => BEATS_LABEL[b]), "nine styles, each with a label and a hint; every length has a name");
  // spans follow the review: fade half and half, filter 0.4 before / 0.6 after, echo 0.125 / 0.5, roll 0.9 / 0.1, reverb 0.25 / 1
  const s4 = (s: TransStyle) => span(s, 4);
  check(near(s4("fade").pre, 2) && near(s4("fade").post, 2) && near(s4("filter").pre, 1.6) && near(s4("echo").pre, 0.5) && near(s4("echo").post, 2) && near(s4("roll").pre, 3.6) && near(s4("reverb").pre, 1) && near(s4("reverb").post, 4) && near(s4("rise").pre, 3.2), "spans of the styles for 4 beats");
  check(span("brake", 16).pre <= 0.8 && span("reverb", 32).post <= 8 && span("cut", 8).post <= 1, "a brake lasts at most a beat, a reverb two bars, a cut a beat of silence");
  check(span("auto", 4).pre === 0 && clampBeats("filter", 0) === 4 && clampBeats("rise", 0) === 8, "auto has no span of its own; 0 beats means the style's own length");
  // frames: nothing outside the span, something inside
  for (const st of real) {
    const sp = span(st, 4);
    check(frameAt(st, 4, -sp.pre - 0.5).fx.length === 0 && frameAt(st, 4, sp.post + 0.5).fx.length === 0 && frameAt(st, 4, -sp.pre - 0.5).filter === null && frameAt(st, 4, sp.post + 0.5).duck === 1, `${st}: nothing before or after its span`);
  }
  check(frameAt("fade", 4, 0).fx.length === 0 && frameAt("fade", 4, 0).filter === null, "a fade only crosses: no effect");
  // filter: closes smoothly to -0.9 at the boundary, opens back to 0, never jumps
  const f0 = frameAt("filter", 4, -1.6).filter ?? 9, fb = frameAt("filter", 4, 0).filter ?? 9, fe = frameAt("filter", 4, span("filter", 4).post - 1e-6).filter ?? 9;
  check(near(f0, 0, 0.01) && near(fb, -0.9, 0.01) && near(fe, 0, 0.01), `filter: open, closed at the boundary, open again (${f0.toFixed(2)}, ${fb.toFixed(2)}, ${fe.toFixed(2)})`);
  let step = 0, prev = 0; for (let t = -1.6; t <= 2.5; t += 0.01) { const v = frameAt("filter", 4, t).filter ?? 0; step = Math.max(step, Math.abs(v - prev)); prev = v; }
  check(step < 0.05, `filter: no jump between two close moments (${step.toFixed(3)})`);
  // fx styles use the right effect on the right stems; roll never on the voice, echo and rise not on the drums, the brake on everything
  check(frameAt("roll", 4, -1).fx[0].fx === "roll" && frameAt("roll", 4, -1).fx[0].stems === "novoice", "roll: not on the voice");
  check(frameAt("echo", 4, 0).fx[0].fx === "echoout" && frameAt("echo", 4, 0).fx[0].stems === "nodrums" && frameAt("rise", 4, -1).fx[0].stems === "other" && frameAt("brake", 1, -0.5).fx[0].fx === "brake" && frameAt("reverb", 4, 1).fx[0].fx === "wash", "echo, rise, brake and reverb use their own effect");
  // cut: ducks fast before the boundary, comes back after, never to zero
  const c = [-0.06, -0.03, 0, 0.25 * 0.5, 0.5, 1].map((t) => frameAt("cut", 0.5, t).duck);
  check(c[0] > 0.9 && c[2] < 0.2 && c.every((v) => v >= 0.1 && v <= 1), `cut: a short silence, never fully mute (${c.map((v) => v.toFixed(2)).join()})`);
  check(near(overlapSec("fade", 4, 0.5), 2) && overlapSec("fade", 1, 0.1) === 0.3 && overlapSec("fade", 16, 1) === 3 && overlapSec("cut", 0, 0.5) === 0.01 && overlapSec("filter", 4, 0.5) === 0.04, "overlap: a fade takes its length (0.3 to 3 s), a cut 10 ms, the others 40 ms");
  check(ownBeats("brake") === 1 && ownBeats("rise") === 8, "own lengths");

  // the automatic choice: the table
  const q = (f: Parameters<typeof suggest>[0], t: Parameters<typeof suggest>[1], voice = false, rest = false) => suggest(f, t, { voiceAtEnd: voice, restNearby: rest }).style;
  check(q("verse", "build") === "rise" && q("build", "drop") === "cut" && q("drop", "break") === "filter" && q("break", "drop") === "roll" && q("drop", "verse") === "filter" && q("intro", "verse") === "filter" && q("verse", "verse") === "fade" && q("drop", "drop") === "fade" && q("verse", "outro") === "reverb" && q(null, "intro") === "fade", "without voice: the table");
  check(q("build", "drop", true, false) === "reverb" && q("build", "drop", true, true) === "cut" && q("break", "drop", true) === "rise" && q("drop", "break", true) === "reverb" && q("verse", "build", true) === "filter" && q("intro", "verse", true) === "fade", "with a voice at the boundary: no dry cut, no roll");
  const all: [Parameters<typeof suggest>[0], Parameters<typeof suggest>[1]][] = [[null, "intro"], ["intro", "verse"], ["verse", "build"], ["build", "drop"], ["drop", "break"], ["break", "drop"], ["drop", "verse"], ["verse", "verse"], ["drop", "drop"], ["break", "verse"], ["verse", "outro"], ["break", "outro"]];
  check(all.every(([f, t]) => { const s = suggest(f, t, { voiceAtEnd: true, restNearby: false }).style; return s !== "cut" && s !== "brake" && s !== "roll"; }), "in the middle of a word, no scene change gets a cut, a brake or a roll");
  check(all.every(([f, t]) => [true, false].every((v) => [true, false].every((r) => { const s = suggest(f, t, { voiceAtEnd: v, restNearby: r }); return s.style !== "auto" && s.beats > 0; }))), "the choice is always a real style with a length");
  return fails;
}
