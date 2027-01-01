// light or lossless stems: each song is asked for in the form it was kept in
import assert from "node:assert";
import { hashesByModel, prepQs, qsOf, setServed, setServedLight } from "../lib/stemPrep";
import { sortCached } from "../lib/stems";
const F = qsOf(true), L = qsOf(false), r = sortCached([
  { hash: "a", model: "fission", qs: F }, { hash: "a", model: "htdemucs_6s", qs: L }, // both: the lossless one, with ITS model
  { hash: "b", model: "fission", qs: L }, { hash: "b", model: "htdemucs_6s", qs: L }, { hash: "c", model: "htdemucs", qs: "" },
], F, L);
assert.deepEqual(r, { hashes: ["a", "b", "c"], prepared: { a: "fission", b: "htdemucs_6s" }, light: ["b"] });
setServed(r.prepared as never); setServedLight(r.light);
assert.equal(prepQs("a"), "&ultra=1&wav=1"); assert.equal(prepQs("b"), "&ultra=1"); assert.equal(prepQs(undefined), F);
setServed({ a: "fission", b: "fission" }); // same model, kept two ways: two calls
assert.deepEqual(hashesByModel(["a", "b"]), [["fission", F, ["a"]], ["fission", L, ["b"]]]);
console.log("check-store ok");
import { afterStems } from "../lib/stemPrep";
import { demoStemSpace } from "../lib/stemRoom";
setServedLight([]); assert.equal(prepQs("a"), F); afterStems("light", ["a"]); assert.equal(prepQs("a"), L); // made lighter: asked as light
void demoStemSpace().then(() => console.log("stem space ok"));
