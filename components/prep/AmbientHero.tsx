// Header of the main views: the name plate, the main key
"use client";

import type { ReactNode } from "react";

export function AmbientHero({ label, cover, overline, title, subtitle, actions, children, level = 2 }: {
  level?: 1 | 2; // 1 when the hero is the page title
  label: string;
  cover?: ReactNode;
  overline: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const H = level === 1 ? "h1" : "h2";
  return (
    <section aria-label={label} className="hw-group overflow-hidden">
      <header className="hw-plate flex flex-wrap items-baseline gap-x-3 px-4 py-2"><H className="page-title min-w-0">{title}</H>{overline !== title && <span className="text-[13px]">{overline}</span>}</header>
      <div className="flex flex-wrap items-center gap-5 p-4">
        {cover}
        <div className="flex min-w-0 flex-1 basis-[280px] flex-col gap-3">
          {subtitle && <div className="text-[13px]">{subtitle}</div>}
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
      </div>
      {children && <div className="border-t border-line p-4">{children}</div>}
    </section>
  );
}

export function PlayDisc({ size = 56, onClick, disabled, label }: { size?: 56 | 36; onClick?: () => void; disabled?: boolean; label: string }) {
  const sizeClass = size === 56 ? "w-14 h-14" : "w-9 h-9";
  const iconSize = size === 56 ? 26 : 14;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`${sizeClass} hw-transport hw-transport-play`}
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 5v14l11-7z" />
      </svg>
    </button>
  );
}

