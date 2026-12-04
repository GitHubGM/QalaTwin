import assert from "node:assert/strict";
import test from "node:test";
import { constructionParts, layoutFor, storeyHeight } from "../src/lib/construction.ts";

const origin = [65.5, 44.84] as const;
const parts = (type: "residential" | "school" | "mall", progress: number) =>
  constructionParts(type, 12, origin, progress, "#ff5a4e");
const kinds = (list: ReturnType<typeof parts>) => new Set(list.map(f => f.properties.part));

test("an empty plot has nothing to draw and a finished building has only its final volume", () => {
  assert.equal(parts("residential", 0).length, 0);
  const done = parts("residential", 1);
  assert.deepEqual([...kinds(done)], ["solid"]);
  assert.equal(done[0].properties.height, 12 * storeyHeight);
  assert.equal(done[0].properties.color, "#ff5a4e");
});

test("mid-construction shows the site, the rising structure, a storey frame and a crane", () => {
  const mid = parts("residential", 0.5);
  for (const part of ["fence", "foundation", "solid", "frame", "crane"]) assert.ok(kinds(mid).has(part as never), part);
  const solid = mid.find(f => f.properties.part === "solid")!;
  assert.ok(solid.properties.height > 0 && solid.properties.height < 12 * storeyHeight);
  assert.equal(solid.properties.height % storeyHeight === 0 || Math.abs(solid.properties.height / storeyHeight - Math.round(solid.properties.height / storeyHeight)) < 1e-9, true);
});

test("the structure only grows as construction progresses", () => {
  let last = 0;
  for (let p = 0.1; p <= 1; p += 0.05) {
    const height = Math.max(0, ...parts("residential", p).filter(f => f.properties.part === "solid").map(f => f.properties.height));
    assert.ok(height >= last, "height at " + p.toFixed(2));
    last = height;
  }
});

test("each building type has its own shape and crane setup", () => {
  assert.equal(layoutFor("school").wings.length, 3);
  assert.equal(layoutFor("mall").cranes.length, 2);
  assert.ok(kinds(parts("mall", 1)).has("roof"));
  // The school's side wings start after the main wing.
  const early = parts("school", 0.3).filter(f => f.properties.part === "solid");
  assert.equal(early.length, 1);
});
