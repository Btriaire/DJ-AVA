"use client";
import { dedupeOnline, rankOnline } from "@/lib/trackRank";
import { useEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import { AudiusTrack } from "@/lib/audius";

interface Props {
  engine: DJEngine;
  onClose: () => void;
  onLoaded: () => void;
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
}

type Source = "audius" | "youtube" | "spotdl";
const streamSource = (s: Source) => (s === "audius" ? "audius" : "youtube"); // spotDL gives YouTube ids

// Library overlay: search Audius or YouTube (audio only, both proxied so we can
// apply live FX) or upload a local file, then send the track to deck A or B —
// even while a deck is playing.
export function LibraryPanel({ engine, onClose, onLoaded }: Props) {
  const [tab, setTab] = useState<Source | "upload">("audius");
  const [q, setQ] = useState("");
  const polls = useRef<number[]>([]);
  useEffect(() => { const all = polls.current; return () => all.forEach((p) => clearInterval(p)); }, []);
  const [results, setResults] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // per-track stem-preparation state, keyed by track id
  const [stemState, setStemState] = useState<Record<string, "queued" | "ready" | "error">>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingSide = useRef<"A" | "B">("A");

  // Launch a background stem separation for a track straight from the library,
  // without loading it on a deck. The server queues a low-priority (niced)
  // Demucs job; we poll the cache until the stems land, so by the time the
  // track is sent to a deck the STEMS button loads them instantly.
  async function prepareStems(track: AudiusTrack, src: Source) {
    if (stemState[track.id] === "queued" || stemState[track.id] === "ready") return;
    setStemState((s) => ({ ...s, [track.id]: "queued" }));
    setErr(null);
    try {
      const res = await fetch(`/api/${streamSource(src)}/stream?id=${track.id}`);
      if (!res.ok) throw new Error("Flux indisponible");
      const buf = await res.arrayBuffer();
      const q = await fetch(`/api/stems/separate?prefetch=1`, { method: "POST", body: buf.slice(0) });
      if (!q.ok) throw new Error(await q.text());
      const { cached, hash } = (await q.json()) as { cached: boolean; hash: string };
      if (cached) {
        setStemState((s) => ({ ...s, [track.id]: "ready" }));
        return;
      }
      // the job runs in the background: asked by its number (the song is not sent again), until it ends, fails or the window closes
      const poll = window.setInterval(async () => {
        const st = await fetch(`/api/stems/status?hash=${hash}`).then((r) => r.json() as Promise<{ cached?: boolean; error?: string | null }>).catch(() => null);
        if (!st?.cached && !st?.error) return;
        clearInterval(poll);
        setStemState((s) => ({ ...s, [track.id]: st.cached ? "ready" : "error" }));
        if (!st.cached) setErr(`Stems : ${st.error}`);
      }, 8000);
      polls.current.push(poll);
    } catch (e) {
      setStemState((s) => ({ ...s, [track.id]: "error" }));
      setErr(`Stems : ${(e as Error).message}`);
    }
  }

  async function search() {
    if (!q.trim() || tab === "upload") return;
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(`/api/${tab}/search?q=${encodeURIComponent(q)}`);
      const j = await r.json();
      if (j.error) setErr(j.error);
      setResults(rankOnline(q, dedupeOnline(j.tracks ?? [])));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function loadTrack(side: "A" | "B", track: AudiusTrack, src: Source) {
    setBusy(track.id + side);
    setErr(null);
    try {
      const res = await fetch(`/api/${streamSource(src)}/stream?id=${track.id}`);
      if (!res.ok) throw new Error("Flux indisponible");
      const buf = await res.arrayBuffer();
      const deck = side === "A" ? engine.deckA : engine.deckB;
      await deck.load(buf, `${track.title} — ${track.artist}`);
      // keep the YouTube origin so the deck can send it to the MP3 converter
      // eslint-disable-next-line react-hooks/immutability -- objet audio externe mutable, hors état React
      deck.sourceLink = src !== "audius" ? `https://www.youtube.com/watch?v=${track.id}` : "";
      onLoaded();
    } catch (e) {
      setErr(`Chargement deck ${side} : ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function loadFile(side: "A" | "B", file: File) {
    setBusy("file" + side);
    setErr(null);
    try {
      const deck = side === "A" ? engine.deckA : engine.deckB;
      await deck.load(file, file.name.replace(/\.[^.]+$/, ""));
      onLoaded();
    } catch (e) {
      setErr(`Décodage impossible : ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="hw-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hw-plate flex items-center gap-4 px-4 py-2">
          <h2 className="text-[18px] font-bold">Recherche</h2>
          <div className="flex flex-1 gap-1.5">
            <button
              onClick={() => { setTab("audius"); setResults([]); }}
              className={`hw-btn px-3 ${tab === "audius" ? "hw-btn-on" : ""}`}
            >
              Audius
            </button>
            <button
              onClick={() => { setTab("youtube"); setResults([]); }}
              className={`hw-btn px-3 ${tab === "youtube" ? "hw-btn-on" : ""}`}
            >
              YouTube
            </button>
            <button
              onClick={() => { setTab("spotdl"); setResults([]); }}
              className={`hw-btn px-3 ${tab === "spotdl" ? "hw-btn-on" : ""}`}
            >
              spotDL
            </button>
            <button
              onClick={() => setTab("upload")}
              className={`hw-btn px-3 ${tab === "upload" ? "hw-btn-on" : ""}`}
            >
              Mes fichiers
            </button>
          </div>
          <button onClick={onClose} className="hw-btn px-3">Fermer</button>
        </div>

        {err && <div className="bg-bad/15 px-4 py-2 text-xs text-bad">{err}</div>}

        {tab !== "upload" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex gap-2 p-4">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && search()}
                placeholder={tab === "youtube" ? "Rechercher une chanson sur YouTube…" : "Rechercher un titre, un artiste…"}
                className="prep-input flex-1 px-3"
              />
              <button
                onClick={search}
                disabled={loading}
                className="hw-go px-4">
                {loading ? "…" : "Chercher"}
              </button>
            </div>
            {tab === "youtube" && (
              <p className="px-4 pb-1 text-[10px] text-warn/80">
                ▶ Audio seul, importé via un proxy → passe dans le mixeur, l&apos;EQ et les effets (selon la dispo des serveurs).
              </p>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              {results.length === 0 && !loading && (
                <p className="py-8 text-center text-sm text-neutral-600">
                  {tab === "youtube"
                    ? "Cherche une chanson : l'audio YouTube est chargé sur la platine (sans vidéo)."
                    : "Tape une recherche pour explorer le catalogue libre Audius."}
                </p>
              )}
              <ul className="flex flex-col gap-1">
                {results.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center gap-3 rounded bg-neutral-800/50 p-2 hover:bg-neutral-800"
                  >
                    { }
                    <img referrerPolicy="no-referrer" loading="lazy" decoding="async"
                      src={t.artwork ?? ""}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded bg-neutral-700 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-neutral-100">{t.title}</div>
                      <div className="truncate text-xs text-neutral-500">
                        {t.artist} · {fmt(t.duration)}
                        {t.bpm ? ` · ${t.bpm} BPM` : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => prepareStems(t, tab as Source)}
                      disabled={stemState[t.id] === "queued" || stemState[t.id] === "ready"}
                      className="hw-btn px-2"
                      style={{
                        color: stemState[t.id] === "ready" ? "var(--sk-led)" : "var(--sk-led)" }}
                      title="Prépare les stems en arrière-plan (chargement instantané ensuite)"
                    >
                      {stemState[t.id] === "queued"
                        ? "En file"
                        : stemState[t.id] === "ready"
                          ? "Stem prêt"
                          : stemState[t.id] === "error"
                            ? "Stem en échec"
                            : "Stem"}
                    </button>
                    <button
                      onClick={() => loadTrack("A", t, tab as Source)}
                      disabled={busy !== null}
                      className="hw-btn px-2"
                    >
                      {busy === t.id + "A" ? "…" : "→ A"}
                    </button>
                    <button
                      onClick={() => loadTrack("B", t, tab as Source)}
                      disabled={busy !== null}
                      className="hw-btn px-2"
                    >
                      {busy === t.id + "B" ? "…" : "→ B"}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 p-8">
            <p className="text-center text-sm text-neutral-400">
              Charge un fichier audio depuis ton ordi vers un deck. Possible pendant qu&apos;un autre
              morceau joue.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  pendingSide.current = "A";
                  fileRef.current?.click();
                }}
                disabled={busy !== null}
                className="hw-btn hw-btn-on px-5"
              >
                {busy === "fileA" ? "…" : "Charger sur A"}
              </button>
              <button
                onClick={() => {
                  pendingSide.current = "B";
                  fileRef.current?.click();
                }}
                disabled={busy !== null}
                className="hw-btn hw-btn-on px-5"
              >
                {busy === "fileB" ? "…" : "Charger sur B"}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(pendingSide.current, f);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
