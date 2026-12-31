"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { Knob } from "../Knob";
import { EqCurveSvg } from "./SmartControls";
import { FxSlots } from "./FxSlots";
import { DEFAULT_STRIP, STRIP_PRESETS, stripOf, type ChannelStrip } from "@/lib/studioStrip";
import type { Insert } from "@/lib/fxPlugs";
import type { Track } from "./track";

type Props = {
  tracks: Track[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenSound: (id: string) => void;
  levels: () => [number, number][];
  look: (t: Track) => { thumb?: string; instrument?: string };
  onTrack: (id: string, p: Partial<Track>) => void;
  onStrip: (id: string, p: Partial<ChannelStrip>) => void;
  onScene: (s: "all" | "inst" | "vox" | "rhythm" | "break" | "reset") => void;
  hasStems: boolean;
  master: Insert[];
  plug: { id: string; uid: string } | null;
  onInserts: (id: string, l: Insert[]) => void;
  onPlug: (id: string, uid: string) => void;
  onInstrument: (t: Track) => void;
  mono: boolean;
  onMono: () => void;
  onWiden: () => void;
  onClub: () => void;
  onBounce: () => void;
};

/* ---------- fold preference (localStorage, SSR safe) ---------- */

const FOLD_KEY = "djsynth.studio.mixfold";
const foldListeners = new Set<() => void>();

function subscribeFold(cb: () => void): () => void {
  foldListeners.add(cb);
  return () => {
    foldListeners.delete(cb);
  };
}

function readFold(): boolean {
  try {
    return window.localStorage.getItem(FOLD_KEY) !== "0";
  } catch {
    return true;
  }
}

function writeFold(v: boolean): void {
  try {
    window.localStorage.setItem(FOLD_KEY, v ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
  for (const cb of foldListeners) cb();
}

/* ---------- scenes ---------- */

type SceneKey = "all" | "inst" | "vox" | "rhythm" | "break";

const SCENES: { key: SceneKey; label: string; stems: boolean }[] = [
  { key: "all", label: "Tout", stems: false },
  { key: "inst", label: "Instrumental", stems: true },
  { key: "vox", label: "Voix seule", stems: true },
  { key: "rhythm", label: "Rythmique", stems: true },
  { key: "break", label: "Sans batterie", stems: true },
];

/* ---------- fader scale ---------- */

const FADER_H = 170;
const THUMB_H = 16;
const MAX_GAIN = 1.5;

const DB_MARKS: { db: number; label: string }[] = [
  { db: 3, label: "+3" },
  { db: 0, label: "0" },
  { db: -6, label: "-6" },
  { db: -12, label: "-12" },
  { db: -24, label: "-24" },
  { db: -48, label: "-48" },
];

function dbToTop(db: number): number {
  const gain = Math.pow(10, db / 20);
  const ratio = Math.min(1, gain / MAX_GAIN);
  return THUMB_H / 2 + (1 - ratio) * (FADER_H - THUMB_H);
}

// Push labels apart so 11px text never overlaps at the bottom of the throw.
const TICKS: { label: string; top: number }[] = (() => {
  const list = DB_MARKS.map((m) => ({ label: m.label, top: dbToTop(m.db) }));
  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1];
    const cur = list[i];
    if (cur.top - prev.top < 12) cur.top = prev.top + 12;
  }
  return list;
})();

function dbText(gain: number): string {
  if (gain <= 0.001) return "coupé";
  const db = 20 * Math.log10(gain);
  if (Math.abs(db) < 0.05) return "0.0 dB";
  return `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;
}

function fmtPan(v: number): string {
  if (Math.abs(v) < 0.005) return "C";
  const n = Math.round(Math.abs(v) * 100);
  return `${v < 0 ? "G" : "D"} ${n}`;
}

/* ---------- VU meters (single rAF loop drives them all) ---------- */

const VU_SEGS = 12;
const VU_IDX: number[] = Array.from({ length: VU_SEGS }, (_, i) => i);

type Slot = { el: HTMLElement; lit: number; pk: number; peak: number; time: number };
type Register = (key: string, el: HTMLDivElement | null) => void;

function VuMeter({
  meterKey,
  register,
  big,
}: {
  meterKey: string;
  register: Register;
  big?: boolean;
}) {
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      register(meterKey, el);
    },
    [meterKey, register],
  );

  return (
    <div
      ref={setRef}
      className={big ? "smx-vu smx-vu-big" : "smx-vu"}
      aria-hidden="true"
    >
      {VU_IDX.map((i) => (
        <span
          key={i}
          className={"smx-vu-seg " + (i < 7 ? "z-ok" : i < 10 ? "z-warn" : "z-hot")}
        />
      ))}
    </div>
  );
}

/* ---------- mixer ---------- */

export function StudioMixer(props: Props) {
  const {
    tracks,
    selectedId,
    onSelect,
    onOpenSound,
    levels,
    look,
    onTrack,
    onStrip,
    onScene,
    hasStems,
    master,
    plug,
    onInserts,
    onPlug,
    onInstrument,
    mono,
    onMono,
    onWiden,
    onClub,
    onBounce,
  } = props;

  const fold = useSyncExternalStore(subscribeFold, readFold, () => true);

  const metersRef = useRef<Map<string, Slot>>(new Map());
  const levelsRef = useRef(levels);

  useEffect(() => {
    levelsRef.current = levels;
  }, [levels]);

  const registerMeter = useCallback<Register>((key, el) => {
    const map = metersRef.current;
    if (!el) {
      map.delete(key);
      return;
    }
    map.set(key, { el, lit: -1, pk: -1, peak: 0, time: 0 });
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;

      const rows = levelsRef.current();
      let sumL = 0;
      let sumR = 0;
      for (const r of rows) {
        sumL += r[0];
        sumR += r[1];
      }

      for (const [key, slot] of metersRef.current) {
        const cut = key.indexOf(":");
        const src = key.slice(0, cut);
        const isR = key.slice(cut + 1) === "R";
        let raw: number;
        if (src === "m") {
          raw = isR ? sumR : sumL;
        } else {
          const row = rows[Number(src)];
          raw = row ? (isR ? row[1] : row[0]) : 0;
        }
        const norm = raw < 0 ? 0 : raw > 1 ? 1 : raw;

        // Peak hold for one second.
        if (norm >= slot.peak) {
          slot.peak = norm;
          slot.time = now;
        } else if (now - slot.time > 1000) {
          slot.peak = norm;
          slot.time = now;
        }

        const kids = slot.el.children;
        const total = kids.length;
        const lit = Math.round(norm * total);
        const pkRaw = Math.round(slot.peak * total);
        const pk = pkRaw > 0 ? Math.min(total - 1, pkRaw - 1) : -1;

        if (lit === slot.lit && pk === slot.pk) continue;

        for (let i = 0; i < total; i++) {
          const node = kids.item(i);
          if (!node) continue;
          node.classList.toggle("on", i < lit);
          node.classList.toggle("pk", i === pk && pk >= lit);
        }
        slot.lit = lit;
        slot.pk = pk;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const openMaster = plug && plug.id === "" ? plug.uid : null;

  return (
    <div className="smx">
      <div className="smx-top">
        <div className="smx-scenes">
          {SCENES.filter((s) => !s.stems || hasStems).map((s) => (
            <button
              key={s.key}
              type="button"
              className="hw-btn"
              onClick={() => onScene(s.key)}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className="hw-btn"
            onClick={() => onScene("reset")}
          >
            Remettre à zéro
          </button>
        </div>
        <button
          type="button"
          className="hw-btn smx-fold"
          aria-pressed={!fold}
          onClick={() => writeFold(!fold)}
        >
          Tout déplier
        </button>
      </div>

      <div className={fold ? "smx-desk smx-folded" : "smx-desk"}>
        {tracks.map((t, i) => {
          const st = stripOf(t.strip);
          const lk = look(t);
          const hue = { "--h": String(t.hue) } as CSSProperties;
          const selected = selectedId === t.id;
          const openUid = plug && plug.id === t.id ? plug.uid : null;

          return (
            <div
              key={t.id}
              className="smx-strip"
              data-on={selected ? "true" : "false"}
            >
              <button
                type="button"
                className="smx-head"
                style={hue}
                onClick={() => onSelect(t.id)}
                aria-pressed={selected}
                aria-label={`Choisir ${t.name}`}
              >
                {lk.thumb ? (
                  <img
                    className="smx-thumb"
                    src={lk.thumb}
                    alt=""
                    draggable={false}
                  />
                ) : (
                  <svg
                    className="smx-wave"
                    viewBox="0 0 64 20"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 10 L8 4 L14 16 L20 7 L26 13 L32 3 L38 17 L44 6 L50 14 L56 5 L62 10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>

              <div className="smx-preset smx-hide">
                <select
                  className="smx-sel"
                  value={st.preset ?? ""}
                  aria-label={`Réglage de ${t.name}`}
                  onChange={(e) => {
                    const id = e.currentTarget.value;
                    if (!id) {
                      onStrip(t.id, { ...DEFAULT_STRIP });
                      return;
                    }
                    const p = STRIP_PRESETS.find((x) => x.id === id);
                    if (p) {
                      onStrip(t.id, {
                        ...(p.patch as Partial<ChannelStrip>),
                        preset: p.id,
                      });
                    }
                  }}
                >
                  <option value="">Par défaut</option>
                  {STRIP_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="smx-eq smx-hide">
                <EqCurveSvg
                  strip={st}
                  mini
                  onClick={() => onOpenSound(t.id)}
                />
              </div>

              <div className="smx-fx smx-hide">
                <FxSlots
                  name={t.name}
                  list={st.inserts ?? []}
                  instrument={lk.instrument}
                  open={openUid}
                  onOpen={(uid) => onPlug(t.id, uid)}
                  onInstrument={() => onInstrument(t)}
                  onList={(l) => onInserts(t.id, l)}
                />
              </div>

              <div className="smx-knobs smx-hide">
                <Knob
                  label="Comp"
                  value={st.comp}
                  min={0}
                  max={1}
                  size={30}
                  onChange={(v) => onStrip(t.id, { comp: v })}
                />
                <Knob
                  label="Réverb"
                  value={st.reverb}
                  min={0}
                  max={1}
                  size={30}
                  onChange={(v) => onStrip(t.id, { reverb: v })}
                />
                <Knob
                  label="Écho"
                  value={st.delay}
                  min={0}
                  max={1}
                  size={30}
                  onChange={(v) => onStrip(t.id, { delay: v })}
                />
              </div>

              <div className="smx-pan">
                <Knob
                  label="Pan"
                  value={st.pan}
                  min={-1}
                  max={1}
                  size={38}
                  format={fmtPan}
                  onChange={(v) => onStrip(t.id, { pan: v })}
                />
              </div>

              <div className="smx-fader-row">
                <div className="smx-dbscale" aria-hidden="true">
                  {TICKS.map((tk) => (
                    <span
                      key={tk.label}
                      className="smx-tick"
                      style={{ top: `${tk.top}px` }}
                    >
                      {tk.label}
                    </span>
                  ))}
                </div>
                <input
                  type="range"
                  className="dj-fader-v"
                  min={0}
                  max={MAX_GAIN}
                  step={0.01}
                  value={t.gain}
                  aria-label={`Volume ${t.name}`}
                  onChange={(e) =>
                    onTrack(t.id, { gain: Number(e.currentTarget.value) })
                  }
                  onDoubleClick={() => onTrack(t.id, { gain: 1 })}
                />
                <div className="smx-vus">
                  <VuMeter meterKey={`${i}:L`} register={registerMeter} />
                  <VuMeter meterKey={`${i}:R`} register={registerMeter} />
                </div>
              </div>

              <div className="smx-dbval">{dbText(t.gain)}</div>

              <div className="smx-msrow">
                <button
                  type="button"
                  className="hw-btn smx-ms"
                  aria-pressed={t.mute}
                  aria-label={`Couper ${t.name}, table`}
                  onClick={() => onTrack(t.id, { mute: !t.mute })}
                >
                  M
                </button>
                <button
                  type="button"
                  className="hw-btn smx-ms"
                  aria-pressed={t.solo}
                  aria-label={`Isoler ${t.name}, table`}
                  onClick={() => onTrack(t.id, { solo: !t.solo })}
                >
                  S
                </button>
                <button
                  type="button"
                  className="hw-btn smx-ms"
                  aria-pressed={st.phase}
                  aria-label={`Inverser la phase de ${t.name}, table`}
                  onClick={() => onStrip(t.id, { phase: !st.phase })}
                >
                  Ø
                </button>
              </div>

              <button
                type="button"
                className="smx-name"
                style={hue}
                title={t.name}
                onClick={() => onSelect(t.id)}
                onDoubleClick={() => onOpenSound(t.id)}
              >
                {t.name}
              </button>
            </div>
          );
        })}

        <aside className="smx-strip smx-out" aria-label="Tranche de sortie">
          <div className="smx-out-head">Sortie</div>

          <div className="smx-fx smx-hide">
            <FxSlots
              name="Sortie"
              list={master}
              open={openMaster}
              onOpen={(uid) => onPlug("", uid)}
              onList={(l) => onInserts("", l)}
            />
          </div>

          <div className="smx-out-btns">
            <button
              type="button"
              className="hw-btn"
              aria-pressed={mono}
              onClick={onMono}
            >
              Mono
            </button>
            <button type="button" className="hw-btn" onClick={onWiden}>
              Plus large
            </button>
            <button type="button" className="hw-btn" onClick={onClub}>
              Son de club
            </button>
            <button type="button" className="hw-btn" onClick={onBounce}>
              Fondre en une piste
            </button>
          </div>

          <div className="smx-out-vus">
            <VuMeter meterKey="m:L" register={registerMeter} big />
            <VuMeter meterKey="m:R" register={registerMeter} big />
          </div>
        </aside>
      </div>
    </div>
  );
}

export default StudioMixer;
