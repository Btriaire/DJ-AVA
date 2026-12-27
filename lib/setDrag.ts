export const DRAG_TRACKS = "application/x-djsynth-tracks";
export const DRAG_SET_ROW = "application/x-djsynth-setrow";
export const DRAG_META = "application/x-djsynth-meta";
export const DRAG_ONLINE = "application/x-djsynth-online";

export interface DragMeta {
  source: "library" | "set" | "category" | "set-item";
  setId?: string;
  rowIndex?: number;
  label?: string;
  categoryKind?: "theme" | "group" | "tag";
  categoryValue?: string;
  count: number;
}

let activeDrag: { ids: string[]; meta: DragMeta; online?: unknown } | null = null;

export function beginTrackDrag(dt: DataTransfer, ids: string[], meta: DragMeta): void {
  const clean = Array.from(new Set(ids.filter((id) => id !== "")));
  activeDrag = { ids: clean, meta };
  dt.setData(DRAG_TRACKS, JSON.stringify(clean));
  dt.setData(DRAG_META, JSON.stringify(meta));
  if (meta.rowIndex !== undefined) {
    dt.setData(DRAG_SET_ROW, String(meta.rowIndex));
  }
  dt.effectAllowed = "copyMove";
}

export function beginOnlineDrag(dt: DataTransfer, track: unknown, label: string): void {
  activeDrag = { ids: [], meta: { source: "library", label, count: 1 }, online: track };
  dt.setData(DRAG_ONLINE, JSON.stringify(track));
  dt.effectAllowed = "copy";
}

export function endDrag(): void {
  activeDrag = null;
}

export function peekDrag(): { ids: string[]; meta: DragMeta; online?: unknown } | null {
  return activeDrag;
}

export function hasTrackDrag(dt: DataTransfer): boolean {
  return (activeDrag !== null && activeDrag.ids.length > 0) || dt.types.includes(DRAG_TRACKS);
}

export function hasAnyStudioDrag(dt: DataTransfer): boolean {
  return hasTrackDrag(dt) || (activeDrag !== null && activeDrag.online !== undefined) || dt.types.includes(DRAG_ONLINE);
}

export function readTrackDrag(dt: DataTransfer): { ids: string[]; meta: DragMeta | null } {
  let ids: string[] = [];
  const rawIds = dt.getData(DRAG_TRACKS);
  if (rawIds) {
    try {
      const parsed = JSON.parse(rawIds);
      if (Array.isArray(parsed)) {
        ids = parsed.filter((x): x is string => typeof x === "string");
      }
    } catch {
      ids = [];
    }
  } else if (activeDrag !== null) {
    ids = activeDrag.ids;
  }

  let meta: DragMeta | null = null;
  const rawMeta = dt.getData(DRAG_META);
  if (rawMeta) {
    try {
      const parsed = JSON.parse(rawMeta);
      if (parsed !== null && typeof parsed === "object") {
        meta = parsed as DragMeta;
      }
    } catch {
      meta = null;
    }
  } else if (activeDrag !== null) {
    meta = activeDrag.meta;
  }

  return { ids, meta };
}

export function readOnlineDrag<T>(dt: DataTransfer): T | null {
  const raw = dt.getData(DRAG_ONLINE);
  if (raw) {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  if (activeDrag !== null && activeDrag.online !== undefined) {
    return activeDrag.online as T;
  }
  return null;
}

export function collectCategoryTracks(
  tracks: readonly { id: string; theme?: string; group?: string; tags?: string[] }[],
  kind: "theme" | "group" | "tag",
  value: string
): string[] {
  const result: string[] = [];
  for (const t of tracks) {
    if (kind === "theme") {
      if (t.theme === value) result.push(t.id);
    } else if (kind === "group") {
      if (t.group === value) result.push(t.id);
    } else {
      if (t.tags !== undefined && t.tags.includes(value)) result.push(t.id);
    }
  }
  return result;
}

export function listCategories(
  tracks: readonly { id: string; theme?: string; group?: string; tags?: string[] }[]
): { themes: { name: string; count: number }[]; groups: { name: string; count: number }[]; tags: { name: string; count: number }[] } {
  const themeMap = new Map<string, number>();
  const groupMap = new Map<string, number>();
  const tagMap = new Map<string, number>();

  for (const t of tracks) {
    if (t.theme !== undefined && t.theme !== "") {
      themeMap.set(t.theme, (themeMap.get(t.theme) ?? 0) + 1);
    }
    if (t.group !== undefined && t.group !== "") {
      groupMap.set(t.group, (groupMap.get(t.group) ?? 0) + 1);
    }
    if (t.tags !== undefined) {
      for (const tag of t.tags) {
        if (tag !== "") {
          tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
        }
      }
    }
  }

  const sortFn = (a: { name: string; count: number }, b: { name: string; count: number }): number => {
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name);
  };

  const themes = Array.from(themeMap.entries()).map(([name, count]) => ({ name, count })).sort(sortFn);
  const groups = Array.from(groupMap.entries()).map(([name, count]) => ({ name, count })).sort(sortFn);
  const tags = Array.from(tagMap.entries()).map(([name, count]) => ({ name, count })).sort(sortFn);

  return { themes, groups, tags };
}

export function selfTest(): void {
  const mockData = new Map<string, string>();
  const mockTypes: string[] = [];
  const mockDt = {
    effectAllowed: "none",
    get types() {
      return mockTypes;
    },
    setData: (type: string, data: string) => {
      mockData.set(type, data);
      if (!mockTypes.includes(type)) mockTypes.push(type);
    },
    getData: (type: string) => mockData.get(type) ?? "",
  } as unknown as DataTransfer;

  const assert = (ok: boolean, msg: string) => {
    if (!ok) throw new Error(`setDrag: ${msg}`);
  };

  beginTrackDrag(mockDt, ["t1", "t2", "t1"], { source: "library", count: 2, label: "2 titres" });
  assert(hasTrackDrag(mockDt) && hasAnyStudioDrag(mockDt), "hasTrackDrag");
  const read = readTrackDrag(mockDt);
  assert(read.ids.length === 2 && read.ids[0] === "t1" && read.meta?.source === "library", "readTrackDrag");
  assert(peekDrag()?.ids.length === 2, "peekDrag");
  endDrag();
  assert(peekDrag() === null, "endDrag clears memory");

  const tracks = [
    { id: "1", theme: "House", group: "Daft Punk", tags: ["peak", "club"] },
    { id: "2", theme: "House", group: "Modjo", tags: ["club"] },
    { id: "3", theme: "Chill", group: "Air", tags: ["warm"] },
  ];
  assert(collectCategoryTracks(tracks, "theme", "House").length === 2, "collect theme");
  assert(collectCategoryTracks(tracks, "group", "Air")[0] === "3", "collect group");
  assert(collectCategoryTracks(tracks, "tag", "club").length === 2, "collect tag");
  const cats = listCategories(tracks);
  assert(cats.themes[0].name === "House" && cats.themes[0].count === 2, "listCategories themes");
  assert(cats.tags[0].name === "club" && cats.tags[0].count === 2, "listCategories tags");
}
