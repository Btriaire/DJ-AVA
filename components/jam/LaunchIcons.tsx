"use client";
// Small vector icons for the launch buttons (no emoji or text symbols that a system may draw as emoji)
export function PlayIcon({ size = 12 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 12 12" className="inline-block"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor" /></svg>;
}
export function StopIcon({ size = 12 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 12 12" className="inline-block"><rect x="2" y="2" width="8" height="8" rx="1" fill="currentColor" /></svg>;
}
export function QueueIcon({ size = 12 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 12 12" className="inline-block"><path d="M2 2h6a2 2 0 0 1 2 2v3M10 7 8 5m2 2 2-2M2 9h5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
