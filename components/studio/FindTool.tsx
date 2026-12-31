'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface ToolHit {
  id: string;
  label: string;
  where: string;
  keys?: string;
  off?: boolean;
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function rankTools(l: readonly ToolHit[], q: string): ToolHit[] {
  const nq = fold(q).trim();
  if (!nq) return l.slice(0, 40);
  const words = nq.split(/\s+/);
  const first = words[0] ?? '';
  type Scored = { hit: ToolHit; score: number; idx: number };
  const scored: Scored[] = [];
  l.forEach((hit, idx) => {
    const nl = fold(hit.label);
    const nw = fold(hit.where);
    const hay = `${nl} ${nw}`;
    if (!words.every((w) => hay.includes(w))) return;
    let score = 2;
    if (nl.startsWith(nq)) score = 0;
    else if (nl.split(/\s+/).some((w) => w.startsWith(first))) score = 1;
    scored.push({ hit, score, idx });
  });
  scored.sort((a, b) => a.score - b.score || a.idx - b.idx);
  return scored.slice(0, 40).map((x) => x.hit);
}

function check(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`rankTools: ${msg}`);
}

export function selfTest(): void {
  const a: ToolHit = { id: 'a', label: 'Écho', where: 'Effets', keys: 'E' };
  check(rankTools([a], 'ECHO').length === 1, 'accents et casse');

  const b: ToolHit = { id: 'b', label: 'Couper piste', where: 'Édition' };
  check(rankTools([b], 'coupe edit').length === 1, 'tous les mots');
  check(rankTools([b], 'coupe echo').length === 0, 'mot absent');

  const c: ToolHit = { id: 'c', label: 'Super boucle', where: 'X' };
  const d: ToolHit = { id: 'd', label: 'Boucle', where: 'X' };
  const r = rankTools([c, d], 'bou');
  check(r[0]?.id === 'd' && r[1]?.id === 'c', 'score et ordre');

  const many: ToolHit[] = Array.from({ length: 50 }, (_, i) => ({
    id: String(i),
    label: `Outil ${i}`,
    where: 'Test',
  }));
  const e = rankTools(many, '');
  check(e.length === 40 && e[0]?.id === '0', 'vide et limite');
}

export function FindTool(p: {
  list: () => ToolHit[];
  onRun: (id: string) => void;
  onClose: () => void;
}) {
  const [all] = useState<ToolHit[]>(() => p.list());
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [showOff, setShowOff] = useState(true);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const baseId = useId();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (!d.open) d.showModal();
    inputRef.current?.focus();
    return () => {
      if (d.open) d.close();
    };
  }, []);

  const hits = rankTools(all, q);
  const visible = showOff ? hits : hits.filter((h) => !h.off);
  const clamped = visible.length > 0 ? Math.min(active, visible.length - 1) : -1;
  const listId = `${baseId}-list`;
  const activeId = clamped >= 0 ? `${baseId}-opt-${clamped}` : undefined;

  const run = (hit: ToolHit | undefined): void => {
    if (!hit || hit.off) return;
    p.onRun(hit.id);
    p.onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (visible.length === 0) return;
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      setActive((prev) => {
        const cur = Math.min(prev, visible.length - 1);
        return (cur + delta + visible.length) % visible.length;
      });
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      run(clamped >= 0 ? visible[clamped] : undefined);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      if (visible.length > 0) setActive(visible.length - 1);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="ft-dialog"
      aria-label="Rechercher un outil"
      onCancel={(e) => {
        e.preventDefault();
        p.onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) p.onClose();
      }}
    >
      <div className="ft-shell">
        <div className="ft-top">
          <input
            ref={inputRef}
            className="ft-input"
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Que veux-tu faire ? (couper, écho, boucle…)"
            aria-label="Que veux-tu faire ? (couper, écho, boucle…)"
            role="combobox"
            aria-expanded={visible.length > 0}
            aria-controls={visible.length > 0 ? listId : undefined}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
          />
          <button
            type="button"
            className="ft-close"
            aria-label="Fermer la recherche"
            onClick={p.onClose}
          >
            Fermer
          </button>
        </div>

        {visible.length === 0 ? (
          <p className="ft-empty" role="status">
            Rien trouvé. Essaie un autre mot, ou choisis d’abord un bloc : ses outils s’ajoutent à la liste.
          </p>
        ) : (
          <div id={listId} role="listbox" aria-label="Outils" className="ft-list">
            {visible.map((hit, i) => (
              <button
                key={hit.id}
                id={`${baseId}-opt-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === clamped}
                disabled={hit.off}
                className={`ft-opt${hit.off ? ' ft-opt-off' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => run(hit)}
              >
                <span className="ft-label">{hit.label}</span>
                <span className="ft-meta">
                  <span className="ft-where">{hit.where}</span>
                  {hit.keys ? <kbd className="ft-key">{hit.keys}</kbd> : null}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="ft-foot">
          <button
            type="button"
            className="ft-toggle"
            aria-pressed={showOff}
            aria-label="Afficher les outils indisponibles"
            onClick={() => {
              setShowOff((v) => !v);
              setActive(0);
            }}
          >
            Voir aussi les indisponibles
          </button>
          <span className="ft-hint">↑↓ choisir · Entrée lancer · Échap fermer</span>
        </div>
      </div>
    </dialog>
  );
}
