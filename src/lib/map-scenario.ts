import type { TrafficSettings } from "./junctions";
import type { PlansByDistrict, UtilityLayer } from "./network-layers";

export type MapMode = "overview" | "traffic" | UtilityLayer;
export type Stage = "current" | "planned";

export interface MapScenarioProps {
  mode: MapMode;
  plans: PlansByDistrict;
  stage: Stage;
  trafficSettings: TrafficSettings;
  elapsed: number;
}
