import type { PlannedObject } from "./calc.ts";

export interface SocialNeeds {
  residents: number;
  schoolPlacesRequired: number;
  kindergartenPlacesRequired: number;
  schoolPlacesPlanned: number;
  schoolPlacesBalance: number;
}

export function socialNeeds(objects: readonly PlannedObject[]): SocialNeeds {
  let residents = 0;
  let schoolPlacesPlanned = 0;
  for (const object of objects) {
    if (object.type === "residential") residents += object.people;
    if (object.type === "school") schoolPlacesPlanned += object.people;
  }
  // Illustrative Almaty reference places per 1,000 new residents, rounded up for the whole plan.
  const schoolPlacesRequired = Math.ceil(residents * 180 / 1000);
  const kindergartenPlacesRequired = Math.ceil(residents * 100 / 1000);
  return {
    residents, schoolPlacesRequired, kindergartenPlacesRequired, schoolPlacesPlanned,
    schoolPlacesBalance: schoolPlacesPlanned - schoolPlacesRequired,
  };
}
