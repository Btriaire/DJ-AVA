// Computes a kick off line: a click, and a tuned saturated tail whose pitch dives. Ported from Ravebench (Guillaume Monet, MIT).
import { distCurve, type Shape } from "../acidMath";
import { KICK_KNOBS, type KickKnob, type KickKnobs } from "../kickMath";

export async function renderKick(p: KickKnobs, note: number, shape: Shape, sampleRate: number): Promise<AudioBuffer> {
  const v = (id: KickKnob) => KICK_KNOBS[id].val(p[id]);
  const len = v("length"), dur = Math.min(2.2, 0.06 + len * 1.4), c = new OfflineAudioContext(1, Math.ceil(dur * sampleRate), sampleRate), f0 = 440 * Math.pow(2, (note - 69) / 12);
  const pts = 512, freq = new Float32Array(pts), amp = new Float32Array(pts), hold = 0.03;
  for (let i = 0; i < pts; i++) {
    const t = (i / (pts - 1)) * dur;
    freq[i] = f0 * (1 + (v("pitch") - 1) * Math.exp(-t / v("sweep"))) * Math.pow(2, -v("bend") * Math.min(1, t / (len * 1.2)));
    amp[i] = t < 0.002 ? t / 0.002 : t < hold ? 1 : Math.exp(-(t - hold) / (len / 2.2));
  }
  const gain = (x: number) => { const g = c.createGain(); g.gain.value = x; return g; };
  const filter = (type: BiquadFilterType, hz: number) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; return f; };
  const hp = filter("highpass", 32), end = gain(1);
  end.gain.setValueAtTime(1, dur * 0.8); end.gain.linearRampToValueAtTime(0, dur); // saturation keeps the tail loud: it is closed at the end
  hp.connect(end).connect(c.destination);
  // the tail
  const sine = c.createOscillator(), saw = c.createOscillator(); saw.type = "sawtooth";
  for (const o of [sine, saw]) o.frequency.setValueCurveAtTime(freq, 0, dur);
  const env = gain(0); env.gain.setValueCurveAtTime(amp, 0, dur);
  const sat = c.createWaveShaper(); sat.curve = distCurve(Math.max(0.02, v("drive")), shape); sat.oversample = "4x";
  const formant = filter("peaking", v("tone")); formant.Q.value = 1; formant.gain.value = v("bite");
  sine.connect(gain(1 - v("zaag") * 0.7)).connect(env); saw.connect(gain(v("zaag") * 0.8)).connect(env);
  env.connect(gain(1 + v("drive") * 3)).connect(sat).connect(formant).connect(filter("lowpass", 7500)).connect(hp);
  // the click: a very short falling blip, and filtered noise
  const top = c.createOscillator(), shaped = c.createWaveShaper(), te = gain(0), fall = 0.0025;
  top.frequency.setValueAtTime(Math.min(4000, f0 * 2 * v("pitch") * 1.8), 0); top.frequency.exponentialRampToValueAtTime(f0 * 2, 0.008);
  shaped.curve = distCurve(0.6, "hard");
  te.gain.setValueAtTime(0, 0); te.gain.linearRampToValueAtTime(v("top") * 0.9, 0.0005); te.gain.setTargetAtTime(0, 0.0015, fall * 0.9);
  top.connect(shaped).connect(te).connect(hp);
  const nb = c.createBuffer(1, Math.ceil(0.02 * sampleRate), sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (fall * sampleRate));
  const noise = c.createBufferSource(); noise.buffer = nb;
  noise.connect(filter("highpass", 1800)).connect(gain(v("click") * 0.9)).connect(hp); noise.start(0);
  for (const o of [sine, saw, top]) { o.start(0); o.stop(dur); }
  const out = await c.startRendering(), d = out.getChannelData(0);
  let peak = 0; for (const x of d) peak = Math.max(peak, Math.abs(x));
  const fade = Math.min(d.length, Math.round(0.004 * sampleRate));
  for (let i = 0; i < d.length; i++) d[i] *= (peak ? 0.89 / peak : 0) * Math.min(1, (d.length - 1 - i) / fade);
  return out;
}
