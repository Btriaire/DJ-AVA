// A set without a title is never stored nor listed; the one being filled is only seen by the page that fills it.
import assert from "node:assert/strict";
const kept = new Map<string, string>();
Object.assign(globalThis, { window: globalThis, localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
void (async () => {
  const { loadLibrary, saveLibrary, loadPlaylistTrash } = await import("../lib/library");
  const set = (id: string, trackIds: string[]) => ({ id, name: id, trackIds }), ids = (all = false) => loadLibrary(all).playlists.map((p) => p.id).join();
  const save = (l: ReturnType<typeof set>[], page = true) => saveLibrary({ tracks: [], playlists: l }, page);
  save([set("a", ["1"]), set("b", [])]);
  assert.equal(ids(), "a"); assert.equal(ids(true), "a,b");
  save([set("a", ["1", "2"])], false); assert.equal(ids(true), "a,b", "another page that saves does not lose the one being filled");
  save([set("a", ["1"]), set("b", ["3"])]); assert.equal(ids(), "a,b"); assert.equal(ids(true), "a,b");
  save([set("a", ["1"]), set("b", [])]); assert.equal(ids(), "a", "emptied: gone"); assert.ok(loadPlaylistTrash()[0].playlists.some((p) => p.id === "b" && p.trackIds.length === 1), "and in the bin with its titles");
  save([set("a", ["1"])]); assert.equal(ids(true), "a", "deleted by its page");
  console.log("Sets: ok");
})();
