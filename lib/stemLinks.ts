export interface Linked { id: string; source: string; url?: string; stemHash?: string }
export interface Ready { trackId: string; hash: string }

// Returns the songs whose link is wrong with the right hash; right songs are absent.
export function wrongLinks(tracks: readonly Linked[], ready: readonly Ready[]): Map<string, string | undefined> {
  const groups = new Map<string, Linked[]>();
  for (const t of tracks) {
    if (t.stemHash === undefined) continue;
    const g = groups.get(t.stemHash);
    if (g === undefined) groups.set(t.stemHash, [t]);
    else g.push(t);
  }

  const infoByTrack = new Map<string, { has: Set<string>; latest?: string }>();
  for (const r of ready) {
    const info = infoByTrack.get(r.trackId);
    if (info === undefined) infoByTrack.set(r.trackId, { has: new Set([r.hash]), latest: r.hash });
    else {
      info.has.add(r.hash);
      info.latest = r.hash;
    }
  }

  const audio = (t: Linked): string => (t.url !== undefined ? `${t.source}|${t.url}` : `${t.source}|${t.id}`);
  const wrong = new Map<string, string | undefined>();

  for (const [hash, group] of groups) {
    if (group.length < 2) continue;
    const audios = new Set<string>();
    for (const t of group) audios.add(audio(t));
    if (audios.size < 2) continue;

    const confirmedAudios = new Set<string>();
    const unconfirmed: Linked[] = [];
    for (const t of group) {
      const info = infoByTrack.get(t.id);
      if (info !== undefined && info.has.has(hash)) confirmedAudios.add(audio(t));
      else unconfirmed.push(t);
    }

    const hasConfirmed = confirmedAudios.size > 0;
    for (const t of unconfirmed) {
      if (hasConfirmed && confirmedAudios.has(audio(t))) continue;
      const info = infoByTrack.get(t.id);
      const latest = info === undefined ? undefined : info.latest;
      const target = latest !== undefined && latest !== hash ? latest : undefined;
      wrong.set(t.id, target);
    }
  }

  return wrong;
}

// Applies wrongLinks without mutating the input.
export function mendLinks<T extends Linked>(tracks: readonly T[], ready: readonly Ready[]): T[] {
  const wrong = wrongLinks(tracks, ready);
  if (wrong.size === 0) return tracks as T[];

  const out: T[] = [];
  let changed = false;
  for (const t of tracks) {
    if (!wrong.has(t.id)) {
      out.push(t);
      continue;
    }
    changed = true;
    const target = wrong.get(t.id);
    const copy = { ...t } as T;
    if (target === undefined) delete (copy as Linked).stemHash;
    else (copy as Linked).stemHash = target;
    out.push(copy);
  }
  return changed ? out : (tracks as T[]);
}

export function selfTest(): void {
  const assert = (ok: boolean, msg: string): void => {
    if (!ok) throw new Error(msg);
  };

  // Three songs of one hash with one confirmed.
  const t1: Linked[] = [
    { id: 'a', source: 's', url: 'a', stemHash: 'h' },
    { id: 'b', source: 's', url: 'b', stemHash: 'h' },
    { id: 'c', source: 's', url: 'c', stemHash: 'h' },
  ];
  const r1: Ready[] = [
    { trackId: 'a', hash: 'h' },
    { trackId: 'b', hash: 'old' },
    { trackId: 'b', hash: 'b-new' },
  ];
  const w1 = wrongLinks(t1, r1);
  assert(w1.size === 2 && !w1.has('a'), 'confirmed song kept');
  assert(w1.get('b') === 'b-new', 'own latest ready hash taken');
  assert(w1.has('c') && w1.get('c') === undefined, 'unknown hash cleared');

  // A duplicate of the same url kept.
  const t2: Linked[] = [
    { id: 'p', source: 's', url: 'same', stemHash: 'g' },
    { id: 'q', source: 's', url: 'same', stemHash: 'g' },
    { id: 'r', source: 's', url: 'other', stemHash: 'g' },
  ];
  const r2: Ready[] = [{ trackId: 'p', hash: 'g' }];
  const w2 = wrongLinks(t2, r2);
  assert(w2.size === 1 && w2.has('r') && w2.get('r') === undefined, 'duplicate same url kept');

  // Nobody confirmed.
  const t3: Linked[] = [
    { id: 'x', source: 's', url: 'x', stemHash: 'z' },
    { id: 'y', source: 's', url: 'y', stemHash: 'z' },
  ];
  const w3 = wrongLinks(t3, []);
  assert(
    w3.size === 2 && w3.has('x') && w3.get('x') === undefined && w3.has('y') && w3.get('y') === undefined,
    'nobody confirmed: all cleared',
  );

  // Mend keeps untouched references, sets own hash, removes unknown key.
  const m1 = mendLinks(t1, r1);
  assert(m1 !== t1, 'changed array is new');
  assert(m1[0] === t1[0], 'untouched keeps reference');
  assert(m1[1] !== t1[1] && m1[1].stemHash === 'b-new', 'own ready hash set');
  assert(m1[2] !== t1[2] && !('stemHash' in m1[2]), 'unknown hash key removed');
  assert(t1[1].stemHash === 'h' && t1[2].stemHash === 'h', 'input unchanged');

  // Nothing to do returns the same array.
  const ok: Linked[] = [
    { id: 'u1', source: 's', url: 'u', stemHash: 'one' },
    { id: 'u2', source: 's', url: 'v', stemHash: 'two' },
    { id: 'u3', source: 's', url: 'v', stemHash: 'two' },
  ];
  const same = mendLinks(ok, []);
  assert(same === ok, 'nothing to do returns same array');
}
