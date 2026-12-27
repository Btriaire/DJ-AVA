"use client";
import { ReactNode, useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

try {
  open = localStorage.getItem("djsynth.jamhelp.v1") === "1";
} catch {}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return open;
}

function getServerSnapshot() {
  return false;
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function JamHelp({ children }: { children: ReactNode }) {
  const isOpen = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const handleToggle = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (e.currentTarget.open !== open) {
      open = e.currentTarget.open;
      try {
        localStorage.setItem("djsynth.jamhelp.v1", open ? "1" : "0");
      } catch {}
      notifyListeners();
    }
  };

  return (
    <details
      className="group"
      open={isOpen}
      onToggle={handleToggle}
    >
      <summary className="hw-cap cursor-pointer select-none">
        Aide
      </summary>
      <div className="mt-1 text-[11px] leading-relaxed text-soft">
        {children}
      </div>
    </details>
  );
}
