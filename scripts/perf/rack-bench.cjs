// Measures every rack effect offline, with the real Rack class and a real excerpt: level against the dry sound, peak, clicks when switched,
// what each knob changes, delay against the dry path, stereo image. PW, EXE as in idle-bench.cjs; WAV = an audio file; ONLY = a,b
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script */
const { chromium } = require(process.env.PW);
const fs = require("node:fs"), http = require("node:http"), path = require("node:path"), ts = require("typescript");
const root = process.cwd();
const names = [...new Set([...fs.readFileSync("lib/audio/Rack.ts", "utf8").matchAll(/Tone\.([A-Za-z]+)/g)].map((m) => m[1]))];
const srv = http.createServer((q, r) => {
  const u = q.url.split("?")[0];
  const js = (s) => { r.setHeader("content-type", "text/javascript"); r.end(s); };
  if (u === "/") { r.setHeader("content-type", "text/html"); return r.end('<script src="/tone.js"></script><script type="importmap">{"imports":{"tone":"/shim.js"}}</script>'); }
  if (u === "/tone.js") return js(fs.readFileSync("node_modules/tone/build/Tone.js"));
  if (u === "/shim.js") return js(names.map((n) => `export const ${n}=window.Tone.${n};`).join("\n"));
  if (u === "/audio") return r.end(fs.readFileSync(process.env.WAV));
  const pub = path.join(root, "public", u);
  if (u.endsWith("-worklet.js") && fs.existsSync(pub)) return js(fs.readFileSync(pub));
  const f = path.join(root, u.replace(/^\/@\//, "/") + ".ts");
  if (f.startsWith(root + "/lib/") && fs.existsSync(f)) return js(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: "ESNext", target: "ES2022" } }).outputText.replaceAll('"@/', '"/@/'));
  r.statusCode = 404; r.end();
});
async function bench(only) {
  const { Rack, RACK_MODULES, START_MIX } = await import("/lib/audio/Rack");
  const { RACK_GUIDE } = await import("/lib/audio/rackGuide");
  const SR = 44100, D = 5;
  const src = await new OfflineAudioContext(2, SR, SR).decodeAudioData(await (await fetch("/audio")).arrayBuffer());
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // render `set` on the rack; `during(rack)` runs at 2.5 s
  const render = async (input, set, during, dur = D) => {
    const c = new OfflineAudioContext(2, SR * dur, SR);
    window.Tone.setContext(c);
    const rack = new Rack(c), s = c.createBufferSource();
    s.buffer = input; s.connect(rack.input); rack.output.connect(c.destination);
    rack.setTempo(120); set(rack);
    await wait(120); // worklets, impulse responses
    s.start(0);
    if (during) c.suspend(2.5).then(() => { during(rack); c.resume(); });
    const t = performance.now(), b = await c.startRendering();
    return { b, ms: performance.now() - t };
  };
  const make = (f) => { const b = new AudioBuffer({ length: SR * D, numberOfChannels: 2, sampleRate: SR }); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = f(i / SR, k, i); } return b; };
  const off = Math.floor(SR * Math.min(60, src.duration / 3));
  const music = make((t, k, i) => src.getChannelData(Math.min(k, src.numberOfChannels - 1))[off + i] ?? 0);
  const sine = make((t) => 0.25 * Math.sin(2 * Math.PI * 220 * t));
  const rms = (b, a = 1, z = 4.9, f = (l) => l) => { const L = b.getChannelData(0), R = b.getChannelData(1); let s = 0, n = 0; for (let i = a * SR | 0; i < z * SR; i++) { const v = f(L[i], R[i]); s += v * v; n++; } return Math.sqrt(s / n) + 1e-9; };
  const dB = (x) => 20 * Math.log10(x), r1 = (x) => Math.round(x * 10) / 10;
  const peak = (b) => { let p = 0, bad = 0; for (let k = 0; k < 2; k++) for (const v of b.getChannelData(k)) { if (!Number.isFinite(v)) bad++; else if (Math.abs(v) > p) p = Math.abs(v); } return bad ? "NaN" : r1(dB(p + 1e-9)); };
  const diff = (a, b) => { const A = a.getChannelData(0), B = b.getChannelData(0); let s = 0; for (let i = SR; i < 4.9 * SR; i++) s += (A[i] - B[i]) ** 2; return r1(dB(Math.sqrt(s / (3.9 * SR)) / rms(a) + 1e-6)); };
  // click = the strongest second difference near an instant against the steady one (a 220 Hz sine is smooth)
  const click = (b, a, z) => { const L = b.getChannelData(0); let m = 0; for (let i = a * SR | 0; i < z * SR; i++) m = Math.max(m, Math.abs(L[i + 1] - 2 * L[i] + L[i - 1])); return m; };
  const lag = (a, b) => { const A = a.getChannelData(0), B = b.getChannelData(0); let best = 0, at = 0; for (let l = 0; l < 700; l++) { let s = 0; for (let i = SR; i < 2 * SR; i += 3) s += A[i] * B[i + l]; if (Math.abs(s) > best) { best = Math.abs(s); at = l; } } return Math.round(at / SR * 1e4) / 10 + " (" + at + ")"; };
  const dry = (await render(music, () => {})).b, out = [];
  for (const m of RACK_MODULES) {
    if (m.id === "eq" || (only && !only.includes(m.id))) continue;
    const on = (r) => { r.setEnabled(m.id, true); };
    const w = await render(music, on), full = await render(music, (r) => { on(r); r.setMix(m.id, 1); });
    const sw = (await render(sine, () => {}, on)).b, so = (await render(sine, on, (r) => r.setEnabled(m.id, false))).b;
    const steady = Math.max(click(sw, 1, 2.4), 1e-6);
    const knobs = {};
    for (const p of m.params) {
      if (p.key === "div" || (p.choices && p.choices.length > 4)) continue;
      const at = async (v) => (await render(music, (r) => { on(r); r.setMix(m.id, 1); if (m.sync?.key === p.key) r.setParam(m.id, "div", 0); r.setParam(m.id, p.key, v); }, null, 5)).b;
      const mid = (p.min + p.max) / 2, a = await at(p.min), h = await at(mid), b = await at(p.max);
      knobs[p.key] = [r1(dB(rms(a) / rms(dry))), r1(dB(rms(h) / rms(dry))), r1(dB(rms(b) / rms(dry))), "|" + diff(a, h) + " " + diff(h, b)].join(" ");
    }
    const guide = {};
    for (const g of RACK_GUIDE[m.id]?.variations ?? []) {
      const b = (await render(music, (r) => { on(r); for (const [k, v] of Object.entries(g.params)) r.setParam(m.id, k, v); for (const [k, v] of Object.entries(g.flags ?? {})) r.setFlag(m.id, k, v); r.setMix(m.id, g.mix); })).b;
      guide[g.name] = r1(dB(rms(b) / rms(dry))) + "/" + peak(b);
    }
    knobs.guide = JSON.stringify(guide);
    out.push({ id: m.id, mix: START_MIX[m.id], gain: r1(dB(rms(w.b) / rms(dry))), gainFull: r1(dB(rms(full.b) / rms(dry))), peak: peak(w.b), side: r1(dB(rms(full.b, 1, 4.9, (l, r) => l - r) / rms(full.b, 1, 4.9, (l, r) => l + r))), lag: lag(dry, full.b), clickOn: r1(dB(click(sw, 2.49, 2.6) / Math.max(steady, click(sw, 3.5, 4.5)))), clickOff: r1(dB(click(so, 2.49, 2.6) / Math.max(steady, click(so, 1.5, 2.4)))), ms: Math.round(w.ms), knobs });
  }
  return { dry: { rms: r1(dB(rms(dry))), peak: peak(dry), side: r1(dB(rms(dry, 1, 4.9, (l, r) => l - r) / rms(dry, 1, 4.9, (l, r) => l + r))) }, out };
}
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ executablePath: process.env.EXE });
  const ids = (process.env.ONLY || "isolator,autotune,comp,drive,wavefold,crush,ringmod,voyelle,autowah,resonator,gate,glitch,shimmer,delay,reverb,loudness,surround,exciter,transient,multiband,xymatrix,phaser").split(",");
  const groups = [0, 1, 2, 3].map((g) => ids.filter((_, i) => i % 4 === g)).filter((g) => g.length);
  const res = await Promise.all(groups.map(async (g) => { const p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", String(e).slice(0, 200))); p.on("console", (m) => m.type() === "error" && console.log("LOG", m.text().slice(0, 200))); await p.goto(url); return p.evaluate(bench, g).catch((e) => ({ out: [{ id: g.join(), fail: String(e).slice(0, 400) }] })); }));
  console.log("sec", JSON.stringify(res[0].dry));
  for (const id of ids) for (const x of res.flatMap((r) => r.out).filter((o) => o.id === id || o.fail)) { const { knobs, ...rest } = x; console.log(JSON.stringify(rest).replace(/"/g, "")); if (knobs) console.log("    " + Object.entries(knobs).map(([k, v]) => `${k}: ${v}`).join("  ;  ")); }
  await b.close(); srv.close();
});
