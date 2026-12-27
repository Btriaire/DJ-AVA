"use client";

// A character display: fixed-width lines, cyan on black glass.
// cursor: one character shown in inverse video, as the real ones do (where the playback is, which field is being edited)
export function HwLcd({ lines, cols = 16, label, cursor }: { lines: string[]; cols?: number; label: string; cursor?: { line: number; col: number } | null }) {
  return (
    <div role="img" aria-label={`${label} : ${lines.join(" / ")}`} className="hw-screen inline-block max-w-full overflow-hidden px-2 py-1 uppercase text-led">
      {lines.map((line, i) => {
        const text = line.padEnd(cols).slice(0, Math.max(cols, line.length)), at = cursor?.line === i && cursor.col >= 0 && cursor.col < text.length ? cursor.col : -1;
        return (
          <div key={i} aria-hidden="true" className="whitespace-pre font-mono text-[14px] font-bold leading-[1.25] tracking-widest" style={{ minWidth: `${cols}ch` }}>
            {at < 0 ? text : <>{text.slice(0, at)}<span className="bg-led text-on">{text[at]}</span>{text.slice(at + 1)}</>}
          </div>
        );
      })}
    </div>
  );
}
