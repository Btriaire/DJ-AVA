"use client";
import ArtistSearch from "./ArtistSearch";
import type { AudiusTrack } from "@/lib/audius";
import { useMemo, useState, type ReactNode } from "react";
import type { LibTrack, Playlist, TransitionType } from "@/lib/library";
import type { SetArc } from "@/lib/setBuilder";
import { setHealth } from "@/lib/setHealth";
import { ARC_HINT, ARC_LABEL, DURATIONS, computeOrder, durationLabel, estimateCount, needsAnalysis, resolveSource, type WizardSource } from "@/lib/setWizard";
import { ArcPick } from "../prep/Blocks";
import { Journey } from "../prep/Journey";
import { Icon, fmtDur } from "../prep/parts";
import { OrderPreview } from "./OrderPreview";
import { TRANSITIONS, TRANSITION_HINT } from "@/lib/transitions";
import "./playlist.css";

export type WizardDest = "relay" | "A" | "B" | "open";
export interface SetDraft { id?: string; name: string; trackIds: string[]; transitionType: TransitionType; transitionSec: number }
export interface WizardInitial { source: WizardSource; listId?: string; autoBuild?: boolean }
export interface SetWizardProps {
  bac: LibTrack[];
  allTracks: LibTrack[];
  checkedIds: ReadonlySet<string>;
  playlists: Playlist[];
  initial?: WizardInitial;
  poolLabel: string;
  isStemReady: (id: string) => boolean;
  analyzing: ReadonlySet<string>;
  onAnalyze: (ids: string[]) => void;
  onPrepareStems: (ids: string[]) => void;
  onAddFound?: (t: AudiusTrack) => string; // files a track found outside the library and returns its id
  onSave: (draft: SetDraft) => string;
  onSend: (dest: WizardDest, playlistId: string) => void;
  canSend: boolean;
  onClose?: () => void;
}

export function SetWizard({
  bac,
  allTracks,
  checkedIds,
  playlists,
  initial,
  poolLabel,
  isStemReady,
  analyzing,
  onAnalyze,
  onPrepareStems,
  onAddFound,
  onSave,
  onSend,
  canSend,
  onClose,
}: SetWizardProps) {
  const [step, setStep] = useState(() => initial?.autoBuild ? 3 : initial ? 2 : 1);
  const [reached, setReached] = useState(() => initial?.autoBuild ? 3 : initial ? 2 : 1);
  const [source, setSource] = useState<WizardSource>(() => initial?.source ?? (checkedIds.size >= 2 ? "checked" : "all"));
  const [listId, setListId] = useState<string>(() => initial?.listId ?? "");
  const [arc, setArc] = useState<SetArc>("flow");
  const [durationMin, setDurationMin] = useState<number>(0);
  const [startId, setStartId] = useState<string>("");
  const [seed, setSeed] = useState<number | null>(null);
  const [transitionType, setTransitionType] = useState<TransitionType>("smooth");
  const [transitionSec, setTransitionSec] = useState<number>(8);
  const [name, setName] = useState<string>("");
  const [order, setOrder] = useState<string[] | null>(() => initial?.autoBuild ? computeOrder(
    resolveSource(initial.source, initial.listId ?? "", bac, allTracks, checkedIds, playlists),
    "flow",
    0,
    "",
    null
  ) : null);
  const [draftKey, setDraftKey] = useState<string>(() => JSON.stringify([
    initial?.source ?? (checkedIds.size >= 2 ? "checked" : "all"),
    initial?.listId ?? "",
    "flow",
    0,
    "",
    null,
    resolveSource(initial?.source ?? (checkedIds.size >= 2 ? "checked" : "all"), initial?.listId ?? "", bac, allTracks, checkedIds, playlists).map(t => t.id)
  ]));
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string>("");

  const [extraIds, setExtraIds] = useState<string[]>([]);
  const sourceTracks = useMemo(() => {
    const base = resolveSource(source, listId, bac, allTracks, checkedIds, playlists);
    const have = new Set(base.map(t => t.id));
    const extra = extraIds.filter(id => !have.has(id)).map(id => allTracks.find(t => t.id === id)).filter((t): t is LibTrack => !!t);
    return [...base, ...extra];
  }, [source, listId, bac, allTracks, checkedIds, playlists, extraIds]);
  const known = useMemo(() => sourceTracks.filter(t => t.bpm && t.bpm > 0), [sourceTracks]);
  const toAnalyze = useMemo(() => needsAnalysis(sourceTracks), [sourceTracks]);
  const analyzingNow = useMemo(() => toAnalyze.filter(t => analyzing.has(t.id)).length, [toAnalyze, analyzing]);
  const effectiveStart = useMemo(() => known.some(t => t.id === startId) ? startId : "", [known, startId]);
  const defaultName = useMemo(() => "Set · " + ARC_LABEL[arc] + (durationMin ? " · " + durationLabel(durationMin) : ""), [arc, durationMin]);
  const finalName = useMemo(() => name.trim() || defaultName, [name, defaultName]);
  const settingsKey = useMemo(() => JSON.stringify([source, listId, arc, durationMin, effectiveStart, seed, sourceTracks.map(t => t.id)]), [source, listId, arc, durationMin, effectiveStart, seed, sourceTracks]);
  const isStale = useMemo(() => order !== null && draftKey !== settingsKey, [order, draftKey, settingsKey]);
  const byId = useMemo(() => new Map([...allTracks, ...bac].map(t => [t.id, t])), [allTracks, bac]);
  const draftTracks = useMemo(() => order ? order.map(id => byId.get(id)).filter((t): t is LibTrack => !!t) : [], [order, byId]);
  const health = useMemo(() => setHealth(order ?? [], byId, isStemReady), [order, byId, isStemReady]);
  const saveKey = useMemo(() => JSON.stringify([finalName, order, transitionType, transitionSec]), [finalName, order, transitionType, transitionSec]);
  const isSaved = useMemo(() => savedId !== null && savedKey === saveKey, [savedId, savedKey, saveKey]);

  const build = (nextSeed: number | null) => {
    setSeed(nextSeed);
    setOrder(computeOrder(sourceTracks, arc, durationMin, effectiveStart, nextSeed));
    setDraftKey(JSON.stringify([source, listId, arc, durationMin, effectiveStart, nextSeed, sourceTracks.map(t => t.id)]));
  };

  const goTo = (n: number) => {
    if (n <= reached) setStep(n);
  };

  const next = () => {
    if (step === 2 && (order === null || isStale)) build(null);
    setStep(step + 1);
    setReached(Math.max(reached, step + 1));
  };

  const back = () => {
    if (step > 1) setStep(step - 1);
  };

  const move = (i: number, dir: number) => {
    if (!order) return;
    const newOrder = [...order];
    const j = i + dir;
    if (j >= 0 && j < newOrder.length) {
      [newOrder[i], newOrder[j]] = [newOrder[j], newOrder[i]];
      setOrder(newOrder);
    }
  };

  const removeAt = (i: number) => {
    if (!order) return;
    const newOrder = [...order];
    newOrder.splice(i, 1);
    if (newOrder.length < 1) {
      setOrder(null);
      setStep(2);
    } else {
      setOrder(newOrder);
    }
  };

  const save = () => {
    const id = onSave({
      id: savedId ?? undefined,
      name: finalName,
      trackIds: order ?? [],
      transitionType,
      transitionSec
    });
    setSavedId(id);
    setSavedKey(saveKey);
    return id;
  };

  const send = (dest: WizardDest) => {
    const id = isSaved && savedId ? savedId : save();
    if (id) onSend(dest, id);
  };

  const restart = () => {
    setStep(1);
    setReached(1);
    setOrder(null);
    setSeed(null);
    setName("");
    setSavedId(null);
    setSavedKey("");
  };

  const blockReason =
    step === 1 ? (source === "list" && !listId ? "Choisis un set" : known.length < 1 ? "Il faut au moins 1 titre avec un tempo" : "")
    : step === 2 ? (known.length < 1 ? "Il faut au moins 1 titre avec un tempo" : "")
    : step === 3 ? (order === null ? "Rien à envoyer : reviens à la forme" : "")
    : "";

  const stepTitles = ["Titres", "Forme", "Ordre", "Envoi"];
  const stepSummaries = [
    sourceTracks.length ? `${sourceTracks.length} titre(s) · ${fmtDur(sourceTracks.reduce((sum, t) => sum + (t.durationSec || 0), 0))}` : "à choisir",
    `${ARC_LABEL[arc]} · ${durationLabel(durationMin)}`,
    order ? `${health.count} titres · ${fmtDur(health.seconds)}` : "à calculer",
    savedId ? finalName : "à enregistrer"
  ];

  const transitionLabels = TRANSITION_HINT;

  const sourceCards: { key: WizardSource; title: string; hint: string }[] = [
    { key: "checked", title: `Titres cochés (${bac.filter(t => checkedIds.has(t.id)).length})`, hint: "Ceux que tu as cochés dans la liste." },
    { key: "list", title: "Un set existant", hint: "Repars d'un set déjà fait pour en tirer une autre version." },
    { key: "all", title: `Tout ${poolLabel} (${bac.length})`, hint: "Tous les titres disponibles." },
  ];
  const missingStems = sourceTracks.filter(t => !isStemReady(t.id));

  return (
    <div className="flex flex-col gap-3">
      <Journey label="Étapes de création du set" steps={stepTitles.map((label, i) => ({ key: label, label, detail: stepSummaries[i], mark: "abcd"[i], state: step === i + 1 ? "current" : i + 1 < step ? "done" : "todo", onClick: i + 1 > reached ? undefined : () => goTo(i + 1) }))}>
        {onClose && <button type="button" aria-label="Fermer l'assistant" title="Fermer l'assistant" onClick={onClose} className="hw-btn grid w-11 place-items-center"><Icon name="x" size={14} /></button>}
      </Journey>

      <section className="hw-panel flex flex-col gap-4 p-4">
        {step === 1 && (
          <>
            <StepHead n={1} title="Quels titres veux-tu enchaîner ?">
              Choisis d&apos;où viennent les titres du set. Tu pourras en retirer ensuite.
            </StepHead>

            <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Origine des titres">
              {sourceCards.map(c => (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={source === c.key}
                  onClick={() => setSource(c.key)}
                  className="hw-btn flex min-h-16 flex-col items-start justify-center gap-0.5 px-3 py-2 text-left"
                >
                  <span>{c.title}</span>
                  <span className="text-[12px] font-normal">{c.hint}</span>
                </button>
              ))}
            </div>

            {onAddFound && (
              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-[12px] font-bold">Chercher en ligne : SpotDL, Spotify, YouTube, titres et albums</summary>
                <div className="mt-3">
                  <ArtistSearch setName="ce set" onAdd={(t) => { const id = onAddFound(t); setExtraIds(ids => ids.includes(id) ? ids : [...ids, id]); }} />
                </div>
              </details>
            )}

            {source === "list" && (
              <select
                className="prep-input min-h-10 px-2 text-xs"
                aria-label="Set à reprendre"
                value={listId}
                onChange={(e) => setListId(e.target.value)}
              >
                <option value="">Choisir un set…</option>
                {playlists.map(pl => (
                  <option key={pl.id} value={pl.id}>{pl.name} ({pl.trackIds.length})</option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Titres">{sourceTracks.length}</Stat>
              <Stat label="Durée">{fmtDur(sourceTracks.reduce((sum, t) => sum + (t.durationSec || 0), 0))}</Stat>
              <Stat label="Tempos">{known.length > 0 ? `${Math.min(...known.map(t => t.bpm!))}–${Math.max(...known.map(t => t.bpm!))}` : "—"}</Stat>
              <Stat label="Stems prêts">{sourceTracks.length - missingStems.length}/{sourceTracks.length}</Stat>
            </div>

            {(toAnalyze.length > 0 || missingStems.length > 0) && (
              <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
                <div className="hw-cap">Avant de continuer (facultatif)</div>
                {toAnalyze.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 basis-[220px] text-[12px] text-warn">
                      {`${toAnalyze.length} titre(s) sans tempo ou sans tonalité : l'ordre et les transitions seront moins bons.`}
                    </p>
                    <button
                      type="button"
                      className="hw-btn flex items-center gap-1.5 px-3"
                      onClick={() => onAnalyze(toAnalyze.map(t => t.id))}
                      disabled={analyzingNow > 0}
                    >
                      {analyzingNow > 0 ? `Analyse en cours : ${analyzingNow}/${toAnalyze.length}` : "Analyser"}
                    </button>
                  </div>
                )}
                {missingStems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 basis-[220px] text-[12px] text-neutral-400">
                      {missingStems.length} titre(s) sans stems préparés
                    </p>
                    <button
                      type="button"
                      className="hw-btn flex items-center gap-1.5 px-3"
                      onClick={() => onPrepareStems(missingStems.map(t => t.id))}
                    >
                      <Icon name="stems" size={14} />
                      Préparer les stems
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <StepHead n={2} title="Quelle forme pour ton set ?">
              La forme décide comment l&apos;énergie évolue : le tempo suit la courbe, les tonalités restent compatibles.
            </StepHead>

            <ArcPick value={arc} onPick={setArc} />

            <p className="text-[12px] text-neutral-300">{ARC_HINT[arc]}</p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="duration" className="hw-cap">Durée du set</label>
                <select
                  id="duration"
                  className="prep-input min-h-10 px-2 text-xs"
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                >
                  {DURATIONS.map(d => (
                    <option key={d} value={d}>{durationLabel(d)}</option>
                  ))}
                </select>
                {durationMin > 0 && (
                  <div className="text-[11px] text-neutral-400">≈ {estimateCount(sourceTracks, durationMin)} titres pour {durationLabel(durationMin)}</div>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="start" className="hw-cap">Titre de départ</label>
                <select
                  id="start"
                  className="prep-input min-h-10 min-w-0 px-2 text-xs"
                  value={startId}
                  onChange={(e) => setStartId(e.target.value)}
                >
                  <option value="">Auto</option>
                  {known.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <div className="text-[11px] text-neutral-500">« Auto » laisse l&apos;assistant choisir le meilleur point de départ.</div>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <StepHead n={3} title="Voici l'ordre proposé.">
              Ajuste-le à ta main : monte, descends ou retire des titres. L&apos;écart de tempo et la compatibilité sont indiqués entre chaque titre.
            </StepHead>

            {order === null ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line py-8 text-[12px] text-neutral-500">Rien à afficher : reviens à la forme.</div>
            ) : (
              <>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                  <div className="flex items-center gap-1">
                    <span className="font-mono">{health.count}</span> titres
                  </div>
                  <div className="font-mono">{fmtDur(health.seconds)}</div>
                  <div className="font-mono">{health.bpmMin}–{health.bpmMax} BPM</div>
                  <HealthChips health={health} />
                </div>

                {isStale && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
                    <span className="min-w-0 flex-1 basis-[200px]">Tu as changé les réglages depuis le calcul : cet ordre n&apos;est plus à jour.</span>
                    <button
                      type="button"
                      className="hw-btn flex items-center gap-1.5 px-3"
                      onClick={() => build(null)}
                    >
                      Réglages modifiés : recalculer
                    </button>
                  </div>
                )}

                <OrderPreview tracks={draftTracks} onMove={(i, dir) => move(i, dir)} onRemove={removeAt} />
              </>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <StepHead n={4} title="Comment s'enchaînent-ils, et où l'envoyer ?">
              Donne un nom au set, règle la transition entre deux titres, puis enregistre-le ou lance-le tout de suite.
            </StepHead>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="set-name" className="hw-cap">Nom du set</label>
                <input
                  id="set-name"
                  className="prep-input min-h-10 w-full px-3 text-sm"
                  placeholder={defaultName}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <div className="text-[11px] text-neutral-500">Laisse vide pour garder « {defaultName} ».</div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Stat label="Titres">{health.count}</Stat>
                <Stat label="Durée">{fmtDur(health.seconds)}</Stat>
                <Stat label="Tempos">{health.bpmMin}–{health.bpmMax}</Stat>
                <Stat label="Stems prêts">
                  <span className="flex items-center gap-1">
                    <span>{health.stemsReady}/{health.count}</span>
                    {health.stemsReady < health.count && (
                      <button
                        type="button"
                        aria-label="Préparer les stems"
                        title="Préparer les stems"
                        onClick={() => onPrepareStems(draftTracks.filter(t => !isStemReady(t.id)).map(t => t.id))}
                        className="hw-btn ml-auto grid w-9 place-items-center"
                      >
                        <Icon name="stems" size={12} />
                      </button>
                    )}
                  </span>
                </Stat>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="hw-cap" id="wiz-trans-label">Transition entre deux titres</div>
              <div className="pl-chips" role="group" aria-labelledby="wiz-trans-label">
                {TRANSITIONS.map((t) => (
                  <button className="hw-btn px-3" key={t.key} type="button" aria-pressed={transitionType === t.key} onClick={() => setTransitionType(t.key)} title={t.hint}>
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-neutral-400">{transitionLabels[transitionType]}</div>
              <div className="flex items-center gap-2">
                <label htmlFor="wiz-trans-sec" className="hw-cap shrink-0">Durée</label>
                <input
                  id="wiz-trans-sec"
                  type="range"
                  min={2}
                  max={20}
                  step={1}
                  value={transitionSec}
                  onChange={(e) => setTransitionSec(Number(e.target.value))}
                  disabled={transitionType === "cut"}
                  className="h-9 flex-1"
                />
                <div className="w-10 text-right font-mono text-[12px] text-neutral-300">{transitionType === "cut" ? "net" : `${transitionSec} s`}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <HealthChips health={health} />
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
              <div className="hw-cap">Enregistrer et lancer</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="hw-go flex items-center gap-1.5 px-5"
                  onClick={() => send("relay")}
                  disabled={!canSend}
                  title="Enregistre le set puis lance le relais A→B→A"
                >
                  <Icon name="play" size={14} />
                  Relais A→B→A
                </button>

                <button
                  type="button"
                  className="hw-btn flex items-center gap-1.5 px-3"
                  onClick={() => send("A")}
                  disabled={!canSend}
                  title="Enregistre le set puis le met en file sur le deck A"
                >
                  Deck A
                </button>

                <button
                  type="button"
                  className="hw-btn flex items-center gap-1.5 px-3"
                  onClick={() => send("B")}
                  disabled={!canSend}
                  title="Enregistre le set puis le met en file sur le deck B"
                >
                  Deck B
                </button>

                <button
                  type="button"
                  className="hw-btn flex items-center gap-1.5 px-3"
                  onClick={() => send("open")}
                  disabled={!canSend}
                  title="Enregistre le set puis l'ouvre dans la vue Playlist"
                >
                  <Icon name="send" size={14} />
                  Ouvrir dans Playlist
                </button>

                <button
                  type="button"
                  className={`hw-btn ml-auto flex items-center gap-1.5 px-3`}
                  onClick={save}
                  disabled={isSaved}
                  title="Enregistre le set sans le lancer"
                >
                  {isSaved ? (
                    <>
                      <Icon name="check" size={14} />
                      Enregistré
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={14} />
                      Enregistrer seulement
                    </>
                  )}
                </button>
              </div>
            </div>

            {savedId && (
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-ok">
                <Icon name="check" size={14} />
                <span>Set enregistré dans ta bibliothèque.</span>
                <button
                  type="button"
                  className="hw-btn flex items-center gap-1.5 px-3"
                  onClick={restart}
                >
                  Créer un autre set
                </button>
              </div>
            )}
          </>
        )}

        <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-2 rounded-b-xl border-t border-line bg-front px-4 py-3">
          {step > 1 && (
            <button
              type="button"
              className="hw-btn flex items-center gap-1.5 px-3"
              onClick={back}
            >
              <Icon name="chevron" size={14} className="rotate-90" />
              Retour
            </button>
          )}

          {step === 3 && order !== null && (
            <button
              type="button"
              className="hw-btn flex items-center gap-1.5 px-3"
              onClick={() => build((seed ?? 0) + 1)}
              title="Propose un autre ordre avec les mêmes réglages"
            >
              <Icon name="refresh" size={14} />
              Autre version
            </button>
          )}

          {step < 4 && blockReason && <span className="ml-auto text-[11px] text-neutral-400" role="status">{blockReason}</span>}
          {step < 4 && (
            <button
              type="button"
              className={`hw-go ${blockReason ? "" : "ml-auto"} flex items-center gap-1.5 px-5`}
              onClick={next}
              disabled={blockReason !== ""}
            >
              {step === 1 ? "Suivant : la forme" :
               step === 2 ? "Calculer l'ordre" :
               "Suivant : transitions et envoi"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function StepHead({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div>
      <div className="hw-cap">Étape {n} sur 4</div>
      <h3 className="mt-0.5 text-sm font-black text-neutral-100">{title}</h3>
      <p className="text-[12px] text-neutral-400">{children}</p>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line px-3 py-2">
      <div className="hw-cap">{label}</div>
      <div className="text-[13px] font-semibold text-neutral-100">{children}</div>
    </div>
  );
}

function HealthChips({ health }: { health: ReturnType<typeof setHealth> }) {
  return (
    <>
      {health.smooth > 0 && (
        <div className="flex items-center gap-1 text-[12px] text-ok">
          <span className="font-mono">{health.smooth}</span> fluides
        </div>
      )}
      {health.boost > 0 && (
        <div className="flex items-center gap-1 text-[12px] text-warn">
          <span className="font-mono">{health.boost}</span> montées
        </div>
      )}
      {health.clash > 0 && (
        <div className="flex items-center gap-1 text-[12px] text-bad">
          <span className="font-mono">{health.clash}</span> dissonantes
        </div>
      )}
    </>
  );
}
