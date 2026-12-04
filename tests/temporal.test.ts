import assert from "node:assert/strict";
import test from "node:test";
import { calculate, getDistrict, networks } from "../src/lib/calc.ts";
import { loadStatistics, seasonIds } from "../src/lib/temporal.ts";

const center = getDistrict("center");
const housing = [{ type: "residential" as const, floors: 12, people: 1200 }];

test("the annual peak without a plan equals the current load used everywhere else", () => {
  const loads = calculate(center, []);
  for (const network of networks) {
    const stats = loadStatistics(center, [], network);
    assert.ok(Math.abs(stats.peakHour.without - loads[network].before) < 1e-9, network);
  }
});

test("with a plan the peak lies between the current load and the non-coincident sum", () => {
  const loads = calculate(center, housing);
  for (const network of networks) {
    const stats = loadStatistics(center, housing, network);
    assert.ok(stats.peakHour.with > loads[network].before, network);
    assert.ok(stats.peakHour.with <= loads[network].after + 1e-9, network);
  }
});

test("series have the expected lengths and seasons cover the year", () => {
  const stats = loadStatistics(center, housing, "electricity");
  assert.equal(stats.day.length, 24);
  assert.equal(stats.week.length, 7);
  assert.equal(stats.year.length, 12);
  assert.deepEqual(Object.keys(stats.season).sort(), [...seasonIds].sort());
  // Electricity peaks in summer in Kyzylorda.
  assert.equal(stats.peakMonth >= 5 && stats.peakMonth <= 7, true);
});

test("a school adds almost nothing in the summer holidays", () => {
  const school = [{ type: "school" as const, floors: 3, people: 1000 }];
  const stats = loadStatistics(center, school, "transport");
  const july = stats.year[6], september = stats.year[8];
  assert.ok(july.with - july.without < (september.with - september.without) / 5);
});
