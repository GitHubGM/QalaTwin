import type { DistrictId, PlannedObject } from "./calc.ts";

export type PlansByDistrict<T extends PlannedObject = PlannedObject> = Partial<Record<DistrictId, readonly T[]>>;

export function movePlan<T extends PlannedObject>(
  plans: PlansByDistrict<T>, from: DistrictId, to: DistrictId,
): PlansByDistrict<T> {
  const objects = plans[from];
  if (from === to || !objects?.length || plans[to]?.length) return plans;

  const moved = { ...plans, [to]: objects };
  delete moved[from];
  return moved;
}
