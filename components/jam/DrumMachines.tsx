"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { HwButton } from "../hw/HwButton";
import { HwDial, HwGroup } from "../hw/HwFrame";
import { listDrums, openFolder } from "@/lib/ownInstruments";
import { listSoundMetas } from "@/lib/soundBankStore";
import type { SoundMeta } from "@/lib/soundBank";
import { ACW, after, banksOf, voicesOf, type DrumBank } from "@/lib/drumBanks";
import { DRUM_CHANNELS, DRUM_KITS, type DrumChannelIdx, type VstDrumInstance } from "@/lib/audio/vstDrumCore";

// module cache for the folder listing
let drumsCache: string[] | null = null;
let drumsPending: Promise<string[]> | null = null;
function readDrums(force: boolean): Promise<string[]> {
  if (!force && drumsCache) return Promise.resolve(drumsCache);
  if (!force && drumsPending) return drumsPending;
  const p = listDrums().then((r) => { drumsCache = r; if (drumsPending === p) drumsPending = null; return r; }, (e) => { if (drumsPending === p) drumsPending = null; throw e; });
  drumsPending = p;
  return p;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const dirName = (p: string) => { const parts = p.split(/[\\/]/); return parts.length > 1 ? parts[parts.length - 2] : ""; };
const noExt = (s: string) => s.replace(/\.[^.]+$/, "");
const isAcw = (b: DrumBank) => ACW.has(b.name) || ACW.has(b.label);

export function DrumMachines({ m, redo, tell }: { m: VstDrumInstance; redo: () => void; tell: (s: string) => void }) {
  const [paths, setPaths] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const bump = () => { setTick((t) => t + 1); redo(); };

  const load = async (force: boolean) => {
    if (force) setPaths(null);
    setError("");
    try { const list = await readDrums(force); setPaths(list); } catch (e) { setPaths([]); setError(msg(e)); }
  };

  useEffect(() => { readDrums(false).then(setPaths, (e) => { setPaths([]); setError(msg(e)); }); }, []);

  const [cells, setCells] = useState<SoundMeta[]>([]);
  useEffect(() => { let gone = false; void listSoundMetas().then((l) => { if (!gone) setCells(l.filter((c) => c.kind === "shot" || c.seconds < 4).sort((a, b) => +(b.stem === "drums") - +(a.stem === "drums") || a.name.localeCompare(b.name, "fr"))); }); return () => { gone = true; }; }, []);

  const banks = useMemo(() => (paths ? banksOf(paths) : []), [paths]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = n ? banks.filter((b) => b.label.toLowerCase().includes(n) || b.name.toLowerCase().includes(n)) : banks.slice();
    const acw = list.filter(isAcw).sort((a, b) => a.label.localeCompare(b.label, "fr"));
    const rest = list.filter((b) => !isAcw(b)).sort((a, b) => a.label.localeCompare(b.label, "fr"));
    return [...acw, ...rest];
  }, [banks, q]);

  const findBankByFile = (p: string) => banks.find((b) => Object.values(b.files).some((l) => l.includes(p)));
  const findBankByLabel = (label: string) => banks.find((b) => b.label === label) ?? banks.find((b) => b.name === label);
  const findBankByName = (name: string) => banks.find((b) => b.name === name);

  const describe = (from: string | null): string => {
    if (!from) return "le kit";
    if (from.startsWith("kit:")) { const k = DRUM_KITS.find((x) => x.id === from.slice(4)); return k ? k.label : "le kit"; }
    if (from.startsWith("file:cell:")) return cells.find((c) => c.id === from.slice(10))?.name ?? "cellule";
    if (from.startsWith("file:")) {
      const p = from.slice(5);
      const b = findBankByFile(p);
      const folder = b ? b.name : dirName(p);
      const file = noExt(baseName(p));
      return folder ? `${folder} · ${file}` : file;
    }
    return "le kit";
  };

  const selectVal = (ch: DrumChannelIdx): string => {
    const v = m.from[ch];
    if (!v) return "";
    if (v.startsWith("kit:")) return v;
    if (v.startsWith("file:cell:")) return v;
    if (v.startsWith("file:")) { const b = findBankByFile(v.slice(5)); return b ? `bank:${b.name}` : ""; }
    return "";
  };

  const doBank = async (bank: DrumBank) => {
    if (busy) return;
    setBusy(true);
    try { await m.setBank(bank.label, voicesOf(bank)); m.hit(0); tell(`${bank.label} : ${bank.count} sons.`); bump(); }
    catch (e) { tell(msg(e)); }
    finally { setBusy(false); }
  };

  const backToKit = async () => {
    if (busy) return;
    setBusy(true);
    try { await m.setBank("", []); bump(); }
    catch (e) { tell(msg(e)); }
    finally { setBusy(false); }
  };

  const step = async (ch: DrumChannelIdx, dir: 1 | -1) => {
    if (busy) return;
    const v = m.from[ch];
    let now: string | null = null;
    let bank: DrumBank | undefined;
    if (v && v.startsWith("file:")) { now = v.slice(5); bank = findBankByFile(now); if (!bank) now = null; }
    if (!bank && m.bank) bank = findBankByLabel(m.bank);
    if (!bank) bank = banks[0];
    if (!bank) return;
    const next = after(bank, ch, now, dir);
    if (!next) return;
    setBusy(true);
    try { await m.setSource(ch, `file:${next}`); m.hit(ch); bump(); }
    catch (e) { tell(msg(e)); }
    finally { setBusy(false); }
  };

  const pick = async (ch: DrumChannelIdx, value: string) => {
    if (busy) return;
    let src: string | null = null;
    if (value.startsWith("kit:") || value.startsWith("file:cell:")) src = value;
    else if (value.startsWith("bank:")) {
      const b = findBankByName(value.slice(5));
      if (b) { const v = voicesOf(b)[ch]; src = v ? `file:${v}` : null; if (!v) tell(`${b.label} n'a pas de ${DRUM_CHANNELS[ch].name.toLowerCase()} : la voix garde le kit.`); }
    }
    setBusy(true);
    try { await m.setSource(ch, src); m.hit(ch); bump(); }
    catch (e) { tell(msg(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="dr-machines">
      <HwGroup title="Vraies machines enregistrées" note={`${banks.length ? `${banks.length} machines dans ton dossier. ` : ""}Un clic : ses sons prennent la place des huit voix, ton rythme ne change pas.`}>
        <input type="search" className="vx-find" aria-label="Chercher une machine" placeholder="Chercher : linn, drumulator, korg" value={q} onChange={(e) => setQ(e.target.value)} />
        {error ? <p className="dr-err" role="alert">{error}</p> : null}
        {!error && paths === null ? <p className="dr-load">Lecture du dossier…</p> : null}
        {!error && paths !== null && banks.length === 0 ? <p className="dr-empty">Dépose des dossiers de sons WAV dans « Boites a rythmes » : chaque dossier devient une machine.</p> : null}
        <div className="dr-banks" role="group">
          {shown.map((b) => {
            const acw = isAcw(b);
            return <HwButton key={b.name} label={acw ? `${b.label} · DM` : b.label} title={acw ? "Utilisée par DM" : `${b.count} sons`} on={m.bank === b.label} disabled={busy} onClick={() => void doBank(b)} />;
          })}
        </div>
        <div className="dr-actions">
          <HwButton label="Ouvrir le dossier" disabled={busy} onClick={() => void openFolder().catch((e) => tell(msg(e)))} />
          <HwButton label="Relire le dossier" disabled={busy} onClick={() => { void load(true); }} />
          <HwButton label="Revenir au kit" disabled={busy || m.from.every((x) => x === null)} onClick={() => void backToKit()} />
        </div>
      </HwGroup>
      <HwGroup title="Le son de chaque voix" note="Prends la grosse caisse d'une machine et la caisse claire d'une autre.">
        <ul className="dr-from">
          {DRUM_CHANNELS.map((c) => {
            const ch = c.idx;
            const name = c.name;
            const from = m.from[ch];
            return (
              <li key={ch} style={{ "--c": c.color } as CSSProperties}>
                <HwButton label={name} title={`Écouter ${name}`} onClick={() => m.hit(ch)} />
                <span className="dr-src" title={from ?? undefined}>{describe(from)}</span>
                <button type="button" aria-label={`${name} : son précédent`} disabled={busy} onClick={() => void step(ch, -1)}>‹</button>
                <button type="button" aria-label={`${name} : son suivant`} disabled={busy} onClick={() => void step(ch, 1)}>›</button>
                <select className="vx-find" aria-label={`Machine de la voix ${name}`} value={selectVal(ch)} disabled={busy} onChange={(e) => void pick(ch, e.target.value)}>
                  <option value="">Le kit</option>
                  {!!cells.length && <optgroup label="Mes sons de stems">{cells.map((c) => <option key={c.id} value={`file:cell:${c.id}`}>{c.name}</option>)}</optgroup>}
                  <optgroup label="Kits de DJSynth">
                    {DRUM_KITS.map((k) => <option key={k.id} value={`kit:${k.id}`}>{k.era ? `${k.label} · ${k.era}` : k.label}</option>)}
                  </optgroup>
                  <optgroup label="Vraies machines">
                    {banks.slice().sort((a, b) => a.label.localeCompare(b.label, "fr")).map((b) => <option key={b.name} value={`bank:${b.name}`}>{isAcw(b) ? `${b.label} · DM` : b.label}</option>)}
                  </optgroup>
                </select>
              </li>
            );
          })}
        </ul>
      </HwGroup>
    </div>
  );
}

const TIMES: [number, string][] = [[0.25, "1/16"], [0.5, "1/8"], [0.75, "1/8 pointé"], [1, "1/4"], [1.5, "1/4 pointé"]];
const pc = (x: number) => `${Math.round(x * 100)} %`, sweep = (x: number) => (Math.abs(x) < 0.02 ? "ouvert" : `${x < 0 ? "sourd" : "mince"} ${Math.round(Math.abs(x) * 100)} %`);
// what the whole machine goes through
export function DrumBusPanel({ m, redo }: { m: VstDrumInstance; redo: () => void }) {
  const b = m.bus, put = (p: Partial<typeof b>) => { m.setBus(p); redo(); };
  return (
    <HwGroup title="Effets de toute la machine" note="L'écho reçoit les voix dont le bouton « Écho » est levé.">
      <HwDial label="Filtre" size={48} min={-1} max={1} value={b.filter} fmt={sweep} onChange={(x) => put({ filter: x })} />
      <HwDial label="Écrasement" size={48} min={0} max={1} value={b.crush} fmt={pc} onChange={(x) => put({ crush: x })} />
      <HwDial label="Compression" size={48} min={0} max={1} value={b.punch} fmt={pc} onChange={(x) => put({ punch: x })} />
      <HwDial label="Humain" size={48} min={0} max={1} value={b.human} fmt={pc} onChange={(x) => put({ human: x })} />
      <HwDial label="Écho, retour" size={48} min={0} max={0.85} value={b.echoBack} fmt={pc} onChange={(x) => put({ echoBack: x })} />
      <div className="dr-line" role="group" aria-label="Temps de l'écho">{TIMES.map(([t, l]) => <HwButton key={t} label={l} on={b.echoBeats === t} onClick={() => put({ echoBeats: t })} />)}</div>
    </HwGroup>
  );
}
