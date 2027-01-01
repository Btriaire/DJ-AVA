"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HEADERS } from "@/lib/musicGenClient";
import type { LibTrack } from "@/lib/library";
import { usePrepRun } from "@/lib/prepAll";
import { afterStems } from "@/lib/stemPrep";
import { refreshStemHashes } from "@/lib/stemsShared";

type What = "light" | "erase";
type Space = { bytes: number; wav: number; songs: number };
type Progress = { done: number; total: number };

const NB = new Intl.NumberFormat("fr-FR");
const NB1 = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const fmtSize = (bytes: number): string =>
  bytes < 1e9
    ? `${NB.format(Math.round(bytes / 1e6))} Mo`
    : `${NB1.format(bytes / 1e9)} Go`;

const plur = (n: number, one: string, many: string = `${one}s`): string =>
  `${NB.format(n)} ${n < 2 ? one : many}`;

const TITLE_LIGHT =
  "Passe les stems sans perte en MP3 256 kbit/s. Les WAV sont supprimés : impossible de revenir en arrière sans refaire la séparation.";
const TITLE_ERASE =
  "Supprime les stems et leurs lectures du disque. Les morceaux restent ; il faudra refaire la séparation.";

export function StemSpace({
  tracks,
  checked,
  onDecks,
}: {
  tracks: LibTrack[];
  checked: boolean;
  onDecks: Pick<ReadonlySet<string>, "has">; // asked live: a song can reach a deck during the work
}) {
  const [space, setSpace] = useState<Space | null>(null);
  const preparing = usePrepRun().running; // the readings write next to the stems
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [confirm, setConfirm] = useState<What | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const stopRef = useRef(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Target hashes: dedup, must have a stem, never a deck one
  const hashes = useMemo(() => {
    const set = new Set<string>();
    for (const t of tracks) {
      if (t.stemHash && !onDecks.has(t.stemHash)) set.add(t.stemHash);
    }
    return [...set];
  }, [tracks, onDecks]);

  const n = hashes.length;

  const deckTouched = useMemo(
    () => tracks.some((t) => t.stemHash && onDecks.has(t.stemHash)),
    [tracks, onDecks],
  );

  const load = useCallback(async (signal?: AbortSignal) => {
    const alive = () => mountedRef.current && !signal?.aborted;
    try {
      const res = await fetch("/api/stems/space", { headers: HEADERS, signal });
      if (!res.ok) {
        if (alive()) setSpace(null);
        return;
      }
      const data = (await res.json()) as Space;
      if (alive()) setSpace(data);
    } catch {
      if (alive()) setSpace(null);
    }
  }, []);

  // First read on mount, abort on unmount
  useEffect(() => {
    mountedRef.current = true;
    const ac = new AbortController();
    const first = setTimeout(() => void load(ac.signal), 0);
    return () => {
      clearTimeout(first); mountedRef.current = false;
      ac.abort();
    };
  }, [load]);

  // Clear pending confirm timer on unmount
  useEffect(
    () => () => {
      if (confirmTimer.current) {
        clearTimeout(confirmTimer.current);
        confirmTimer.current = null;
      }
    },
    [],
  );

  const clearConfirm = () => {
    if (confirmTimer.current) {
      clearTimeout(confirmTimer.current);
      confirmTimer.current = null;
    }
  };

  const run = async (what: What) => {
    const list = hashes;
    if (list.length === 0) return;

    stopRef.current = false;
    setStopping(false);
    setRunning(true);
    setMessage(null);
    setProgress({ done: 0, total: list.length });

    let processed = 0;
    let freed = 0;
    let failed = 0;
    let lastError = "";

    // One hash per call so progress stays visible
    for (const hash of list) {
      if (stopRef.current) break;
      if (onDecks.has(hash)) continue;
      try {
        const res = await fetch("/api/stems/space", {
          method: "POST",
          headers: { ...HEADERS, "Content-Type": "application/json" },
          body: JSON.stringify({ what, hashes: [hash] }),
        });
        const data = (await res.json().catch(() => null)) as
          | { freed?: number; error?: string }
          | null;
        if (!res.ok) throw new Error(data?.error || `Erreur ${res.status}`);
        freed += data?.freed ?? 0;
        afterStems(what, [hash]);
      } catch (e) {
        failed += 1;
        lastError = e instanceof Error ? e.message : "Erreur inconnue";
      }
      processed += 1;
      if (!mountedRef.current) return;
      setProgress({ done: processed, total: list.length });
    }

    if (!mountedRef.current) return;
    refreshStemHashes();
    setRunning(false);
    setStopping(false);
    setProgress(null);
    await load();
    if (!mountedRef.current) return;
    setMessage(
      `${fmtSize(freed)} libérés${
        failed > 0 ? `, ${plur(failed, "titre")} en échec : ${lastError}` : ""
      }`,
    );
  };

  const onAction = (what: What) => {
    if (running || n === 0) return;
    if (what === "light" && (space?.wav ?? 0) === 0) return;

    if (confirm !== what) {
      // First click arms the confirmation for 5 s
      clearConfirm();
      setConfirm(what);
      confirmTimer.current = setTimeout(() => {
        confirmTimer.current = null;
        if (mountedRef.current) setConfirm((c) => (c === what ? null : c));
      }, 5000);
      return;
    }

    clearConfirm();
    setConfirm(null);
    void run(what);
  };

  const stopNow = () => {
    stopRef.current = true;
    setStopping(true);
  };

  if (!space) return null;

  const live = running && progress ? `${progress.done}/${progress.total}` : message ?? "";
  const lightLabel =
    confirm === "light" ? `Confirmer : alléger ${plur(n, "titre")} ?` : "Alléger";
  const eraseLabel =
    confirm === "erase"
      ? `Confirmer : effacer les stems de ${plur(n, "titre")} ?`
      : "Effacer les stems";

  return (
    <details className="hw-group px-3 py-2 text-[12px]">
      <summary className="cursor-pointer">
        {`Place des stems : ${fmtSize(space.bytes)} pour ${plur(space.songs, "titre")}`}
      </summary>

      <p className="text-soft">
        {checked
          ? `Agit sur ${plur(n, "titre coché", "titres cochés")}.`
          : `Agit sur tout le bac (${plur(n, "titre")}).`}
        {preparing ? " Attends la fin de la préparation." : ""}
        {deckTouched ? " Ce qui est sur une platine n'est pas touché." : ""}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="hw-btn prep-tap px-3"
          title={TITLE_LIGHT}
          disabled={running || preparing || space.wav === 0 || n === 0}
          onClick={() => onAction("light")}
        >
          {lightLabel}
        </button>

        <button
          type="button"
          className="hw-btn prep-tap px-3"
          title={TITLE_ERASE}
          disabled={running || preparing || n === 0}
          onClick={() => onAction("erase")}
        >
          {eraseLabel}
        </button>

        {running && (
          <button
            type="button"
            className="hw-btn prep-tap px-3"
            disabled={stopping}
            onClick={stopNow}
          >
            Arrêter
          </button>
        )}

        <span aria-live="polite">{live}</span>
      </div>
    </details>
  );
}
