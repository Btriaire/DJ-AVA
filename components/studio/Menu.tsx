"use client";
import type { ReactNode } from "react";
// A menu of the studio: the platform's own fold, one open at a time (same name), closed when one goes elsewhere.
export function Menu({ label, title, hot, up, name = "lg-menu", children, onOpen }: { onOpen?: () => void; label: ReactNode; title?: string; hot?: boolean; up?: boolean; name?: string; children: ReactNode }) {
  return (
    <details className="lg-menu" name={name} data-up={up || undefined} onToggle={(e) => { if (e.currentTarget.open) onOpen?.(); }} onKeyDown={(e) => { if (e.key === "Escape" && e.currentTarget.open) { e.stopPropagation(); e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
      <summary className="hw-btn" data-hot={hot || undefined} title={title}>{label}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4h8L6 9z" /></svg></summary>
      <div tabIndex={-1}>{children}</div>
    </details>
  );
}
