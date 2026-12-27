"use client";
import { useEffect, useId, useRef, useState } from "react";
import { moduleHelp } from "@/lib/moduleHelp";

// The "?" of a module: a small round button at the corner of its panel that opens its guide in a window.
export function ModuleHelp({ id, inline = false }: { id: string; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const help = moduleHelp(id);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={`Aide : ${help.name}`}
        title={`Comment fonctionne ${help.name}`}
        onClick={() => setOpen(true)}
        className={`hw-btn ${inline ? "" : "absolute right-[68px] top-2 z-20"} w-7 shrink-0`}
      >
        ?
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: "oklch(0 0 0 / 0.6)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="hw-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden !p-0">
            <header className="hw-plate flex items-center gap-3 px-4 py-2">
              <h2 id={titleId} className="text-[18px] font-bold">{help.name}</h2>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} className="hw-btn ml-auto px-3">Fermer</button>
            </header>
            <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4">
              {help.blocks.map((b) => (
                <section key={b.h}>
                  <h3 className="hw-cap mb-1">{b.h}</h3>
                  <p className="text-[13px] leading-relaxed text-soft">{b.p}</p>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
