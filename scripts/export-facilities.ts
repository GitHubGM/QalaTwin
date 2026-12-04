import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

type OsmType = "node" | "way" | "relation";
type Kind = "hospital" | "clinic" | "school" | "kindergarten";
type HealthDecision = "hospital" | "clinic" | "exclude";
type Point = { lat: number; lon: number };
type OsmElement = {
  type: OsmType; id: number; tags: Record<string, string>; lat?: number; lon?: number; center?: Point;
};
type Facility = Point & { osmType: OsmType; osmId: number; name: string; kind: Kind };

const kinds: readonly Kind[] = ["hospital", "clinic", "school", "kindergarten"];
const nameTags = ["name:kk", "name", "name:ru", "name:en"] as const;

// School sites represented more than once in this extract. See the snapshot notes in README.md.
const duplicateSchools = new Set([
  "node/3333345394", "node/4312137789", "node/4616258249", "node/10020584245",
  "way/398354989", "way/398354999", "way/285906795", "way/450193859", "way/285906819", "way/398251965",
]);

const reviewedHealthOverrides = new Map<string, HealthDecision>([
  ["way/285767463", "hospital"],      // Городской Роддом
  ["relation/6719887", "hospital"],   // Областная инфекционная больница
  ["way/452054709", "hospital"],      // ЖД Больница
  ["way/454255392", "hospital"],      // Перинатальный центр
  ["node/4118397492", "clinic"],      // No 3 Kalalık poliklinika
  ["way/465605327", "exclude"],       // Жедел жәрдем станциясы
]);

export function facilityKind({ type, id, tags }: Pick<OsmElement, "type" | "id" | "tags">): Kind | undefined {
  const tagged = kinds.find(kind => tags.amenity === kind) ?? kinds.find(kind => tags.healthcare === kind);
  if (tagged !== "hospital" && tagged !== "clinic") return tagged;
  const reviewed = reviewedHealthOverrides.get(type + "/" + id);
  if (reviewed) return reviewed === "exclude" ? undefined : reviewed;

  const names = nameTags.map(key => tags[key] ?? "").join("\n");
  if (/жедел\s+(?:медициналық\s+)?жәрдем\s+станци|станци\S*\s+скорой\s+(?:медицинской\s+)?помощи|ambulance station/iu.test(names)) return;
  if (/поликлиник|емхана|амбулатори|poliklinika/iu.test(names)) return "clinic";
  if (/больниц|аурухана|роддом|перинатал/iu.test(names)) return "hospital";
  return tagged;
}

export function buildFacilitySnapshot(elements: readonly OsmElement[]): Facility[] {
  const rows: Facility[] = [];
  for (const element of elements) {
    const key = element.type + "/" + element.id;
    const kind = facilityKind(element);
    if (!kind || duplicateSchools.has(key)) continue;
    const { lat, lon } = element.center ?? element;
    if (typeof lat !== "number" || !Number.isFinite(lat) || typeof lon !== "number" || !Number.isFinite(lon)) {
      throw new Error("Missing Overpass coordinates for " + key);
    }
    const name = nameTags.map(tag => element.tags[tag]).find(Boolean) ?? "";
    rows.push({ name, kind, lat, lon, osmType: element.type, osmId: element.id });
  }
  return rows.sort((a, b) =>
    kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.lat - b.lat || a.lon - b.lon || a.osmId - b.osmId);
}

async function exportFacilities(rawPath: string | URL) {
  const raw = JSON.parse(await readFile(rawPath, "utf8"));
  if (raw.remark || !Array.isArray(raw.elements) || !raw.elements.length) {
    throw new Error("Expected a complete Overpass JSON response with facility elements.");
  }
  const rows = buildFacilitySnapshot(raw.elements);
  const lines = rows.map(row => {
    const fields = Object.entries(row).map(([key, value]) => JSON.stringify(key) + ": " + JSON.stringify(value));
    return "  {" + fields.join(", ") + "}";
  });
  await writeFile(new URL("../data/facilities.json", import.meta.url), "[\n" + lines.join(",\n") + "\n]\n");
  console.log(`Saved ${rows.length} facilities from ${raw.elements.length} OSM elements.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length > 3) throw new Error("Usage: node --experimental-strip-types scripts/export-facilities.ts [overpass.json]");
  await exportFacilities(process.argv[2] ?? new URL("../data/sources/kyzylorda-facilities-2026-12-03.overpass.json", import.meta.url));
}
