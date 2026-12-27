"use client";
import { useEffect, useRef, useState } from "react";
import type { Visualizer } from "butterchurn";
import type { DJEngine } from "@/lib/audio/engine";
import { deckOf, leadSide } from "@/lib/audio/copilot";
import { beatOf } from "@/lib/duoMath";
import { DropSpotter, nextOf } from "@/lib/vjMath";
import { HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./github.css";

const KEY = "djsynth.vj.v1";
const EVERY = [[16, "4 mesures"], [32, "8 mesures"], [64, "16 mesures"], [0, "Jamais"]] as const;
const SIZES = [[854, 480, "Légère"], [1280, 720, "HD"], [1920, 1080, "Full HD"]] as const;
interface Saved { every: number; drop: boolean; titles: boolean; size: number; likes: string[]; never: string[]; only: boolean }
const DEFAULT: Saved = { every: 32, drop: true, titles: true, size: 1, likes: [], never: [], only: false };
const texts = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v) => typeof v === "string") : []);
function load(): Saved {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { every: EVERY.some((e) => e[0] === o.every) ? o.every : 32, drop: o.drop !== false, titles: o.titles !== false, size: SIZES[o.size] ? o.size : 1, likes: texts(o.likes), never: texts(o.never), only: o.only === true };
  } catch { return DEFAULT; }
}
// a file or a library bundled the old way hides behind one or two "default"
const inner = <T,>(m: unknown, has: string): T => { let x = m as Record<string, unknown>; while (x && !(has in x) && x.default) x = x.default as Record<string, unknown>; return x as T; };
interface Stage { canvas: HTMLCanvasElement; viz: Visualizer; presets: Record<string, object>; names: string[]; now: string; past: string[] }

function dress(w: Window, picture: MediaStream): void {
  const v = w.document.createElement("video");
  w.document.title = "DJ-AVA : écran VJ"; w.document.body.style.cssText = "margin:0;background:#000;overflow:hidden;cursor:none";
  v.style.cssText = "width:100vw;height:100vh;object-fit:cover"; v.muted = true; v.autoplay = true; v.srcObject = picture;
  v.ondblclick = () => { if (w.document.fullscreenElement) void w.document.exitFullscreen(); else void w.document.documentElement.requestFullscreen(); };
  w.document.body.replaceChildren(v); void v.play().catch(() => {});
}

export function VjPanel({ engine }: { engine: DJEngine }) {
  const box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), out = useRef<Window | null>(null), film = useRef<MediaRecorder | null>(null);
  const [set, setSet] = useState(load), live = useRef(set);
  const [names, setNames] = useState<string[]>([]);
  const [now, setNow] = useState("");
  const [message, setMessage] = useState("Je charge les images…");
  const [filming, setFilming] = useState(false);
  const [screen, setScreen] = useState(false);
  const [words, setWords] = useState("");
  const put = (o: Partial<Saved>) => { const s = { ...set, ...o }; setSet(s); live.current = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
  const show = (name: string, blend: number) => { const s = stage.current; if (!s || !s.presets[name]) return; s.viz.loadPreset(s.presets[name], blend); s.now = name; s.past = [...s.past.slice(-40), name]; setNow(name); };
  const next = (blend: number) => { const s = stage.current, c = live.current; if (!s) return; const n = nextOf(s.names, s.past, c.never, c.only ? c.likes : null); if (n) show(n, blend); };
  const change = useRef(next);
  useEffect(() => { change.current = next; });

  useEffect(() => {
    let dead = false, raf = 0, seen = true, step = -1, title = "", since = performance.now(), drawn = 0;
    const host = box.current!, canvas = document.createElement("canvas"), drop = new DropSpotter(), bins = new Uint8Array(engine.meterTap.frequencyBinCount);
    const eye = new IntersectionObserver((x) => { seen = x[x.length - 1].isIntersecting; });
    eye.observe(host);
    const [w, h] = SIZES[live.current.size]; canvas.width = w; canvas.height = h;
    canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "Images animées par la musique");
    void (async () => {
      try {
        const [a, b] = await Promise.all([import("butterchurn"), import("butterchurn-presets")]);
        if (dead) return;
        const presets = inner<{ getPresets(): Record<string, object> }>(b, "getPresets").getPresets();
        const viz = inner<typeof a.default>(a, "createVisualizer").createVisualizer(engine.ctx, canvas, { width: w, height: h, pixelRatio: 1 });
        viz.connectAudio(engine.studioInsert.output);
        host.prepend(canvas);
        stage.current = { canvas, viz, presets, names: Object.keys(presets), now: "", past: [] };
        setNames(stage.current.names); setMessage("");
        change.current(0);
      } catch (e) { console.warn("vj", e); if (!dead) setMessage("Cet écran demande WebGL 2, que cet appareil ne donne pas."); return; }
      const frame = (t: number) => {
        raf = requestAnimationFrame(frame);
        const s = stage.current, c = live.current, away = !!out.current && !out.current.closed;
        if (!s || t - drawn < 15) return;
        if (out.current?.closed) { out.current = null; setScreen(false); }
        if (!away && !film.current && (!seen || document.hidden)) return; // nobody looks: nothing to draw
        drawn = t;
        const d = deckOf(engine, leadSide(engine));
        engine.meterTap.getByteFrequencyData(bins);
        const hit = drop.feed((bins[1] + bins[2] + bins[3]) / 765, t / 1000), at = d.playing && d.bpm && c.every ? Math.floor(beatOf(d) / c.every) : -1;
        if ((c.drop && hit) || (at >= 0 && step >= 0 && at !== step) || (at < 0 && c.every && t - since > 30000)) { change.current(hit ? 0 : 2.5); since = t; }
        step = at;
        if (d.playing && d.name && d.name !== title) { title = d.name; if (c.titles) s.viz.launchSongTitleAnim(title); }
        s.viz.render();
      };
      raf = requestAnimationFrame(frame);
    })();
    return () => {
      dead = true; cancelAnimationFrame(raf); eye.disconnect();
      if (film.current?.state === "recording") film.current.stop();
      out.current?.close(); out.current = null;
      const s = stage.current; stage.current = null;
      if (s) { try { s.viz.disconnectAudio(engine.studioInsert.output); } catch { /* already gone */ } canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); }
    };
  }, [engine]);

  const resize = (i: number) => { const s = stage.current, [w, h] = SIZES[i]; put({ size: i }); if (s) { s.canvas.width = w; s.canvas.height = h; s.viz.setRendererSize(w, h); } };
  // a second window, for the projector: it shows the same picture
  const project = () => {
    if (out.current && !out.current.closed) { out.current.close(); out.current = null; setScreen(false); return; }
    const s = stage.current, w = s && window.open("", "djava-vj", "width=1280,height=720");
    if (!s || !w) { setMessage("La fenêtre a été bloquée : autorise les fenêtres pour DJSynth, ou utilise le plein écran."); return; }
    dress(w, s.canvas.captureStream());
    out.current = w; setScreen(true); setMessage("Glisse la nouvelle fenêtre sur le projecteur, puis double-clique dessus.");
  };
  const shoot = () => {
    if (film.current) { film.current.stop(); return; }
    const s = stage.current;
    if (!s) return;
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x));
    const pic = s.canvas.captureStream(30), r = new MediaRecorder(new MediaStream([...pic.getVideoTracks(), ...engine.backgroundAudioStream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 8_000_000 }), bits: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
    r.onstop = () => {
      film.current = null; setFilming(false); pic.getTracks().forEach((t) => t.stop());
      const a = document.createElement("a"), url = URL.createObjectURL(new Blob(bits, { type: r.mimeType }));
      a.href = url; a.download = `vj-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${r.mimeType.includes("mp4") ? "mp4" : "webm"}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };
    r.start(1000); film.current = r; setFilming(true);
  };
  const liked = set.likes.includes(now), flip = (k: "likes" | "never") => put({ [k]: set[k].includes(now) ? set[k].filter((x) => x !== now) : [...set[k], now] });
  return (
    <HwFrame label="Écran VJ">
      <HwTop title="Écran VJ"><span className="text-[12px] text-ink">Les images de MilkDrop, conduites par ton mix</span></HwTop>
      <div ref={box} className="vj-screen">{names.length === 0 ? <p>{message}</p> : null}</div>
      <div className="flex flex-wrap items-center gap-2">
        <HwButton label="Image suivante" disabled={!names.length} onClick={() => next(1.5)} />
        <HwButton label="Plein écran" disabled={!names.length} onClick={() => void box.current?.requestFullscreen()} />
        <HwButton label={screen ? "Fermer la fenêtre" : "Sur le projecteur"} on={screen} disabled={!names.length} title="Ouvre les images dans une deuxième fenêtre" onClick={project} />
        <HwButton label={filming ? "Arrêter et garder" : "Filmer"} on={filming} color="oklch(0.7 0.2 25)" disabled={!names.length} title="Enregistre les images et le son du mix dans une vidéo" onClick={shoot} />
        <label className="vj-pick"><span>Image</span>
          <select className="hw-btn px-2" value={now} disabled={!names.length} onChange={(e) => show(e.target.value, 1)}>{names.map((n) => <option key={n} value={n}>{`${set.likes.includes(n) ? "Aimée : " : set.never.includes(n) ? "Écartée : " : ""}${n}`}</option>)}</select>
        </label>
        <HwButton label="J'aime" on={liked} disabled={!now} onClick={() => flip("likes")} />
        <HwButton label="Ne plus montrer" on={set.never.includes(now)} color="oklch(0.7 0.2 25)" disabled={!now} title="Pour une image qui clignote trop ou qui ne plaît pas" onClick={() => { const off = !set.never.includes(now); flip("never"); if (off) next(1); }} />
      </div>
      <div role="status" className="min-h-[18px] text-[12px] text-led">{names.length ? message : ""}</div>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
        <HwGroup title="Changer d'image" note="Compté sur le morceau qu'on entend.">{EVERY.map(([v, name]) => <HwButton key={v} label={name} on={set.every === v} onClick={() => put({ every: v })} />)}</HwGroup>
        <HwGroup title="Aussi"><HwButton label="Au moment du drop" on={set.drop} title="Quand la basse revient d'un coup" onClick={() => put({ drop: !set.drop })} /><HwButton label="Seulement mes images" on={set.only} disabled={!set.likes.length} onClick={() => put({ only: !set.only })} /></HwGroup>
        <HwGroup title="Écrire dans l'image">
          <form className="vj-words" onSubmit={(e) => { e.preventDefault(); if (words.trim()) stage.current?.viz.launchSongTitleAnim(words.trim()); }}><input className="prep-input px-2" value={words} maxLength={60} onChange={(e) => setWords(e.target.value)} placeholder="Joyeux anniversaire" aria-label="Texte à afficher" /><HwButton label="Afficher" disabled={!words.trim()} onClick={() => stage.current?.viz.launchSongTitleAnim(words.trim())} /></form>
          <HwButton label="Titre du morceau" on={set.titles} onClick={() => put({ titles: !set.titles })} />
        </HwGroup>
        <HwGroup title="Qualité" note="Plus grand demande plus à la carte graphique.">{SIZES.map(([, , name], i) => <HwButton key={name} label={name} on={set.size === i} disabled={filming} onClick={() => resize(i)} />)}</HwGroup>
      </div>
    </HwFrame>
  );
}
