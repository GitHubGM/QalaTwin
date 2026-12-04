import assert from "node:assert/strict";
import test from "node:test";
import type { PlannedObject } from "../src/lib/calc.ts";
import { movePlan, type PlansByDistrict } from "../src/lib/plans.ts";
import { encodeScenario } from "../src/lib/share.ts";

const housing = { id: 12, type: "residential", floors: 12, people: 1200 } as const;
const school = { id: 35, type: "school", floors: 3, people: 300 } as const;
const mall = { id: 41, type: "mall", floors: 3, people: 3000 } as const;
type Item = PlannedObject & { id: number };

test("moving transfers the entire plan once, retaining IDs, order and unrelated plans", () => {
  const center = [housing, school];
  const merey = [mall];
  const plans: PlansByDistrict<Item> = { center, left_bank: [], merey };
  const moved = movePlan(plans, "center", "left_bank");

  assert.equal(moved.center, undefined);
  assert.equal(moved.left_bank, center);
  assert.equal(moved.merey, merey);
  assert.deepEqual(plans, { center: [housing, school], left_bank: [], merey: [mall] });
  assert.equal(encodeScenario("left_bank", moved), "#d=left_bank&p=left_bank:r12x1200,s3x300;merey:m3x3000");
  assert.equal(movePlan(moved, "center", "left_bank"), moved);
});

test("an occupied destination, the same district and empty sources leave the plans intact", () => {
  const plans: PlansByDistrict<Item> = { center: [housing], left_bank: [school], aray: [] };
  assert.equal(movePlan(plans, "center", "left_bank"), plans);
  assert.equal(movePlan(plans, "center", "center"), plans);
  assert.equal(movePlan(plans, "aray", "merey"), plans);
  assert.equal(movePlan(plans, "astana", "merey"), plans);
  assert.equal(encodeScenario("left_bank", plans), "#d=left_bank&p=center:r12x1200;left_bank:s3x300");
});
