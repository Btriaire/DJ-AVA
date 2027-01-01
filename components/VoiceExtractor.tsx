"use client";
import { Glyph } from "./Icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { LAMP } from "@/lib/lamp";
import { SourcePick, useSongSource } from "@/components/SourcePick";
import Link from "next/link";
import { Knob } from "@/components/Knob";
import { Waveform } from "@/components/Waveform";
import { VoiceExtractorEngine, OutputMode, StemBuffers } from "@/lib/audio/VoiceExtractorEngine";
import {
  CarrierType,
  CELESTIAL_CHOIR_PRESET,
  CHIPMUNK_VOICE_PRESET,
  DEMON_VOICE_PRESET,
  FEMALE_VOICE_PRESET,
  HarmonizeMode,
  MALE_VOICE_PRESET,
  VocalParams,
  defaultVocalParams,
  renderVocalToWav,
} from "@/lib/audio/vocoderEngine";
import { FxName, FX_LIST } from "@/lib/audio/FXRack";

interface YTTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  artwork: string | null;
}

type SourceTab = "search" | "upload" | "vocals";
type Phase = "idle" | "fetching" | "separating" | "decoding" | "ready" | "error";

interface LyricSegment {
  start: number;
  end: number;
  text: string;
}

function srtTime(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.round((t - Math.floor(t)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function segmentsToSrt(segments: LyricSegment[]): string {
  return segments.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join("\n");
}

function downloadText(name: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const MODEL_LABEL: Record<string, string> = {
  htdemucs_ft: "Précision max (htdemucs_ft, plus lent)",
  fission: "Stem Fission (Meta)",
  htdemucs: "Rapide (htdemucs)",
};

const MAX_SEC = 8 * 60;

function fmtTime(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

// downsample an AudioBuffer to a small peaks array for the Waveform canvas
function computePeaks(buffer: AudioBuffer, n = 400): Float32Array {
  const data = buffer.getChannelData(0);
  const peaks = new Float32Array(n);
  const chunk = Math.max(1, Math.floor(data.length / n));
  for (let i = 0; i < n; i++) {
    let max = 0;
    const start = i * chunk;
    const end = Math.min(data.length, start + chunk);
    for (let j = start; j < end; j++) max = Math.max(max, Math.abs(data[j]));
    peaks[i] = max;
  }
  return peaks;
}

function probeDuration(file: File | Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(audio.duration);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("lecture impossible"));
    };
    audio.src = url;
  });
}

// ---------- photoreal gunmetal-chassis styling helpers (the look of the old
// DX7 and Solar 42F "VST plugin" modules) ----------

// ---------- mini keyboard: plays the vocoder's synth-carrier pitch live —
// the classic vocoder move (Kraftwerk/Daft Punk-style) is to talk/sing into
// the modulator while playing a melody on the carrier, not just set a static
// note. One octave, C2..C3, matching the middle of the existing Note knob's
// range. Dragging across keys (glissando) changes the note too. ----------
const MINI_KB_START = 36; // C2
const MINI_KB_KEYS = Array.from({ length: 13 }, (_, i) => MINI_KB_START + i); // C2..C3
const MINI_KB_BLACK_PC = new Set([1, 3, 6, 8, 10]);
const MINI_KB_WHITE = MINI_KB_KEYS.filter((m) => !MINI_KB_BLACK_PC.has(m % 12));

function MiniKeyboard({ value, onChange, heightClass = "h-11" }: { value: number; onChange: (note: number) => void; heightClass?: string }) {
  const whiteW = 100 / MINI_KB_WHITE.length;
  const blackW = whiteW * 0.6;
  return (
    <div className={`relative ${heightClass} w-full select-none rounded-sm`} style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
      {MINI_KB_WHITE.map((m, i) => (
        <button
          key={m}
          onPointerDown={() => onChange(m)}
          onPointerEnter={(e) => e.buttons === 1 && onChange(m)}
          className="absolute top-0 h-full rounded-b-sm"
          style={{
            left: `${i * whiteW}%`,
            width: `${whiteW}%`,
            background: value === m ? "var(--sk-led)" : "linear-gradient(180deg,#efeae8,#d8d2ce)",
            border: "1px solid var(--sk-rim)",
            boxShadow: "inset 0 -2px 3px rgba(0,0,0,.15)" }}
        />
      ))}
      {MINI_KB_KEYS.filter((m) => MINI_KB_BLACK_PC.has(m % 12)).map((m) => {
        const whiteBefore = MINI_KB_WHITE.filter((w) => w < m).length;
        return (
          <button
            key={m}
            onPointerDown={() => onChange(m)}
            onPointerEnter={(e) => e.buttons === 1 && onChange(m)}
            className="absolute top-0 z-10 h-[60%] rounded-b-sm"
            style={{
              left: `${whiteBefore * whiteW - blackW / 2}%`,
              width: `${blackW}%`,
              background: value === m ? "var(--sk-led)" : "var(--sk-key)",
              border: "1px solid var(--sk-rim)" }}
          />
        );
      })}
    </div>
  );
}

export function VoiceExtractor() {
  const engineRef = useRef<VoiceExtractorEngine | null>(null);
  const getEngine = () => {
    if (!engineRef.current) engineRef.current = new VoiceExtractorEngine();
    return engineRef.current;
  };
  useEffect(() => () => engineRef.current?.dispose(), []);

  const [tab, setTab] = useState<SourceTab>("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YTTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const vocalsFileRef = useRef<HTMLInputElement | null>(null);

  const [trackName, setTrackName] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [vocalsOnly, setVocalsOnly] = useState(false);

  const [model, setModel] = useState<"htdemucs_ft" | "htdemucs" | "fission">("htdemucs_ft");
  const [ultra, setUltra] = useState(false);
  const [denoise, setDenoise] = useState(true);
  const [lossless, setLossless] = useState(false);

  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressPollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bytesRef = useRef<ArrayBuffer | null>(null);

  const [peaks, setPeaks] = useState<Float32Array>(new Float32Array(400));
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [outputMode, setOutputMode] = useState<OutputMode>("mix");

  const [params, setParamsState] = useState<VocalParams>({ ...defaultVocalParams });
  const [masterVol, setMasterVol] = useState(0.9);
  const [bonusFx, setBonusFx] = useState<Record<FxName, number>>(Object.fromEntries(FX_LIST.map((f) => [f.id, 0])) as Record<FxName, number>);

  const [vocalsBlobUrl, setVocalsBlobUrl] = useState<string | null>(null);
  useEffect(() => () => { if (vocalsBlobUrl) URL.revokeObjectURL(vocalsBlobUrl); }, [vocalsBlobUrl]); // the voice before this one is let go
  const vocalsBlobRef = useRef<Blob | null>(null);
  const [rendering, setRendering] = useState(false);

  const [lyrics, setLyrics] = useState<LyricSegment[] | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);

  function setParam<K extends keyof VocalParams>(key: K, value: VocalParams[K]) {
    setParamsState((p) => ({ ...p, [key]: value }));
    getEngine().setParam(key, value);
  }

  function applyPreset(patch: Partial<VocalParams>) {
    setParamsState((p) => ({ ...p, ...patch }));
    getEngine().setParams(patch);
  }

  const stemUrl = useCallback(
    (hash: string, stem: string) => {
      const q = new URLSearchParams({ model, ...(ultra ? { ultra: "1" } : {}), ...(lossless ? { wav: "1" } : {}), ...(denoise ? { denoise: "1" } : {}) });
      return `/api/stems/${hash}/${stem}?${q.toString()}`;
    },
    [model, ultra, lossless, denoise]
  );

  // --- search ---------------------------------------------------------
  const songSource = useSongSource();
  async function doSearch() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const r = await fetch(`/api/${songSource}/search?q=${encodeURIComponent(query)}&n=15`);
      const j = await r.json();
      if (j.error) setMsg(`Recherche impossible : ${j.error}`);
      setResults(j.tracks ?? []);
    } catch {
      setMsg("Recherche indisponible");
    } finally {
      setSearching(false);
    }
  }

  async function pickTrack(t: YTTrack) {
    setPhase("fetching");
    setMsg(`Téléchargement audio « ${t.title} »…`);
    setTrackName(t.title);
    try {
      const r = await fetch(`/api/youtube/stream?id=${encodeURIComponent(t.id)}`);
      if (!r.ok) throw new Error("téléchargement YouTube échoué");
      const bytes = await r.arrayBuffer();
      await beginSeparation(bytes, t.title);
    } catch (e) {
      setPhase("error");
      setMsg((e as Error).message);
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrackName(file.name);
    setPhase("fetching");
    setMsg("Lecture du fichier…");
    try {
      const dur = await probeDuration(file);
      if (dur > MAX_SEC) {
        setMsg(`Morceau de ${Math.round(dur / 60)} min : long, la séparation peut prendre plusieurs minutes.`);
      }
    } catch {
      /* metadata probe failed — let the server pipeline surface any real error */
    }
    const bytes = await file.arrayBuffer();
    await beginSeparation(bytes, file.name.replace(/\.[^.]+$/, ""));
  }

  // --- direct import of an already-isolated vocal (no Demucs separation —
  // just decode straight into the rack). "instrumental"/"mix"/"original"
  // output modes have no meaning here since there's no other stem, so the
  // transport is locked to "vocals" and the toggle row is hidden for it.
  async function onVocalsFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrackName(file.name.replace(/\.[^.]+$/, ""));
    setPhase("decoding");
    setMsg("Décodage de la voix…");
    try {
      const engine = getEngine();
      const bytes = await file.arrayBuffer();
      const vocals = await engine.ctx.decodeAudioData(bytes.slice(0));
      const silence = engine.ctx.createBuffer(vocals.numberOfChannels, vocals.length, vocals.sampleRate);
      const buffers: StemBuffers = { vocals, drums: silence, bass: silence, other: silence, original: vocals };
      engine.setBuffers(buffers);
      engine.onEnded = () => setPlaying(false);
      engine.onPositionTick = (sec) => setPosition(sec);
      setDuration(vocals.duration);
      setPeaks(computePeaks(vocals));
      setPosition(0);
      setVocalsOnly(true);
      setOutputMode("vocals");
      engine.setOutputMode("vocals");
      const vBlob = new Blob([bytes], { type: file.type || "audio/wav" });
      vocalsBlobRef.current = vBlob;
      setVocalsBlobUrl(URL.createObjectURL(vBlob));
      setLyrics(null);
      setLyricsError(null);
      setPhase("ready");
      setMsg(`« ${file.name} » — voix importée, prête.`);
    } catch (err) {
      setPhase("error");
      setMsg((err as Error).message || "Échec de l'import — format audio non reconnu");
    } finally {
      e.target.value = "";
    }
  }

  // --- separation pipeline (prefetch → poll cache + poll progress) ----
  async function beginSeparation(bytes: ArrayBuffer, name: string) {
    setVocalsOnly(false);
    bytesRef.current = bytes;
    setPhase("separating");
    setProgress(0);
    setMsg("Séparation des pistes (voix / batterie / basse / autre)…");

    const q = new URLSearchParams({
      model,
      ...(ultra ? { ultra: "1" } : {}),
      ...(lossless ? { wav: "1" } : {}),
      ...(denoise ? { denoise: "1" } : {}),
    });

    try {
      const r = await fetch(`/api/stems/separate?${q.toString()}&prefetch=1`, { method: "POST", body: bytes.slice(0) });
      const j = await r.json();
      if (j.error) throw new Error(j.error);
      if (j.cached) return finishSeparation(j.hash, bytes, name);

      const pollProgress = async () => {
        try {
          const pr = await fetch(`/api/stems/progress?hash=${j.hash}&${q.toString()}`);
          const pj = await pr.json();
          if (typeof pj.progress === "number") setProgress(pj.progress);
        } catch {
          /* transient */
        }
        progressPollRef.current = setTimeout(pollProgress, 2000);
      };
      progressPollRef.current = setTimeout(pollProgress, 1500);

      const poll = async () => {
        try {
          const pr = await fetch(`/api/stems/separate?${q.toString()}&probe=1`, { method: "POST", body: bytes.slice(0) });
          const pj = await pr.json();
          if (pj.cached) return finishSeparation(pj.hash, bytes, name);
        } catch {
          /* transient — keep polling */
        }
        pollRef.current = setTimeout(poll, 3000);
      };
      pollRef.current = setTimeout(poll, 3000);
    } catch (e) {
      setPhase("error");
      setMsg((e as Error).message || "Échec de la séparation");
    }
  }

  async function finishSeparation(hash: string, originalBytes: ArrayBuffer, name: string) {
    if (pollRef.current) clearTimeout(pollRef.current);
    if (progressPollRef.current) clearTimeout(progressPollRef.current);
    setProgress(100);
    setPhase("decoding");
    setMsg("Décodage des pistes…");
    try {
      const engine = getEngine();
      const [vocalsBuf, drumsBuf, bassBuf, otherBuf, originalBuf] = await Promise.all([
        fetch(stemUrl(hash, "vocals")).then((r) => r.arrayBuffer()),
        fetch(stemUrl(hash, "drums")).then((r) => r.arrayBuffer()),
        fetch(stemUrl(hash, "bass")).then((r) => r.arrayBuffer()),
        fetch(stemUrl(hash, "other")).then((r) => r.arrayBuffer()),
        Promise.resolve(originalBytes.slice(0)),
      ]);
      const [vocals, drums, bass, other, original] = await Promise.all(
        [vocalsBuf, drumsBuf, bassBuf, otherBuf, originalBuf].map((b) => engine.ctx.decodeAudioData(b.slice(0)))
      );
      const buffers: StemBuffers = { vocals, drums, bass, other, original };
      engine.setBuffers(buffers);
      engine.onEnded = () => setPlaying(false);
      engine.onPositionTick = (sec) => setPosition(sec);
      setDuration(vocals.duration);
      setPeaks(computePeaks(vocals));
      setPosition(0);
      const vBlob = new Blob([vocalsBuf], { type: lossless ? "audio/wav" : "audio/mpeg" });
      vocalsBlobRef.current = vBlob;
      setVocalsBlobUrl(URL.createObjectURL(vBlob));
      setLyrics(null);
      setLyricsError(null);
      setPhase("ready");
      setMsg(`« ${name} » — voix isolée, prête.`);
    } catch (e) {
      setPhase("error");
      setMsg((e as Error).message || "Échec du décodage");
    }
  }

  useEffect(() => {
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
      if (progressPollRef.current) clearTimeout(progressPollRef.current);
    };
  }, []);

  // --- transport --------------------------------------------------------
  function togglePlay() {
    const engine = getEngine();
    if (playing) {
      engine.pause();
      setPlaying(false);
    } else {
      engine.play();
      setPlaying(true);
    }
  }
  function onSeek(norm: number) {
    const engine = getEngine();
    const sec = norm * duration;
    engine.seek(sec);
    setPosition(sec);
  }
  function changeOutputMode(mode: OutputMode) {
    setOutputMode(mode);
    getEngine().setOutputMode(mode);
  }
  function changeMasterVol(v: number) {
    setMasterVol(v);
    getEngine().setMasterVolume(v);
  }
  function setBonusWet(name: FxName, v: number) {
    setBonusFx((f) => ({ ...f, [name]: v }));
    getEngine().setBonusFxWet(name, v);
  }

  async function exportProcessedVocal() {
    const engine = engineRef.current;
    const vocals = engine?.vocalsBuffer;
    if (!vocals) return;
    setRendering(true);
    try {
      const wav = await renderVocalToWav(vocals, params);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(wav); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      a.download = `${trackName || "voix"}-vocoder.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      setMsg((e as Error).message || "Échec de l'export");
    } finally {
      setRendering(false);
    }
  }

  // AI lyrics transcription (Groq Whisper) — transcribes the isolated vocal
  // stem, both as a lyrics feature and a quick sanity check of isolation
  // quality (garbled text usually means residual instrumental bleed).
  async function transcribeLyrics() {
    const blob = vocalsBlobRef.current;
    if (!blob) return;
    setLyricsLoading(true);
    setLyricsError(null);
    try {
      const bytes = await blob.arrayBuffer();
      const r = await fetch("/api/voice/transcribe", {
        method: "POST",
        headers: { "x-audio-type": blob.type || "audio/mpeg" },
        body: bytes,
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error);
      setLyrics(j.segments ?? []);
    } catch (e) {
      setLyricsError((e as Error).message || "Échec de la transcription");
    } finally {
      setLyricsLoading(false);
    }
  }

  function seekTo(sec: number) {
    getEngine().seek(sec);
    setPosition(sec);
  }

  const carrierOptions: { v: CarrierType; label: string }[] = [
    { v: "synth", label: "Synthé (accord)" },
    { v: "noise", label: "Bruit (chuchoté)" },
    { v: "instrumental", label: "Instrumental" },
  ];
  const harmonizeOptions: { v: HarmonizeMode; label: string }[] = [
    { v: "off", label: "Off" },
    { v: "third", label: "+ Tierce" },
    { v: "fifth", label: "+ Quinte" },
    { v: "octave", label: "+ Octave" },
    { v: "choir", label: "Chœur virtuel" },
  ];

  const busy = phase === "fetching" || phase === "separating" || phase === "decoding";
  const lcdMessage = trackName || (phase === "idle" ? "PRÊT — CHOISIR UNE SOURCE" : msg || "…");

  return (
    <div className="flex min-h-screen w-full items-start justify-center p-3">
      <div className="hw-panel w-full max-w-5xl overflow-hidden">
        {/* ============ CONTROL SURFACE (gunmetal) ============ */}
        <div className="border-b border-line">
          <div className="hw-plate mb-3 flex flex-wrap items-center gap-3 px-3 py-2">
            <h1 className="text-[18px] font-bold">Voix et vocodeur</h1>

            {/* fluorescent LCD status readout */}
            <div className="hw-screen flex min-w-[180px] flex-1 items-center gap-2 px-3 py-1.5">
              <span className="hw-lamp" data-on={playing || busy || undefined} />
              <span className="truncate text-[12px] font-bold">
                {lcdMessage}
              </span>
            </div>

            <Link
              href="/"
              className="hw-btn inline-flex shrink-0 items-center px-3"
            >
              Retour à DJSynth
            </Link>
          </div>

          {/* ---------- source module ---------- */}
          <div className="hw-group p-2.5">
            <div className="mb-2 flex gap-1.5">
              <button className={`hw-btn flex-1 ${tab === "search" ? "hw-btn-on" : ""}`} onClick={() => setTab("search")} aria-pressed={tab === "search"}>
                Recherche YouTube
              </button>
              <button className={`hw-btn flex-1 ${tab === "upload" ? "hw-btn-on" : ""}`} onClick={() => setTab("upload")} aria-pressed={tab === "upload"}>
                Importer MP3
              </button>
              <button className={`hw-btn flex-1 ${tab === "vocals" ? "hw-btn-on" : ""}`} onClick={() => setTab("vocals")} aria-pressed={tab === "vocals"}>
                Voix déjà isolée
              </button>
            </div>

            {tab === "search" ? (
              <div className="flex flex-col gap-2">
                <SourcePick />
                <div className="flex gap-1.5">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && doSearch()}
                    placeholder="Titre, artiste…"
                    aria-label="Titre ou artiste à chercher"
                    className="prep-input min-w-0 flex-1 px-2"
                  />
                  <button onClick={doSearch} disabled={searching} className="hw-btn px-3">
                    {searching ? "…" : "Chercher"}
                  </button>
                </div>
                {results.length > 0 && (
                  <div className="flex max-h-56 flex-col gap-1 overflow-y-auto hw-well p-1">
                    {results.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => pickTrack(t)}
                        disabled={busy}
                        className="prep-row flex items-center gap-2 px-2 py-1.5 text-left"
                      >
                        {t.artwork && <img loading="lazy" decoding="async" referrerPolicy="no-referrer" src={t.artwork} alt="" className="h-8 w-8 rounded-sm object-cover" />}
                        <span className="flex-1 truncate">{t.title}</span>
                        <span >{fmtTime(t.duration)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : tab === "upload" ? (
              <div>
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className="hw-go px-3"
                 
                >
                  Choisir un fichier audio
                </button>
                <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={onFile} />
              </div>
            ) : (
              <div>
                <button
                  onClick={() => vocalsFileRef.current?.click()}
                  disabled={busy}
                  className="hw-go px-3"
                 
                >
                  Choisir un fichier voix
                </button>
                <input ref={vocalsFileRef} type="file" accept="audio/*" className="hidden" onChange={onVocalsFile} />
                <p className="mt-1.5 text-[12px] text-soft">
                  Passe directement au rack — pas de séparation Demucs, ni de limite de durée. Les modes Instru, Mix et Original ne s&apos;appliquent pas.
                </p>
              </div>
            )}

            {/* separation quality toggles (n/a for a direct vocal import) */}
            {tab !== "vocals" && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line pt-2">
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as "htdemucs_ft" | "htdemucs" | "fission")}
                disabled={phase === "separating" || phase === "decoding"}
                className="hw-btn px-2 font-mono"
               
              >
                {Object.entries(MODEL_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              {[
                { label: "Débruitage", checked: denoise, set: setDenoise },
                { label: "Ultra", checked: ultra, set: setUltra },
                { label: "WAV", checked: lossless, set: setLossless },
              ].map((t) => (
                <button
                  key={t.label}
                  onClick={() => t.set((v: boolean) => !v)}
                  className={`hw-btn px-2 ${t.checked ? "hw-btn-on" : ""}`}
                  aria-pressed={t.checked}
                >
                  {t.label}
                </button>
              ))}
            </div>
            )}

            {phase !== "idle" && (
              <div className="mt-2 flex flex-col gap-1">
                <p className="text-[12px] text-soft">{msg}</p>
                {(phase === "separating" || phase === "fetching") && (
                  <div className="flex h-2 w-full gap-[2px] overflow-hidden hw-well p-[2px]">
                    {Array.from({ length: 24 }).map((_, i) => {
                      const pct = phase === "fetching" ? 40 : Math.max(4, progress ?? 4);
                      const lit = i / 24 < pct / 100;
                      return (
                        <div
                          key={i}
                          className="flex-1 rounded-[1px]"
                          style={{
                            background: lit ? "var(--sk-led)" : "var(--sk-lane)",
                                                        opacity: phase === "fetching" ? 0.5 : 1 }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ============ LOWER BAY (dark) ============ */}
        <div className="flex flex-col gap-3 p-3" style={{ background: "var(--sk-front)" }}>
          {phase === "ready" && (
            <>
              {/* ---------- transport module ---------- */}
              <div className="hw-group p-2.5">
                <h4 className="hw-cap mb-1.5">Transport</h4>
                <div className="hw-screen p-1.5">
                  <Waveform peaks={peaks} progress={duration ? position / duration : 0} cue={0} color={LAMP} onSeek={onSeek} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button onClick={togglePlay} className={`hw-btn px-4 ${playing ? "hw-btn-on" : ""}`} aria-pressed={playing}>
                    {playing ? <><Glyph k="pause" /> Pause</> : "Lecture"}
                  </button>
                  <span className="font-mono text-[10px]" style={{ color: "var(--sk-soft)" }}>
                    {fmtTime(position)} / {fmtTime(duration)}
                  </span>
                  <div className="flex flex-1 flex-wrap justify-end gap-1">
                    {(vocalsOnly ? (["vocals"] as OutputMode[]) : (["vocals", "instrumental", "mix", "original"] as OutputMode[])).map((m) => (
                      <button
                        key={m}
                        onClick={() => changeOutputMode(m)}
                        className={`hw-btn px-2.5 ${outputMode === m ? "hw-btn-on" : ""}`}
                        aria-pressed={outputMode === m}
                      >
                        {m === "vocals" ? "Voix" : m === "instrumental" ? "Instru" : m === "mix" ? "Mix" : "Original"}
                      </button>
                    ))}
                  </div>
                  <Knob label="Master" value={masterVol} min={0} max={1} defaultValue={0.9} onChange={changeMasterVol} size={40} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {vocalsBlobUrl && (
                    <a
                      href={vocalsBlobUrl}
                      download={`${trackName || "voix"}.${lossless ? "wav" : "mp3"}`}
                      className="rounded-sm px-3 py-1.5 text-[10px] font-bold"
                    >
                      Télécharger la voix isolée
                    </a>
                  )}
                  <button
                    onClick={exportProcessedVocal}
                    disabled={rendering}
                    className="hw-btn px-3"
                   
                  >
                    {rendering ? "Rendu…" : "Exporter la voix + effets (WAV)"}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ---------- vocoder rack — always open, even before separation, so ---------- */}
          {/* settings can be dialed in ahead of time (params apply once a track loads) */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {/* PITCH / ROBOT */}
                <div className="hw-group p-2.5">
                  <h4 className="hw-cap mb-1.5">Pitch</h4>
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex gap-2">
                      <Knob
                        label="Semitones"
                        value={params.pitchSemis}
                        min={-12}
                        max={12}
                        defaultValue={0}
                        onChange={(v) => setParam("pitchSemis", v)}
                        format={(v) => v.toFixed(0)}
                      />
                      <div title="Décale le timbre (formants) indépendamment du pitch — utilisé pour la conversion de voix.">
                        <Knob
                          label="Formant"
                          value={params.formantShift}
                          min={-12}
                          max={12}
                          defaultValue={0}
                          onChange={(v) => setParam("formantShift", Math.round(v))}
                          format={(v) => v.toFixed(0)}
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => setParam("robotOn", !params.robotOn)}
                      className={`hw-btn w-full px-2 ${params.robotOn ? "hw-btn-on" : ""}`}
                      aria-pressed={params.robotOn}
                    >
                      Robot (quantifié)
                    </button>
                    <button
                      onClick={() => setParam("formantLock", !params.formantLock)}
                      title="Approximatif : passe par un vocodeur interne pour garder le grain de voix d'origine — pas une correction de formants studio."
                      className={`hw-btn w-full px-2 ${params.formantLock ? "hw-btn-on" : ""}`}
                      aria-pressed={params.formantLock}
                    >
                      Formants gardés (approx.)
                    </button>
                    <div className="grid w-full grid-cols-2 gap-1">
                      <button
                        onClick={() => applyPreset(FEMALE_VOICE_PRESET)}
                        title="Pitch +4, Formant +3 — timbre voix féminine, garde le pitch juste (pas de robot/quantification)"
                        className="hw-btn px-1.5"
                       
                      >
                        Féminine
                      </button>
                      <button
                        onClick={() => applyPreset(MALE_VOICE_PRESET)}
                        title="Pitch -4, Formant -3 — timbre voix masculine, garde le pitch juste (pas de robot/quantification)"
                        className="hw-btn px-1.5"
                       
                      >
                        Masculine
                      </button>
                      <button
                        onClick={() => applyPreset(CELESTIAL_CHOIR_PRESET)}
                        title="Chœur virtuel + drone synthé en fond (mix partiel), reverb/delay/chorus grand ouverts — pitch et formants intacts, la voix reste juste."
                        className="hw-btn px-1.5"
                       
                      >
                        Céleste
                      </button>
                      <button
                        onClick={() => applyPreset(DEMON_VOICE_PRESET)}
                        title="Pitch -7, Formant -6, saturation + EQ sombre + reverb — voix grave et rauque"
                        className="hw-btn px-1.5"
                       
                      >
                        Démoniaque
                      </button>
                      <button
                        onClick={() => applyPreset(CHIPMUNK_VOICE_PRESET)}
                        title="Pitch +7, Formant +6, robot quantifié — voix aiguë façon 'tamia'"
                        className="hw-btn col-span-2 px-1.5"
                       
                      >
                        Chipmunk
                      </button>
                    </div>
                    <select
                      value={params.harmonize}
                      onChange={(e) => setParam("harmonize", e.target.value as HarmonizeMode)}
                      className="hw-btn w-full px-2"
                    >
                      {harmonizeOptions.map((o) => (
                        <option key={o.v} value={o.v}>
                          Harmonie : {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* VOCODER */}
                <div className="hw-group p-2.5">
                  <h4 className="hw-cap mb-1.5">Vocodeur</h4>
                  <div className="flex flex-col items-center gap-2">
                    <button
                      onClick={() => setParam("vocoderOn", !params.vocoderOn)}
                      className={`hw-btn w-full px-2 ${params.vocoderOn ? "hw-btn-on" : ""}`}
                      aria-pressed={params.vocoderOn}
                    >
                      {params.vocoderOn ? "On" : "Off"}
                    </button>
                    <Knob label="Mix" value={params.vocoderMix} min={0} max={1} defaultValue={1} onChange={(v) => setParam("vocoderMix", v)} />
                    <select
                      value={params.carrier}
                      onChange={(e) => setParam("carrier", e.target.value as CarrierType)}
                      className="hw-btn w-full px-2"
                    >
                      {carrierOptions.map((o) => (
                        <option key={o.v} value={o.v}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {params.carrier === "synth" && (
                      <>
                        <Knob
                          label="Note"
                          value={params.carrierNote}
                          min={24}
                          max={72}
                          defaultValue={45}
                          onChange={(v) => setParam("carrierNote", Math.round(v))}
                          format={(v) => v.toFixed(0)}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* EQ / DE-ESS */}
                <div className="hw-group p-2.5">
                  <h4 className="hw-cap mb-1.5">EQ · De-ess</h4>
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex gap-2">
                      <Knob label="Low" value={params.eqLow} min={-12} max={12} defaultValue={0} onChange={(v) => setParam("eqLow", v)} size={40} />
                      <Knob label="Mid" value={params.eqMid} min={-12} max={12} defaultValue={0} onChange={(v) => setParam("eqMid", v)} size={40} />
                      <Knob label="High" value={params.eqHigh} min={-12} max={12} defaultValue={0} onChange={(v) => setParam("eqHigh", v)} size={40} />
                    </div>
                    <div className="flex gap-2">
                      <Knob label="De-ess" value={params.deess} min={0} max={18} defaultValue={0} onChange={(v) => setParam("deess", v)} />
                      <Knob
                        label="Sature"
                        value={params.saturation}
                        min={0}
                        max={1}
                        defaultValue={0}
                        onChange={(v) => setParam("saturation", v)}
                        format={(v) => Math.round(v * 100).toString()}
                      />
                    </div>
                  </div>
                </div>

                {/* REVERB / DELAY + bonus FX */}
                <div className="hw-group p-2.5">
                  <h4 className="hw-cap mb-1.5">Espace</h4>
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex gap-2">
                      <Knob label="Reverb" value={params.reverbWet} min={0} max={1} defaultValue={0} onChange={(v) => setParam("reverbWet", v)} size={40} />
                      <Knob label="Delay" value={params.delayWet} min={0} max={1} defaultValue={0} onChange={(v) => setParam("delayWet", v)} size={40} />
                      <Knob label="Chorus" value={params.chorusWet} min={0} max={1} defaultValue={0} onChange={(v) => setParam("chorusWet", v)} size={40} />
                    </div>
                    <div className="grid w-full grid-cols-2 gap-1">
                      {FX_LIST.filter((f) => f.id !== "reverb" && f.id !== "echo" && !f.trigger).map((f) => (
                        <div key={f.id} className="flex flex-col items-center gap-1">
                          <Knob
                            label={f.label}
                            value={bonusFx[f.id]}
                            min={0}
                            max={1}
                            defaultValue={0}
                            onChange={(v) => setBonusWet(f.id, v)}
                            size={34}
                            color={f.color}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

          {params.carrier === "synth" && (
            <div className="hw-group p-2.5">
              <h4 className="hw-cap mb-1.5">Clavier — note du carrier</h4>
              <MiniKeyboard value={params.carrierNote} onChange={(n) => setParam("carrierNote", n)} heightClass="h-24 sm:h-32" />
            </div>
          )}

          {phase === "ready" && (
            <>
              {/* ---------- lyrics (AI transcription) — teleprompter LCD ---------- */}
              <div className="hw-group p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <h4 className="hw-cap mb-1.5">Paroles (IA — Groq Whisper)</h4>
                  <button
                    onClick={transcribeLyrics}
                    disabled={lyricsLoading}
                    className="hw-btn px-3"
                   
                  >
                    {lyricsLoading ? "Transcription…" : lyrics ? "Retranscrire" : "Transcrire les paroles"}
                  </button>
                </div>
                {lyricsError && <p className="text-[10px] text-bad">{lyricsError}</p>}
                {lyrics && lyrics.length > 0 && (
                  <>
                    <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto hw-screen p-2">
                      {lyrics.map((seg, i) => (
                        <button
                          key={i}
                          onClick={() => seekTo(seg.start)}
                          className="flex gap-2 rounded-sm px-1.5 py-1 text-left text-[11px] hover:brightness-125"
                          style={{
                            background: position >= seg.start && position < seg.end ? "color-mix(in oklab, var(--sk-led) 22%, transparent)" : "transparent",
                            color: position >= seg.start && position < seg.end ? "var(--sk-ink)" : "var(--sk-soft)" }}
                        >
                          <span className="shrink-0" >{fmtTime(seg.start)}</span>
                          <span className="truncate">{seg.text}</span>
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => downloadText(`${trackName || "paroles"}.srt`, segmentsToSrt(lyrics))}
                        className="hw-btn px-3"
                       
                      >
                        Fichier .srt
                      </button>
                      <button
                        onClick={() => downloadText(`${trackName || "paroles"}.txt`, lyrics.map((s) => s.text).join("\n"))}
                        className="hw-btn px-3"
                       
                      >
                        Fichier .txt
                      </button>
                    </div>
                  </>
                )}
                {lyrics && lyrics.length === 0 && !lyricsLoading && (
                  <p className="text-[12px] text-soft">Aucune parole détectée (voix trop faible/instrumentale ?).</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
