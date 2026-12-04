import test from "node:test";
import assert from "node:assert/strict";
import {
  annualGrowth, applyMeasures, calculate, demandForObject, districts, districtIds, estimateMeasures, getDistrict, headroom,
  forecastCriticalYears, networks, projectDistrict, rankDistricts, riskLevel, validateObject, yearsUntilCritical,
} from "../src/lib/calc.ts";
import type { PlannedObject } from "../src/lib/calc.ts";
import { dictionaries } from "../src/i18n/index.ts";
import { districtLocations } from "../src/lib/locations.ts";
import { socialNeeds } from "../src/lib/social.ts";

const housing: PlannedObject = { type: "residential", floors: 12, people: 1200 };
const mall: PlannedObject = { type: "mall", floors: 3, people: 3000 };

test("1,200 residents require 216 school places and 120 kindergarten places", () => {
  assert.deepEqual(socialNeeds([housing]), {
    residents: 1200, schoolPlacesRequired: 216, kindergartenPlacesRequired: 120,
    schoolPlacesPlanned: 0, schoolPlacesBalance: -216,
  });
});

test("300 planned school places give a surplus of 84 without increasing the resident count", () => {
  assert.deepEqual(socialNeeds([housing, { type: "school", floors: 3, people: 300 }]), {
    residents: 1200, schoolPlacesRequired: 216, kindergartenPlacesRequired: 120,
    schoolPlacesPlanned: 300, schoolPlacesBalance: 84,
  });
});

test("malls add no residents or education places", () => {
  assert.deepEqual(socialNeeds([mall]), {
    residents: 0, schoolPlacesRequired: 0, kindergartenPlacesRequired: 0,
    schoolPlacesPlanned: 0, schoolPlacesBalance: 0,
  });
});

test("required places round up once after summing all residential buildings", () => {
  const buildings = [{ ...housing, people: 1 }, { ...housing, people: 1 }];
  assert.deepEqual(socialNeeds(buildings), {
    residents: 2, schoolPlacesRequired: 1, kindergartenPlacesRequired: 1,
    schoolPlacesPlanned: 0, schoolPlacesBalance: -1,
  });
});

test("every planning area is selectable, sourced, localized and ranked once", () => {
  const expected = [...districtIds].sort();
  assert.equal(new Set(expected).size, expected.length);
  assert.deepEqual(Object.keys(districtLocations).sort(), expected);
  for (const language of Object.values(dictionaries)) {
    assert.deepEqual(Object.keys(language.districts).sort(), expected);
  }
  const ranking = rankDistricts([housing]);
  assert.deepEqual(ranking.map(row => row.districtId).sort(), expected);
  for (const { districtId, maxLoad } of ranking) {
    const { coordinates, source } = districtLocations[districtId];
    assert.ok(coordinates.every(Number.isFinite));
    assert.equal(new URL(source).protocol, "https:");
    const loads = calculate(getDistrict(districtId), [housing]);
    assert.equal(maxLoad, Math.max(...networks.map(network => loads[network].after)));
  }
});

test("all district identifiers resolve to positive, finite utility datasets", () => {
  assert.deepEqual(districts.map(({ id }) => id), districtIds);
  for (const district of districts) {
    for (const network of networks) {
      const { current, capacity } = district[network];
      assert.ok(current > 0 && Number.isFinite(current));
      assert.ok(capacity > 0 && Number.isFinite(capacity));
    }
  }
});

test("a 12-storey complex for 1200 residents adds the specified demand in native units", () => {
  assert.deepEqual(demandForObject(housing), { transport: 144, water: 240, electricity: 0.66 });
  assert.equal(demandForObject({ ...housing, floors: 5 }).electricity, 0.60);
  assert.equal(demandForObject({ ...housing, floors: 6 }).electricity, 0.66);
  assert.deepEqual(demandForObject({ type: "school", floors: 3, people: 1000 }),
    { transport: 100, water: 25, electricity: 0.2 });
});

test("each required housing bottleneck matches the worked examples", () => {
  const cases = [
    ["merey", "water", "85.9", "93.4"], ["akmeshit", "electricity", "86.7", "97.7"],
    ["center", "transport", "87.5", "93.5"],
  ] as const;
  for (const [district, network, before, after] of cases) {
    const load = calculate(getDistrict(district), [housing])[network];
    assert.equal(load.before.toFixed(1), before);
    assert.equal(load.after.toFixed(1), after);
    assert.equal(load.risk, "critical");
  }
  assert.ok(Math.abs(calculate(getDistrict("center"), [housing]).transport.increase - 144 / 2100 * 100) < 1e-12);
});

test("ranking uses the highest unrounded load for the same development in each district", () => {
  const housingRanking = rankDistricts([housing]);
  assert.equal(housingRanking[0].districtId, "left_bank");
  assert.equal(housingRanking[0].network, "transport");
  assert.ok(housingRanking.every((row, i) => i === 0 || row.maxLoad >= housingRanking[i - 1].maxLoad));
  assert.ok(networks.every((network) => calculate(getDistrict("left_bank"), [housing])[network].after < 75));
  assert.equal(rankDistricts([mall])[0].districtId, "tasboget");
});

test("headroom is inclusive at 90%, subtracts the cumulative plan and never goes below zero", () => {
  const district = getDistrict("center");
  assert.equal(headroom(district, [], "residential", 12), 500);
  const partlyUsed = [{ ...housing, people: 100 }, { ...housing, people: 150 }];
  assert.equal(headroom(district, partlyUsed, "residential", 12), 250);
  assert.equal(headroom(district, [housing], "residential", 12), 0);
  assert.equal(calculate(district, [{ ...housing, people: 500 }]).transport.risk, "high");
  assert.equal(calculate(district, [{ ...housing, people: 501 }]).transport.risk, "critical");
});

test("risk classification precedes one-decimal display rounding", () => {
  assert.equal(riskLevel(74.999), "normal");
  assert.equal(riskLevel(75), "high");
  assert.equal(riskLevel(90), "high");
  assert.equal(riskLevel(90.001), "critical");
});

test("the forecast starts at year zero and only marks loads strictly above 90% as critical", () => {
  assert.equal(yearsUntilCritical(80, 11, 100, 0.03), 0);
  assert.equal(yearsUntilCritical(80, 10, 100, 0), null);
  assert.equal(yearsUntilCritical(80, 10, 100, 0.03), 1);
  assert.equal(yearsUntilCritical(75, 0, 100, 0.2), 2);
});

test("the forecast includes year 30 and returns null when no critical year is in range", () => {
  assert.equal(yearsUntilCritical(50, 0, 100, 0.02), 30);
  assert.equal(yearsUntilCritical(50, 0, 100, 0.02, 29), null);
  assert.equal(yearsUntilCritical(20, 0, 100, 0.02), null);
});

test("only existing demand grows and a plan cannot delay a critical load", () => {
  assert.equal(yearsUntilCritical(50, 20, 100, 0.1), 4);
  for (const district of districts) {
    const forecast = forecastCriticalYears(calculate(district, [housing]));
    for (const { withoutPlan, withPlan } of Object.values(forecast)) {
      assert.ok((withPlan ?? Infinity) <= (withoutPlan ?? Infinity));
    }
  }
});

test("splitting a plan into many small entries cannot change its risk level at the threshold", () => {
  const school: PlannedObject = { type: "school", floors: 2, people: 1 };
  const split = calculate(getDistrict("center"), Array(600).fill(school));
  const single = calculate(getDistrict("center"), [{ ...school, people: 600 }]);
  assert.deepEqual(split, single);
  assert.equal(split.transport.risk, "high");
});

test("mixed plans sum contributions, without modifying district data or previous plans", () => {
  const district = getDistrict("center");
  const first = calculate(district, [housing]);
  const combined = calculate(district, [housing, mall]);
  assert.equal(combined.transport.added, 324);
  assert.equal(combined.water.added, 270);
  assert.ok(Math.abs(combined.electricity.added - 1.11) < 1e-12);
  assert.equal(first.transport.added, 144);
  assert.equal(calculate(district, []).transport.added, 0);
  assert.equal(district.transport.current, 2100);
});

test("each measure is bounded and applied once, and savings affect only the planned demand", () => {
  const district = getDistrict("center");
  const verified = applyMeasures(district, [housing], [
    { measureId: "bus_route", amount: 45 }, { measureId: "road_capacity", amount: 1 },
    { measureId: "bus_route", amount: 30 }, { measureId: "substation", amount: 10 },
    { measureId: "energy_efficiency", amount: 0 },
    { measureId: "water_main", amount: 2000 }, { measureId: "water_saving", amount: 22 },
  ]);
  assert.deepEqual(verified.measures.map((measure) => measure.amount), [30, 100, 4, 5, 1500, 20]);
  assert.equal(verified.loads.transport.current, 2100);
  assert.equal(verified.loads.transport.added, 144 * 0.7);
  assert.equal(verified.loads.transport.capacity, 2500);
  assert.equal(verified.loads.transport.before, 87.5);
  assert.equal(verified.loads.transport.after, (2100 + 144 * 0.7) * 100 / 2500);
  assert.equal(verified.loads.electricity.capacity, 14);
  assert.equal(verified.loads.water.added, 192);
  assert.equal(district.transport.capacity, 2400);
  const overloaded = applyMeasures(district, [{ ...housing, people: 10000 }], [{ measureId: "road_capacity", amount: 100 }]);
  assert.equal(overloaded.loads.transport.risk, "critical");
});

test("synthetic estimates sum verified costs and take the longest parallel lead time", () => {
  const { measures } = applyMeasures(getDistrict("merey"), [housing], [
    { measureId: "water_main", amount: 50 },
    { measureId: "energy_efficiency", amount: 8.5 },
  ]);
  // The water main is clamped to 200 units. 200 × 0.15 + 8.5 × 1.5 = 42.75 million KZT.
  assert.deepEqual(estimateMeasures(measures), { costMillionKzt: 42.75, leadMonths: 6 });
  assert.deepEqual(estimateMeasures([]), { costMillionKzt: 0, leadMonths: 0 });
});

test("inputs require supported types and in-range whole numbers", () => {
  for (const input of [
    null, [], "house", { ...housing, people: "1200" }, { ...housing, people: Infinity },
    { ...housing, people: 1.1 }, { ...housing, people: 0 }, { ...housing, people: 10001 },
    { ...housing, floors: 0 }, { ...housing, floors: 26 }, { ...housing, floors: 2.5 },
    { ...housing, type: "office" },
  ]) assert.equal(validateObject(input), false);
  for (const input of [{ ...housing, floors: 1, people: 1 }, { ...housing, floors: 25, people: 10000 }])
    assert.equal(validateObject(input), true);
});

test("the map timeline projects demand with the same growth as the critical-year forecast", () => {
  const center = getDistrict("center");
  assert.equal(projectDistrict(center, 0), center);
  const projected = projectDistrict(center, 5);
  for (const network of networks) {
    assert.equal(projected[network].capacity, center[network].capacity);
    assert.ok(Math.abs(projected[network].current - center[network].current * (1 + annualGrowth[network]) ** 5) < 1e-9);
  }
  const plan = [{ type: "residential" as const, floors: 12, people: 1200 }];
  const forecast = forecastCriticalYears(calculate(center, plan));
  for (const network of networks) {
    const firstCritical = (withPlan: boolean) => {
      for (let year = 0; year <= 30; year++) {
        if (calculate(projectDistrict(center, year), withPlan ? plan : [])[network].risk === "critical") return year;
      }
      return null;
    };
    assert.equal(firstCritical(false), forecast[network].withoutPlan);
    assert.equal(firstCritical(true), forecast[network].withPlan);
  }
});
