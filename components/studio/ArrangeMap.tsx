"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from "react";
import type { Clip, Section } from "@/lib/studioClips";
import type { Track } from "./track";

const MIN_ZOOM = 3;
const MAX_ZOOM = 64;
const BEATS_PER_BAR = 4;
const SEC_LABEL_MIN_PX = 28;

type Props = {
  tracks: Track[];
  clipsOf: (t: Track) => Clip[];
  sections: Section[];
  size: number;
  end: number;
  zoom: number;
  head: number;
  position: () => number;
  onZoom: (z: number) => void;
  onSeek: (beat: number) => void;
};

type GripSide = "left" | "right";

type GripDrag = {
  pointerId: number;
  side: GripSide;
  anchor: number;
  room: number;
  el: HTMLElement;
  grip: HTMLElement;
};

type PendingScroll = {
  zoom: number;
  scroll: number;
};

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

const sheetOf = (root: HTMLElement | null) => root?.closest(".lg-main, .lg")?.querySelector<HTMLElement>(".ar") ?? null;

// Export for the Z shortcut.
export function fitZoom(room: number, end: number): number {
  if (!(room > 0) || !(end > 0)) return MIN_ZOOM;
  return clamp(room / end, MIN_ZOOM, MAX_ZOOM);
}

function capturePointer(el: HTMLElement, pointerId: number): void {
  if (typeof el.setPointerCapture !== "function") return;
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Capture can fail when the pointer is no longer active.
  }
}

function releasePointer(el: HTMLElement, pointerId: number): void {
  if (
    typeof el.hasPointerCapture !== "function" ||
    !el.hasPointerCapture(pointerId)
  ) {
    return;
  }
  try {
    el.releasePointerCapture(pointerId);
  } catch {
    // Ignore release failures.
  }
}

export default function ArrangeMap({
  tracks,
  clipsOf,
  sections,
  size,
  end,
  zoom,
  head,
  position,
  onZoom,
  onSeek,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const bandDragRef = useRef<number | null>(null);
  const gripDragRef = useRef<GripDrag | null>(null);
  const pendingScrollRef = useRef<PendingScroll | null>(null);
  const positionRef = useRef(position);

  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const [ariaNow, setAriaNow] = useState(0);
  const [bandW, setBandW] = useState(0);

  const total = Math.max(1e-6, size);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  // Locate the scrolling arrangement sheet.
  useEffect(() => {
    const root = rootRef.current;
    const el =
      root
        ?.closest(".lg-main, .lg")
        ?.querySelector<HTMLElement>(".ar") ?? null;
    setSheet(el);
  }, []);

  // Frame update: scroll, resize, zoom or size changes.
  useEffect(() => {
    if (!sheet) return;
    let raf = 0;

    const apply = () => {
      raf = 0;
      const room = Math.max(1, sheet.clientWidth - head);
      const startT = sheet.scrollLeft / zoom;
      const spanT = room / zoom;
      const leftPct = clamp((startT / total) * 100, 0, 100);
      const widthPct = clamp((spanT / total) * 100, 0, 100 - leftPct);
      const view = viewRef.current;
      if (view) {
        view.style.left = `${leftPct}%`;
        view.style.width = `${widthPct}%`;
      }
      const now = Math.round(clamp(startT, 0, total));
      setAriaNow((prev) => (prev === now ? prev : now));
    };

    const schedule = () => {
      if (raf !== 0) return;
      raf = requestAnimationFrame(apply);
    };

    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => schedule());

    if (ro) ro.observe(sheet);
    sheet.addEventListener("scroll", schedule, { passive: true });
    schedule();

    return () => {
      sheet.removeEventListener("scroll", schedule);
      if (ro) ro.disconnect();
      if (raf !== 0) cancelAnimationFrame(raf);
    };
  }, [sheet, zoom, total, head]);

  // Needle update, throttled to 10 fps.
  useEffect(() => {
    let raf = 0;
    let last = Number.NaN;
    const totalT = Math.max(1e-6, size);

    const tick = () => {
      if (raf !== 0) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const t = clamp(positionRef.current(), 0, totalT);
        if (t === last) return;
        last = t;
        const needle = needleRef.current;
        if (needle) needle.style.left = `${(t / totalT) * 100}%`;
      });
    };

    tick();
    const id = window.setInterval(tick, 100);

    return () => {
      window.clearInterval(id);
      if (raf !== 0) cancelAnimationFrame(raf);
    };
  }, [size]);

  // Apply the scroll target after a zoom change from the grips.
  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    if (!pending) return;
    pendingScrollRef.current = null;
    if (Math.abs(pending.zoom - zoom) > 1e-4) return;
    const el = rootRef.current?.closest(".lg-main, .lg")?.querySelector<HTMLElement>(".ar"); if (el) el.scrollLeft = pending.scroll;
  }, [zoom]);

  // Measure the band to decide whether section names fit.
  useEffect(() => {
    const band = bandRef.current;
    if (!band) return;

    const measure = () => {
      const w = band.clientWidth;
      setBandW((prev) => (prev === w ? prev : w));
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(measure);
    ro.observe(band);
    return () => ro.disconnect();
  }, []);

  const diagram = useMemo<ReactElement>(() => {
    const blockH = 0.76;
    const yOff = (1 - blockH) / 2;
    return (
      <svg
        viewBox={`0 0 ${size} ${tracks.length}`}
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        style={{ display: "block", pointerEvents: "none" }}
        aria-hidden="true"
      >
        {tracks.map((track, index) => (
          <g key={track.id}>
            {clipsOf(track).map((clip) => (
              <rect
                key={clip.id}
                x={clip.at}
                y={index + yOff}
                width={Math.max(0, clip.len)}
                height={blockH}
                fill={`oklch(0.72 0.11 ${track.hue})`}
                opacity={track.mute || clip.mute ? 0.35 : 1}
              />
            ))}
          </g>
        ))}
      </svg>
    );
  }, [clipsOf, size, tracks]);

  const centerOn = (band: HTMLElement, clientX: number): void => {
    const el = sheetOf(rootRef.current);
    if (!el) return;
    const rect = band.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const t = ratio * size;
    const room = Math.max(1, el.clientWidth - head);
    el.scrollLeft = t * zoom - room / 2;
  };

  const onBandPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!sheet) return;
    bandDragRef.current = e.pointerId;
    capturePointer(e.currentTarget, e.pointerId);
    centerOn(e.currentTarget, e.clientX);
  };

  const onBandPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (bandDragRef.current !== e.pointerId) return;
    centerOn(e.currentTarget, e.clientX);
  };

  const onBandPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (bandDragRef.current !== e.pointerId) return;
    bandDragRef.current = null;
    releasePointer(e.currentTarget, e.pointerId);
  };

  const onBandLostCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (bandDragRef.current === e.pointerId) bandDragRef.current = null;
  };

  const onBandDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    e.stopPropagation();
    onSeek(ratio * size);
  };

  const onBandKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    if (!sheet) return;
    const dir = e.key === "ArrowLeft" ? -1 : 1;
    sheetOf(rootRef.current)!.scrollLeft += dir * BEATS_PER_BAR * zoom;
  };

  const onGripDown =
    (side: GripSide) => (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const el = sheetOf(rootRef.current);
      if (!el) return;
      e.stopPropagation();
      e.preventDefault();

      const room = Math.max(1, el.clientWidth - head);
      const start = el.scrollLeft / zoom;
      const anchor = side === "right" ? start : start + room / zoom;
      const grip = e.currentTarget;

      capturePointer(grip, e.pointerId);
      gripDragRef.current = {
        pointerId: e.pointerId,
        side,
        anchor,
        room,
        el,
        grip,
      };
    };

  const onGripMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gripDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const band = bandRef.current;
    if (!band) return;
    const rect = band.getBoundingClientRect();
    if (rect.width <= 0) return;

    const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const t = ratio * size;
    const rawCovered = drag.side === "right" ? t - drag.anchor : drag.anchor - t;
    const covered = Math.max(drag.room / MAX_ZOOM, rawCovered);
    const z = clamp(drag.room / covered, MIN_ZOOM, MAX_ZOOM);
    const scroll =
      drag.side === "right" ? drag.anchor * z : drag.anchor * z - drag.room;

    pendingScrollRef.current = { zoom: z, scroll };
    onZoom(z);
  };

  const onGripUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gripDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    gripDragRef.current = null;
    releasePointer(drag.grip, e.pointerId);
  };

  const onGripLost = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gripDragRef.current;
    if (drag && drag.pointerId === e.pointerId) gripDragRef.current = null;
  };

  const onFit = () => {
    const el = sheetOf(rootRef.current);
    if (!el) return;
    pendingScrollRef.current = null;
    const room = Math.max(1, el.clientWidth - head);
    onZoom(fitZoom(room, end));
    el.scrollLeft = 0;
  };

  const labelMinPct =
    bandW > 0 ? (SEC_LABEL_MIN_PX / bandW) * 100 : 4;

  return (
    <div
      ref={rootRef}
      className="am"
      role="group"
      aria-label="Vue d'ensemble du morceau"
      style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}
    >
      <div
        ref={bandRef}
        className="am-band"
        role="slider"
        aria-label="Partie visible"
        aria-valuemin={0}
        aria-valuemax={size}
        aria-valuenow={ariaNow}
        aria-orientation="horizontal"
        tabIndex={0}
        onPointerDown={onBandPointerDown}
        onPointerMove={onBandPointerMove}
        onPointerUp={onBandPointerUp}
        onPointerCancel={onBandPointerUp}
        onLostPointerCapture={onBandLostCapture}
        onDoubleClick={onBandDoubleClick}
        onKeyDown={onBandKeyDown}
        style={{
          position: "relative",
          flex: "1 1 auto",
          height: 34,
          minWidth: 0,
          overflow: "hidden",
          borderRadius: 4,
          cursor: "pointer",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        {diagram}

        {sections.map((section) => {
          const left = (Math.max(0, section.at) / total) * 100;
          const width = (Math.max(0, section.len) / total) * 100;
          const wide = width >= labelMinPct;
          return (
            <div
              key={section.id}
              className="am-sec"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${left}%`,
                width: `${width}%`,
                borderLeft: "1px solid rgba(255,255,255,0.28)",
                overflow: "hidden",
                pointerEvents: "none",
                zIndex: 1,
              }}
            >
              {wide && (
                <span
                  className="am-sec-label"
                  style={{
                    position: "absolute",
                    left: 4,
                    top: 1,
                    fontSize: 11,
                    lineHeight: "12px",
                    whiteSpace: "nowrap",
                    textShadow: "0 1px 2px #000",
                  }}
                >
                  {section.label}
                </span>
              )}
            </div>
          );
        })}

        <div
          ref={viewRef}
          className="am-view"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: 0,
            boxSizing: "border-box",
            border: "1px solid rgba(255,255,255,0.55)",
            background: "rgba(255,255,255,0.08)",
            borderRadius: 3,
            pointerEvents: "none",
            zIndex: 2,
          }}
        >
          <div
            className="am-grip am-grip-l"
            onPointerDown={(e) => onGripDown("left")(e)}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripUp}
            onLostPointerCapture={onGripLost}
            onDoubleClick={(ev) => ev.stopPropagation()}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: 8,
              background: "rgba(255,255,255,0.18)",
              cursor: "ew-resize",
              pointerEvents: "auto",
              touchAction: "none",
            }}
          />
          <div
            className="am-grip am-grip-r"
            onPointerDown={(e) => onGripDown("right")(e)}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripUp}
            onLostPointerCapture={onGripLost}
            onDoubleClick={(ev) => ev.stopPropagation()}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              right: 0,
              width: 8,
              background: "rgba(255,255,255,0.18)",
              cursor: "ew-resize",
              pointerEvents: "auto",
              touchAction: "none",
            }}
          />
        </div>

        <div
          ref={needleRef}
          className="am-needle"
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: 2,
            background: "oklch(0.72 0.18 28)",
            pointerEvents: "none",
            zIndex: 3,
          }}
        />
      </div>

      <button
        type="button"
        className="hw-btn am-fit"
        title="Tout le morceau dans la fenêtre (Z)"
        onClick={onFit}
        style={{ flex: "0 0 auto" }}
      >
        Tout voir
      </button>
    </div>
  );
}
