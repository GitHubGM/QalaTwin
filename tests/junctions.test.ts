import assert from "node:assert/strict";
import test from "node:test";
import { calculate, districts, getDistrict, type PlannedObject } from "../src/lib/calc.ts";
import {
  cycleSeconds, defaultTrafficSettings, simulateJunction, simulationDuration, trafficProfiles, type TrafficPeriod,
} from "../src/lib/junctions.ts";

const center = getDistrict("center");
const housing: PlannedObject = { type: "residential", people: 1200, floors: 12 };
const school: PlannedObject = { type: "school", people: 300, floors: 3 };

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `expected ${expected}, got ${actual}`);
}

test("normal timing matches the district load, including the cumulative development plan", () => {
  for (const district of districts) {
    const plan = [housing, school];
    const transport = calculate(district, plan).transport;
    const junction = simulateJunction(district, plan, defaultTrafficSettings, 0);
    near(junction.demandPerHour, transport.current + transport.added);
    near(junction.load, transport.after);
    assert.equal(junction.risk, transport.risk);
    assert.equal(junction.queue, 0);
    assert.equal(junction.throughputPerHour, 0);
  }
  near(simulateJunction(center, [housing], defaultTrafficSettings, 0).load, 93.5);
  assert.equal(simulateJunction(center, [{ ...housing, people: 500 }], defaultTrafficSettings, 0).risk, "high");
});

test("red accumulates arrivals, green discharges queued and arriving demand at the signal boundary", () => {
  const start = simulateJunction(center, [], defaultTrafficSettings, 0);
  assert.equal(start.phase, "main");
  assert.equal(start.phaseRemaining, 36);
  const change = simulateJunction(center, [], defaultTrafficSettings, 36);
  assert.equal(change.phase, "side");
  assert.equal(change.phaseRemaining, 24);
  near(change.main.served, 1260 * 36 / 3600);
  near(change.main.queue, 0);
  near(change.side.served, 0);
  near(change.side.queue, 840 * 36 / 3600);
  const next = simulateJunction(center, [], defaultTrafficSettings, cycleSeconds);
  assert.equal(next.phase, "main");
  near(next.side.queue, 0);
  near(next.main.queue, 1260 * 24 / 3600);
});

test("profile and timing controls change traffic demand, effective capacity and simulated queues", () => {
  const normal = simulateJunction(center, [], defaultTrafficSettings, 300);
  const offPeak = simulateJunction(center, [], { ...defaultTrafficSettings, period: "offPeak" }, 300);
  const rush = simulateJunction(center, [], { ...defaultTrafficSettings, period: "rush" }, 300);
  const longerMain = simulateJunction(center, [], { period: "rush", mainGreenPercent: 70 }, 300);
  near(offPeak.demandPerHour, normal.demandPerHour * 0.75);
  near(rush.demandPerHour, normal.demandPerHour * 1.2);
  assert.ok(rush.queue > offPeak.queue);
  near(longerMain.main.capacityPerHour, 1680);
  near(longerMain.side.capacityPerHour, 720);
  assert.ok(longerMain.main.queue < rush.main.queue);
  assert.ok(longerMain.side.queue > rush.side.queue);
  assert.equal(longerMain.load, Math.max(longerMain.main.load, longerMain.side.load));
});

test("all districts conserve vehicles over each signal cycle and at the five-minute cutoff", () => {
  for (const district of districts) {
    for (const period of Object.keys(trafficProfiles) as TrafficPeriod[]) {
      for (const mainGreenPercent of [30, 57, 70]) {
        const settings = { period, mainGreenPercent };
        for (const seconds of [0, 1, 29, 36, 59, 60, 61, 143, 300]) {
          const state = simulateJunction(district, [housing], settings, seconds);
          near(state.arrived, state.demandPerHour * seconds / 3600);
          near(state.served + state.queue, state.arrived);
          for (const approach of [state.main, state.side]) {
            near(approach.served + approach.queue, approach.arrived);
            assert.ok(approach.served >= 0 && approach.queue >= 0);
          }
          assert.ok(state.served <= state.capacityPerHour * seconds / 3600 + 1e-9);
          assert.ok(state.phaseRemaining > 0 && state.phaseRemaining <= cycleSeconds);
        }
      }
    }
  }
});

test("reset, replay and time bounds yield deterministic state", () => {
  const run = (t: number) => simulateJunction(center, [housing], defaultTrafficSettings, t);
  const first = run(120);
  assert.deepEqual(run(-1), run(0));
  assert.deepEqual(run(NaN), run(0));
  assert.deepEqual(run(1000), run(simulationDuration));
  assert.deepEqual(run(120.75), first);
  assert.equal(simulateJunction(center, [], { period: "normal", mainGreenPercent: 0 }, 0).phaseRemaining, 18);
  assert.equal(simulateJunction(center, [], { period: "normal", mainGreenPercent: 100 }, 0).phaseRemaining, 42);
});
