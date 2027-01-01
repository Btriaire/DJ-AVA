// the songs whose stems left the disk are asked again, the others stay
import assert from "node:assert";
import { stillThere, type PrepReady } from "../lib/stemPrep";
const r = (trackId: string, hash: string, preparedAt: number) => ({ trackId, name: trackId, source: "local", hash, model: "fission", preparedAt }) as PrepReady;
const left = stillThere([r("a", "h1", 1), r("b", "h2", 1), r("c", "h3", 50)], new Set(["h1"]), 10).map((x) => x.trackId);
assert.deepEqual(left, ["a", "c"]);
console.log("check-gone ok");
