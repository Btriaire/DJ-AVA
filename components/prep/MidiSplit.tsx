"use client";

import { HwButton } from "../hw/HwButton";

// Static toolbar: split picked notes into a separate track (no state, no effects)
export function MidiSplit(p: {
  picking: boolean; onPicking: (on: boolean) => void;
  whole: boolean; onWhole: (on: boolean) => void;
  count: number; total: number;
  child: boolean;
  parent: string; next: string;
  dirty: boolean;
  busy: boolean;
  onPropose: () => void; onSend: () => void; onErase: () => void; onClear: () => void; onMerge: () => void;
}) {
  const { picking, onPicking, whole, onWhole, count, total, child, parent, next, dirty, busy } = p;
  const { onPropose, onSend, onErase, onClear, onMerge } = p;

  // Correct singular/plural for the picked-notes counter
  const pickedLabel =
    `${count} note${count > 1 ? "s" : ""} choisie${count > 1 ? "s" : ""} sur ${total}`;

  // Send button title: blocked when every note is picked, dirty suffix when needed
  const sendTitle =
    count === total
      ? "Il faut laisser au moins une note dans cette piste"
      : "Ces notes deviennent une piste à part, avec son fichier et son VST. Le tout est enregistré." +
        (dirty ? " Tes autres corrections sont enregistrées avec." : "");

  return (
    <div role="group" aria-label="Séparer en plusieurs pistes" className="flex flex-wrap items-center gap-2">
      <span className="text-xs" style={{ color: "oklch(0.80 0.01 230)" }}>Séparer</span>

      {/* Draw a selection frame on the score */}
      <HwButton
        label="Choisir des notes"
        on={picking}
        onClick={() => onPicking(!picking)}
        disabled={busy}
        title="Dessine un cadre autour des notes à séparer"
      />

      {/* Exclusive scope: inside frame vs same pitches everywhere */}
      <HwButton
        label="Dans le cadre"
        on={!whole}
        onClick={() => onWhole(false)}
        disabled={busy}
        title="Seulement les notes du cadre"
      />
      <HwButton
        label="Ces hauteurs partout"
        on={whole}
        onClick={() => onWhole(true)}
        disabled={busy}
        title="Toutes les notes de ces hauteurs, dans tout le morceau"
      />

      {/* Suggest a pitch cut between high and low parts */}
      <HwButton
        label="Proposer aigus / graves"
        on={false}
        onClick={onPropose}
        disabled={busy}
        title="Chercher la hauteur qui sépare le mieux deux parties"
      />

      {/* Picked notes summary and actions */}
      {count > 0 && (
        <>
          <span className="text-xs" style={{ color: "oklch(0.80 0.01 230)" }}>{pickedLabel}</span>
          <button
            type="button"
            className="hw-go min-h-9 px-3 text-[12px]"
            disabled={busy || count === total}
            title={sendTitle}
            onClick={onSend}
          >
            {`Envoyer vers « ${next} »`}
          </button>
          <HwButton
            label="Effacer ces notes"
            on={false}
            onClick={onErase}
            disabled={busy}
            title="Retirer les notes choisies de cette piste"
          />
          <HwButton
            label="Annuler le choix"
            on={false}
            onClick={onClear}
            disabled={busy}
            title="Vider la sélection de notes"
          />
        </>
      )}

      {/* Merge back into the original track when this track came from a split */}
      {child && (
        <HwButton
          label={`Rendre à « ${parent} »`}
          on={false}
          onClick={onMerge}
          disabled={busy}
          title="Remettre toutes ces notes dans leur piste d'origine et supprimer celle-ci"
        />
      )}
    </div>
  );
}
