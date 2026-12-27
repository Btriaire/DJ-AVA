"use client";

import { useEffect } from "react";
import { SHORTCUT_SECTIONS, type ShortcutSection } from "@/lib/uiHelpers";

interface ShortcutHelpProps {
  open: boolean;
  activeSection?: ShortcutSection["id"];
  onClose: () => void;
}

export function ShortcutHelp({ open, activeSection, onClose }: ShortcutHelpProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  const sortedSections = [...SHORTCUT_SECTIONS].sort((a, b) => {
    if (a.id === activeSection) return -1;
    if (b.id === activeSection) return 1;
    return 0;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Raccourcis clavier"
        className="hw-panel w-full max-w-2xl max-h-[85vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Raccourcis clavier</h2>
            <p className="text-xs text-neutral-400 mt-1">
              Astuces rapides pour piloter DJ-AVA sans quitter le clavier
            </p>
          </div>
          <button
            type="button"
            className="hw-btn px-3 text-xs"
            onClick={onClose}
          >
            Fermer
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {sortedSections.map((section) => (
            <div
              key={section.id}
              className="rounded-lg border border-white/10 bg-black/20 p-3 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">{section.title}</h3>
                {section.id === activeSection && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-led">
                    Vue active
                  </span>
                )}
              </div>
              <ul className="flex flex-col gap-1.5">
                {section.items.map((shortcut) => (
                  <li key={shortcut.keys} className="flex items-center gap-2 text-xs text-neutral-300">
                    <kbd className="shrink-0 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-bold text-neutral-100">
                      {shortcut.keys}
                    </kbd>
                    <span>{shortcut.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ShortcutHelp;
