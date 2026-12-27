"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askYes } from "@/lib/ask";
import type { ChangeEvent, CSSProperties, KeyboardEvent } from "react";
import {
  cleanTags,
  filterSounds,
  type SoundFilter,
  type SoundKind,
  type SoundMeta,
  type SoundSort,
  sortSounds,
  wavPeaks,
} from "../../lib/soundBank";
import type { SoundBankRuntime } from "../../lib/audio/soundBankRuntime";
import { readSoundWav, storageUsage } from "../../lib/soundBankStore";
import { STEM_COLOR, STEM_FR } from "../../lib/atelier/types";
import "./sound-library.css";

export interface SoundLibraryProps {
  runtime: SoundBankRuntime;
  /** Current project tempo, used to display the playback ratio. */
  targetBpm?: number;
}

const KIND_LABEL: Record<SoundKind, string> = { loop: "Boucles", shot: "Coups" };
const SORTS: [SoundSort, string][] = [["recent", "Récents"], ["name", "Nom"], ["bpm", "BPM"], ["length", "Durée"]];
const BARS = 48;
const stemLabel = (stem: string) => (STEM_FR[stem] ? STEM_FR[stem][0] + STEM_FR[stem].slice(1).toLowerCase() : stem || "Autres");
const stemColor = (stem: string) => STEM_COLOR[stem] ?? "#cbd5e1";

const PATHS = {
  play: "M8 5l11 7l-11 7z",
  stop: "M7 7h10v10H7z",
  pads: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  close: "M6 6l12 12M18 6L6 18",
  search: "M11 4a7 7 0 1 1 0 14a7 7 0 0 1 0-14zm9 16l-4.2-4.2",
};
function Glyph({ name, fill }: { name: keyof typeof PATHS; fill?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth={name === "more" ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

// one path for the whole outline: a library of hundreds of sounds stays light
const barsPath = (peaks: number[] | null): string =>
  Array.from({ length: BARS }, (_, i) => { const h = Math.max(2, (peaks?.[i] ?? 0) * 44); return `M${i * 4 + 0.6} ${(24 - h / 2).toFixed(1)}h2.8v${h.toFixed(1)}h-2.8z`; }).join("");

// outlines already read, kept while the app is open: a few numbers per sound
const outlines = new Map<string, number[]>();

// The outline of a sound, read when its card comes into view.
function Outline({ id }: { id: string }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [peaks, setPeaks] = useState<number[] | null>(() => outlines.get(id) ?? null);
  useEffect(() => {
    const el = ref.current;
    if (!el || outlines.has(id)) return;
    let alive = true;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      void readSoundWav(id).then((wav) => {
        const p = wav ? wavPeaks(wav, BARS) : null;
        if (!p) return;
        outlines.set(id, p);
        if (alive) setPeaks(p);
      });
    });
    seen.observe(el);
    return () => { alive = false; seen.disconnect(); };
  }, [id]);
  return (
    <svg ref={ref} className="slib-wave" viewBox={`0 0 ${BARS * 4} 48`} preserveAspectRatio="none" aria-hidden>
      <path d={barsPath(peaks)} />
    </svg>
  );
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0 s";
  }
  if (seconds < 10) {
    return `${seconds.toFixed(1).replace(".", ",")} s`;
  }
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes === 0) {
    return `${rest} s`;
  }
  return `${minutes} min ${String(rest).padStart(2, "0")} s`;
}

function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return "0 Mo";
  }
  const mega = value / (1024 * 1024);
  if (mega < 1) {
    return `${Math.round(value / 1024)} Ko`;
  }
  if (mega >= 1024) {
    return `${(mega / 1024).toFixed(1).replace(".", ",")} Go`;
  }
  return `${mega.toFixed(1).replace(".", ",")} Mo`;
}

export default function SoundLibrary({ runtime, targetBpm }: SoundLibraryProps) {
  const [metas, setMetas] = useState<SoundMeta[]>([]);
  const [query, setQuery] = useState("");
  const [stem, setStem] = useState("");
  const [kind, setKind] = useState<SoundKind | "">("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<SoundSort>("recent");
  const [playing, setPlaying] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftTags, setDraftTags] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    await runtime.refresh();
    setMetas([...runtime.metas]);
    setArmed(runtime.armed);
    setUsage(await storageUsage());
  }, [runtime]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);
  // pads save and place sounds outside this panel, so follow the runtime
  useEffect(() => {
    const sig = (list: SoundMeta[]) => list.map((s) => `${s.id}|${s.name}|${s.tags.join(",")}|${s.keepPitch}`).join(";");
    const interval = setInterval(() => {
      setMetas((prev) => (sig(prev) === sig(runtime.metas) ? prev : [...runtime.metas]));
      setArmed(runtime.armed);
    }, 500);
    return () => clearInterval(interval);
  }, [runtime]);

  // a message leaves by itself
  useEffect(() => {
    if (notice === null) return;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  const runAction = useCallback(async (action: () => Promise<void>) => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } catch {
      setNotice("Une erreur est survenue. Réessaie dans un instant.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  // a click plays the sound, a second one stops it; listening never blocks the rest of the panel
  const handleAudition = useCallback(
    (id: string) => {
      if (playing === id) {
        runtime.stopAudition();
        setPlaying(null);
        return;
      }
      void runtime.audition(id, () => setPlaying(id), () => setPlaying((now) => (now === id ? null : now))).then((ok) => {
        if (!ok) setNotice("Ce son n'a pas pu être chargé.");
      });
    },
    [playing, runtime],
  );
  useEffect(() => () => runtime.stopAudition(), [runtime]);

  // the arrows go from card to card and play the next sound: a library is browsed by ear
  const handleKeys = useCallback(
    (event: KeyboardEvent<HTMLUListElement>) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const target = event.target as HTMLElement;
      if (step === 0 || !target.matches(".slib-play")) return;
      const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(".slib-play")];
      const next = all[all.indexOf(target as HTMLButtonElement) + step];
      if (!next) return;
      event.preventDefault();
      next.focus();
      if (playing !== next.dataset.id) handleAudition(next.dataset.id ?? "");
    },
    [handleAudition, playing],
  );

  const handleArm = useCallback(
    (id: string) => {
      const next = armed === id ? null : id;
      runtime.arm(next);
      setArmed(next);
      if (next !== null) rootRef.current?.parentElement?.scrollIntoView({ behavior: "smooth", block: "start" }); // the pads are above
    },
    [armed, runtime],
  );

  const startEdit = useCallback((meta: SoundMeta) => {
    setEditingId(meta.id);
    setDraftName(meta.name);
    setDraftTags(meta.tags.join(", "));
  }, []);

  const saveEdit = useCallback(() => {
    const id = editingId;
    if (id === null) {
      return;
    }
    const name = draftName.trim();
    if (name.length === 0) {
      setNotice("Le nom ne peut pas être vide.");
      return;
    }
    const tags = cleanTags(draftTags);
    void runAction(async () => {
      await runtime.rename(id, name);
      await runtime.setTags(id, tags);
      await refresh();
      setEditingId(null);
      setNotice(null);
    });
  }, [draftName, draftTags, editingId, refresh, runAction, runtime]);

  const togglePitch = useCallback(
    (meta: SoundMeta) => {
      void runAction(async () => {
        await runtime.setKeepPitch(meta.id, !meta.keepPitch);
        await refresh();
      });
    },
    [refresh, runAction, runtime],
  );

  const handleRemove = useCallback(
    async (meta: SoundMeta) => {
      if (!(await askYes(`Supprimer « ${meta.name} » de la bibliothèque ?`))) {
        return;
      }
      void runAction(async () => {
        if (playing === meta.id) runtime.stopAudition();
        await runtime.remove(meta.id);
        outlines.delete(meta.id);
        if (armed === meta.id) {
          runtime.arm(null);
          setArmed(null);
        }
        await refresh();
        setNotice("Son supprimé.");
      });
    },
    [armed, playing, refresh, runAction, runtime],
  );

  const downloadText = useCallback((text: string, fileName: string) => {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleExport = useCallback(
    (ids?: string[]) => {
      void runAction(async () => {
        const text = await runtime.exportBundle(ids);
        const stamp = new Date().toISOString().slice(0, 10);
        downloadText(text, `sons-${stamp}.json`);
        setNotice("Export terminé.");
      });
    },
    [downloadText, runAction, runtime],
  );

  const handleImportClick = useCallback(() => {
    fileRef.current?.click();
  }, []);

  const handleImportFile = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const file = input.files ? input.files.item(0) : null;
      input.value = "";
      if (!file) {
        return;
      }
      void runAction(async () => {
        const text = await file.text();
        const added = await runtime.importBundle(text);
        await refresh();
        if (added > 0) {
          setNotice(`${added} son${added > 1 ? "s" : ""} importé${added > 1 ? "s" : ""}.`);
        } else {
          setNotice("Aucun son importé : fichier invalide ou sons déjà présents.");
        }
      });
    },
    [refresh, runAction, runtime],
  );

  const stems = useMemo(() => {
    const values = new Set<string>();
    for (const meta of metas) {
      values.add(meta.stem);
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b, "fr"));
  }, [metas]);

  const tags = useMemo(() => {
    const values = new Set<string>();
    for (const meta of metas) {
      for (const item of meta.tags) {
        values.add(item);
      }
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b, "fr"));
  }, [metas]);

  const soundFilter = useMemo<SoundFilter>(() => {
    const next: SoundFilter = {};
    if (stem !== "") {
      next.stem = stem;
    }
    if (kind !== "") {
      next.kind = kind;
    }
    if (tag !== "") {
      next.tag = tag;
    }
    const trimmed = query.trim();
    if (trimmed !== "") {
      next.query = trimmed;
    }
    return next;
  }, [kind, query, stem, tag]);

  const visible = useMemo(() => sortSounds(filterSounds(metas, soundFilter), sort), [metas, soundFilter, sort]);
  const armedMeta = metas.find((meta) => meta.id === armed);
  const filtering = stem !== "" || kind !== "" || tag !== "" || query.trim() !== "";
  const clearFilters = () => { setStem(""); setKind(""); setTag(""); setQuery(""); };

  const totalLabel = filtering ? `${visible.length} sur ${metas.length} sons` : `${metas.length} son${metas.length > 1 ? "s" : ""}`;
  const usageLabel = usage
    ? `${formatBytes(usage.used)} sur ${formatBytes(usage.quota)}`
    : "stockage inconnu";

  return (
    <section ref={rootRef} className="slib" aria-label="Bibliothèque de sons">
      <header className="slib-head">
        <div className="min-w-0 flex-1">
          <h2>Bibliothèque de sons</h2>
          <p>{totalLabel} · {usageLabel}</p>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={handleImportFile} />
        <button type="button" className="hw-btn px-3" onClick={handleImportClick} disabled={busy} title="Ajoute les sons d'un fichier exporté d'ici">Importer</button>
        <button type="button" className="hw-btn px-3" onClick={() => handleExport(filtering ? visible.map((meta) => meta.id) : undefined)} disabled={busy || visible.length === 0} title="Enregistre dans un fichier les sons affichés">
          {filtering ? `Exporter ces ${visible.length}` : "Tout exporter"}
        </button>
      </header>

      {metas.length > 0 ? (
        <div className="slib-tools">
          <label className="slib-search">
            <Glyph name="search" />
            <input type="search" className="prep-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom, mot-clé…" aria-label="Rechercher un son" />
          </label>
          <div role="group" aria-label="Type de son" className="prep-seg">
            {(["", "loop", "shot"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{value === "" ? "Tout" : KIND_LABEL[value]}</button>
            ))}
          </div>
          <div role="group" aria-label="Trier" className="prep-seg">
            {SORTS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>
            ))}
          </div>
          <div role="group" aria-label="Stem d'origine" className="slib-chips">
            {stems.map((value) => (
              <button key={value} type="button" className="hw-btn slib-chip" aria-pressed={stem === value} style={{ "--c": stemColor(value) } as CSSProperties} onClick={() => setStem(stem === value ? "" : value)}>
                <i aria-hidden /> {stemLabel(value)} <small>{metas.filter((meta) => meta.stem === value).length}</small>
              </button>
            ))}
            {tags.map((value) => (
              <button key={`#${value}`} type="button" className="hw-btn slib-chip" aria-pressed={tag === value} onClick={() => setTag(tag === value ? "" : value)}>#{value}</button>
            ))}
            {filtering ? <button type="button" className="hw-btn px-3" onClick={clearFilters}>Tout afficher</button> : null}
          </div>
        </div>
      ) : null}

      <div role="status" className="contents">
        {armedMeta ? (
          <div className="slib-armed" style={{ "--c": stemColor(armedMeta.stem) } as CSSProperties}>
            <Glyph name="pads" />
            <span className="min-w-0 flex-1"><b>{armedMeta.name}</b> {targetBpm ? "attend sa place : touche un pad vide." : "attend sa place : charge d'abord un morceau préparé, ses pads apparaîtront."}</span>
            <button type="button" className="hw-btn px-3" onClick={() => handleArm(armedMeta.id)}>Annuler</button>
          </div>
        ) : null}
        {notice !== null ? (
          <div className="slib-notice">
            <span className="flex-1">{notice}</span>
            <button type="button" className="hw-btn slib-icon" aria-label="Fermer le message" onClick={() => setNotice(null)}><Glyph name="close" /></button>
          </div>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <div className="slib-empty">
          <Glyph name="pads" />
          {metas.length === 0 ? (
            <p><b>Garde ici tes meilleurs sons.</b><br />Enregistre une boucle depuis un pad ou depuis l&apos;Atelier : elle t&apos;attend ici, prête à être rejouée sur n&apos;importe quel pad.</p>
          ) : (
            <><p>Aucun son ne correspond.</p><button type="button" className="hw-btn px-3" onClick={clearFilters}>Tout afficher</button></>
          )}
        </div>
      ) : (
        <ul className="slib-grid" onKeyDown={handleKeys}>
          {visible.map((meta) => {
            const isEditing = editingId === meta.id;
            const isArmed = armed === meta.id;
            const isPlaying = playing === meta.id;
            const ratio = typeof targetBpm === "number" ? runtime.rateFor(meta.id, targetBpm) : 1;
            return (
              <li
                key={meta.id}
                className="slib-card"
                data-armed={isArmed}
                data-playing={isPlaying}
                style={{ "--c": stemColor(meta.stem) } as CSSProperties}
                draggable={!isEditing}
                onDragStart={(event) => {
                  event.dataTransfer.setData("application/x-dj-sound", meta.id);
                  event.dataTransfer.setData("text/plain", meta.name);
                  event.dataTransfer.effectAllowed = "copy";
                }}
              >
                <button type="button" className="slib-play" data-id={meta.id} aria-pressed={isPlaying} aria-label={`${isPlaying ? "Arrêter" : "Écouter"} « ${meta.name} »`} onClick={() => handleAudition(meta.id)}>
                  <Outline id={meta.id} />
                  {isPlaying ? <span className="slib-head-line" style={{ animationDuration: `${meta.seconds}s` }} aria-hidden /> : null}
                  <span className="slib-disc" aria-hidden><Glyph name={isPlaying ? "stop" : "play"} fill /></span>
                  <span className="slib-len" aria-hidden>{formatDuration(meta.seconds)}</span>
                </button>

                <div className="slib-text">
                  <strong title={meta.name}>{meta.name}</strong>
                  <span>
                    <em>{stemLabel(meta.stem)}</em>
                    {meta.kind === "loop" ? ` · ${meta.bars} mesure${meta.bars > 1 ? "s" : ""}` : " · coup"} · {Math.round(meta.bpm)} BPM
                  </span>
                  {tags.length > 0 ? <span className="truncate">{meta.tags.map((item) => `#${item}`).join(" ") || "\u00a0"}</span> : null}
                </div>

                <div className="slib-actions">
                  <button type="button" className="hw-btn slib-place" aria-pressed={isArmed} onClick={() => handleArm(meta.id)} title="Choisis ensuite un pad vide, ou glisse la vignette dessus">
                    <Glyph name="pads" /> {isArmed ? "Choisis un pad" : "Placer"}
                  </button>
                  <button type="button" className="hw-btn slib-icon" aria-expanded={isEditing} aria-label={`Réglages de « ${meta.name} »`} title="Nom, mots-clés, hauteur, export, suppression" onClick={() => (isEditing ? setEditingId(null) : startEdit(meta))}>
                    <Glyph name={isEditing ? "close" : "more"} />
                  </button>
                </div>

                {isEditing ? (
                  <form className="slib-edit" onSubmit={(event) => { event.preventDefault(); saveEdit(); }}>
                    <label>Nom<input autoFocus className="prep-input" value={draftName} maxLength={60} onChange={(event) => setDraftName(event.target.value)} /></label>
                    <label>Mots-clés, séparés par des virgules<input className="prep-input" value={draftTags} placeholder="chaud, analogique" onChange={(event) => setDraftTags(event.target.value)} /></label>
                    <label className="slib-check">
                      <input type="checkbox" checked={meta.keepPitch} disabled={busy} onChange={() => togglePitch(meta)} />
                      Garder la hauteur quand le tempo change
                    </label>
                    {ratio !== 1 ? <p>Sur ce morceau, il se joue à ×{ratio.toFixed(2).replace(".", ",")}.</p> : null}
                    <div>
                      <button type="submit" className="hw-go px-3" disabled={busy}>Enregistrer</button>
                      <button type="button" className="hw-btn px-3" onClick={() => handleExport([meta.id])} disabled={busy}>Exporter</button>
                      <button type="button" className="hw-btn px-3" data-danger onClick={() => handleRemove(meta)} disabled={busy}>Supprimer</button>
                    </div>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
