import assert from "node:assert/strict";
import test from "node:test";
import snapshot from "../data/facilities.json" with { type: "json" };
import { readFileSync } from "node:fs";
import { buildFacilitySnapshot, facilityKind } from "../scripts/export-facilities.ts";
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

test("every identified facility in the reviewed snapshot contributes to the city total", () => {
  const source = new URL("../data/sources/kyzylorda-facilities-2026-12-03.overpass.json", import.meta.url);
  const raw = JSON.parse(readFileSync(source, "utf8"));
  assert.deepEqual(buildFacilitySnapshot(raw.elements), snapshot);
  assert.equal(snapshot.length, 64);
  assert.equal(new Set(snapshot.map(point => point.osmType + "/" + point.osmId)).size, snapshot.length);
  for (const point of snapshot) {
    assert.ok(["node", "way", "relation"].includes(point.osmType));
    assert.ok(Number.isSafeInteger(point.osmId) && point.osmId > 0);
    assert.equal(typeof point.name, "string");
    assert.ok(Number.isFinite(point.lat) && Math.abs(point.lat) <= 90);
    assert.ok(Number.isFinite(point.lon) && Math.abs(point.lon) <= 180);
    assert.ok(facilityKinds.some(kind => kind === point.kind));
  }
  const city = countServedFacilities(districtIds);
  assert.deepEqual(city, { hospital: 8, clinic: 6, school: 40, kindergarten: 10 });
  for (const kind of facilityKinds) {
    assert.equal(city[kind], snapshot.filter(point => point.kind === kind).length);
  }
  assert.deepEqual(Object.keys(facilitiesByDistrict).sort(), [...districtIds].sort());
});

test("health overrides correct the reviewed OSM IDs and classify health facility names in each script", () => {
  const existing = new Map(snapshot.map(row => [row.osmType + "/" + row.osmId, row.kind]));
  for (const id of ["way/285767463", "relation/6719887", "way/452054709", "way/454255392"]) {
    assert.equal(existing.get(id), "hospital");
  }
  assert.equal(existing.get("node/4118397492"), "clinic");
  assert.equal(existing.has("way/465605327"), false);

  function classify(amenity: string, name: string) {
    return facilityKind({ type: "node", id: 42, tags: { amenity, name } });
  }
  for (const name of ["Городской Роддом", "ЖД Больница", "Перинатальный центр", "Аудандық аурухана"]) {
    assert.equal(classify("clinic", name), "hospital");
  }
  for (const name of ["Поликлиника №1", "No 3 Kalalık poliklinika", "Қалалық емхана", "Врачебная амбулатория"]) {
    assert.equal(classify("hospital", name), "clinic");
  }
  assert.equal(classify("hospital", "Жедел жәрдем станциясы"), undefined);
  assert.equal(classify("hospital", "Станция скорой медицинской помощи"), undefined);
  assert.equal(classify("school", "Школа при больнице"), "school");
  assert.equal(classify("clinic", ""), "clinic");
});
