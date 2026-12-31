"use client";

import { useRef } from "react";
import { BANDS, CURVES, FIELDS, volumeDb, type Hifi, type HifiState } from "@/lib/audio/hifi";
import { HfBox, HfKey, HfKnob, useFrames } from "./parts";

const NAMES = BANDS.map((f) => (f >= 1000 ? `${f / 1000}k` : String(Math.round(f))));

export function Equaliser({ hifi, s }: { hifi: Hifi; s: HifiState }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelsRef = useRef<number[]>(Array(10).fill(0));
  const peaksRef = useRef<number[]>(Array(10).fill(0));
  const peakTimesRef = useRef<number[]>(Array(10).fill(0));
  const lastTimeRef = useRef<number>(0);

  useFrames((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const dt = lastTimeRef.current ? (now - lastTimeRef.current) / 1000 : 1 / 30;
    lastTimeRef.current = now;

    const spec = s.power ? hifi.spectrum() : Array(10).fill(0);

    for (let i = 0; i < 10; i++) {
      const target = spec[i];
      const prev = levelsRef.current[i];
      const next = target > prev ? target : prev + (target - prev) * (1 - Math.exp(-dt / 0.15));
      levelsRef.current[i] = next;

      if (next > peaksRef.current[i]) {
        peaksRef.current[i] = next;
        peakTimesRef.current[i] = now;
      } else if (now - peakTimesRef.current[i] > 900) {
        peaksRef.current[i] = Math.max(next, peaksRef.current[i] - dt * 0.5);
      }
    }

    const sorted = [...levelsRef.current].sort((a, b) => b - a);
    const top3 = sorted.slice(0, 3);

    const colW = cw / 10;
    const segH = (ch - 20) / 14;
    const gap = 2;

    for (let i = 0; i < 10; i++) {
      const x = i * colW + colW * 0.15;
      const w = colW * 0.7;
      const lit = Math.round(levelsRef.current[i] * 14);
      const peak = Math.round(peaksRef.current[i] * 14);

      ctx.shadowBlur = 6;
      ctx.shadowColor = "#7dfbe0";

      for (let j = 0; j < 14; j++) {
        const y = ch - 20 - (j + 1) * segH + gap / 2;
        const h = segH - gap;
        if (j < lit) {
          const isTop = top3.includes(levelsRef.current[i]) && j >= lit - 3;
          ctx.fillStyle = isTop ? "#ff8a5c" : "#7dfbe0";
          ctx.fillRect(x, y, w, h);
        } else if (j === peak && peak > lit) {
          ctx.fillStyle = "#ff8a5c";
          ctx.fillRect(x, y, w, h);
        } else {
          ctx.fillStyle = "rgba(125,251,224,0.07)";
          ctx.fillRect(x, y, w, h);
        }
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#7dfbe0";
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(NAMES[i], x + w / 2, ch - 5);
    }
  });

  return (
    <HfBox model="SH-10" name="Égaliseur graphique stéréo" className="hf-eq">
      <canvas ref={canvasRef} className="hf-spectre" aria-label="Spectre du son" role="img" />
      <div className="hf-bands">
        {NAMES.map((name, k) => {
          const v = s.bands[k];
          return (
            <label key={k} className="hf-band">
              <output>{v > 0 ? `+${v}` : v}</output>
              <input
                type="range"
                className="hf-slide"
                min={-12}
                max={12}
                step={1}
                value={v}
                aria-label={`${name} Hz`}
                aria-valuetext={`${v} dB`}
                onDoubleClick={() => hifi.set({ bands: s.bands.map((b, i) => (i === k ? 0 : b)) })}
                onChange={(e) => {
                  const nv = Number(e.target.value);
                  hifi.set({ bands: s.bands.map((b, i) => (i === k ? nv : b)) });
                }}
              />
              <span>{name}</span>
            </label>
          );
        })}
      </div>
      <div className="hf-curves">
        {Object.entries(CURVES).map(([name, curve]) => (
          <HfKey
            key={name}
            label={name}
            on={s.bands.every((b, i) => b === curve[i])}
            onClick={() => hifi.set({ bands: [...curve] })}
          />
        ))}
        <HfKey label="Égaliseur" on={s.eqOn} onClick={() => hifi.set({ eqOn: !s.eqOn })} />
      </div>
    </HfBox>
  );
}

const ZERO = ((-48 + (0.9 / 1.3125) * 96) * Math.PI) / 180; // where 0 VU stands on the dial

export function Needle({ side, hifi, s }: { side: "Gauche" | "Droite"; hifi: Hifi; s: HifiState }) {
  const needleRef = useRef<SVGLineElement | null>(null);
  const vuRef = useRef(-20);

  useFrames(() => {
    const needle = needleRef.current;
    if (!needle) return;
    const dt = 1 / 30;
    const { l, r } = hifi.levels();
    const dbfs = side === "Gauche" ? l : r;
    const targetVU = s.power ? Math.max(-20, Math.min(3.5, dbfs + 14)) : -20;
    vuRef.current += (targetVU - vuRef.current) * (1 - Math.exp(-dt / 0.09));
    const vu = vuRef.current;
    const p = (Math.pow(10, vu / 20) - 0.1) / (1.4125 - 0.1);
    const deg = -48 + p * 96;
    needle.setAttribute("transform", `rotate(${deg} 100 128)`);
  });

  const marks = [-20, -10, -7, -5, -3, 0, 3];
  return (
    <figure className="hf-vu" role="img" aria-label={`Niveau ${side}`}>
      <svg viewBox="0 0 200 110">
        {marks.map((m) => {
          const p = (Math.pow(10, m / 20) - 0.1) / (1.4125 - 0.1);
          const angle = (-48 + p * 96) * (Math.PI / 180);
          const x1 = 100 + 88 * Math.sin(angle);
          const y1 = 128 - 88 * Math.cos(angle);
          const x2 = 100 + 92 * Math.sin(angle);
          const y2 = 128 - 92 * Math.cos(angle);
          const tx = 100 + 80 * Math.sin(angle);
          const ty = 128 - 80 * Math.cos(angle);
          return (
            <g key={m}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--vu-ink)" strokeWidth={m >= 0 ? 2 : 1} />
              <text x={tx} y={ty} fontSize="8" fill="var(--vu-ink)" textAnchor="middle" dominantBaseline="middle">
                {m > 0 ? `+${m}` : m}
              </text>
            </g>
          );
        })}
        <path
          d={`M ${100 + 92 * Math.sin((-48 * Math.PI) / 180)} ${128 - 92 * Math.cos((-48 * Math.PI) / 180)} A 92 92 0 0 1 ${100 + 92 * Math.sin((48 * Math.PI) / 180)} ${128 - 92 * Math.cos((48 * Math.PI) / 180)}`}
          fill="none"
          stroke="var(--vu-ink)"
          strokeWidth="1"
        />
        <path
d={`M ${100 + 92 * Math.sin(ZERO)} ${128 - 92 * Math.cos(ZERO)} A 92 92 0 0 1 ${100 + 92 * Math.sin((48 * Math.PI) / 180)} ${128 - 92 * Math.cos((48 * Math.PI) / 180)}`}
          fill="none"
          stroke="var(--vu-hot)"
          strokeWidth="3"
        />
        <text x="100" y="100" fontSize="10" fill="var(--vu-ink)" textAnchor="middle" fontWeight="bold">
          VU
        </text>
        <line ref={needleRef} x1="100" y1="128" x2="100" y2="40" stroke="var(--needle)" strokeWidth="1" />
      </svg>
    </figure>
  );
}

export function Amplifier({ hifi, s }: { hifi: Hifi; s: HifiState }) {
  const volDb = volumeDb(s.volume);
  const volText = volDb === -Infinity ? "Muet" : volDb > -0.5 ? "0 dB" : `−${Math.abs(Math.round(volDb))} dB`;

  return (
    <HfBox model="SU-V90" name="Amplificateur stéréo intégré" className="hf-amp">
      <div className="hf-power">
        <button
          type="button"
          className="hf-mains"
          aria-pressed={s.power}
          aria-label="Marche"
          onClick={() => hifi.set({ power: !s.power })}
        >
          <i />
        </button>
        <span>Marche</span>
        <div className="hf-phones" aria-hidden="true"><i /><span>Casque</span></div>
      </div>
      <div className="hf-vus" data-on={s.power}>
        <Needle side="Gauche" hifi={hifi} s={s} />
        <Needle side="Droite" hifi={hifi} s={s} />
      </div>
      <div className="hf-tones">
        <HfKnob
          label="Graves"
          value={s.bass}
          min={-10}
          max={10}
          def={0}
          size={52}
          text={s.bass > 0 ? `+${s.bass} dB` : `${s.bass} dB`}
         
          steps={21}
          caption="Graves"
          onChange={(v) => hifi.set({ bass: v })}
        />
        <HfKnob
          label="Aigus"
          value={s.treble}
          min={-10}
          max={10}
          def={0}
          size={52}
          text={s.treble > 0 ? `+${s.treble} dB` : `${s.treble} dB`}
         
          steps={21}
          caption="Aigus"
          onChange={(v) => hifi.set({ treble: v })}
        />
        <HfKnob
          label="Balance"
          value={s.balance}
          min={-1}
          max={1}
          def={0}
          size={52}
          text={s.balance === 0 ? "Centre" : s.balance < 0 ? `Gauche ${Math.round(-s.balance * 100)} %` : `Droite ${Math.round(s.balance * 100)} %`}
         
          steps={21}
          caption="Balance"
          onChange={(v) => hifi.set({ balance: v })}
        />
      </div>
      <div className="hf-keys">
        <HfKey label="Loudness" on={s.loudness} onClick={() => hifi.set({ loudness: !s.loudness })} />
        <HfKey label="Direct" on={s.direct} onClick={() => hifi.set({ direct: !s.direct })} />
        <HfKey label="Sourdine −20 dB" lamp="rouge" on={s.muting} onClick={() => hifi.set({ muting: !s.muting })} />
        <HfKey label="Subsonique" on={s.subsonic} onClick={() => hifi.set({ subsonic: !s.subsonic })} />
        <HfKey
          label="Enceintes A"
          on={s.speakers !== "B"}
          onClick={() => hifi.set({ speakers: s.speakers === "AB" ? "B" : "AB" })}
        />
        <HfKey
          label="Enceintes B"
          on={s.speakers !== "A"}
          onClick={() => hifi.set({ speakers: s.speakers === "AB" ? "A" : "AB" })}
        />
      </div>
      <div className="hf-field" role="group" aria-label="Surround">
        {FIELDS.map(([f, name]) => (
          <HfKey
            key={f}
            label={name}
            lamp="ambre"
            on={s.field === f}
            onClick={() => hifi.set({ field: f })}
          />
        ))}
        <HfKnob
          label="Effet surround"
          value={s.amount}
          min={0}
          max={1}
          def={0.5}
          size={52}
          text={`${Math.round(s.amount * 100)} %`}
         
          caption="Effet"
          onChange={(v) => hifi.set({ amount: v })}
        />
      </div>
      <div className="hf-vol">
        <svg className="hf-dial" viewBox="0 0 220 220" aria-hidden>
          {Array.from({ length: 31 }, (_, i) => {
            const angle = (-135 + (i * 270) / 30) * (Math.PI / 180);
            const x1 = 110 + 96 * Math.sin(angle);
            const y1 = 110 - 96 * Math.cos(angle);
            const x2 = 110 + 104 * Math.sin(angle);
            const y2 = 110 - 104 * Math.cos(angle);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#333" strokeWidth="1" />;
          })}
          {Array.from({ length: 11 }, (_, i) => {
            const angle = (-135 + (i * 270) / 10) * (Math.PI / 180);
            const x = 110 + 110 * Math.sin(angle);
            const y = 110 - 110 * Math.cos(angle);
            return (
              <text key={i} x={x} y={y} fontSize="10" fill="#666" textAnchor="middle" dominantBaseline="middle">
                {i}
              </text>
            );
          })}
        </svg>
        <HfKnob
          label="Volume"
          value={s.volume}
          min={0}
          max={1}
          def={0.85}
          size={168}
          text={volText}
         
          onChange={(v) => hifi.set({ volume: v })}
        />
        <output className="hf-db">{volText}</output>
      </div>
    </HfBox>
  );
}
