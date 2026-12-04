import { calculate, districtIds, riskLevel, type District, type PlannedObject, type Risk } from "./calc.ts";

// Illustrative arrival profiles for a single representative junction in each district.
export const trafficProfiles = {
  offPeak: { multiplier: 0.75, mainPercent: 50 },
  normal: { multiplier: 1, mainPercent: 60 },
  rush: { multiplier: 1.2, mainPercent: 68 },
} as const;

export type TrafficPeriod = keyof typeof trafficProfiles;
export type TrafficSettings = { period: TrafficPeriod; mainGreenPercent: number };
export const defaultTrafficSettings: TrafficSettings = { period: "normal", mainGreenPercent: 60 };
export const simulationDuration = 300;
export const cycleSeconds = 60;
export const minMainGreenPercent = 30;
export const maxMainGreenPercent = 70;

export interface ApproachState {
  demandPerHour: number;
  capacityPerHour: number;
  load: number;
  risk: Risk;
  arrived: number;
  served: number;
  queue: number;
}

export interface JunctionState extends ApproachState {
  elapsed: number;
  cyclePosition: number;
  phase: "main" | "side";
  phaseRemaining: number;
  main: ApproachState;
  side: ApproachState;
  throughputPerHour: number;
}

function approach(demand: number, capacity: number, arrivalPercent: number, greenPercent: number): ApproachState {
  const load = 100 * (demand * arrivalPercent) / (capacity * greenPercent);
  return {
    demandPerHour: demand * arrivalPercent / 100,
    capacityPerHour: capacity * greenPercent / 100,
    load, risk: riskLevel(load), arrived: 0, served: 0, queue: 0,
  };
}

// Uniform arrivals and a constant discharge rate permit integration over a whole
// green or red interval. Unused green capacity cannot be banked for a later phase.
function advance(state: ApproachState, duration: number, dischargePerHour: number) {
  const arrivals = state.demandPerHour * duration / 3600;
  const waiting = state.queue + arrivals;
  const departures = Math.min(waiting, dischargePerHour * duration / 3600);
  state.arrived += arrivals;
  state.served += departures;
  state.queue = waiting - departures;
}

export function simulateJunction(
  district: District,
  objects: readonly PlannedObject[],
  settings: TrafficSettings,
  seconds: number,
): JunctionState {
  const elapsed = Number.isFinite(seconds) ? Math.min(simulationDuration, Math.max(0, Math.floor(seconds))) : 0;
  const requestedSplit = Number.isFinite(settings.mainGreenPercent)
    ? Math.round(settings.mainGreenPercent) : defaultTrafficSettings.mainGreenPercent;
  const greenPercent = Math.min(maxMainGreenPercent, Math.max(minMainGreenPercent, requestedSplit));
  const profile = trafficProfiles[settings.period];
  const transport = calculate(district, objects).transport;
  const demandPerHour = (transport.current + transport.added) * profile.multiplier;
  const capacityPerHour = transport.capacity;
  const main = approach(demandPerHour, capacityPerHour, profile.mainPercent, greenPercent);
  const side = approach(demandPerHour, capacityPerHour, 100 - profile.mainPercent, 100 - greenPercent);
  const mainSeconds = cycleSeconds * greenPercent / 100;
  const offset = districtIds.indexOf(district.id) * 11 % cycleSeconds;

  // Integrate only the intersections of the two signal phases with [0, elapsed].
  // The fixed offset staggers district signals; every queue starts empty at t=0.
  for (let start = -offset; start < elapsed; start += cycleSeconds) {
    const change = start + mainSeconds;
    const mainTime = Math.max(0, Math.min(change, elapsed) - Math.max(0, start));
    const sideTime = Math.max(0, Math.min(start + cycleSeconds, elapsed) - Math.max(0, change));
    advance(main, mainTime, capacityPerHour);
    advance(side, mainTime, 0);
    advance(main, sideTime, 0);
    advance(side, sideTime, capacityPerHour);
  }

  const cyclePosition = (elapsed + offset) % cycleSeconds;
  const phase = cyclePosition < mainSeconds ? "main" : "side";
  const served = main.served + side.served;
  const load = Math.max(main.load, side.load);
  return {
    elapsed, cyclePosition, phase,
    phaseRemaining: Math.ceil((phase === "main" ? mainSeconds : cycleSeconds) - cyclePosition),
    main, side, demandPerHour, capacityPerHour, load, risk: riskLevel(load),
    arrived: main.arrived + side.arrived, served, queue: main.queue + side.queue,
    throughputPerHour: elapsed > 0 ? served * 3600 / elapsed : 0,
  };
}
