"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { chordName, KINDS, ROOTS, type Chord, type ChordKind, type Span } from "@/lib/studioChords";

type Root = Chord["root"];

const BAR_BEATS = 4;
const CARD_W = 340;
const MARGIN = 8;
const BLACK_ROOTS: ReadonlySet<string> = new Set(["Do#", "Mib", "Fa#", "Sol#", "Sib"]);
const ROOT_LIST: readonly Root[] = ROOTS.map((_, i) => i);
const KIND_OPTIONS = KINDS.map(({ id, label }) => ({ kind: id, label }));

const chordLabel = (root: Root, kind: ChordKind): string => chordName({ root, kind });

function measureRange(span: Span): { first: number; last: number } {
  const first = Math.floor(span.at / BAR_BEATS) + 1;
  const last = Math.max(first, Math.ceil((span.at + span.len) / BAR_BEATS));
  return { first, last };
}

function measureLabel(span: Span): string {
  const { first, last } = measureRange(span);
  return first === last ? `Mesure ${first}` : `Mesures ${first} à ${last}`;
}

type Props = {
  spans: Span[];
  zoom: number;
  size: number;
  left: number;
  onChange: (s: Span, to: Chord) => void;
  onHear: (c: Chord) => void;
  onWrite: () => void;
};

type CardState = {
  span: Span;
  root: Root;
  kind: ChordKind;
  left: number;
  top: number;
};

export const ChordLane = memo(function ChordLane({
  spans,
  zoom,
  size,
  left,
  onChange,
  onHear,
  onWrite,
}: Props) {
  const [card, setCard] = useState<CardState | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const rootRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const close = useCallback(() => {
    const trigger = triggerRef.current;
    triggerRef.current = null;
    setCard(null);
    trigger?.focus();
  }, []);

  const openCard = (span: Span, button: HTMLButtonElement) => {
    triggerRef.current = button;
    const rect = button.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const width = Math.min(CARD_W, Math.max(0, viewportW - MARGIN * 2));
    const leftPos = Math.min(
      Math.max(MARGIN, rect.left),
      Math.max(MARGIN, viewportW - width - MARGIN),
    );
    setCard({
      span,
      root: span.root,
      kind: span.kind,
      left: leftPos,
      top: rect.bottom + 6,
    });
  };

  const isOpen = card !== null;
  const focusedAt = card?.span.at ?? null;
  const focusedRoot = card?.root ?? null;

  useEffect(() => {
    if (focusedAt === null || focusedRoot === null) return;
    const index = ROOT_LIST.indexOf(focusedRoot);
    if (index >= 0) rootRefs.current[index]?.focus();
  }, [focusedAt, focusedRoot]);

  // Clamp the popover inside the viewport.
  useLayoutEffect(() => {
    if (!card) return;
    const element = cardRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const maxLeft = Math.max(MARGIN, window.innerWidth - rect.width - MARGIN);
    const maxTop = Math.max(MARGIN, window.innerHeight - rect.height - MARGIN);
    const nextLeft = Math.max(MARGIN, Math.min(card.left, maxLeft));
    const nextTop = Math.max(MARGIN, Math.min(card.top, maxTop));
    if (nextLeft !== card.left || nextTop !== card.top) {
      setCard((current) =>
        current ? { ...current, left: nextLeft, top: nextTop } : current,
      );
    }
  }, [card]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const handlePointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node) {
        if (cardRef.current?.contains(target)) return;
        if (triggerRef.current?.contains(target)) return;
      }
      close();
    };
    document.addEventListener("keydown", handleKey, true);
    document.addEventListener("mousedown", handlePointer, true);
    return () => {
      document.removeEventListener("keydown", handleKey, true);
      document.removeEventListener("mousedown", handlePointer, true);
    };
  }, [isOpen, close]);

  const pickRoot = (root: Root) => {
    if (!card) return;
    setCard((current) => (current ? { ...current, root } : current));
    onHear({ root, kind: card.kind });
  };

  const pickKind = (kind: ChordKind) => {
    if (!card) return;
    setCard((current) => (current ? { ...current, kind } : current));
    onHear({ root: card.root, kind });
  };

  const onRootKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!card) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + step + ROOT_LIST.length) % ROOT_LIST.length;
    const nextRoot = ROOT_LIST[nextIndex];
    if (nextRoot === undefined) return;
    setCard((current) => (current ? { ...current, root: nextRoot } : current));
    onHear({ root: nextRoot, kind: card.kind });
    rootRefs.current[nextIndex]?.focus();
  };

  const hear = () => {
    if (!card) return;
    onHear({ root: card.root, kind: card.kind });
  };

  const replace = () => {
    if (!card) return;
    onChange(card.span, { root: card.root, kind: card.kind });
    close();
  };

  const title = card ? measureLabel(card.span) : "";
  const unchanged = card
    ? card.root === card.span.root && card.kind === card.span.kind
    : true;

  return (
    <>
      <div className="chl" style={{ width: left + size * zoom }}>
        <div className="chl-head" style={{ width: left }}>
          <b>Accords</b>
          <button
            type="button"
            className="hw-btn"
            title="Une nouvelle piste joue ces accords"
            disabled={spans.length === 0}
            onClick={onWrite}
          >
            Les jouer
          </button>
        </div>
        {spans.length === 0 ? (
          <span className="chl-none">
            Les accords s&apos;affichent dès qu&apos;un instrument joue des notes.
          </span>
        ) : (
          spans.map((span, index) => {
            const width = Math.max(6, span.len * zoom - 2);
            const label = width >= 26 ? chordLabel(span.root, span.kind) : "";
            return (
              <button
                key={`${span.at}-${span.len}-${index}`}
                type="button"
                className="chl-span"
                style={{ left: left + span.at * zoom, width }}
                data-weak={span.sure < 0.6 ? "" : undefined}
                aria-haspopup="dialog"
                title={`${measureLabel(span)} : ${chordLabel(span.root, span.kind)}. Clique pour changer d'accord`}
                onClick={(event) => openCard(span, event.currentTarget)}
              >
                {label}
              </button>
            );
          })
        )}
      </div>
      {card
        ? createPortal(
            <div
              ref={cardRef}
              className="chl-card"
              role="dialog"
              aria-label={title}
              style={{
                position: "fixed",
                left: card.left,
                top: card.top,
                width: CARD_W,
                maxWidth: `calc(100vw - ${MARGIN * 2}px)`,
                maxHeight: `calc(100vh - ${MARGIN * 2}px)`,
                overflowY: "auto",
              }}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape") {
                  event.preventDefault();
                  close();
                }
              }}
            >
              <div>
                <b>{title}</b>
              </div>
              <div role="group" aria-label="Fondamentales">
                {ROOT_LIST.map((root, index) => (
                  <button
                    key={root}
                    ref={(element) => {
                      rootRefs.current[index] = element;
                    }}
                    type="button"
                    className="chl-key"
                    data-black={BLACK_ROOTS.has(ROOTS[root]) ? "" : undefined}
                    aria-pressed={root === card.root}
                    onClick={() => pickRoot(root)}
                    onKeyDown={(event) => onRootKeyDown(event, index)}
                  >
                    {ROOTS[root]}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Types d'accord">
                {KIND_OPTIONS.map((option) => (
                  <button
                    key={option.kind}
                    type="button"
                    className="hw-btn"
                    aria-pressed={option.kind === card.kind}
                    onClick={() => pickKind(option.kind)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div>Avant : {chordLabel(card.span.root, card.span.kind)}</div>
              <div>
                <button type="button" className="hw-btn" onClick={hear}>
                  Écouter
                </button>
                <button type="button" className="hw-go" onClick={replace} disabled={unchanged}>
                  Remplacer
                </button>
                <button type="button" className="hw-btn" onClick={close}>
                  Fermer
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
});
