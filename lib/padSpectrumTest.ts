// Fixed contract of the pad spectrum: FFT, 20 log bands, dominant frequency, labels (synthetic signals, no audio context)
import { SPECTRUM_BANDS, bandEdges, fft, hzLabel, padSpectrum, spectrumOfBuffer } from "./padSpectrum";

export function padSpectrumTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const sr = 44100;
  const argmax = (a: number[]) => a.indexOf(Math.max(...a));
  const sine = (hz: number, n: number, from = 0, to = n) => { const x = new Float32Array(n); for (let i = from; i < to; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * hz * i / sr); return x; };
  const bandOf = (hz: number) => { const e = bandEdges(); let k = 0; while (k < e.length - 2 && hz >= e[k + 1]) k++; return k; };

  // band edges: 21 edges for 20 bands, 40 Hz to 16 kHz, evenly spaced on a log scale
  const e = bandEdges();
  check(SPECTRUM_BANDS === 20 && e.length === 21, `20 bands, 21 edges: ${e.length}`);
  check(Math.abs(e[0] - 40) < 1e-6 && Math.abs(e[20] - 16000) < 1e-3, `from 40 Hz to 16 kHz: ${e[0]} .. ${e[20]}`);
  check(e.every((v, i) => i === 0 || v > e[i - 1]), "increasing edges");
  const r0 = e[1] / e[0];
  check(e.every((v, i) => i === 0 || Math.abs(v / e[i - 1] - r0) < 1e-6), "constant ratio between edges (log scale)");
  check(bandEdges(8).length === 9, "any number of bands");

  // the FFT: an impulse is flat, a cosine lands on its bin
  const re = new Float64Array(8), im = new Float64Array(8);
  re[0] = 1; fft(re, im);
  check(re.every((v) => Math.abs(v - 1) < 1e-9) && im.every((v) => Math.abs(v) < 1e-9), "impulse: flat spectrum of 1");
  const re2 = new Float64Array(8), im2 = new Float64Array(8);
  for (let n = 0; n < 8; n++) re2[n] = Math.cos(2 * Math.PI * n / 8);
  fft(re2, im2);
  check(Math.abs(re2[1] - 4) < 1e-9 && Math.abs(re2[7] - 4) < 1e-9 && Math.abs(re2[2]) < 1e-9 && Math.abs(re2[0]) < 1e-9, "cosine of 1 cycle: bins 1 and 7 hold 4");

  // a pure tone: the strongest band holds it, the dominant frequency is within a bin
  const s1k = padSpectrum(sine(1000, sr), sr, 0, sr);
  check(s1k.bands.length === 20, "20 values");
  check(s1k.bands.every((v) => v >= 0 && v <= 1), "values between 0 and 1");
  check(Math.max(...s1k.bands) === 1, "the strongest band is 1");
  check(argmax(s1k.bands) === bandOf(1000), `1 kHz in band ${bandOf(1000)}, got ${argmax(s1k.bands)}`);
  check(Math.abs(s1k.peakHz - 1000) < 15, `peak near 1000 Hz: ${s1k.peakHz}`);
  check(Math.abs(s1k.centroidHz - 1000) < 250, `centroid near 1000 Hz: ${s1k.centroidHz}`);
  const lo = padSpectrum(sine(100, sr), sr, 0, sr), hi = padSpectrum(sine(8000, sr), sr, 0, sr);
  check(argmax(lo.bands) < argmax(s1k.bands) && argmax(s1k.bands) < argmax(hi.bands), "100 Hz < 1 kHz < 8 kHz band order");
  check(Math.abs(lo.peakHz - 100) < 15 && Math.abs(hi.peakHz - 8000) < 15, `peaks ${lo.peakHz} and ${hi.peakHz}`);

  // silence and out-of-range slices
  const z = padSpectrum(new Float32Array(sr), sr, 0, sr);
  check(z.bands.length === 20 && z.bands.every((v) => v === 0) && z.peakHz === 0 && z.centroidHz === 0, "silence: all zeros");
  const out = padSpectrum(sine(1000, sr), sr, sr * 2, 4000);
  check(out.bands.every((v) => v === 0) && out.peakHz === 0, "a slice past the end: zeros");
  const neg = padSpectrum(sine(1000, sr), sr, -500, 20000);
  check(Math.abs(neg.peakHz - 1000) < 40, `a negative start counts from 0: ${neg.peakHz}`);
  check(padSpectrum(sine(1000, sr), sr, 0, 0).bands.every((v) => v === 0), "an empty slice: zeros");

  // a short slice is windowed over its own length (no loss of level): 300 samples of 1 kHz
  const short = padSpectrum(sine(1000, 300), sr, 0, 300);
  check(short.bands.length === 20 && Math.abs(short.peakHz - 1000) < 250, `short slice peak: ${short.peakHz}`);

  // white noise is flat (per-bin average, not per-band sum)
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  const noise = new Float32Array(sr); for (let i = 0; i < sr; i++) noise[i] = rnd();
  const wn = padSpectrum(noise, sr, 0, sr);
  check(wn.bands.every((v) => v > 0.72), `white noise is flat: min ${Math.min(...wn.bands).toFixed(2)}`);

  // a burst only at the end of a long slice is still seen (frames cover the whole slice)
  const late = padSpectrum(sine(1000, sr, Math.round(sr * 0.8), sr), sr, 0, sr);
  check(Math.abs(late.peakHz - 1000) < 15, `a burst in the last fifth: ${late.peakHz}`);

  // determinism
  check(JSON.stringify(padSpectrum(noise, sr, 100, 20000)) === JSON.stringify(padSpectrum(noise, sr, 100, 20000)), "same input, same output");

  // a kick (falling sine 150 -> 50 Hz) sits low, a hat (differenced noise) sits high
  const kick = new Float32Array(Math.round(sr * 0.3)); let ph = 0;
  for (let i = 0; i < kick.length; i++) { const t = i / sr; ph += 2 * Math.PI * (50 + 100 * Math.exp(-t * 30)) / sr; kick[i] = Math.exp(-t * 8) * Math.sin(ph); }
  const hat = new Float32Array(Math.round(sr * 0.12)); let p1 = 0, p2 = 0;
  for (let i = 0; i < hat.length; i++) { const n = rnd(); hat[i] = (n - 2 * p1 + p2) * Math.exp(-i / sr * 40); p2 = p1; p1 = n; }
  const k = padSpectrum(kick, sr, 0, kick.length), h = padSpectrum(hat, sr, 0, hat.length);
  check(k.peakHz < 200 && k.centroidHz < 400, `kick low: peak ${k.peakHz}, centroid ${k.centroidHz}`);
  check(h.centroidHz > 4000, `hat high: centroid ${h.centroidHz}`);
  check(k.centroidHz < h.centroidHz && argmax(k.bands) < argmax(h.bands), "kick below hat");

  // the spectrum of a buffer slice (seconds), computed once per buffer and slice
  let calls = 0;
  const tone = sine(1000, sr);
  const fake = { sampleRate: sr, getChannelData: () => { calls++; return tone; } } as unknown as AudioBuffer;
  const a = spectrumOfBuffer(fake, 0, 1), b = spectrumOfBuffer(fake, 0, 1);
  check(a === b && calls === 1, `same slice: one computation, got ${calls}`);
  check(Math.abs(a.peakHz - 1000) < 15, `buffer peak near 1 kHz: ${a.peakHz}`);
  const c = spectrumOfBuffer(fake, 0.5, 0.25);
  check(c !== a && Math.abs(c.peakHz - 1000) < 15, "another slice, another entry");
  check(spectrumOfBuffer(fake, 5, 1).bands.every((v) => v === 0), "a slice past the end: zeros");
  const other = { sampleRate: sr, getChannelData: () => new Float32Array(sr) } as unknown as AudioBuffer;
  check(spectrumOfBuffer(other, 0, 1).peakHz === 0, "another buffer, its own cache");

  // labels
  check(hzLabel(62.4) === "62 Hz" && hzLabel(999) === "999 Hz", "Hz label");
  check(hzLabel(1234) === "1,2 kHz" && hzLabel(9999) === "10,0 kHz" && hzLabel(16000) === "16,0 kHz", "kHz label with a decimal comma");
  check(hzLabel(0) === "" && hzLabel(-5) === "" && hzLabel(Number.NaN) === "", "no label without a frequency");
  return fails;
}
