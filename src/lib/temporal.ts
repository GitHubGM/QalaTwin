import { calculate, networks, riskLevel, type District, type Network, type ObjectType, type PlannedObject, type Risk } from "./calc.ts";

// Illustrative time profiles of demand in Kyzylorda, used to show how a district's load moves
// over a day, a week, a year and the seasons. All profiles are relative to the annual peak hour:
// the district's "current" demand in calc.ts is that peak, so the peak of these series equals
// the load shown everywhere else. Values are modelled, not measured.
//
// Local specifics built in:
//   - summer heat (+40 °C and above) drives electricity (air conditioning) and water use to their
//     annual peak in July; winter evenings keep electricity high for lighting and heaters;
//   - traffic peaks on weekday rush hours, is highest on Fridays and in September (school start);
//   - schools are closed in June–August and at weekends; malls peak in the evening and at weekends.

export const months = 12;
export type SeasonId = "winter" | "spring" | "summer" | "autumn";
export const seasons: Record<SeasonId, number[]> = {
  winter: [11, 0, 1], spring: [2, 3, 4], summer: [5, 6, 7], autumn: [8, 9, 10],
};
export const seasonIds = Object.keys(seasons) as SeasonId[];
/** Days per month in a non-leap year; the year starts on a Monday for weekday cycling. */
const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

type Profile = { hour: number[]; weekday: number[]; month: number[] };

const norm = (values: number[]) => {
  const max = Math.max(...values);
  return values.map(value => value / max);
};

// Existing demand of a district, by network. Hours 0–23, weekdays Monday–Sunday, months January–December.
const district: Record<Network, Profile> = {
  transport: {
    hour: norm([8, 5, 4, 4, 6, 14, 40, 82, 100, 76, 62, 60, 64, 62, 60, 64, 76, 94, 98, 78, 56, 40, 26, 14]),
    weekday: norm([96, 95, 95, 96, 100, 78, 64]),
    month: norm([88, 90, 94, 97, 96, 90, 84, 86, 100, 98, 95, 92]),
  },
  water: {
    hour: norm([22, 16, 14, 14, 18, 36, 72, 96, 90, 72, 64, 62, 64, 62, 60, 62, 68, 80, 96, 100, 88, 70, 50, 32]),
    weekday: norm([94, 93, 93, 94, 96, 100, 99]),
    month: norm([72, 72, 76, 82, 90, 97, 100, 98, 88, 80, 74, 72]),
  },
  electricity: {
    hour: norm([46, 40, 37, 36, 38, 46, 62, 74, 76, 74, 74, 76, 80, 82, 84, 84, 84, 88, 96, 100, 98, 90, 74, 58]),
    weekday: norm([98, 98, 98, 98, 100, 94, 90]),
    month: norm([90, 86, 76, 70, 76, 90, 100, 98, 82, 74, 82, 89]),
  },
};

// Added demand of a planned object: its own daily rhythm, independent of the network.
const objectProfiles: Record<ObjectType, Profile> = {
  residential: {
    hour: norm([30, 22, 18, 18, 22, 40, 78, 100, 82, 56, 48, 46, 50, 48, 46, 50, 62, 84, 98, 100, 92, 74, 54, 38]),
    weekday: norm([96, 96, 96, 96, 98, 100, 100]),
    month: norm([92, 90, 88, 88, 92, 98, 100, 99, 92, 88, 90, 92]),
  },
  school: {
    hour: norm([2, 2, 2, 2, 2, 4, 20, 100, 96, 92, 90, 90, 92, 96, 88, 70, 40, 18, 8, 4, 2, 2, 2, 2]),
    weekday: norm([100, 100, 100, 100, 100, 30, 4]),
    // Summer holidays from June to August.
    month: norm([96, 100, 100, 98, 96, 12, 4, 4, 100, 100, 98, 96]),
  },
  mall: {
    hour: norm([4, 2, 2, 2, 2, 4, 8, 14, 22, 40, 62, 72, 78, 80, 80, 82, 86, 92, 100, 100, 92, 70, 36, 12]),
    weekday: norm([74, 72, 74, 78, 88, 100, 98]),
    month: norm([88, 84, 90, 92, 94, 96, 98, 96, 90, 92, 94, 100]),
  },
};

/** Load in percent of capacity for one network at a given hour, weekday and month. */
function loadAt(network: Network, base: { current: number; capacity: number }, added: { type: ObjectType; demand: number }[],
  month: number, weekday: number, hour: number) {
  const p = district[network];
  let demand = base.current * p.hour[hour] * p.weekday[weekday] * p.month[month];
  for (const { type, demand: amount } of added) {
    const q = objectProfiles[type];
    demand += amount * q.hour[hour] * q.weekday[weekday] * q.month[month];
  }
  return demand * 100 / base.capacity;
}

function sources(districtData: District, objects: readonly PlannedObject[], network: Network) {
  const loads = calculate(districtData, []);
  // Each object's added demand at its own peak, from the same calculator as the rest of the app.
  const added = objects.map(object => ({ type: object.type, demand: calculate(districtData, [object])[network].added }));
  return { base: { current: loads[network].current, capacity: loads[network].capacity }, added };
}

export type SeriesPoint = { without: number; with: number };
export type Statistics = {
  /** Typical weekday in the peak month of the network, hour by hour. */
  day: SeriesPoint[];
  /** Daily peak, Monday to Sunday, in the peak month. */
  week: SeriesPoint[];
  /** Monthly peak, January to December. */
  year: SeriesPoint[];
  /** Per season: peak, average and hours above the critical threshold over a whole year. */
  season: Record<SeasonId, { peak: SeriesPoint; average: SeriesPoint; criticalHours: SeriesPoint; risk: Risk }>;
  peakMonth: number;
  peakHour: SeriesPoint;
  criticalHoursYear: SeriesPoint;
  averageYear: SeriesPoint;
};

export function loadStatistics(districtData: District, objects: readonly PlannedObject[], network: Network): Statistics {
  const { base, added } = sources(districtData, objects, network);
  const at = (month: number, weekday: number, hour: number): SeriesPoint => ({
    without: loadAt(network, base, [], month, weekday, hour),
    with: loadAt(network, base, added, month, weekday, hour),
  });
  const peakOf = (points: SeriesPoint[]): SeriesPoint => ({
    without: Math.max(...points.map(p => p.without)), with: Math.max(...points.map(p => p.with)),
  });

  // Walk the whole year hour by hour once.
  const monthPeaks: SeriesPoint[][] = Array.from({ length: months }, () => []);
  const seasonSums: Record<SeasonId, { sum: SeriesPoint; hours: number; critical: SeriesPoint; points: SeriesPoint[] }> =
    Object.fromEntries(seasonIds.map(id => [id, { sum: { without: 0, with: 0 }, hours: 0, critical: { without: 0, with: 0 }, points: [] }])) as never;
  const total = { without: 0, with: 0 }, critical = { without: 0, with: 0 };
  let dayOfYear = 0;
  for (let month = 0; month < months; month++) {
    const season = seasonIds.find(id => seasons[id].includes(month))!;
    for (let day = 0; day < daysInMonth[month]; day++, dayOfYear++) {
      const weekday = dayOfYear % 7;
      for (let hour = 0; hour < 24; hour++) {
        const point = at(month, weekday, hour);
        monthPeaks[month].push(point);
        const s = seasonSums[season];
        s.sum.without += point.without; s.sum.with += point.with; s.hours++;
        if (riskLevel(point.without) === "critical") { s.critical.without++; critical.without++; }
        if (riskLevel(point.with) === "critical") { s.critical.with++; critical.with++; }
        total.without += point.without; total.with += point.with;
      }
    }
  }
  const year = monthPeaks.map(peakOf);
  const peakMonth = year.reduce((best, point, index) => point.with > year[best].with ? index : best, 0);
  const season = Object.fromEntries(seasonIds.map(id => {
    const s = seasonSums[id];
    const peak = peakOf(seasons[id].map(month => year[month]));
    return [id, {
      peak, average: { without: s.sum.without / s.hours, with: s.sum.with / s.hours },
      criticalHours: s.critical, risk: riskLevel(peak.with),
    }];
  })) as Statistics["season"];
  const hoursInYear = daysInMonth.reduce((sum, days) => sum + days, 0) * 24;
  return {
    day: Array.from({ length: 24 }, (_, hour) => at(peakMonth, 4, hour)),
    week: Array.from({ length: 7 }, (_, weekday) => peakOf(Array.from({ length: 24 }, (_, hour) => at(peakMonth, weekday, hour)))),
    year,
    season,
    peakMonth,
    peakHour: peakOf(year),
    criticalHoursYear: critical,
    averageYear: { without: total.without / hoursInYear, with: total.with / hoursInYear },
  };
}

export const statisticNetworks = networks;
