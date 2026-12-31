"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Song } from "@/lib/explore";
import { thumbSrc } from "@/lib/thumb";
import "./songRail.css";

type DragState = {
  id: number;
  x: number;
  lastX: number;
  lastT: number;
  vel: number;
  active: boolean;
};

type Edges = { start: boolean; end: boolean };

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function initials(title: string): string {
  const s = title.trim().slice(0, 2).toUpperCase();
  return s.length > 0 ? s : "?";
}

function PlayIco() {
  return (
    <svg className="rail-ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle className="rail-ico-bg" cx="24" cy="24" r="23" />
      <path className="rail-ico-fg" d="M19.5 14.5 34 24 19.5 33.5Z" />
    </svg>
  );
}

function PauseIco() {
  return (
    <svg className="rail-ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle className="rail-ico-bg" cx="24" cy="24" r="23" />
      <rect className="rail-ico-fg" x="17.5" y="15" width="4.6" height="18" rx="1.2" />
      <rect className="rail-ico-fg" x="25.9" y="15" width="4.6" height="18" rx="1.2" />
    </svg>
  );
}

export function SongRail({
  songs,
  busy,
  heardId,
  label,
  onHear,
  onKeep,
  onDeck,
  kept,
  askDeck,
}: {
  songs: Song[];
  busy: boolean;
  heardId: string | null;
  label: string;
  onHear: (s: Song) => void;
  onKeep: (s: Song) => void;
  onDeck: (s: Song, side: "A" | "B") => void;
  kept: ReadonlySet<string>;
  askDeck: string;
}) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const inertiaRef = useRef<number | null>(null);
  const suppressRef = useRef(false);
  const [edges, setEdges] = useState<Edges>({ start: true, end: false });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const start = el.scrollLeft <= 1;
    const end = el.scrollLeft >= max - 1;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    el.addEventListener("scroll", schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    schedule();
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      ro.disconnect();
    };
  }, [measure, songs, busy]);

  useEffect(() => {
    return () => {
      if (inertiaRef.current !== null) cancelAnimationFrame(inertiaRef.current);
      inertiaRef.current = null;
    };
  }, []);

  const stopInertia = () => {
    if (inertiaRef.current !== null) {
      cancelAnimationFrame(inertiaRef.current);
      inertiaRef.current = null;
    }
    const el = listRef.current;
    if (el) {
      el.style.scrollSnapType = "";
      delete el.dataset.dragging;
    }
  };

  const startInertia = (v0: number) => {
    const el = listRef.current;
    if (!el || reducedMotion()) return;
    if (inertiaRef.current !== null) cancelAnimationFrame(inertiaRef.current);
    el.style.scrollSnapType = "none";
    let vel = v0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(Math.max(now - last, 1), 48);
      last = now;
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      const before = el.scrollLeft;
      const next = Math.max(0, Math.min(max, before - vel * dt));
      if (next !== before) el.scrollLeft = next;
      vel *= Math.pow(0.94, dt / 16);
      if (Math.abs(vel) < 0.02 || Math.abs(next - before) < 0.01) {
        inertiaRef.current = null;
        el.style.scrollSnapType = "";
        return;
      }
      inertiaRef.current = requestAnimationFrame(step);
    };
    inertiaRef.current = requestAnimationFrame(step);
  };

  const go = (dir: -1 | 1) => {
    const el = listRef.current;
    if (!el) return;
    stopInertia();
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = listRef.current;
    if (!el) return;
    stopInertia();
    suppressRef.current = false;
    dragRef.current = {
      id: e.pointerId,
      x: e.clientX,
      lastX: e.clientX,
      lastT: performance.now(),
      vel: 0,
      active: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLUListElement>) => {
    const d = dragRef.current;
    const el = listRef.current;
    if (!d || !el || d.id !== e.pointerId) return;
    if (!d.active) {
      if (Math.abs(e.clientX - d.x) <= 6) return;
      d.active = true;
      d.x = e.clientX;
      d.lastX = e.clientX;
      d.lastT = performance.now();
      d.vel = 0;
      el.dataset.dragging = "true";
      el.style.scrollSnapType = "none";
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }
    e.preventDefault();
    const dx = e.clientX - d.lastX;
    if (dx === 0) return;
    const now = performance.now();
    const dt = now - d.lastT;
    el.scrollLeft -= dx;
    if (dt > 0) {
      d.vel = d.vel * 0.72 + (dx / dt) * 0.28;
      d.lastX = e.clientX;
      d.lastT = now;
    }
  };

  const finish = (e: React.PointerEvent<HTMLUListElement>, withInertia: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.id !== e.pointerId || !d.active) return;
    const el = listRef.current;
    if (!el) return;
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    delete el.dataset.dragging;
    el.style.scrollSnapType = "";
    suppressRef.current = true;
    if (!withInertia || reducedMotion()) return;
    const v = performance.now() - d.lastT > 90 ? 0 : d.vel;
    if (Math.abs(v) >= 0.02) startInertia(v);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLUListElement>) => finish(e, true);
  const onPointerCancel = (e: React.PointerEvent<HTMLUListElement>) => finish(e, false);

  const onLostPointerCapture = (e: React.PointerEvent<HTMLUListElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const el = listRef.current;
    if (el) {
      delete el.dataset.dragging;
      el.style.scrollSnapType = "";
    }
    if (d.active) suppressRef.current = true;
  };

  const onWheel = () => {
    stopInertia();
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressRef.current) return;
    suppressRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const key = e.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    const el = listRef.current;
    if (!el) return;
    e.preventDefault();
    stopInertia();
    const behavior: ScrollBehavior = reducedMotion() ? "auto" : "smooth";
    if (key === "Home") {
      el.scrollTo({ left: 0, behavior });
      return;
    }
    if (key === "End") {
      el.scrollTo({ left: el.scrollWidth, behavior });
      return;
    }
    let step = Math.max(1, el.clientWidth * 0.8);
    const items = el.children;
    if (items.length > 1) {
      const d = items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left;
      if (d > 1) step = d;
    }
    el.scrollBy({ left: key === "ArrowRight" ? step : -step, behavior });
  };

  return (
    <div
      className="rail"
      role="group"
      aria-label={label}
      data-start={edges.start ? "true" : "false"}
      data-end={edges.end ? "true" : "false"}
      onClickCapture={onClickCapture}
    >
      <ul
        ref={listRef}
        className="rail-list"
        tabIndex={0}
        aria-label={label}
        aria-busy={busy || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onLostPointerCapture}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
      >
        {busy
          ? Array.from({ length: 8 }, (_, i) => (
              <li key={`rail-wait-${i}`} className="rail-card" aria-hidden="true">
                <i className="rail-wait" />
              </li>
            ))
          : songs.map((s) => {
              const heard = heardId === s.id;
              const isKept = kept.has(s.id);
              const deckA = askDeck === s.id + "A";
              const deckB = askDeck === s.id + "B";
              return (
                <li key={s.id} className="rail-card">
                  <button
                    type="button"
                    className="rail-pic"
                    aria-label={`Écouter ${s.title}, ${s.artist}`}
                    aria-pressed={heard}
                    onClick={() => onHear(s)}
                  >
                    {s.artwork ? (
                      <img
                        src={thumbSrc(s.artwork, 200)}
                        alt=""
                        width={200}
                        height={200}
                        loading="lazy"
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <i aria-hidden="true">{initials(s.title)}</i>
                    )}
                    <span className="rail-play" aria-hidden="true">
                      {heard ? <PauseIco /> : <PlayIco />}
                    </span>
                  </button>
                  <b className="rail-title" title={s.title}>
                    {s.title}
                  </b>
                  <span className="rail-artist">{s.artist}</span>
                  <div className="rail-hw">
                    <button type="button" className="hw-btn" onClick={() => onDeck(s, "A")}>
                      {deckA ? "Remplacer A ?" : "Deck A"}
                    </button>
                    <button type="button" className="hw-btn" onClick={() => onDeck(s, "B")}>
                      {deckB ? "Remplacer B ?" : "Deck B"}
                    </button>
                    <button
                      type="button"
                      className="hw-btn"
                      aria-pressed={isKept}
                      onClick={() => onKeep(s)}
                    >
                      {isKept ? "Choisi" : "Choisir"}
                    </button>
                  </div>
                </li>
              );
            })}
      </ul>
      <button
        type="button"
        className="rail-go rail-go--prev"
        aria-label="Titres précédents"
        disabled={edges.start}
        onClick={() => go(-1)}
      >
        <svg className="rail-chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M14.5 5 8 12l6.5 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <button
        type="button"
        className="rail-go rail-go--next"
        aria-label="Titres suivants"
        disabled={edges.end}
        onClick={() => go(1)}
      >
        <svg className="rail-chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M9.5 5 16 12l-6.5 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
