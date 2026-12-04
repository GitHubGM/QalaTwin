import type { TrafficSettings } from "./junctions.ts";
import type { PlansByDistrict, UtilityLayer } from "./network-layers.ts";

export type MapMode = "overview" | "traffic" | UtilityLayer;
export type Stage = "current" | "planned";

export interface MapScenarioProps {
  mode: MapMode;
  plans: PlansByDistrict;
  stage: Stage;
  trafficSettings: TrafficSettings;
  elapsed: number;
  /** Overview timeline: years of synthetic demand growth from today, and whether planned objects count. */
  year?: number;
  includePlans?: boolean;
}
