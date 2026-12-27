"use client";
// The DJ's mark on a song, 0 to 5. A click on the mark already given takes it off.
export function Stars({ value = 0, onChange, label }: { value?: number; onChange: (v: number) => void; label: string }) {
  return (
    <span role="group" aria-label={label} className="pl-stars">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" data-on={n <= value} aria-pressed={n === value} aria-label={n === value ? "Retirer la note" : `Noter ${n} sur 5`} title={n === value ? "Retirer la note" : `${n} sur 5`} onClick={() => onChange(n === value ? 0 : n)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill={n <= value ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
            <path d="M12 3l2.8 5.9l6.2.8l-4.6 4.3l1.2 6.4l-5.6-3.2l-5.6 3.2l1.2-6.4L3 9.7l6.2-.8z" />
          </svg>
        </button>
      ))}
    </span>
  );
}
