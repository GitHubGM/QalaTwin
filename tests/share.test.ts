import test from "node:test";
import assert from "node:assert/strict";
import { decodeScenario, encodeScenario, maxSharedObjects } from "../src/lib/share.ts";
import type { PlannedObject } from "../src/lib/calc.ts";

const home: PlannedObject = { type: "residential", floors: 12, people: 1200 };
const school: PlannedObject = { type: "school", floors: 3, people: 300 };
const mall: PlannedObject = { type: "mall", floors: 3, people: 3000 };

test("scenario links round-trip all districts and buildings with readable stable codes", () => {
  const plans = { merey: [mall], center: [home, school] };
  const hash = encodeScenario("center", plans);
  assert.equal(hash, "#d=center&p=center:r12x1200,s3x300;merey:m3x3000");
  assert.deepEqual(decodeScenario(hash), { selected: "center", plans });
  assert.deepEqual(decodeScenario(encodeScenario("left_bank", plans)), { selected: "left_bank", plans });
});

test("empty or unrelated hashes restore no objects, and a district can be selected without a plan", () => {
  assert.deepEqual(decodeScenario(""), { selected: "center", plans: {} });
  assert.deepEqual(decodeScenario("#scenario-results"), { selected: "center", plans: {} });
  assert.deepEqual(decodeScenario(encodeScenario("left_bank", { left_bank: [] })), { selected: "left_bank", plans: {} });
});

test("shared objects must have a supported type and valid integer floors and people", () => {
  const values = "r0x200,r26x10,s3x0,m4x10001,r1.2x4,s3x1.5,z1x2,r-3x10,r12x1200:extra,%FF,s3x300";
  assert.deepEqual(decodeScenario("#d=merey&p=merey:" + values), { selected: "merey", plans: { merey: [school] } });
});

test("unknown districts are ignored and repeated groups append to the same district", () => {
  const result = decodeScenario("#d=unknown&p=missing:r12x1200;constructor:s3x300;__proto__:s3x300;merey:m3x3000&p=merey%3As3x300");
  assert.deepEqual(result, { selected: "merey", plans: { merey: [mall, school] } });
  assert.deepEqual(decodeScenario("#d=missing&p=unknown:r12x1200"), { selected: "center", plans: {} });
});

test("the 50-object limit counts only valid objects and applies across districts", () => {
  const invalid = Array(maxSharedObjects).fill("r0x8").join(",");
  const almostFull = Array(maxSharedObjects - 1).fill("r12x1200").join(",");
  const result = decodeScenario("#d=merey&p=center:" + invalid + "," + almostFull + ";merey:s3x300,m3x3000");
  assert.equal(result.selected, "merey");
  assert.deepEqual(result.plans.center, Array(maxSharedObjects - 1).fill(home));
  assert.deepEqual(result.plans.merey, [school]);
});
