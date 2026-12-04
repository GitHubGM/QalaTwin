import test from "node:test";
import assert from "node:assert/strict";
import { calculate, districtIds, getDistrict, riskLevel } from "../src/lib/calc.ts";
import { districtLocations } from "../src/lib/locations.ts";
import { utilitySegments } from "../src/lib/network-layers.ts";
import type { PlansByDistrict, UtilityLayer } from "../src/lib/network-layers.ts";

const layers: UtilityLayer[] = ["water", "electricity"];
const coupledPlan: PlansByDistrict = {
  center: [{ type: "residential", floors: 12, people: 1200 }],
  astana: [{ type: "school", floors: 3, people: 500 }],
};

test("each utility has a connected schematic tree with one incoming segment per planning area", () => {
  for (const layer of layers) {
    const segments = utilitySegments(layer, {});
    assert.deepEqual(segments.map(segment => segment.districtId), districtIds);
    assert.equal(new Set(segments.map(segment => segment.id)).size, districtIds.length);
    const trunks = segments.filter(segment => segment.served.length === districtIds.length);
    assert.equal(trunks.length, 1);
    for (const segment of segments) {
      assert.deepEqual(segment.to, districtLocations[segment.districtId].coordinates);
      assert.deepEqual(segment.path[0], segment.from);
      assert.deepEqual(segment.path.at(-1), segment.to);
      assert.notDeepEqual(segment.from, segment.to);
      assert.ok(segment.path.every(point => point.every(Number.isFinite)));
      assert.ok(segment.capacity > 0 && Number.isFinite(segment.capacity));
      assert.ok(Number.isFinite(segment.before) && segment.before > 0);
      assert.equal(segment.before, segment.after);
      assert.equal(segment.current, segment.planned);
      assert.equal(segment.risk, riskLevel(segment.after));
      assert.equal(new Set(segment.served).size, segment.served.length);
      assert.ok(segment.served.includes(segment.districtId));
      if (segment !== trunks[0]) {
        const upstream = segments.find(candidate =>
          candidate.to[0] === segment.from[0] && candidate.to[1] === segment.from[1]);
        assert.ok(upstream && segment.served.every(area => upstream.served.includes(area)));
      }
    }
  }
});

test("branches aggregate local demand and capacities; a building affects only its own upstream route", () => {
  for (const layer of layers) {
    const segments = utilitySegments(layer, coupledPlan);
    for (const segment of segments) {
      let expectedBaseline = 0, expectedRating = 0, expectedAdded = 0;
      for (const area of segment.served) {
        const loads = calculate(getDistrict(area), coupledPlan[area] ?? []);
        expectedBaseline += loads[layer].current;
        expectedRating += loads[layer].capacity;
        expectedAdded += loads[layer].added;
      }
      assert.ok(Math.abs(segment.current - expectedBaseline) < 1e-9);
      assert.ok(Math.abs(segment.capacity - expectedRating) < 1e-9);
      assert.ok(Math.abs(segment.planned - segment.current - expectedAdded) < 1e-9);
      assert.ok(Math.abs(segment.after - 100 * segment.planned / segment.capacity) < 1e-9);
      assert.equal(segment.risk, riskLevel(segment.after));
    }
    assert.ok(segments.some(segment => segment.current === segment.planned));
    const trunk = segments.find(segment => segment.served.length === districtIds.length)!;
    const increase = layer === "water" ? 240 + 12.5 : 0.66 + 0.1;
    assert.ok(Math.abs(trunk.planned - trunk.current - increase) < 1e-9);
  }
});

test("the example changes Center's pipe and removing it restores the baseline", () => {
  function centerPipe(plans: PlansByDistrict) {
    return utilitySegments("water", plans).find(segment => segment.districtId === "center")!;
  }
  const example = centerPipe(coupledPlan);
  assert.deepEqual(example.served, ["center"]);
  assert.equal(example.current, 3200);
  assert.equal(example.planned, 3440);
  assert.equal(example.capacity, 4500);
  assert.equal(example.after.toFixed(1), "76.4");
  assert.equal(example.risk, "high");
  assert.deepEqual(centerPipe({ astana: coupledPlan.astana }), centerPipe({}));
});

test("pipe risk uses the unrounded load, including the high boundary and demand beyond capacity", () => {
  function withResidents(people: number) {
    return utilitySegments("water", { center: [{ type: "residential", floors: 1, people }] })
      .find(segment => segment.districtId === "center")!;
  }
  assert.equal(withResidents(4250).after, 90);
  assert.equal(withResidents(4250).risk, "high");
  assert.equal(withResidents(4251).after.toFixed(1), "90.0");
  assert.equal(withResidents(4251).risk, "critical");
  assert.ok(withResidents(10000).after > 100);
});
