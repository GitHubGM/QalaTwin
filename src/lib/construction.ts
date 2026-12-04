import type { ObjectType } from "./calc.ts";

// Construction animation for planned buildings in the 3D view. Pure geometry: given a building
// type, its floors and how far construction has progressed (0–1), return the extruded parts to draw.
// Each type is built the way such buildings usually go up:
//   residential — a slab tower rises storey by storey under a tower crane;
//   school      — a П-shaped low block: the main wing first, then the two side wings, with a mobile crane;
//   mall        — a large low box with two cranes, rooftop plant units appear at the end.

export const storeyHeight = 3.2;
export type ConstructionPart = "fence" | "foundation" | "solid" | "frame" | "crane" | "roof";
export type PartProperties = { part: ConstructionPart; base: number; height: number; color: string };
export type PartFeature = {
  type: "Feature";
  properties: PartProperties;
  geometry: { type: "Polygon"; coordinates: number[][][] };
};

/** Rectangle in metres: x east, y north, from the plot's south-west corner. */
type Rect = { x: number; y: number; w: number; d: number };
type Wing = { rect: Rect; start: number; end: number };
type Layout = { size: [number, number]; wings: Wing[]; cranes: { x: number; y: number; reach: number }[]; roof: Rect[] };

const colors = {
  fence: "#f2b134",
  foundation: "#7d848c",
  concrete: "#9aa3ad",
  frame: "#f2b134",
  crane: "#f5c542",
  roof: "#c3cad2",
};

// Construction phases as shares of the whole animation.
const siteEnd = 0.12;
const structureEnd = 0.88;

export const durationsMs: Record<ObjectType, number> = { residential: 4600, school: 3800, mall: 3800 };

export function layoutFor(type: ObjectType): Layout {
  if (type === "school") {
    // П shape: main wing along the north side, two classroom wings to the south.
    return {
      size: [42, 60],
      wings: [
        { rect: { x: 0, y: 46, w: 42, d: 14 }, start: 0, end: 0.6 },
        { rect: { x: 0, y: 0, w: 12, d: 46 }, start: 0.35, end: 0.9 },
        { rect: { x: 30, y: 0, w: 12, d: 46 }, start: 0.45, end: 1 },
      ],
      cranes: [{ x: 21, y: 20, reach: 24 }],
      roof: [],
    };
  }
  if (type === "mall") {
    return {
      size: [80, 80],
      wings: [{ rect: { x: 0, y: 0, w: 80, d: 80 }, start: 0, end: 1 }],
      cranes: [{ x: -7, y: 22, reach: 46 }, { x: 87, y: 58, reach: 46 }],
      roof: [
        { x: 12, y: 12, w: 8, d: 6 }, { x: 58, y: 14, w: 10, d: 6 },
        { x: 30, y: 54, w: 6, d: 6 }, { x: 60, y: 60, w: 8, d: 8 },
      ],
    };
  }
  return {
    size: [24, 64],
    wings: [{ rect: { x: 0, y: 0, w: 24, d: 64 }, start: 0, end: 1 }],
    cranes: [{ x: 31, y: 32, reach: 40 }],
    roof: [],
  };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => 1 - (1 - t) ** 3;

function mix(from: string, to: string, t: number) {
  const parse = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
  const a = parse(from), b = parse(to);
  return "#" + a.map((value, i) => Math.round(value + (b[i] - value) * t).toString(16).padStart(2, "0")).join("");
}

/**
 * Parts to draw for one building.
 * @param origin longitude and latitude of the plot's south-west corner
 * @param progress 0 = empty plot, 1 = finished building
 * @param finalColor colour of the finished building (the district's risk colour)
 * @param turned rotate the plot 90° clockwise about its south-west corner, so it is `depth` wide and `width` deep
 */
export function constructionParts(
  type: ObjectType, floors: number, origin: readonly [number, number], progress: number, finalColor: string, turned = false,
): PartFeature[] {
  const [lon0, lat0] = origin;
  const metresPerLat = 111_320;
  const metresPerLon = metresPerLat * Math.cos(lat0 * Math.PI / 180);
  const layout = layoutFor(type);
  const at = (x: number, y: number) => [lon0 + x / metresPerLon, lat0 + y / metresPerLat];
  // A quarter turn keeps ring orientation, so outer rings and the fence's hole stay valid.
  const point = turned ? (x: number, y: number) => at(y, layout.size[0] - x) : at;
  const polygon = ({ x, y, w, d }: Rect) => [[point(x, y), point(x + w, y), point(x + w, y + d), point(x, y + d), point(x, y)]];
  const features: PartFeature[] = [];
  const add = (part: ConstructionPart, rings: number[][][], base: number, height: number, color: string) => {
    if (height > base) features.push({ type: "Feature", properties: { part, base, height, color }, geometry: { type: "Polygon", coordinates: rings } });
  };

  const p = clamp(progress);
  const total = floors * storeyHeight;

  if (p >= 1) {
    for (const { rect } of layout.wings) add("solid", polygon(rect), 0, total, finalColor);
    for (const unit of layout.roof) add("roof", polygon(unit), total, total + 2.5, colors.roof);
    return features;
  }

  // Site: fence ring around the plot and a foundation slab.
  const [w, d] = layout.size;
  const margin = 8;
  const outer = polygon({ x: -margin, y: -margin, w: w + 2 * margin, d: d + 2 * margin })[0];
  const inner = polygon({ x: -margin + 0.6, y: -margin + 0.6, w: w + 2 * margin - 1.2, d: d + 2 * margin - 1.2 })[0].reverse();
  const site = ease(clamp(p / siteEnd));
  add("fence", [outer, inner], 0, 2 * site, colors.fence);
  for (const { rect } of layout.wings) {
    add("foundation", polygon(rect), 0, 0.6 * site, colors.foundation);
  }

  // Structure: each wing rises storey by storey within its own share of the structure phase.
  const structure = clamp((p - siteEnd) / (structureEnd - siteEnd));
  const finish = clamp((p - structureEnd) / (1 - structureEnd));
  const color = finish > 0 ? mix(colors.concrete, finalColor, ease(finish)) : colors.concrete;
  for (const { rect, start, end } of layout.wings) {
    const share = clamp((structure - start) / (end - start));
    const builtFloors = Math.floor(share * floors);
    const solid = builtFloors * storeyHeight;
    add("solid", polygon(rect), 0, solid, color);
    // The storey under construction: a yellow frame that fills up before the next storey starts.
    if (builtFloors < floors && share > 0) {
      const partial = share * floors - builtFloors;
      add("frame", polygon(rect), solid, solid + storeyHeight * Math.max(0.15, partial), colors.frame);
    }
  }

  // Cranes stand during the structure phase: a mast and a jib slightly above the final roof.
  if (p > siteEnd * 0.5 && p < structureEnd + 0.04) {
    const rise = ease(clamp((p - siteEnd * 0.5) / (siteEnd * 0.8)));
    for (const { x, y, reach } of layout.cranes) {
      const top = (total + (type === "school" ? 8 : 14)) * rise;
      add("crane", polygon({ x: x - 1.2, y: y - 1.2, w: 2.4, d: 2.4 }), 0, top, colors.crane);
      add("crane", polygon({ x: x - reach * 0.25, y: y - 0.8, w: reach, d: 1.6 }), Math.max(0, top - 2), top, colors.crane);
    }
  }

  if (finish > 0.5) {
    const roof = ease(clamp((finish - 0.5) * 2));
    for (const unit of layout.roof) add("roof", polygon(unit), total, total + 2.5 * roof, colors.roof);
  }
  return features;
}
