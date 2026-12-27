"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";

type RenderCapacityUpdate = { averageLoad: number; peakLoad: number; underrunRatio: number; timestamp: number };
type RenderCapacity = {
  start(options?: { updateInterval?: number }): void;
  stop(): void;
  addEventListener(type: "update", listener: (event: RenderCapacityUpdate) => void): void;
  removeEventListener(type: "update", listener: (event: RenderCapacityUpdate) => void): void;
};

const W = 132;
const H = 92;
const MAX_DPR = 2;
const REFRESH_INTERVAL = 80;
const DROP_LED_DURATION = 2000;
const STALE_THRESHOLD = 2000;
const LABEL_REFRESH_INTERVAL = 250;
const SMOOTHING_FACTOR = 0.25;
const PEAK_DECAY_FACTOR = 0.99;
const MIN_ESTIMATED_LOAD = 0.05;

export function CpuMeter({ engine }: { engine: DJEngine }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const renderCapacityRef = useRef<RenderCapacity | null>(null);
  const lastUpdateRef = useRef<number>(0);
  const dropCountRef = useRef<number>(0);
  const dropLedVisibleRef = useRef<boolean>(false);
  const displayedLoadRef = useRef<number>(0);
  const displayedPeakRef = useRef<number>(0);
  const lastUnderrunRef = useRef<number>(0);
  const labelRef = useRef<"mesuré" | "estimé" | "veille">("veille");
  const subscribedCtxRef = useRef<AudioContext | null>(null);
  const [, forceUpdate] = useState(0);

  const estimateLoad = (engine: DJEngine): number => {
    let raw = 0;
    for (const deck of [engine.deckA, engine.deckB]) {
      if (deck.playing) raw += 0.7;
      const onMods = deck.rack.order.filter(id => deck.rack.isOn(id)).length;
      raw += onMods * 0.95;
      if (deck.stemsActive) raw += 1.1 + deck.stemNames.length * 0.55;
      if (deck.autotuneOn) raw += 1.1;
      if (deck.bufferLoading) raw += 0.8;
    }
    raw += Math.min(0.5, engine.latencyMs() / 60);
    return Math.max(MIN_ESTIMATED_LOAD, 1 - Math.exp(-raw / 2.0));
  };

  const updateLabel = (engine: DJEngine, lastUpdate: number) => {
    const ctx = engine.ctx;
    const now = Date.now();
    const isRunning = ctx.state === "running";
    const isFresh = now - lastUpdate < STALE_THRESHOLD;

    if (!isRunning) {
      labelRef.current = "veille";
    } else if (renderCapacityRef.current && isFresh) {
      labelRef.current = "mesuré";
    } else {
      labelRef.current = "estimé";
    }
    forceUpdate(n => n + 1);
  };

  const handleUpdate = (event: RenderCapacityUpdate) => {
    lastUpdateRef.current = Date.now();
    displayedLoadRef.current = event.averageLoad;
    displayedPeakRef.current = Math.max(displayedPeakRef.current, event.peakLoad);

    if (event.underrunRatio > lastUnderrunRef.current) {
      dropCountRef.current += 1;
      dropLedVisibleRef.current = true;
      setTimeout(() => {
        dropLedVisibleRef.current = false;
        forceUpdate(n => n + 1);
      }, DROP_LED_DURATION);
    }
    lastUnderrunRef.current = event.underrunRatio;
  };

  const draw = useCallback(() => {
    const g = canvasCtxRef.current;
    if (!g) return;
    const cx = W / 2, cy = H - 26, r = 46, red = "oklch(0.7 0.19 25)", at = (v: number) => Math.PI * (1.2 + 0.6 * Math.min(1, v));
    const arc = (from: number, to: number, color: string) => { g.strokeStyle = color; g.beginPath(); g.arc(cx, cy, r, at(from), at(to)); g.stroke(); };
    const ray = (v: number, from: number, color: string) => { g.strokeStyle = color; g.beginPath(); g.moveTo(cx + from * Math.cos(at(v)), cy + from * Math.sin(at(v))); g.lineTo(cx + (r + 3) * Math.cos(at(v)), cy + (r + 3) * Math.sin(at(v))); g.stroke(); };
    g.clearRect(0, 0, W, H);
    g.lineWidth = 3; arc(0, 0.6, "oklch(0.86 0.14 150)"); arc(0.6, 0.85, "oklch(0.87 0.13 80)"); arc(0.85, 1, red);
    g.lineWidth = 2; ray(displayedPeakRef.current, r - 6, red); ray(displayedLoadRef.current, 8, "oklch(0.97 0 0)");
    g.textAlign = "center"; g.font = "700 10px Helvetica Neue, Arial"; g.fillStyle = dropLedVisibleRef.current ? "oklch(0.84 0.11 25)" : "oklch(0.88 0 0)";
    g.fillText(dropLedVisibleRef.current ? "Coupure" : `CPU ${labelRef.current}`, cx, 12);
    g.font = "700 14px Helvetica Neue, Arial"; g.fillStyle = "oklch(0.97 0 0)"; g.fillText(`${Math.round(displayedLoadRef.current * 100)} %`, cx, H - 5);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio, MAX_DPR);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const canvasCtx = canvas.getContext("2d");
    if (!canvasCtx) return;
    canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvasCtxRef.current = canvasCtx;

    const ctx = engine.ctx;
    const renderCapacity = (ctx as AudioContext & { renderCapacity?: RenderCapacity }).renderCapacity;

    if (renderCapacity) {
      renderCapacityRef.current = renderCapacity;
      subscribedCtxRef.current = ctx;
      renderCapacity.start({ updateInterval: 0.5 });
      renderCapacity.addEventListener("update", handleUpdate);
    }

    const labelInterval = setInterval(() => updateLabel(engine, lastUpdateRef.current), LABEL_REFRESH_INTERVAL);
    let stopped = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let rafId = requestAnimationFrame(function frame() {
      if (stopped) return;
      const now = Date.now();
      const isRunning = ctx.state === "running";
      const isFresh = now - lastUpdateRef.current < STALE_THRESHOLD;

      // Re-subscribe if context changed
      if (subscribedCtxRef.current !== ctx) {
        if (renderCapacityRef.current) {
          renderCapacityRef.current.stop();
          renderCapacityRef.current.removeEventListener("update", handleUpdate);
        }
        const newRenderCapacity = (ctx as AudioContext & { renderCapacity?: RenderCapacity }).renderCapacity;
        if (newRenderCapacity) {
          renderCapacityRef.current = newRenderCapacity;
          subscribedCtxRef.current = ctx;
          newRenderCapacity.start({ updateInterval: 0.5 });
          newRenderCapacity.addEventListener("update", handleUpdate);
        }
      }

      if (!renderCapacityRef.current || !isRunning || !isFresh) {
        const estimatedLoad = estimateLoad(engine);
        displayedLoadRef.current = SMOOTHING_FACTOR * estimatedLoad + (1 - SMOOTHING_FACTOR) * displayedLoadRef.current;
      }

      displayedPeakRef.current *= PEAK_DECAY_FACTOR;
      draw();

      timeoutId = setTimeout(() => { if (!stopped) rafId = requestAnimationFrame(frame); }, REFRESH_INTERVAL);
    });

    return () => {
      clearInterval(labelInterval);
      stopped = true;
      cancelAnimationFrame(rafId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);

      if (renderCapacityRef.current) {
        renderCapacityRef.current.stop();
        renderCapacityRef.current.removeEventListener("update", handleUpdate);
      }
    };
  }, [engine, draw]);

  return (
    <div
      className="hw-screen flex shrink-0 items-center justify-center p-1"
      title={
        labelRef.current === "mesuré"
          ? "Charge CPU mesurée par l'API Web Audio"
          : labelRef.current === "estimé"
          ? "Charge CPU estimée par l'état des decks"
          : "Moteur audio en veille"
      }
    >
      <canvas ref={canvasRef} style={{ width: W, height: H }} />
    </div>
  );
}
