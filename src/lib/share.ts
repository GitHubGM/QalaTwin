import { districtIds, objectTypes, validateObject, type DistrictId, type ObjectType, type PlannedObject } from "./calc.ts";

export const maxSharedObjects = 50;
const typeCodes = { residential: "r", school: "s", mall: "m" } as const satisfies Record<ObjectType, string>;

export function encodeScenario(selected: DistrictId, plans: Partial<Record<DistrictId, readonly PlannedObject[]>>): string {
  const groups: string[] = [];
  for (const district of districtIds) {
    const objects = plans[district];
    if (!objects?.length) continue;
    const entries = objects.map(({ type, floors, people }) => typeCodes[type] + floors + "x" + people);
    groups.push(district + ":" + entries.join(","));
  }
  return "#d=" + selected + (groups.length ? "&p=" + groups.join(";") : "");
}

function decodeObject(entry: string): PlannedObject | undefined {
  const parts = /^([a-z])(\d+)x(\d+)$/.exec(entry);
  if (!parts) return;
  const object = {
    type: objectTypes.find(type => typeCodes[type] === parts[1]),
    floors: Number(parts[2]),
    people: Number(parts[3]),
  };
  if (validateObject(object)) return object;
}

export function decodeScenario(hash: string): { selected: DistrictId; plans: Partial<Record<DistrictId, PlannedObject[]>> } {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const plans: Partial<Record<DistrictId, PlannedObject[]>> = {};
  const selectedId = params.get("d");
  let selected = districtIds.find(district => district === selectedId);
  let count = 0;
  for (const value of params.getAll("p")) {
    for (const group of value.split(";")) {
      const separator = group.indexOf(":");
      if (separator < 0) continue;
      const id = group.slice(0, separator);
      const district = districtIds.find(district => district === id);
      if (!district) continue;
      for (const entry of group.slice(separator + 1).split(",")) {
        const object = decodeObject(entry);
        if (!object) continue;
        (plans[district] ??= []).push(object);
        selected ??= district;
        count++;
        if (count === maxSharedObjects) return { selected, plans };
      }
    }
  }
  return { selected: selected ?? "center", plans };
}
