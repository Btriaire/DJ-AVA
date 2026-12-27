"use client";

export function CellList({ metas, openId, auditioning, colorOf, kindLabel, onOpen, onAudition }: {
  metas: { id: string; name: string; stem: string; bpm: number }[];
  openId: string | null; auditioning: string | null;
  colorOf: (stem: string) => string;
  kindLabel: (id: string) => string;
  onOpen: (id: string) => void;
  onAudition: (id: string, down: boolean) => void;
}) {
  if (metas.length === 0) {
    return (
      <p className="text-[11px] text-soft">
        Aucune cellule sauvée. Dans le Stem Sample Pad, bouton Sauver sous un pad.
      </p>
    );
  }

  return (
    <ul role="list" className="flex flex-col gap-1 max-h-[420px] overflow-y-auto pr-1">
      {metas.map((m) => {
        const isOpen = openId === m.id;
        const isAuditioning = auditioning === m.id;
        const stemColor = colorOf(m.stem);

        return (
          <li
            key={m.id}
            className="prep-row flex items-center gap-2 px-1.5 py-1"
            data-checked={isOpen || undefined}
          >
            <button className="hw-transport !h-7 !w-7 shrink-0"
              type="button"
              aria-label={`Maintenir pour écouter ${m.name}`}
              title="Maintenir pour écouter"
              style={{ background: isAuditioning ? stemColor : undefined, color: isAuditioning ? "var(--sk-on)" : undefined }}
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                onAudition(m.id, true);
              }}
              onPointerUp={() => onAudition(m.id, false)}
              onPointerCancel={() => onAudition(m.id, false)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                <path d="M2 1 L9 5 L2 9 Z" />
              </svg>
            </button>

            <button
              type="button"
              aria-label={`Ouvrir ${m.name}`}
              aria-current={isOpen ? "true" : undefined}
              onClick={() => onOpen(m.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <i aria-hidden="true" className="hw-lamp shrink-0" data-on style={{ ["--led" as string]: stemColor }} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[12px] font-bold">
                  {m.name}
                </span>
                <span className="truncate text-[11px] text-soft">
                  {kindLabel(m.id)} · {Math.round(m.bpm)} BPM
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
