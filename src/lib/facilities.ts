import snapshot from "../../data/facilities.json" with { type: "json" };
import { districtIds, type DistrictId } from "./calc.ts";
import { districtLocations } from "./locations.ts";

export const facilityKinds = ["hospital", "clinic", "school", "kindergarten"] as const;
export type FacilityKind = (typeof facilityKinds)[number];
export type FacilityCounts = Record<FacilityKind, number>;

type Facility = { name: string; kind: FacilityKind; lat: number; lon: number };
type DistrictCounts = Record<DistrictId, FacilityCounts>;

function emptyCounts(): FacilityCounts {
  return { hospital: 0, clinic: 0, school: 0, kindergarten: 0 };
}

// Compare great-circle distances using their haversines. Equal distances keep the first marker.
function nearestMarker({ lat, lon }: Facility): DistrictId {
  const rad = Math.PI / 180;
  const cosLat = Math.cos(lat * rad);
  let nearest: DistrictId = districtIds[0];
  let minimum = Infinity;
  for (const id of districtIds) {
    const [markerLat, markerLon] = districtLocations[id].coordinates;
    const distance = Math.sin((markerLat - lat) * rad / 2) ** 2
      + cosLat * Math.cos(markerLat * rad) * Math.sin((markerLon - lon) * rad / 2) ** 2;
    if (distance < minimum) {
      nearest = id;
      minimum = distance;
    }
  }
  return nearest;
}

export function countFacilitiesByDistrict(facilities: readonly Facility[]): DistrictCounts {
  const counts = {} as DistrictCounts;
  for (const id of districtIds) counts[id] = emptyCounts();
  for (const facility of facilities) counts[nearestMarker(facility)][facility.kind]++;
  return counts;
}

export const facilitiesByDistrict = countFacilitiesByDistrict(snapshot as Facility[]);

export function countServedFacilities(
  served: readonly DistrictId[], counts: DistrictCounts = facilitiesByDistrict,
): FacilityCounts {
  const total = emptyCounts();
  for (const id of new Set(served)) {
    for (const kind of facilityKinds) total[kind] += counts[id][kind];
  }
  return total;
}
