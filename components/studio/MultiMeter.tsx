"use client";

import { useEffect, useRef, useState } from "react";
import { measureLufsGently } from "@/lib/audio/loudness";
import { advice, bars, stereo } from "@/lib/studioMeter";

type Props = {
  ctx: AudioContext;
  from: AudioNode | null;
  loud: number | null;
};

const FREQ_LABELS: ReadonlyArray<{ f: number; label: string }> = [
  { f: 60, label: "60" },
  { f: 250, label: "250" },
  { f: 1000, label: "1k" },
  { f: 4000, label: "4k" },
  { f: 12000, label: "12k" },
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function freqLeft(f: number): number {
  return (Math.log(f / 30) / Math.log(16000 / 30)) * 100;
}

function peakDb(a: Float32Array): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i]);
    if (v > m) m = v;
  }
  return m > 0 ? Math.max(-90, 20 * Math.log10(m)) : -90;
}

function formatLufs(v: number | null): string {
  return v === null ? "—" : v.toFixed(1);
}

function toneLabel(t: "ok" | "warn" | "bad"): string {
  if (t === "bad") return "Problème";
  if (t === "warn") return "À vérifier";
  return "État correct";
}

export function MultiMeter({ ctx, from, loud }: Props) {
  const specRef = useRef<HTMLCanvasElement>(null);
  const gonRef = useRef<HTMLCanvasElement>(null);
  const corrNeedleRef = useRef<HTMLDivElement>(null);
  const loudTextRef = useRef<HTMLSpanElement>(null);
  const adviceTextRef = useRef<HTMLSpanElement>(null);
  const lampRef = useRef<HTMLSpanElement>(null);
  const meterLFillRef = useRef<HTMLDivElement>(null);
  const meterLCapRef = useRef<HTMLDivElement>(null);
  const meterRFillRef = useRef<HTMLDivElement>(null);
  const meterRCapRef = useRef<HTMLDivElement>(null);
  const loudRef = useRef<number | null>(loud);

  useEffect(() => {
    loudRef.current = loud;
  }, [loud]);

  useEffect(() => {
    const source = from;
    if (!source) return;

    const specCanvas = specRef.current;
    const gonCanvas = gonRef.current;
    if (!specCanvas || !gonCanvas) return;

    const specCtx = specCanvas.getContext("2d");
    const gonCtx = gonCanvas.getContext("2d");
    if (!specCtx || !gonCtx) return;

    const splitter = ctx.createChannelSplitter(2);
    const anL = ctx.createAnalyser();
    const anR = ctx.createAnalyser();
    anL.fftSize = 2048;
    anR.fftSize = 2048;
    anL.smoothingTimeConstant = 0.7;
    anR.smoothingTimeConstant = 0.7;
    source.connect(splitter);
    splitter.connect(anL, 0);
    splitter.connect(anR, 1);

    const freqL = new Float32Array(anL.frequencyBinCount);
    const freqR = new Float32Array(anR.frequencyBinCount);
    const mixFreq = new Float32Array(anL.frequencyBinCount);
    const timeL = new Float32Array(anL.fftSize);
    const timeR = new Float32Array(anR.fftSize);

    const rootStyle = getComputedStyle(document.documentElement);
    const base = getComputedStyle(specCanvas).color;
    const accent = rootStyle.getPropertyValue("--sk-led").trim() || base;
    const textCol = rootStyle.getPropertyValue("--sk-ink").trim() || base;
    const line = rootStyle.getPropertyValue("--sk-line").trim() || textCol;
    const panel = rootStyle.getPropertyValue("--sk-front").trim() || base;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const peaks = new Array<number>(30).fill(0);
    let holdL = -90;
    let holdR = -90;
    let lastAdvice = "";
    let lastTone = "";
    let lastLoudText = "";
    let raf = 0;
    let lastFrame = 0;

    const fit = (c: HTMLCanvasElement): { w: number; h: number } => {
      const rect = c.getBoundingClientRect();
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      return { w, h };
    };

    const draw = (): void => {
      anL.getFloatFrequencyData(freqL);
      anR.getFloatFrequencyData(freqR);
      anL.getFloatTimeDomainData(timeL);
      anR.getFloatTimeDomainData(timeR);

      for (let i = 0; i < mixFreq.length; i++) {
        mixFreq[i] = (freqL[i] + freqR[i]) * 0.5;
      }

      const values = bars(mixFreq, ctx.sampleRate, 30);
      const m = stereo(timeL, timeR);

      const s = fit(specCanvas);
      specCtx.clearRect(0, 0, s.w, s.h);
      const n = values.length;
      const gap = Math.max(1, Math.round(s.w * 0.006));
      const barW = Math.max(1, (s.w - gap * (n - 1)) / n);
      const ampH = s.h * 0.92;
      for (let i = 0; i < n; i++) {
        const v = clamp01(values[i] ?? 0);
        const hgt = Math.round(v * ampH);
        const x = i * (barW + gap);
        specCtx.fillStyle = accent;
        specCtx.fillRect(x, s.h - hgt, barW, hgt);
        const prev = peaks[i] ?? 0;
        const nextPeak = reduce ? v : Math.max(v, prev - 0.018);
        peaks[i] = nextPeak;
        specCtx.fillStyle = textCol;
        specCtx.fillRect(x, Math.max(0, s.h - Math.round(nextPeak * ampH) - 2), barW, 2);
      }

      const g = fit(gonCanvas);
      if (reduce) {
        gonCtx.clearRect(0, 0, g.w, g.h);
      } else {
        gonCtx.globalAlpha = 0.18;
        gonCtx.fillStyle = panel;
        gonCtx.fillRect(0, 0, g.w, g.h);
        gonCtx.globalAlpha = 1;
      }

      gonCtx.globalAlpha = 0.35;
      gonCtx.strokeStyle = line;
      gonCtx.lineWidth = Math.max(1, g.w * 0.004);
      gonCtx.beginPath();
      gonCtx.moveTo(g.w / 2, 0);
      gonCtx.lineTo(g.w / 2, g.h);
      gonCtx.moveTo(0, g.h / 2);
      gonCtx.lineTo(g.w, g.h / 2);
      gonCtx.stroke();
      gonCtx.globalAlpha = 1;

      const cx = g.w / 2;
      const cy = g.h / 2;
      const radius = Math.min(g.w, g.h) * 0.45;
      const dot = Math.max(1, g.w * 0.006);
      const len = Math.min(timeL.length, timeR.length);
      const step = reduce ? 8 : 4;
      gonCtx.fillStyle = accent;
      gonCtx.globalAlpha = 0.75;
      for (let i = 0; i < len; i += step) {
        const lv = timeL[i];
        const rv = timeR[i];
        const x = (lv - rv) * 0.5;
        const y = (lv + rv) * 0.5;
        const px = cx + x * radius;
        const py = cy - y * radius;
        gonCtx.fillRect(px - dot / 2, py - dot / 2, dot, dot);
      }
      gonCtx.globalAlpha = 1;

      const corr = Math.max(-1, Math.min(1, m.corr));
      if (corrNeedleRef.current) {
        corrNeedleRef.current.style.left = `${((corr + 1) * 50).toFixed(1)}%`;
      }

      const dbL = peakDb(timeL);
      const dbR = peakDb(timeR);
      if (reduce) {
        holdL = dbL;
        holdR = dbR;
      } else {
        holdL = Math.max(dbL, holdL - 0.6);
        holdR = Math.max(dbR, holdR - 0.6);
      }
      const fillL = clamp01((dbL + 60) / 60) * 100;
      const fillR = clamp01((dbR + 60) / 60) * 100;
      const capL = clamp01((holdL + 60) / 60) * 100;
      const capR = clamp01((holdR + 60) / 60) * 100;
      if (meterLFillRef.current) meterLFillRef.current.style.height = `${fillL.toFixed(1)}%`;
      if (meterRFillRef.current) meterRFillRef.current.style.height = `${fillR.toFixed(1)}%`;
      if (meterLCapRef.current) meterLCapRef.current.style.bottom = `${capL.toFixed(1)}%`;
      if (meterRCapRef.current) meterRCapRef.current.style.bottom = `${capR.toFixed(1)}%`;

      const lv = loudRef.current;
      const lt = lv === null ? "—" : lv.toFixed(1);
      if (lt !== lastLoudText && loudTextRef.current) {
        loudTextRef.current.textContent = lt;
        lastLoudText = lt;
      }

      const ad = advice({ corr: m.corr, peak: m.peak, rms: m.rms });
      if (ad.text !== lastAdvice && adviceTextRef.current) {
        adviceTextRef.current.textContent = ad.text;
        lastAdvice = ad.text;
      }
      if (ad.tone !== lastTone && lampRef.current) {
        lampRef.current.dataset.tone = ad.tone;
        lampRef.current.setAttribute("aria-label", toneLabel(ad.tone));
        lastTone = ad.tone;
      }
    };

    const loop = (t: number): void => {
      if (t - lastFrame >= 40) {
        lastFrame = t;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      source.disconnect(splitter);
      splitter.disconnect(anL);
      splitter.disconnect(anR);
    };
  }, [ctx, from]);

  return (
    <div className="mm-root">
      <section className="mm-panel mm-spectrum" aria-label="Spectre">
        <div className="mm-spec-wrap">
          <canvas ref={specRef} className="mm-canvas mm-spec-canvas" aria-label="Spectre fréquentiel" />
          <div className="mm-freqs">
            {FREQ_LABELS.map(({ f, label }) => (
              <span
                key={f}
                className={f <= 60 ? "mm-freq mm-freq-start" : f >= 12000 ? "mm-freq mm-freq-end" : "mm-freq"}
                style={{ left: `${freqLeft(f)}%` }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="mm-panel mm-gon" aria-label="Goniomètre">
        <canvas ref={gonRef} className="mm-canvas mm-gon-canvas" aria-label="Goniomètre stéréo" />
      </section>

      <section className="mm-panel mm-corr" aria-label="Corrélation stéréo">
        <div className="mm-corr-title">Corrélation</div>
        <div className="mm-corr-track" aria-hidden="true">
          <div ref={corrNeedleRef} className="mm-corr-needle" style={{ left: "100%" }} />
        </div>
        <div className="mm-corr-ends">
          <span>Opposé</span>
          <span>Mono</span>
        </div>
      </section>

      <section className="mm-panel mm-peaks" aria-label="Niveaux gauche et droit">
        <div className="mm-dbscale" aria-hidden="true">
          <span>0</span>
          <span>-12</span>
          <span>-24</span>
          <span>-36</span>
          <span>-48</span>
          <span>-60</span>
        </div>
        <div className="mm-meter-col">
          <div className="mm-meter-label">G</div>
          <div className="mm-meter-track" role="img" aria-label="Niveau gauche">
            <div ref={meterLFillRef} className="mm-meter-fill" />
            <div ref={meterLCapRef} className="mm-meter-cap" />
          </div>
        </div>
        <div className="mm-meter-col">
          <div className="mm-meter-label">D</div>
          <div className="mm-meter-track" role="img" aria-label="Niveau droit">
            <div ref={meterRFillRef} className="mm-meter-fill" />
            <div ref={meterRCapRef} className="mm-meter-cap" />
          </div>
        </div>
      </section>

      <section className="mm-panel mm-readout" aria-label="Volume perçu">
        <div className="mm-readout-title">Volume perçu</div>
        <div className="mm-lufs-row">
          <span ref={loudTextRef} className="mm-lufs">
            {formatLufs(loud)}
          </span>
          <span className="mm-unit">LUFS</span>
        </div>
        <div className="mm-advice-row">
          <span ref={lampRef} className="mm-lamp" data-tone="ok" role="img" aria-label="État correct" />
          <span ref={adviceTextRef} className="mm-advice">
            Analyse en cours.
          </span>
        </div>
      </section>
    </div>
  );
}

type Mix = { rate: number; make: () => Float32Array[] | null };
export function MeterDesk({ ctx, from, mix }: { ctx: AudioContext; from: AudioNode; mix: Mix }) { // how loud the first two minutes are for the ear, measured once the hand rests
  const [loud, setLoud] = useState<number | null>(null), { rate, make } = mix;
  useEffect(() => {
    let gone = false;
    const id = setTimeout(() => {
      const l = make(); if (!l) return setLoud(null);
      void measureLufsGently({ sampleRate: rate, numberOfChannels: l.length, length: l[0].length, getChannelData: (c) => l[c] as Float32Array<ArrayBuffer> }).then((v) => { if (!gone) setLoud(Number.isFinite(v) ? v : null); });
    }, 700);
    return () => { gone = true; clearTimeout(id); };
  }, [rate, make]);
  return <MultiMeter ctx={ctx} from={from} loud={loud} />;
}
