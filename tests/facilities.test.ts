import assert from "node:assert/strict";
import test from "node:test";
import snapshot from "../data/facilities.json" with { type: "json" };
import { districtIds } from "../src/lib/calc.ts";
import {
  countFacilitiesByDistrict, countServedFacilities, facilitiesByDistrict, facilityKinds,
} from "../src/lib/facilities.ts";
import { districtLocations } from "../src/lib/locations.ts";
import { utilitySegments } from "../src/lib/network-layers.ts";

test("facilities use the nearest geographic marker and contribute to exactly one district", () => {
  const [lat, lon] = districtLocations.center.coordinates;
  const counts = countFacilitiesByDistrict([
    { name: "A", kind: "hospital", lat, lon },
    { name: "B", kind: "school", lat, lon },
    // In raw degrees this point appears closer to Center; on the globe it is closer to Saulet.
    { name: "C", kind: "kindergarten", lat: 44.821, lon: 65.503 },
  ]);
  assert.deepEqual(counts.center, { hospital: 1, clinic: 0, school: 1, kindergarten: 0 });
  assert.deepEqual(counts.saulet, { hospital: 0, clinic: 0, school: 0, kindergarten: 1 });
  assert.deepEqual(countServedFacilities(districtIds, counts),
    { hospital: 1, clinic: 0, school: 1, kindergarten: 1 });
});

test("a branch counts only its served districts, once per district", () => {
  const fixture = districtIds.map(id => {
    const [lat, lon] = districtLocations[id].coordinates;
    return { name: id, kind: "clinic" as const, lat, lon };
  });
  const counts = countFacilitiesByDistrict(fixture);
  assert.equal(countServedFacilities([], counts).clinic, 0);
  for (const layer of ["water", "electricity"] as const) {
    for (const { served } of utilitySegments(layer, {})) {
      assert.equal(countServedFacilities([...served, ...served], counts).clinic, served.length);
    }
  }
});

test("every facility in the bundled snapshot contributes to the city total", () => {
  assert.ok(snapshot.length > 0);
  for (const point of snapshot) {
    assert.equal(typeof point.name, "string");
    assert.ok(Number.isFinite(point.lat) && Math.abs(point.lat) <= 90);
    assert.ok(Number.isFinite(point.lon) && Math.abs(point.lon) <= 180);
    assert.ok(facilityKinds.some(kind => kind === point.kind));
  }
  const city = countServedFacilities(districtIds);
  for (const kind of facilityKinds) {
    assert.equal(city[kind], snapshot.filter(point => point.kind === kind).length);
  }
  assert.deepEqual(Object.keys(facilitiesByDistrict).sort(), [...districtIds].sort());
});
