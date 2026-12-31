"use client";
import { useEffect, useRef, useState } from "react";
import type { Visualizer } from "butterchurn";
import type { DJEngine } from "@/lib/audio/engine";
import { deckOf, leadSide } from "@/lib/audio/copilot";
import { beatOf } from "@/lib/duoMath";
import { splitTitle } from "@/lib/trackTitle";
import { familyOf, nextOf, type Family } from "@/lib/vjMath";
import { PALETTES, SCENES, Scenes } from "@/lib/vjScenes";
import { Sense } from "@/lib/vjSense";
import { drawWords, TYPES, type TypeId } from "@/lib/vjType";
import { HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./github.css";

const KEY = "djsynth.vj.v1";
const EVERY = [[16, "4 mesures"], [32, "8 mesures"], [64, "16 mesures"], [0, "Jamais"]] as const;
const SIZES = [[854, 480, "Légère"], [1280, 720, "HD"], [1920, 1080, "Full HD"]] as const;
const FAMILIES = [["auto", "Suit la musique"], ["zen", "Zen"], ["groove", "Groove"], ["peak", "Pleine énergie"]] as const;
const LOOKS = [["scenes", "Modernes"], ["milk", "MilkDrop"], ["both", "Les deux"]] as const;
const SHOWS = [["start", "Au début du titre"], ["always", "Toujours"], ["never", "Jamais"]] as const;
const SCENE = "AVA · "; // how a scene of lib/vjScenes.ts is named in the list, beside the MilkDrop presets
const sceneOf = (name: string) => (name.startsWith(SCENE) ? SCENES.find((x) => SCENE + x.name === name) : undefined);
interface Saved { every: number; drop: boolean; show: (typeof SHOWS)[number][0]; info: boolean; type: TypeId | "auto"; family: (typeof FAMILIES)[number][0]; look: (typeof LOOKS)[number][0]; palette: string; size: number; likes: string[]; never: string[]; only: boolean }
const DEFAULT: Saved = { every: 32, drop: true, show: "start", info: true, type: "points", family: "auto", look: "both", palette: "auto", size: 1, likes: [], never: [], only: false };
const texts = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v) => typeof v === "string") : []);
const oneOf = <T extends string>(x: unknown, list: readonly (readonly [T, ...unknown[]])[], usual: T): T => list.find(([k]) => k === x)?.[0] ?? usual;
function load(): Saved {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { every: EVERY.some((e) => e[0] === o.every) ? o.every : 32, drop: o.drop !== false, show: oneOf(o.show, SHOWS, o.titles === false ? "never" : "start"), info: o.info !== false, type: o.type === "auto" || TYPES.some((x) => x.id === o.type) ? o.type : "points", family: oneOf(o.family, FAMILIES, "auto"), look: oneOf(o.look, LOOKS, "both"), palette: PALETTES.some((x) => x.id === o.palette) ? o.palette : "auto", size: SIZES[o.size] ? o.size : 1, likes: texts(o.likes), never: texts(o.never), only: o.only === true };
  } catch { return DEFAULT; }
}
// a file or a library bundled the old way hides behind one or two "default"
const inner = <T,>(m: unknown, has: string): T => { let x = m as Record<string, unknown>; while (x && !(has in x) && x.default) x = x.default as Record<string, unknown>; return x as T; };
interface Milk { canvas: HTMLCanvasElement; viz: Visualizer; presets: Record<string, object> }
// three canvases: the scenes and MilkDrop each draw on their own, `view` puts them together with the words. It is the one shown, sent to the projector and filmed
interface Stage { view: HTMLCanvasElement; g: CanvasRenderingContext2D; glc: HTMLCanvasElement; scenes: Scenes; milk: Milk | null; names: string[]; now: string; was: string; at: number; blend: number; pal: number; past: string[]; words: { title: string; artist: string; own: boolean; at: number } | null }
const css = (c: readonly number[], up = 1) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, Math.pow(Math.max(0, v), 1 / 2.2) * up))).join(" ")})`;
const TYPE_OF: Record<Family, TypeId> = { zen: "zen", groove: "points", peak: "bandes" };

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
  const [message, setMessage] = useState("Je prépare les images…");
  const [filming, setFilming] = useState(false);
  const [screen, setScreen] = useState(false);
  const [words, setWords] = useState("");
  const [felt, setFelt] = useState<{ family: Family; bpm: number; energy: number }>({ family: "groove", bpm: 0, energy: 0 });
  const mood = useRef<Family>("groove");
  const put = (o: Partial<Saved>) => { const s = { ...set, ...o }; setSet(s); live.current = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
  const show = (name: string, blend: number) => {
    const s = stage.current, scene = sceneOf(name); if (!s || (!scene && !s.milk?.presets[name])) return;
    const same = !!sceneOf(s.now) === !!scene; // two scenes, or two presets, blend by themselves
    const chosen = PALETTES.findIndex((x) => x.id === live.current.palette);
    s.pal = chosen >= 0 ? chosen : (s.pal + 1 + Math.floor(Math.random() * (PALETTES.length - 1))) % PALETTES.length;
    if (scene) { try { s.scenes.show(scene.id, s.pal); } catch (e) { console.warn("vj", e); return; } } else s.milk!.viz.loadPreset(s.milk!.presets[name], same ? blend : 0);
    s.was = same ? "" : s.now; s.now = name; s.at = performance.now(); s.blend = blend; s.past = [...s.past.slice(-40), name]; setNow(name);
  };
  const next = (blend: number) => {
    const s = stage.current, c = live.current; if (!s) return;
    const fam = c.family === "auto" ? mood.current : c.family, zen = fam === "zen";
    const mine = s.names.filter((n) => { const x = sceneOf(n); return x ? c.look !== "milk" && x.mood === fam : c.look === "milk" || (c.look === "both" && !zen); });
    // both kinds: one time in two each, whatever their number
    const scenes = mine.filter((n) => sceneOf(n)), milk = mine.filter((n) => !sceneOf(n)), pool = scenes.length && milk.length ? (Math.random() < 0.5 ? scenes : milk) : mine;
    const n = nextOf(c.only ? s.names : pool, s.past, c.never, c.only ? c.likes : null) ?? nextOf(s.names, s.past, c.never, null); if (n) show(n, blend);
  };
  const write = (title: string, artist = "", own = false) => { const s = stage.current; if (s) s.words = { title, artist, own, at: performance.now() }; };
  const change = useRef(next), loadMilk = useRef<() => void>(() => {});
  useEffect(() => { change.current = next; });

  useEffect(() => {
    let dead = false, raf = 0, seen = true, step = -1, title = "", since = performance.now(), drawn = 0, told = 0, asked = false;
    const host = box.current!, view = document.createElement("canvas"), glc = document.createElement("canvas"), sense = new Sense(), bins = new Uint8Array(engine.meterTap.frequencyBinCount);
    const eye = new IntersectionObserver((x) => { seen = x[x.length - 1].isIntersecting; });
    eye.observe(host);
    const [w, h] = SIZES[live.current.size]; for (const c of [view, glc]) { c.width = w; c.height = h; }
    view.setAttribute("role", "img"); view.setAttribute("aria-label", "Images animées par la musique");
    const gl = glc.getContext("webgl2", { alpha: false, antialias: false }), g = view.getContext("2d", { alpha: false });
    const start = () => {
      if (!gl || !g) { setMessage("Cet écran demande WebGL 2, que cet appareil ne donne pas."); return; }
      stage.current = { view, g, glc, scenes: new Scenes(gl), milk: null, names: SCENES.map((x) => SCENE + x.name), now: "", was: "", at: 0, blend: 0, pal: 0, past: [], words: null };
      host.prepend(view); setNames(stage.current.names); setMessage("");
      change.current(0);
      if (live.current.look !== "scenes") loadMilk.current();
      raf = requestAnimationFrame(frame);
    };
    // MilkDrop and its packs are heavy: they arrive after the first picture, and only when they are wanted
    loadMilk.current = () => {
      if (asked) return;
      asked = true;
      void (async () => {
        try {
          const [a, ...packs] = await Promise.all([import("butterchurn"), import("butterchurn-presets"), import("butterchurn-presets/lib/butterchurnPresetsExtra.min.js"), import("butterchurn-presets/lib/butterchurnPresetsExtra2.min.js"), import("butterchurn-presets/lib/butterchurnPresetsMD1.min.js")]);
          const s = stage.current; if (dead || !s) return;
          const canvas = document.createElement("canvas"), presets: Record<string, object> = Object.assign({}, ...packs.map((p) => inner<{ getPresets(): Record<string, object> }>(p, "getPresets").getPresets()));
          canvas.width = view.width; canvas.height = view.height;
          const viz = inner<typeof a.default>(a, "createVisualizer").createVisualizer(engine.ctx, canvas, { width: view.width, height: view.height, pixelRatio: 1 });
          viz.connectAudio(engine.studioInsert.output);
          s.milk = { canvas, viz, presets }; s.names = [...s.names, ...Object.keys(presets).sort((x, y) => x.localeCompare(y))]; setNames(s.names);
          if (live.current.look === "milk") change.current(1);
        } catch (e) { asked = false; console.warn("vj", e); if (!dead) setMessage("Les images MilkDrop n'ont pas pu être chargées ; les scènes modernes restent là."); }
      })();
    };
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const s = stage.current, c = live.current, away = !!out.current && !out.current.closed;
      if (!s || !g || t - drawn < 15) return;
      if (out.current?.closed) { out.current = null; setScreen(false); }
      if (!away && !film.current && (!seen || document.hidden)) return; // nobody looks: nothing to draw
      drawn = t;
      const d = deckOf(engine, leadSide(engine)), beats = d.playing && d.bpm ? { bpm: d.bpm * d.playRate, beat: beatOf(d) } : null;
      engine.meterTap.getByteFrequencyData(bins);
      const m = sense.feed(bins, engine.ctx.sampleRate, beats, t / 1000), fam = c.family === "auto" ? familyOf(m, mood.current) : c.family, every = fam === "zen" ? c.every * 2 : c.every;
      // the picture changes with the music: on its count of bars, at the drop, and when the mood is another one (at the start of a bar)
      const at = beats && every ? Math.floor(beats.beat / every) : -1, turned = fam !== mood.current && t - since > 8000 && (!beats || m.beat < 0.15 && m.bar < 0.1);
      const slow = fam === "zen" ? 6 : fam === "groove" ? 2.2 : 0.9;
      if (turned || c.family !== "auto") mood.current = fam;
      if (c.drop && m.drop) { mood.current = c.family === "auto" ? "peak" : fam; change.current(0); since = t; }
      else if (turned || (at >= 0 && step >= 0 && at !== step) || (at < 0 && c.every && t - since > 30000)) { change.current(slow); since = t; }
      step = at;
      if (d.playing && d.name && d.name !== title) { title = d.name; const x = splitTitle(title); s.words = { title: x.title, artist: x.artist, own: false, at: t }; }
      // the pictures: the one leaving, then the one coming over it
      const age = (t - s.at) / 1000, k = s.blend > 0 ? Math.min(1, age / s.blend) : 1, ease = k * k * (3 - 2 * k);
      const paint = (name: string, alpha: number) => {
        const scene = sceneOf(name);
        if (scene) s.scenes.draw({ ...m, t: t / 1000, blend: s.was ? 1 : ease }, bins, glc.width, glc.height); else s.milk?.viz.render();
        g.globalAlpha = alpha; g.drawImage(scene ? glc : s.milk?.canvas ?? glc, 0, 0, view.width, view.height); g.globalAlpha = 1;
      };
      if (s.was && k < 1) { paint(s.was, 1); paint(s.now, ease); } else { s.was = ""; paint(s.now, 1); }
      if (s.words && (s.words.own || c.show !== "never")) {
        const x = s.words, sec = (t - x.at) / 1000, hold = c.show === "always" && !x.own ? 1e9 : fam === "zen" ? 16 : 10;
        if (sec < hold) {
          const p = PALETTES[s.pal].c, info = c.info && !x.own, type = c.type === "auto" ? TYPE_OF[fam] : c.type, bpm = info && beats ? Math.round(m.bpm) : 0, key = info ? d.key?.camelot ?? "" : "";
          // the terminal writes tempo and key on lines of its own, the others beside the artist
          const inWords = type === "ordinateur" ? { title: x.title, artist: x.artist, bpm, key } : { title: x.title, artist: [x.artist, bpm && `${bpm} BPM`, key].filter(Boolean).join("  ·  "), bpm: 0, key: "" };
          drawWords(g, view.width, view.height, type, inWords, { t: t / 1000, age: sec, hold, bass: m.bass, hit: m.hit, beat: m.beat, bars: m.bars }, css(p[3], 1.15), css(p[2], 1.3));
        } else s.words = x.own && c.show === "always" && title ? { ...splitTitle(title), own: false, at: t } : null;
      } else if (!s.words && c.show === "always" && title) s.words = { ...splitTitle(title), own: false, at: t };
      if (t - told > 700) { told = t; setFelt({ family: fam, bpm: beats ? Math.round(m.bpm) : 0, energy: m.energy }); }
    };
    const first = setTimeout(start, 0);
    return () => {
      dead = true; clearTimeout(first); cancelAnimationFrame(raf); eye.disconnect();
      if (film.current?.state === "recording") film.current.stop();
      out.current?.close(); out.current = null;
      const s = stage.current; stage.current = null;
      if (s?.milk) { try { s.milk.viz.disconnectAudio(engine.studioInsert.output); } catch { /* already gone */ } s.milk.canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); }
      s?.scenes.dispose(); gl?.getExtension("WEBGL_lose_context")?.loseContext(); view.remove();
    };
  }, [engine]);

  const resize = (i: number) => { const s = stage.current, [w, h] = SIZES[i]; put({ size: i }); if (!s) return; for (const c of [s.view, s.glc, ...(s.milk ? [s.milk.canvas] : [])]) { c.width = w; c.height = h; } s.milk?.viz.setRendererSize(w, h); };
  // a second window, for the projector: it shows the same picture
  const project = () => {
    if (out.current && !out.current.closed) { out.current.close(); out.current = null; setScreen(false); return; }
    const s = stage.current, w = s && window.open("", "djava-vj", "width=1280,height=720");
    if (!s || !w) { setMessage("La fenêtre a été bloquée : autorise les fenêtres pour DJSynth, ou utilise le plein écran."); return; }
    dress(w, s.view.captureStream());
    out.current = w; setScreen(true); setMessage("Glisse la nouvelle fenêtre sur le projecteur, puis double-clique dessus.");
  };
  const shoot = () => {
    if (film.current) { film.current.stop(); return; }
    const s = stage.current;
    if (!s) return;
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x));
    const pic = s.view.captureStream(30), r = new MediaRecorder(new MediaStream([...pic.getVideoTracks(), ...engine.backgroundAudioStream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 8_000_000 }), bits: Blob[] = [];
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
  const again = (o: Partial<Saved>) => { put(o); if (o.look && o.look !== "scenes") loadMilk.current(); next(1); };
  const ready = names.length > 0, scenes = names.filter((n) => sceneOf(n)), milk = names.filter((n) => !sceneOf(n));
  const option = (n: string) => <option key={n} value={n}>{`${set.likes.includes(n) ? "Aimée : " : set.never.includes(n) ? "Écartée : " : ""}${n}`}</option>;
  return (
    <HwFrame label="Écran VJ">
      <HwTop title="Écran VJ"><span className="text-[12px] text-ink" aria-live="off">{felt.bpm ? `${FAMILIES.find(([k]) => k === felt.family)![1]} · ${felt.bpm} BPM · énergie ${Math.round(felt.energy * 100)} %` : "Les images suivent le tempo, la basse et l'énergie de ton mix"}</span></HwTop>
      <div ref={box} className="vj-screen">{ready ? null : <p>{message}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">
        <HwButton label="Image suivante" disabled={!ready} onClick={() => next(1.5)} />
        <HwButton label="Plein écran" disabled={!ready} onClick={() => void box.current?.requestFullscreen()} />
        <HwButton label={screen ? "Fermer la fenêtre" : "Sur le projecteur"} on={screen} disabled={!ready} title="Ouvre les images dans une deuxième fenêtre" onClick={project} />
        <HwButton label={filming ? "Arrêter et garder" : "Filmer"} on={filming} color="oklch(0.7 0.2 25)" disabled={!ready} title="Enregistre les images et le son du mix dans une vidéo" onClick={shoot} />
        <label className="vj-pick"><span>Image</span>
          <select className="hw-btn px-2" value={now} disabled={!ready} onChange={(e) => show(e.target.value, 1)}><optgroup label="Scènes modernes">{scenes.map(option)}</optgroup>{milk.length > 0 && <optgroup label="MilkDrop">{milk.map(option)}</optgroup>}</select>
        </label>
        <HwButton label="J'aime" on={liked} disabled={!now} onClick={() => flip("likes")} />
        <HwButton label="Ne plus montrer" on={set.never.includes(now)} color="oklch(0.7 0.2 25)" disabled={!now} title="Pour une image qui clignote trop ou qui ne plaît pas" onClick={() => { const off = !set.never.includes(now); flip("never"); if (off) next(1); }} />
      </div>
      <div role="status" className="min-h-[18px] text-[12px] text-led">{ready ? message : ""}</div>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        <HwGroup title="Ambiance" note="Zen : images lentes, sans éclat, pour le chill et les tempos doux.">{FAMILIES.map(([v, name]) => <HwButton key={v} label={name} on={set.family === v} onClick={() => again({ family: v })} />)}</HwGroup>
        <HwGroup title="Images">{LOOKS.map(([v, name]) => <HwButton key={v} label={name} on={set.look === v} onClick={() => again({ look: v })} />)}<HwButton label="Seulement mes images" on={set.only} disabled={!set.likes.length} onClick={() => put({ only: !set.only })} /></HwGroup>
        <HwGroup title="Couleurs des scènes"><span className="vj-pals"><HwButton label="Variées" on={set.palette === "auto"} onClick={() => put({ palette: "auto" })} />{PALETTES.map((p, i) => <button key={p.id} type="button" className="hw-btn vj-pal" aria-pressed={set.palette === p.id} aria-label={p.name} title={p.name} onClick={() => { put({ palette: p.id }); const s = stage.current, x = sceneOf(now); if (s && x) { s.pal = i; s.scenes.show(x.id, i); s.at = performance.now(); s.blend = 1; } }}><i style={{ background: `linear-gradient(90deg, ${p.c.map((c) => css(c)).join(", ")})` }} /></button>)}</span></HwGroup>
        <HwGroup title="Changer d'image" note="Compté sur le morceau qu'on entend ; deux fois plus long en Zen.">{EVERY.map(([v, name]) => <HwButton key={v} label={name} on={set.every === v} onClick={() => put({ every: v })} />)}<HwButton label="Au moment du drop" on={set.drop} title="Quand la basse revient d'un coup" onClick={() => put({ drop: !set.drop })} /></HwGroup>
        <HwGroup title="Écriture">
          <span className="vj-types" role="group" aria-label="Style de l'écriture"><HwButton label="Auto" on={set.type === "auto"} title="Change avec l'ambiance" onClick={() => { put({ type: "auto" }); write(words.trim() || "DJ-AVA", "", true); }} />{TYPES.map((x) => <HwButton key={x.id} label={x.name} on={set.type === x.id} title={x.hint} onClick={() => { put({ type: x.id }); const w = stage.current?.words; if (w) write(w.title, w.artist, w.own); else write(words.trim() || "DJ-AVA", "", true); }} />)}</span>
        </HwGroup>
        <HwGroup title="Titre du morceau">{SHOWS.map(([v, name]) => <HwButton key={v} label={name} on={set.show === v} onClick={() => put({ show: v })} />)}<HwButton label="BPM et tonalité" on={set.info} onClick={() => put({ info: !set.info })} />
          <form className="vj-words" onSubmit={(e) => { e.preventDefault(); if (words.trim()) write(words.trim(), "", true); }}><input className="prep-input px-2" value={words} maxLength={60} onChange={(e) => setWords(e.target.value)} placeholder="Ton texte : Joyeux anniversaire" aria-label="Texte à afficher" /><HwButton label="Afficher" disabled={!words.trim() || !ready} onClick={() => write(words.trim(), "", true)} /></form>
        </HwGroup>
        <HwGroup title="Qualité" note="Plus grand demande plus à la carte graphique.">{SIZES.map(([, , name], i) => <HwButton key={name} label={name} on={set.size === i} disabled={filming} onClick={() => resize(i)} />)}</HwGroup>
      </div>
    </HwFrame>
  );
}
