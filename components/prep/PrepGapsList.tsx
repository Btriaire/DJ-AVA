"use client";
import type { PrepGap } from "@/lib/prepGaps";

export function PrepGapsList({ gaps }: { gaps: PrepGap[] }) {
  if (gaps.length === 0) {
    return null;
  }

  return (
    <details className="hw-group">
      <summary className="hw-cap flex cursor-pointer list-none items-center gap-2 px-3 py-2">
        <i aria-hidden="true" className="hw-lamp" data-on style={{ ["--led" as string]: "var(--sk-warn)" }} />
        {`${gaps.length} titre${gaps.length > 1 ? "s" : ""} à compléter`}
        <span className="ml-auto font-normal normal-case tracking-normal text-soft">détail</span>
      </summary>
      <ul className="flex max-h-[220px] flex-col gap-1 overflow-y-auto px-3 pb-3" role="list">
        {gaps.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink">
            <span className="min-w-0 flex-1 truncate">{g.name}</span>
            {g.missing.map((m) => (
              <span key={m} className="text-[11px] text-warn">{m}</span>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}
