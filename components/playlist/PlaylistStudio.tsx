"use client";

import { SetArt } from "../prep/SetArt";
import { SetEditor } from "../prep/SetEditor";
import { setAccent } from "@/lib/setLook";
import { useState, type ReactNode } from "react";
import { Icon, Mosaic } from "../prep/parts";
import { AmbientHero, PlayDisc, QuickSets } from "../prep/AmbientHero";
import { Journey, type JourneyStep } from "../prep/Journey";
import { DeckStrip, type DeckStripProps } from "./DeckStrip";
import { LibraryPane, type LibraryPaneProps } from "./LibraryPane";
import { SetDetail, type SetDetailProps } from "./SetDetail";
import { SetRail, type SetRailProps } from "./SetRail";
import { TRANSITION_LABEL } from "@/lib/transitions";
import type { AudiusTrack } from "@/lib/audius";
import ArtistSearch from "./ArtistSearch";
import { ListImport } from "./ListImport";
import type { Wanted } from "@/lib/listImport";
import { LaunchPanel } from "./LaunchPanel";
import "./playlist.css";

export interface PlaylistStudioProps {
  decks: DeckStripProps;
  rail: SetRailProps;
  detail: SetDetailProps;
  library: LibraryPaneProps;
  extras: ReactNode;
  journey: JourneyStep[];
  onListFound: (t: AudiusTrack) => string; // files a found track, returns its id
  onListMeta: (songs: { id: string; w: Wanted }[]) => void; // tempo, key and markers read in another DJ software
  onCreateWith: (name: string, ids: string[]) => void;
  onAddFound: (t: AudiusTrack) => void; // a track found by artist, filed in the library and added to the open set
  wizard: ReactNode | null;
}

export function PlaylistStudio({ decks, rail, detail, library, extras, wizard, onAddFound, onListFound, onListMeta, onCreateWith }: PlaylistStudioProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(() => {
    if (rail.activeId) {
      return 2;
    }
    return 1;
  });
  // the titles of the open set (detail.tracks is the whole library)
  const setTracks = (detail.playlist?.trackIds ?? []).map((id) => detail.tracks.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t);
  const selectedSet = detail.playlist?.id ?? null; // the set that is open
  const [editingLook, setEditingLook] = useState(false);

  const handleSetSelect = (id: string) => {
    rail.onSelect(id);
    setStep(2);
  };

  const handleNext = () => {
    if (step < 4) setStep(step + 1 as 1 | 2 | 3 | 4);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1 as 1 | 2 | 3 | 4);
  };

  const handleStepClick = (newStep: 1 | 2 | 3 | 4) => {
    if (newStep === 1 || (newStep === 2 && selectedSet) || (newStep === 3 && selectedSet && setTracks.length > 0) || (newStep === 4 && selectedSet && setTracks.length >= 2)) {
      setStep(newStep);
    }
  };

  const stepLabels = [
    { label: "Choisir un set", sub: detail.playlist?.name ?? "Aucun set sélectionné" },
    { label: "Ajouter des titres", sub: `${setTracks.length} titres` },
    { label: "Régler le mix", sub: detail.playlist ? `${TRANSITION_LABEL[detail.playlist.transitionType ?? "fade"]} ${detail.playlist.transitionSec ?? 12} s${detail.playlist.dj?.auto === false ? "" : " · DJ actif"}` : "—" },
    { label: "Lancer", sub: setTracks.length >= 2 ? "Prêt" : `${2 - setTracks.length} titre(s) manque(nt)` }
  ];

  const stepLockedReasons = [
    "",
    "Choisis d'abord un set",
    "Ajoute au moins un titre au set",
    "Ajoute au moins deux titres au set"
  ];

  const readyCount = setTracks.filter((track) => detail.stemOf(track.id).state === "done").length;
  const totalSec = setTracks.reduce((sum, track) => sum + (track.durationSec || 0), 0);
  const bpmValues = setTracks.map(track => track.bpm).filter((bpm): bpm is number => bpm !== undefined && bpm !== null);
  const bpmRange = bpmValues.length > 0 ? `${Math.round(Math.min(...bpmValues))}–${Math.round(Math.max(...bpmValues))} BPM` : "0–0 BPM";

  // why "Suivant" is off, said in words under the buttons
  const nextBlocked: string | null =
    step === 1 && !selectedSet ? "Choisis ou crée un set pour continuer" :
    step === 2 && setTracks.length === 0 ? "Ajoute au moins un titre (recherche d'artiste ou bibliothèque)" :
    step === 3 && setTracks.length < 2 ? "Il faut deux titres pour enchaîner : retourne à l'étape 2" : null;

  // from another DJ software, a file or a text: offered before a set is open too, since it can make one
  const listImport = (
    <ListImport tracks={detail.tracks} setName={detail.playlist?.name ?? null} onFound={onListFound} onMeta={onListMeta} onAdd={(ids) => detail.onAddTracks(ids)} onCreate={(name, ids) => { onCreateWith(name, ids); setStep(2); }} />
  );

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-bold">Mes sets</h2>
              <span className="rounded bg-white/10 px-2 py-px font-mono text-[11px] text-neutral-300">{rail.playlists.length}</span>
              <p className="text-sm text-neutral-400">Ouvre un set, ou crée-en un nouveau</p>
            </div>
            <SetRail
              {...rail}
              onSelect={handleSetSelect}
              onCreate={(name) => {
                rail.onCreate(name);
                setStep(2);
              }}
            />
            {listImport}
          </div>
        );

      case 2:
        return (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
            <div className="flex min-w-0 flex-col gap-3">
              <ArtistSearch setName={detail.playlist?.name ?? null} onAdd={onAddFound} />
              {listImport}
              <LibraryPane {...library} />
            </div>
            <div className="flex flex-col gap-2 lg:sticky lg:top-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-neutral-100">Dans le set : {setTracks.length} titre(s)</h2>
              </div>
              <SetDetail {...detail} view="titles" onOpenLibrary={() => {}} />
            </div>
          </div>
        );

      case 3:
        return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h2 className="text-lg font-bold">Configuration du mix</h2>
              <p className="text-sm text-neutral-400">Règle les enchaînements et les paramètres DJ</p>
            </div>
            <SetDetail
              {...detail}
              view="mix"
              onOpenLibrary={() => {}}
            />
          </div>
        );

      case 4:
        return (
          <>
            <DeckStrip {...decks} />
            <LaunchPanel
              playlist={detail.playlist}
              tracks={setTracks}
              driving={detail.driving}
              onPlay={(dest) => detail.onPlay(dest)}
              onBack={() => setStep(3)}
              ready={readyCount}
              totalSec={totalSec}
              bpmRange={bpmRange}
            />
          </>
        );
    }
  };

  return (
    <div className="prep hw-panel flex flex-1 flex-col gap-4 p-3 sm:p-5">
      {/* Spotify-like header: the open set, its launch button, quick access to the others */}
      <AmbientHero
        level={1}
        label="Sets"
        overline={detail.playlist ? "Set ouvert" : "Tes sets"}
        title={detail.playlist?.name ?? "Sets"}
        cover={detail.playlist ? <SetArt set={detail.playlist} tracks={setTracks} accent={setAccent(detail.playlist, 0, ["#22d3ee"])} size={112} rounded={10} /> : <Mosaic tracks={setTracks} size={112} accent="var(--sk-led)" />}
        subtitle={detail.playlist ? `${setTracks.length} titre(s) · ${Math.round(totalSec / 60)} min · ${bpmRange} · stems ${readyCount}/${setTracks.length}` : "Compose tes sets, règle leurs enchaînements, lance-les sur les platines."}
        actions={
          selectedSet ? (
            <>
              <PlayDisc label={`Lancer ${detail.playlist?.name ?? "le set"}`} onClick={() => rail.onPlay("relay", selectedSet)} disabled={setTracks.length < 2} />
              <span className="text-[13px] text-neutral-100">{setTracks.length >= 2 ? "Lancer en relais A et B" : "Il faut deux titres"}</span>
              <button type="button" className="hw-btn prep-tap px-3" aria-expanded={editingLook} onClick={() => setEditingLook((v) => !v)}>Personnaliser</button>
            </>
          ) : undefined
        }
      >
        {step !== 1 && <QuickSets
          tracks={rail.tracks}
          playlists={rail.playlists.filter((p) => p.id !== selectedSet)}
          onLaunch={(id) => {
            rail.onSelect(id);
            rail.onPlay("relay", id);
          }}
          title="Tes autres sets"
        />}
      </AmbientHero>
      {editingLook && detail.playlist && (
        <div className="hw-panel">
          <SetEditor
            key={detail.playlist.id}
            name={detail.playlist.name}
            cover={detail.playlist.cover}
            look={detail.playlist.look}
            tracks={setTracks}
            accent={setAccent(detail.playlist, 0, ["#22d3ee"])}
            taken={rail.playlists.filter((p) => p.id !== selectedSet).map((p) => p.name)}
            onSave={(name, cover, look) => { if (selectedSet) rail.onUpdateSet(selectedSet, { name, cover, look }); setEditingLook(false); }}
            onCancel={() => setEditingLook(false)}
          />
        </div>
      )}

      <div className="flex flex-col gap-4">
        <Journey
          label="Étapes du set"
          steps={stepLabels.map((s, index) => {
            const n = (index + 1) as 1 | 2 | 3 | 4;
            const locked = (n === 2 && !selectedSet) || (n === 3 && (!selectedSet || setTracks.length === 0)) || (n === 4 && (!selectedSet || setTracks.length < 2));
            return { key: s.label, label: s.label, detail: locked ? stepLockedReasons[index] : s.sub, title: locked ? stepLockedReasons[index] : undefined, state: step === n ? "current" : step > n ? "done" : "todo", onClick: locked ? undefined : () => handleStepClick(n) };
          })}
        />

        <div className="flex flex-col gap-4">
          {renderStepContent()}
        </div>

        <div className="sticky bottom-0 z-10 -mx-3 mt-2 flex items-center gap-3 border-t border-neutral-800 bg-neutral-950/90 px-3 py-2.5 backdrop-blur sm:-mx-5 sm:px-5">
          {step > 1 && (
            <button type="button" className="hw-btn inline-flex items-center gap-2 whitespace-nowrap px-4" onClick={handleBack}>
              <Icon name="chevron" className="transform rotate-90" /> Retour
            </button>
          )}
          <span className="min-w-0 flex-1 truncate text-center text-[11px] text-neutral-400" aria-live="polite">
            {nextBlocked ?? (detail.playlist ? `${detail.playlist.name} · ${setTracks.length} titre(s)${totalSec ? ` · ${Math.round(totalSec / 60)} min` : ""}` : "")}
          </span>
          {step < 4 && (
            <button type="button" className="hw-go ml-auto inline-flex items-center gap-2 whitespace-nowrap px-5" onClick={handleNext} disabled={!!nextBlocked}>
              Suivant : {stepLabels[step].label} <Icon name="chevron" className="transform -rotate-90" />
            </button>
          )}
        </div>
      </div>

      {wizard && (
        <div className="fixed inset-0 bg-neutral-900/75 z-50 flex items-center justify-center p-4">
          <div className="bg-neutral-800 rounded-lg p-4 w-full max-w-3xl max-h-[90vh] overflow-auto">
            {wizard}
          </div>
        </div>
      )}

      {extras}
    </div>
  );
}
