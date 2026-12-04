import assert from "node:assert/strict";
import test from "node:test";
import { districts, objectTypes } from "../src/lib/calc.ts";
import { planSites, siteFocus } from "../src/lib/build-sites.ts";
import { constructionParts } from "../src/lib/construction.ts";

const apart = (a: ReturnType<typeof planSites>[number], b: ReturnType<typeof planSites>[number]) =>
  a.x >= b.x + b.width + 20 || b.x >= a.x + a.width + 20 || a.y >= b.y + b.depth + 20 || b.y >= a.y + a.depth + 20;

test("every district has a building site for every object type", () => {
  for (const { id } of districts) for (const type of objectTypes) {
    const [site] = planSites(id, [{ type }]);
    assert.ok(Math.hypot(site.x, site.y) < 900, `${id} ${type}`);
  }
});

test("buildings planned in one district are kept apart, whatever the mix", () => {
  const mix = [{ type: "residential" }, { type: "school" }, { type: "residential" }, { type: "mall" }, { type: "residential" }, { type: "residential" }] as const;
  for (const { id } of districts) {
    const placed = planSites(id, mix);
    assert.equal(placed.length, mix.length);
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++)
      assert.ok(apart(placed[i], placed[j]), `${id}: buildings ${i} and ${j} overlap`);
  }
});

test("a building keeps its site when another building is added after it", () => {
  const one = planSites("center", [{ type: "residential" }]);
  const two = planSites("center", [{ type: "residential" }, { type: "school" }]);
  assert.deepEqual(two[0], one[0]);
});

test("a turned building is drawn depth-wide and width-deep from the same corner", () => {
  const finished = (turned: boolean) => constructionParts("residential", 12, [65.5, 44.84], 1, "#ff5a4e", turned)[0].geometry.coordinates[0];
  const span = (ring: number[][]) => [Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1])) - Math.min(...ring.map(p => p[1]))];
  const [eastA, northA] = span(finished(false)), [eastB, northB] = span(finished(true));
  assert.ok(eastA < northA && eastB > northB, "the 24 × 64 m slab runs north-south, turned it runs east-west");
  const corner = (ring: number[][]) => [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1]))];
  assert.deepEqual(corner(finished(true)).map(v => v.toFixed(7)), corner(finished(false)).map(v => v.toFixed(7)));
});

test("the camera focus covers the district point and its buildings", () => {
  const placed = planSites("center", [{ type: "residential" }, { type: "mall" }]);
  const focus = siteFocus(placed);
  for (const p of [{ x: 0, y: 0 }, ...placed.map(s => ({ x: s.x + s.width, y: s.y + s.depth }))])
    assert.ok(Math.hypot(p.x - focus.x, p.y - focus.y) <= focus.radius + 1e-9);
});
