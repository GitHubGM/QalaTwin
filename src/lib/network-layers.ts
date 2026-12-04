import { calculate, districtIds, districts, riskLevel } from "./calc.ts";
import type { DistrictId, Risk } from "./calc.ts";
import { districtLocations } from "./locations.ts";
import type { PlansByDistrict } from "./plans.ts";

export type { PlansByDistrict } from "./plans.ts";
export type UtilityLayer = "water" | "electricity";
type Coordinate = readonly [number, number];

export interface UtilitySegment {
  id: string;
  districtId: DistrictId;
  from: Coordinate;
  to: Coordinate;
  path: readonly Coordinate[];
  served: DistrictId[];
  current: number;
  /** Total demand including all buildings planned in the served areas. */
  planned: number;
  capacity: number;
  before: number;
  after: number;
  risk: Risk;
}

// Each entry names the upstream planning area in an illustrative radial network.
// A null parent receives supply from a schematic inlet offset from its area marker.
// Only the district anchor coordinates come from the location register.
const upstream: Record<UtilityLayer, Record<DistrictId, DistrictId | null>> = {
  water: {
    center: "shugyla", left_bank: "saulet", merey: "left_bank", akmeshit: "merey",
    tasboget: "astana", aray: "left_bank", sayakhat: "saulet", shugyla: "saulet",
    saulet: null, syrdariya: "saulet", astana: "syrdariya",
  },
  electricity: {
    center: "left_bank", left_bank: null, merey: "left_bank", akmeshit: "merey",
    tasboget: "astana", aray: "left_bank", sayakhat: "saulet", shugyla: "center",
    saulet: "shugyla", syrdariya: "aray", astana: "syrdariya",
  },
};

function downstreamAreas(layer: UtilityLayer, districtId: DistrictId): DistrictId[] {
  const served = new Set<DistrictId>([districtId]);
  for (const parent of served) {
    for (const child of districtIds) {
      if (upstream[layer][child] === parent) served.add(child);
    }
  }
  return [...served];
}

function makeGeometry(layer: UtilityLayer, districtId: DistrictId) {
  const to = districtLocations[districtId].coordinates;
  const parent = upstream[layer][districtId];
  const from: Coordinate = parent
    ? districtLocations[parent].coordinates
    : [to[0] + 0.005, to[1] - 0.009];
  // A bend distinguishes the pipe traces from the straight feeders, even on
  // branches whose endpoints coincide in the two planning diagrams.
  const bend: Coordinate = [from[0] + (to[0] - from[0]) * 0.68, from[1] + (to[1] - from[1]) * 0.32];
  return { from, to, path: layer === "water" ? [from, bend, to] : [from, to] };
}

export function utilitySegments(layer: UtilityLayer, plans: PlansByDistrict): UtilitySegment[] {
  // Litres/day or watts let totals from several areas share exact risk boundaries.
  const scale = layer === "water" ? 1000 : 1_000_000;
  const local = districts.map(district => {
    const load = calculate(district, plans[district.id] ?? [])[layer];
    return {
      id: district.id,
      current: Math.round(load.current * scale),
      added: Math.round(load.added * scale),
      capacity: Math.round(load.capacity * scale),
    };
  });
  return districtIds.map(districtId => {
    const served = downstreamAreas(layer, districtId);
    let current = 0, added = 0, capacity = 0;
    // In this planning model the branch carries all downstream demand; its
    // assumed capacity is the sum of the corresponding local capacities.
    for (const load of local) {
      if (served.includes(load.id)) {
        current += load.current;
        added += load.added;
        capacity += load.capacity;
      }
    }
    const planned = current + added;
    const after = planned * 100 / capacity;
    return {
      id: layer + "-" + districtId, districtId, ...makeGeometry(layer, districtId), served,
      current: current / scale, planned: planned / scale, capacity: capacity / scale,
      before: current * 100 / capacity, after, risk: riskLevel(after),
    };
  });
}
