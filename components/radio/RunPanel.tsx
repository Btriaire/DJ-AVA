"use client";
import { Glyph } from "../Icons";
import { useEffect, useRef, useState } from "react";
import { BpmChip, Cover, Icon, KeyChip, fmtDur } from "../prep/parts";
import { curateRadioItem, reorderRadioItems, type RadioItem, type RadioState } from "@/lib/radio";
import { loadLibrary, saveLibrary, uid } from "@/lib/library";
import { isEditableTarget } from "@/lib/uiHelpers";

export interface RunPanelProps {
  state: RadioState;
  onCancel: () => void;
  onRegenerate?: (artistId: string) => void;
  onMore?: (artistId: string) => void;
  canExtend?: (artistId: string) => boolean;
  onAnalyze?: () => void;
}

type ReviewMode = "swipe" | "cards" | "list";

const hueOf = (name: string) => (Array.from(name).reduce((sum, c) => sum + c.charCodeAt(0), 0) * 7) % 360;
const fmtEta = (s: number) => (s < 60 ? `${Math.max(s, 1)} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`);

export function RunPanel({ state, onCancel, onRegenerate, onMore, canExtend, onAnalyze }: RunPanelProps) {
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const [reviewMode, setReviewMode] = useState<ReviewMode>("swipe");
  const [keptKeys, setKeptKeys] = useState<Set<string>>(() => new Set());
  const [swipeIdx, setSwipeIdx] = useState(0);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [previewPos, setPreviewPos] = useState(0);
  const [previewDur, setPreviewDur] = useState(0);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [savedNotice, setSavedNotice] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
    setPreviewKey(null);
    setPreviewPos(0);
    setPreviewDur(0);
  };

  useEffect(() => () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
  }, []);

  const items = state.items.filter((i) => !(i.spare && i.status === "found"));
  const unreviewed = items.filter((i) => !keptKeys.has(i.key));
  const safeIdx = unreviewed.length ? Math.min(swipeIdx, unreviewed.length - 1) : 0;
  const currentCard: RadioItem | null = unreviewed[safeIdx] ?? null;

  const startPreviewAt = (item: RadioItem, startSec = 0) => {
    const el = (audioRef.current ??= new Audio());
    const same = previewKey === item.key && el.src;
    if (!same) {
      el.src = `/api/youtube/stream?id=${encodeURIComponent(item.key)}`;
      el.ontimeupdate = () => setPreviewPos(el.currentTime);
      el.onloadedmetadata = () => {
        setPreviewDur(el.duration || item.durationSec || 180);
        if (startSec > 0 && Number.isFinite(el.duration)) {
          el.currentTime = Math.min(startSec, Math.max(0, el.duration - 10));
        }
      };
      el.onended = () => setPreviewKey(null);
      setPreviewKey(item.key);
    } else if (startSec >= 0) {
      el.currentTime = startSec;
    }
    void el.play().catch(() => setPreviewKey(null));
  };

  const togglePreview = (item: RadioItem) => {
    if (previewKey === item.key) {
      stopPreview();
      return;
    }
    startPreviewAt(item, 0);
  };

  const playNextCandidate = (excludingKey: string) => {
    if (!autoPlayNext) return;
    const nextItem = unreviewed.find((x) => x.key !== excludingKey);
    if (nextItem) startPreviewAt(nextItem, 45);
  };

  const handleKeep = (item: RadioItem) => {
    stopPreview();
    setKeptKeys((prev) => new Set(prev).add(item.key));
    curateRadioItem(item.key, "keep");
    playNextCandidate(item.key);
  };

  const handleDrop = (item: RadioItem) => {
    stopPreview();
    curateRadioItem(item.key, "drop");
    playNextCandidate(item.key);
  };

  const saveKeptToSet = () => {
    const keptItems = items.filter((i) => keptKeys.has(i.key) && i.trackId);
    const ids = keptItems.map((i) => i.trackId!).filter(Boolean);
    if (ids.length < 1) return;
    const lib = loadLibrary();
    const name = `Radio Express (${ids.length} titres)`;
    saveLibrary({ ...lib, playlists: [...lib.playlists, { id: uid(), name, trackIds: ids }] });
    setSavedNotice(`Set « ${name} » enregistré dans Sets !`);
    setTimeout(() => setSavedNotice(""), 4000);
  };

  // Keyboard shortcuts in Garder / Jeter swipe mode (← Drop, → Keep, Space Preview)
  useEffect(() => {
    if (state.phase === "idle" || reviewMode !== "swipe" || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleDrop(currentCard);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleKeep(currentCard);
      } else if (e.code === "Space") {
        e.preventDefault();
        togglePreview(currentCard);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (state.phase === "idle") return null;

  const running = state.phase === "search" || state.phase === "analyze";
  const open = userOpen ?? true;
  const ready = items.filter((i) => i.status === "ready").length;
  const failed = items.filter((i) => i.status === "failed").length;
  const searching = state.artists.some((a) => a.status === "wait" || a.status === "search");
  const share = items.length > 0 ? (ready + failed) / items.length : 0;

  const title = running
    ? searching
      ? "Recherche sur YouTube et analyse…"
      : "Analyse du tempo et de la tonalité…"
    : state.phase === "done"
      ? `Terminé : ${ready} titres prêts${failed ? `, ${failed} ignoré(s)` : ""}`
      : "Radio arrêtée";

  return (
    <section className="hw-panel flex flex-col gap-3 p-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-black text-neutral-100">{title}</h2>
        {running && state.etaSec !== null && <span className="font-mono text-[12px] text-neutral-200">environ {fmtEta(state.etaSec)} restantes</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <div className="prep-seg inline-flex" role="group" aria-label="Mode de revue des titres">
              <button type="button" className="px-2.5 text-xs font-bold" aria-pressed={reviewMode === "swipe"} onClick={() => setReviewMode("swipe")}>
                Garder / Jeter ({unreviewed.length})
              </button>
              <button type="button" className="px-2.5 text-xs font-bold" aria-pressed={reviewMode === "cards"} onClick={() => setReviewMode("cards")}>
                Pochettes (Glisser)
              </button>
              <button type="button" className="px-2.5 text-xs font-bold" aria-pressed={reviewMode === "list"} onClick={() => setReviewMode("list")}>
                Liste
              </button>
            </div>
          )}
          <button type="button" className="hw-btn flex items-center gap-1.5 px-2.5" onClick={() => setUserOpen(!open)} aria-expanded={open}>
            {open ? "Masquer" : "Voir les titres"}
            <Icon name="chevron" size={12} className={open ? "rotate-180" : ""} />
          </button>
          {running && (
            <button type="button" className="hw-btn flex items-center gap-1.5 px-2.5" onClick={onCancel} title="Arrête la radio : les sets sont composés avec les titres déjà analysés">
              <Icon name="x" size={12} />
              Arrêter
            </button>
          )}
        </div>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
        <div className={`h-full bg-led transition-[width] duration-500 ${running && items.length === 0 ? "animate-pulse" : ""}`} style={{ width: items.length === 0 && running ? "35%" : `${share * 100}%` }} />
      </div>
      <p className="flex flex-wrap items-center gap-2 font-mono text-[12px] text-neutral-200">
        {state.prefs?.analysis === "none" ? `${items.length} titres, sans analyse du tempo ni de la tonalité` : `${ready}/${items.length} analysés${failed > 0 ? ` · ${failed} échec(s)` : ""}`}
        {keptKeys.size > 0 && <span className="text-emerald-300">· {keptKeys.size} gardé(s)</span>}
        {state.prefs?.analysis === "none" && !running && onAnalyze && (
          <button type="button" className="hw-btn px-2 font-sans" onClick={onAnalyze}>
            Analyser et réordonner
          </button>
        )}
      </p>

      {open && items.length > 0 && reviewMode === "swipe" && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-black/25 p-4">
          {currentCard ? (
            <>
              <div className="flex w-full max-w-xl flex-col items-center gap-3 sm:flex-row sm:items-start">
                <div className="relative shrink-0">
                  <Cover art={currentCard.art} name={currentCard.title} camelot={currentCard.camelot} size={220} rounded={14} />
                  <button
                    type="button"
                    className="absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/80 text-white shadow-xl transition-transform hover:scale-105"
                    title={previewKey === currentCard.key ? "Arrêter l'extrait" : "Écouter l'extrait (Espace)"}
                    onClick={() => togglePreview(currentCard)}
                  >
                    <Icon name={previewKey === currentCard.key ? "pause" : "play"} size={18} />
                  </button>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2 text-center sm:text-left">
                  <span className="hw-cap">
                    Tri rapide · Reste {unreviewed.length} titre{unreviewed.length > 1 ? "s" : ""} · {currentCard.artist}
                  </span>
                  <h3 className="text-base font-black leading-snug text-white">{currentCard.title}</h3>
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <BpmChip bpm={currentCard.bpm} estimated />
                    <KeyChip camelot={currentCard.camelot} />
                    {currentCard.durationSec > 0 && (
                      <span className="font-mono text-xs text-neutral-300">{fmtDur(currentCard.durationSec)}</span>
                    )}
                    <button
                      type="button"
                      className={`hw-btn px-2 py-0.5 text-[10px] font-bold ${autoPlayNext ? "hw-btn-on" : ""}`}
                      aria-pressed={autoPlayNext}
                      title="Démarre automatiquement le drop du titre suivant après Garder ou Jeter"
                      onClick={() => setAutoPlayNext((v) => !v)}
                    >
                      Auto-écoute : {autoPlayNext ? "ON" : "OFF"}
                    </button>
                  </div>
                  {/* Clickable Express Audition Progress & Quick Drop Jumps */}
                  <div className="flex flex-col gap-1">
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Position extrait"
                      aria-valuemin={0}
                      aria-valuemax={Math.round(previewDur || currentCard.durationSec || 180)}
                      aria-valuenow={Math.round(previewKey === currentCard.key ? previewPos : 0)}
                      className="h-2.5 w-full cursor-pointer overflow-hidden rounded-full bg-white/10"
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        const tot = previewDur || currentCard.durationSec || 180;
                        const targetSec = Math.max(0, Math.min(tot, ((e.clientX - r.left) / r.width) * tot));
                        startPreviewAt(currentCard, targetSec);
                      }}
                    >
                      <div
                        className="h-full bg-cyan-400 transition-[width] duration-150"
                        style={{
                          width: `${previewKey === currentCard.key && (previewDur || currentCard.durationSec) ? Math.min(100, (previewPos / (previewDur || currentCard.durationSec)) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <button type="button" className="hw-btn px-2 py-0.5 text-[10px]" onClick={() => startPreviewAt(currentCard, 0)}>Intro 0:00</button>
                      <button type="button" className="hw-btn px-2 py-0.5 text-[10px]" onClick={() => startPreviewAt(currentCard, 45)}>Drop 0:45</button>
                      <button type="button" className="hw-btn px-2 py-0.5 text-[10px]" onClick={() => startPreviewAt(currentCard, 90)}>Milieu 1:30</button>
                      {keptKeys.size >= 1 && (
                        <button type="button" className="hw-go ml-auto px-2.5 py-0.5 text-[10px] font-black" onClick={saveKeptToSet}>
                          + Set ({keptKeys.size} gardé{keptKeys.size > 1 ? "s" : ""})
                        </button>
                      )}
                    </div>
                    {savedNotice && <span className="text-[11px] font-bold text-emerald-300">{savedNotice}</span>}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className="hw-btn min-h-12 border-red-500/40 bg-red-950/40 px-4 text-sm font-black text-red-200 hover:bg-red-900/60"
                      onClick={() => handleDrop(currentCard)}
                    >
                      ← Jeter
                    </button>
                    <button
                      type="button"
                      className="hw-go min-h-12 px-4 text-sm font-black"
                      onClick={() => handleKeep(currentCard)}
                    >
                      Garder →
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-400">
                    <span>Clavier : ← Jeter · → Garder · Espace Écouter</span>
                    {unreviewed.length > 1 && (
                      <button type="button" className="hw-flat text-xs" onClick={() => setSwipeIdx((s) => (s + 1) % unreviewed.length)}>
                        Passer <Glyph k="right" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <p className="text-sm font-bold text-emerald-300">Tous les titres ont été passés en revue ({keptKeys.size} gardés).</p>
              <div className="flex gap-2">
                <button type="button" className="hw-btn px-3 text-xs" onClick={() => { setKeptKeys(new Set()); setSwipeIdx(0); }}>
                  Revoir depuis le début
                </button>
                <button type="button" className="hw-go px-3 text-xs font-bold" onClick={() => setReviewMode("cards")}>
                  Voir en pochettes (Cliquer-Déplacer)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {open && items.length > 0 && reviewMode === "cards" && (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] text-neutral-400">
            Cliquer-déplacer une pochette sur une autre pour changer l&apos;ordre de l&apos;émission, ou cliquer Garder / Jeter.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.map((item, idx) => (
              <div
                key={item.key}
                draggable
                onDragStart={() => setDragKey(item.key)}
                onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragKey && dragKey !== item.key) setOverKey(item.key);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragKey && dragKey !== item.key) reorderRadioItems(dragKey, item.key);
                  setDragKey(null);
                  setOverKey(null);
                }}
                className="hw-panel flex cursor-grab flex-col gap-2 p-2 transition-transform active:cursor-grabbing"
                style={{
                  outline: overKey === item.key ? "2px solid var(--sk-led)" : keptKeys.has(item.key) ? "2px solid #34d399" : undefined,
                  opacity: dragKey === item.key ? 0.5 : 1,
                }}
              >
                <div className="relative w-full">
                  <Cover art={item.art} name={item.title} camelot={item.camelot} fill rounded={10} />
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    #{idx + 1}
                  </span>
                  <button
                    type="button"
                    className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/80 text-white"
                    title="Écouter l'extrait"
                    onClick={() => togglePreview(item)}
                  >
                    <Icon name={previewKey === item.key ? "pause" : "play"} size={13} />
                  </button>
                </div>
                <div className="min-w-0">
                  <div className="line-clamp-2 text-xs font-bold leading-snug text-white" title={item.title}>{item.title}</div>
                  <div className="truncate text-[10px] text-neutral-400">{item.artist}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <BpmChip bpm={item.bpm} estimated />
                    <KeyChip camelot={item.camelot} />
                  </div>
                </div>
                <div className="mt-auto grid grid-cols-2 gap-1 border-t border-line pt-1.5">
                  <button type="button" className="hw-btn py-1 text-[10px] text-red-300" onClick={() => handleDrop(item)}>Jeter</button>
                  <button
                    type="button"
                    className={keptKeys.has(item.key) ? "hw-go py-1 text-[10px] font-bold" : "hw-btn py-1 text-[10px] font-bold"}
                    onClick={() => handleKeep(item)}
                  >
                    {keptKeys.has(item.key) ? "Gardé" : "Garder"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {open && reviewMode === "list" && (
        <ul className="flex flex-col gap-3">
          {state.artists.map((a) => {
            const mine = items.filter((i) => i.artist === a.name);
            return (
              <li key={a.id} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-white" style={{ background: `oklch(0.38 0.08 ${hueOf(a.name)})` }}>
                    {a.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("")}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-neutral-100">{a.name}</span>
                  {canExtend?.(a.id) && onMore && (
                    <button type="button" className="hw-btn flex items-center gap-1 px-2" onClick={() => onMore(a.id)}>
                      <Icon name="plus" size={11} />
                      Autre
                    </button>
                  )}
                  {canExtend?.(a.id) && onRegenerate && (
                    <button type="button" className="hw-btn flex items-center gap-1 px-2" onClick={() => onRegenerate(a.id)}>
                      <Icon name="refresh" size={11} />
                      Refaire la liste
                    </button>
                  )}
                  <span className="text-[12px]">
                    {a.status === "wait" ? <span className="text-neutral-200">En attente</span>
                      : a.status === "search" ? <span className="animate-pulse text-led">Recherche…</span>
                        : a.status === "done" ? <span className="text-neutral-200">{`${mine.filter((i) => i.status === "ready").length}/${mine.length} titres`}</span>
                          : a.status === "empty" ? <span className="text-warn">Rien trouvé</span>
                            : <span className="text-bad">Erreur</span>}
                  </span>
                </div>
                {mine.length > 0 && (
                  <ul className="flex flex-col gap-1 pl-4">
                    {mine.map((i) => (
                      <li
                        key={i.key}
                        draggable
                        onDragStart={() => setDragKey(i.key)}
                        onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                        onDragOver={(e) => { e.preventDefault(); if (dragKey && dragKey !== i.key) setOverKey(i.key); }}
                        onDrop={(e) => { e.preventDefault(); if (dragKey && dragKey !== i.key) reorderRadioItems(dragKey, i.key); setDragKey(null); setOverKey(null); }}
                        className="flex cursor-grab items-center gap-2.5 rounded-lg px-2 py-1 text-[12px] hover:bg-white/5 active:cursor-grabbing"
                        style={{ outline: overKey === i.key ? "2px solid var(--sk-led)" : undefined }}
                      >
                        <Icon name="grip" size={14} className="shrink-0 text-neutral-500" />
                        <Cover art={i.art} name={i.title} camelot={i.camelot} size={92} rounded={10} />
                        <span className="min-w-0 flex-1 truncate font-semibold text-neutral-100" title={i.title}>{i.title}</span>
                        {i.status === "ready" && (
                          <>
                            <BpmChip bpm={i.bpm} estimated />
                            <KeyChip camelot={i.camelot} />
                          </>
                        )}
                        <button type="button" className="hw-flat" title="Écouter" onClick={() => togglePreview(i)}>
                          <Icon name={previewKey === i.key ? "pause" : "play"} size={14} />
                        </button>
                        <button type="button" className="hw-flat text-red-300" title="Jeter ce titre" onClick={() => handleDrop(i)}>
                          <Icon name="x" size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
