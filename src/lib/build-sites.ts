import type { DistrictId, ObjectType } from "./calc.ts";
import { layoutFor } from "./construction.ts";

// Building sites for planned objects in the 3D view, as metres east (x) and north (y) of the district
// point to the south-west corner of the building. `1` turns the building 90° (it is then `depth` wide).
//
// Found in OpenFreeMap vector tiles (OpenMapTiles, zoom 14, OpenStreetMap data, December 2026): each
// footprint plus 3 m is clear of buildings, streets, railways, water and sports or burial grounds, as
// close to the district point as possible. Footpaths, dirt tracks and the 8 m construction fence touching
// something only count against a site. Sites of the same type do not overlap; sites of different types
// can, so planSites below keeps the buildings of one district apart. Tasboget has no free 80 × 80 m plot
// within 800 m, so its mall site is the least obstructed one (about 6 % of the footprint).
type Site = readonly [x: number, y: number, turned: 0 | 1];
const sites: Record<DistrictId, Record<ObjectType, readonly Site[]>> = {
  center: { residential: [[234, -70, 1], [-30, -278, 0], [-226, 46, 0]], school: [[-26, -278, 0], [230, -86, 1], [294, 222, 1]], mall: [[-534, 234, 0]] },
  left_bank: { residential: [[78, 18, 1], [126, -66, 0], [114, 62, 1]], school: [[90, 14, 1], [126, -66, 0], [170, 14, 0]], mall: [[118, 6, 0], [138, -94, 0], [162, -194, 0]] },
  merey: { residential: [[-102, -114, 1], [-154, -70, 1], [-54, -158, 1]], school: [[-114, -118, 1], [-34, -190, 0], [-158, 86, 1]], mall: [[-258, -302, 0], [-154, -362, 0], [-358, -202, 0]] },
  akmeshit: { residential: [[-58, -150, 1], [-90, -234, 0], [-326, -194, 1]], school: [[350, -310, 0], [-182, 430, 0], [-538, -82, 1]], mall: [[-574, -70, 0], [-214, 458, 0], [-698, 18, 0]] },
  tasboget: { residential: [[-410, -6, 1], [-86, 278, 0], [-298, -234, 0]], school: [[-414, -14, 1], [-282, 278, 0], [-582, -38, 0]], mall: [[-436, -52, 0]] },
  aray: { residential: [[-62, -62, 0], [-6, -126, 1], [134, -126, 0]], school: [[-82, -58, 0], [134, -126, 0], [-6, -138, 1]], mall: [[242, 26, 0], [-94, -394, 0], [354, 118, 0]] },
  sayakhat: { residential: [[-66, 50, 1], [62, 6, 0], [-6, -122, 0]], school: [[-62, 50, 1], [58, 6, 0], [-6, -118, 0]], mall: [[54, 258, 0], [-242, -142, 0], [-46, 294, 0]] },
  shugyla: { residential: [[146, 22, 1], [-334, 10, 1], [-10, -442, 0]], school: [[-34, -422, 1], [474, -130, 0], [-150, 490, 0]], mall: [[-150, 510, 0], [-6, -674, 0], [334, -630, 0]] },
  saulet: { residential: [[98, 114, 0], [142, 138, 0], [-46, -318, 0]], school: [[98, 122, 0], [286, -118, 1], [-338, -190, 0]], mall: [[94, 134, 0], [-426, -314, 0], [-382, -430, 0]] },
  syrdariya: { residential: [[-162, 54, 1], [110, -246, 1], [214, -154, 1]], school: [[-154, 50, 1], [-286, -198, 1], [-246, -310, 0]], mall: [[-282, -342, 0], [274, -226, 0], [-266, -458, 0]] },
  astana: { residential: [[54, -86, 1], [-86, -138, 0], [-42, -198, 0]], school: [[70, -106, 1], [-98, -142, 0], [-58, -206, 1]], mall: [[222, 54, 0], [246, -46, 0], [362, 74, 0]] },
};

/** Where one planned building stands: its south-west corner in metres from the district point, and its size. */
export type PlacedSite = { x: number; y: number; width: number; depth: number; turned: boolean };

// Two construction fences (8 m each) plus a little space between neighbouring buildings.
const gap = 20;
const apart = (a: PlacedSite, b: PlacedSite) =>
  a.x >= b.x + b.width + gap || b.x >= a.x + a.width + gap || a.y >= b.y + b.depth + gap || b.y >= a.y + a.depth + gap;

/**
 * Sites for a district's planned objects, in plan order: each takes the nearest prepared site of its
 * type that keeps clear of the buildings placed before it. More buildings than prepared sites are lined
 * up east of the last one.
 */
export function planSites(id: DistrictId, objects: readonly { type: ObjectType }[]): PlacedSite[] {
  const placed: PlacedSite[] = [];
  for (const { type } of objects) {
    const [width, depth] = layoutFor(type).size;
    const site = sites[id][type]
      .map(([x, y, turned]): PlacedSite => turned
        ? { x, y, width: depth, depth: width, turned: true }
        : { x, y, width, depth, turned: false })
      .find(candidate => placed.every(other => apart(candidate, other)));
    if (site) { placed.push(site); continue; }
    const last = placed.at(-1);
    placed.push({ x: last ? last.x + last.width + gap + 5 : 70, y: last ? last.y : -depth / 2, width, depth, turned: false });
  }
  return placed;
}

/** Centre (metres from the district point) and radius of the area holding the point and its buildings. */
export function siteFocus(placed: readonly PlacedSite[]) {
  let west = 0, east = 0, south = 0, north = 0;
  for (const { x, y, width, depth } of placed) {
    west = Math.min(west, x); east = Math.max(east, x + width);
    south = Math.min(south, y); north = Math.max(north, y + depth);
  }
  return { x: (west + east) / 2, y: (south + north) / 2, radius: Math.hypot(east - west, north - south) / 2 };
}
