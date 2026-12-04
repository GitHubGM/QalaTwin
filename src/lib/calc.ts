import districtData from "../../data/districts.json" with { type: "json" };

export const networks = ["transport", "water", "electricity"] as const;
export const objectTypes = ["residential", "school", "mall"] as const;
export const districtIds = [
  "center", "left_bank", "merey", "akmeshit", "tasboget",
  "aray", "sayakhat", "shugyla", "saulet", "syrdariya", "astana",
] as const;
export type Network = (typeof networks)[number];
export type ObjectType = (typeof objectTypes)[number];
export type DistrictId = (typeof districtIds)[number];
export type Risk = "normal" | "high" | "critical";
export type PlannedObject = { type: ObjectType; floors: number; people: number };
export type District = { id: DistrictId } & Record<Network, { current: number; capacity: number }>;
export type Demand = Record<Network, number>;
export type NetworkLoad = {
  current: number;
  capacity: number;
  added: number;
  before: number;
  after: number;
  increase: number;
  risk: Risk;
};
export type Loads = Record<Network, NetworkLoad>;
export type RankedDistrict = { districtId: DistrictId; network: Network; maxLoad: number; risk: Risk };

export const districts: readonly District[] = districtData as District[];
// Electricity coefficients are kW/person. All other electricity inputs and results are MW.
export const coefficients = {
  residential: { transport: 0.12, water: 0.20, electricity: 0.50 },
  school: { transport: 0.10, water: 0.025, electricity: 0.20 },
  mall: { transport: 0.06, water: 0.01, electricity: 0.15 },
} as const;

export const measureIds = [
  "road_capacity", "bus_route", "water_main", "water_saving", "substation", "energy_efficiency",
] as const;
export type MeasureId = (typeof measureIds)[number];
export type Measure = { measureId: MeasureId; amount: number };
// Synthetic estimates in million KZT per unit of added capacity or per percentage point of savings.
// Lead times in months assume the selected measures can be implemented in parallel.
export const measureCatalog = {
  road_capacity: { network: "transport", effect: "capacity", min: 100, max: 600, costPerUnit: 0.5, months: 8 },
  bus_route: { network: "transport", effect: "demand_reduction_percent", min: 5, max: 30, costPerUnit: 2, months: 3 },
  water_main: { network: "water", effect: "capacity", min: 200, max: 1500, costPerUnit: 0.15, months: 6 },
  water_saving: { network: "water", effect: "demand_reduction_percent", min: 5, max: 20, costPerUnit: 0.8, months: 2 },
  substation: { network: "electricity", effect: "capacity", min: 0.5, max: 4, costPerUnit: 200, months: 12 },
  energy_efficiency: { network: "electricity", effect: "demand_reduction_percent", min: 5, max: 20, costPerUnit: 1.5, months: 4 },
} as const;

/** Estimate the cost and lead time of the final measures verified by applyMeasures. */
export function estimateMeasures(measures: readonly Measure[]) {
  let costMillionKzt = 0;
  let leadMonths = 0;
  for (const { measureId, amount } of measures) {
    const { costPerUnit, months } = measureCatalog[measureId];
    costMillionKzt += amount * costPerUnit;
    leadMonths = Math.max(leadMonths, months);
  }
  return { costMillionKzt, leadMonths };
}

export function getDistrict(id: DistrictId): District {
  const district = districts.find((candidate) => candidate.id === id);
  if (!district) throw new RangeError("district");
  return district;
}

export function validateObject(input: unknown): input is PlannedObject {
  if (typeof input !== "object" || input === null) return false;
  const { type, floors, people } = input as Partial<PlannedObject>;
  return objectTypes.includes(type as ObjectType)
    && typeof floors === "number" && Number.isInteger(floors) && floors >= 1 && floors <= 25
    && typeof people === "number" && Number.isInteger(people) && people >= 1 && people <= 10000;
}

export function riskLevel(load: number): Risk {
  if (load > 90) return "critical";
  if (load >= 75) return "high";
  return "normal";
}

// Synthetic annual growth of existing demand. The plan adds fixed demand starting in year zero.
export const annualGrowth = { transport: 0.03, water: 0.02, electricity: 0.04 } as const;
export const forecastHorizon = 30;
export type CriticalYearsForecast = Record<Network, { withoutPlan: number | null; withPlan: number | null }>;

export function yearsUntilCritical(
  current: number, added: number, capacity: number, growth: number, maxYears = forecastHorizon,
): number | null {
  for (let year = 0; year <= maxYears; year++) {
    const demand = current * (1 + growth) ** year + added;
    if (riskLevel(demand * 100 / capacity) === "critical") return year;
  }
  return null;
}

/** Existing demand after `years` of synthetic annual growth. Capacity stays fixed, as in the forecast. */
export function projectDistrict(district: District, years: number): District {
  if (years <= 0) return district;
  const projected: District = { ...district };
  for (const network of networks) {
    const { current, capacity } = district[network];
    projected[network] = { current: current * (1 + annualGrowth[network]) ** years, capacity };
  }
  return projected;
}

export function forecastCriticalYears(loads: Loads): CriticalYearsForecast {
  const forecast = {} as CriticalYearsForecast;
  for (const network of networks) {
    const { current, added, capacity } = loads[network];
    const growth = annualGrowth[network];
    forecast[network] = {
      withoutPlan: yearsUntilCritical(current, 0, capacity, growth),
      withPlan: yearsUntilCritical(current, added, capacity, growth),
    };
  }
  return forecast;
}

// Sum hundredths of a vehicle/hour, litres/day and watts as integers. Splitting
// one development into several entries must give exactly the same risk at 90%.
const subunits: Demand = { transport: 100, water: 1000, electricity: 1_000_000 };

function demandInSubunits(object: PlannedObject): Demand {
  if (!validateObject(object)) throw new RangeError("object");
  const rates = coefficients[object.type];
  const wattsPerPerson = rates.electricity * (object.floors > 5 ? 1100 : 1000);
  return {
    transport: object.people * Math.round(rates.transport * subunits.transport),
    water: object.people * Math.round(rates.water * subunits.water),
    electricity: object.people * Math.round(wattsPerPerson),
  };
}

export function demandForObject(object: PlannedObject): Demand {
  const demand = demandInSubunits(object);
  return {
    transport: demand.transport / subunits.transport,
    water: demand.water / subunits.water,
    electricity: demand.electricity / subunits.electricity,
  };
}

function calculateNetwork(current: number, capacity: number, added: number): NetworkLoad {
  const before = current * 100 / capacity;
  const after = (current + added) * 100 / capacity;
  return { current, capacity, added, before, after, increase: added * 100 / current, risk: riskLevel(after) };
}

export function calculate(district: District, objects: readonly PlannedObject[]): Loads {
  const added: Demand = { transport: 0, water: 0, electricity: 0 };
  for (const object of objects) {
    const demand = demandInSubunits(object);
    for (const network of networks) added[network] += demand[network];
  }
  const result = {} as Loads;
  for (const network of networks) {
    const { current, capacity } = district[network];
    result[network] = calculateNetwork(current, capacity, added[network] / subunits[network]);
  }
  return result;
}

export function headroom(
  district: District, objects: readonly PlannedObject[], type: ObjectType, floors: number,
): number {
  const plan = calculate(district, objects);
  const perPerson = demandForObject({ type, floors, people: 1 });
  const limits = networks.map((network) => {
    const { capacity, current, added } = plan[network];
    return Math.floor((0.9 * capacity - current - added) / perPerson[network] + 1e-9);
  });
  return Math.max(0, Math.min(...limits));
}

export function rankDistricts(objects: readonly PlannedObject[]): RankedDistrict[] {
  return districts.map((district) => {
    const loads = calculate(district, objects);
    const network = networks.reduce((worst, candidate) =>
      loads[candidate].after > loads[worst].after ? candidate : worst);
    return { districtId: district.id, network, maxLoad: loads[network].after, risk: loads[network].risk };
  }).sort((a, b) => a.maxLoad - b.maxLoad);
}

export function applyMeasures<T extends Measure>(district: District, objects: readonly PlannedObject[], proposed: readonly T[]) {
  const loads = calculate(district, objects);
  const measures: T[] = [];
  const seen = new Set<MeasureId>();
  for (const measure of proposed) {
    const { measureId } = measure;
    if (seen.has(measureId) || !measureIds.includes(measureId) || !Number.isFinite(measure.amount)) continue;
    seen.add(measureId);
    const { network, effect, min, max } = measureCatalog[measureId];
    const amount = Math.max(min, Math.min(max, measure.amount));
    measures.push({ ...measure, amount });
    const load = loads[network];
    if (effect === "capacity") load.capacity += amount;
    else load.added *= (100 - amount) / 100;
  }
  for (const network of networks) {
    const { current, capacity, added, before } = loads[network];
    loads[network] = { ...calculateNetwork(current, capacity, added), before };
  }
  return { loads, measures };
}
