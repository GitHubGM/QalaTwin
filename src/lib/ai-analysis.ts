import { z } from "zod";
import { getDictionary, languages } from "../i18n/index.ts";
import {
  annualGrowth, applyMeasures, calculate, districtIds, estimateMeasures, forecastCriticalYears,
  forecastHorizon, getDistrict, measureCatalog, measureIds, networks, objectTypes, validateObject,
  type Loads, type Network, type Risk,
} from "./calc.ts";
import { generateJson, type ModelProvider } from "./ai-provider.ts";
import { socialNeeds } from "./social.ts";
import { countServedFacilities, facilitiesByDistrict } from "./facilities.ts";
import { utilitySegments } from "./network-layers.ts";

const maxRounds = 3;
const refinementWindowMs = 60_000;

const writingInstructions = {
  kk: "Барлық түсіндірмені тек қазақ тілінде жазыңыз. Аудан және желі атауларын берілген сөздіктен алыңыз.",
  ru: "Все пояснения пишите только на русском языке. Используйте названия районов и сетей из глоссария.",
  en: "Write all prose in English. Use the supplied glossary for district and network names.",
};
export const analysisRequestSchema = z.strictObject({
  districtId: z.enum(districtIds),
  lang: z.enum(languages),
  objects: z.array(z.strictObject({
    type: z.enum(objectTypes),
    floors: z.number().int(),
    people: z.number().int(),
  }).refine(validateObject)),
});

const prose = z.string().trim().min(1);
const bottleneckSchema = z.strictObject({
  network: z.enum(networks),
  severity: z.enum(["normal", "high", "critical"]),
  explanation: prose,
});
const reportSchema = z.strictObject({
  summary: prose,
  bottlenecks: z.array(bottleneckSchema).max(networks.length),
  measures: z.array(z.strictObject({
    measureId: z.enum(measureIds),
    amount: z.number(),
    reason: prose,
  })).max(measureIds.length),
});

type Report = z.infer<typeof reportSchema>;

// The calculator owns every number. Model prose that contains a digit could contradict it,
// so such sentences are removed; an explanation left empty is sent back for a retry.
const digit = /\p{Nd}/u;
function wordsOnly(text: string) {
  return text.split(/(?<=[.!?…])\s+/u).filter(sentence => !digit.test(sentence)).join(" ").trim();
}
export function stripNumericProse<T extends Report>(report: T): T {
  return {
    ...report,
    summary: wordsOnly(report.summary),
    bottlenecks: report.bottlenecks.map(item => ({ ...item, explanation: wordsOnly(item.explanation) })),
    measures: report.measures.map(item => ({ ...item, reason: wordsOnly(item.reason) })),
  };
}

function reportSchemaFor(loads: Loads) {
  const eligible = networks.filter(network => loads[network].risk !== "normal");
  const criticalCount = eligible.filter(network => loads[network].risk === "critical").length;
  const choices = eligible.map(network => bottleneckSchema.extend({
    network: z.literal(network),
    severity: z.literal(loads[network].risk),
  }));
  const item = choices.length > 1 ? z.union(choices) : choices[0] ?? bottleneckSchema;
  return reportSchema.extend({ bottlenecks: z.array(item).min(criticalCount).max(eligible.length) });
}

export interface AnalysisRound {
  measures: Report["measures"];
  afterMeasures: Record<Network, { load: number; risk: Risk }>;
}

export interface AnalysisResponse {
  report: Report;
  model: string;
  provider: ModelProvider;
  generatedAt: string;
  durationMs: number;
  afterMeasures: AnalysisRound["afterMeasures"];
  rounds: AnalysisRound[];
  measureEstimate: ReturnType<typeof estimateMeasures>;
}

function summarizeLoads(loads: Loads): AnalysisRound["afterMeasures"] {
  const result = {} as AnalysisRound["afterMeasures"];
  for (const network of networks) {
    result[network] = { load: loads[network].after, risk: loads[network].risk };
  }
  return result;
}

const wordsOnlyCorrection = "Write every prose field in words only. Do not use digits, percentages or numeric values: the interface shows the calculated numbers.";

function checkReport(report: Report, loads: Loads, lang: keyof typeof writingInstructions) {
  const fields = [report.summary, ...report.bottlenecks.map(item => item.explanation), ...report.measures.map(item => item.reason)];
  if (fields.some(field => !field)) return wordsOnlyCorrection;
  const prose = fields.join(" ");
  const hasExpectedScript = lang === "en" ? /[A-Za-z]/.test(prose) : /\p{Script=Cyrillic}/u.test(prose);
  if (!hasExpectedScript) return writingInstructions[lang];
  const seen = new Set<Network>();
  for (const item of report.bottlenecks) {
    if (seen.has(item.network) || item.severity === "normal" || item.severity !== loads[item.network].risk) {
      return "Use each bottleneck network at most once and its exact after-plan severity. Omit normal networks.";
    }
    seen.add(item.network);
  }
  const missing = networks.filter(network => loads[network].risk === "critical" && !seen.has(network));
  if (missing.length) return "Include the following critical network IDs: " + missing.join(", ");
}

export async function analyzePlan(
  input: z.infer<typeof analysisRequestSchema>, signal: AbortSignal, started = Date.now(),
): Promise<AnalysisResponse> {
  const refinementDeadline = AbortSignal.timeout(Math.max(0, refinementWindowMs - (Date.now() - started)));
  const refinementSignal = AbortSignal.any([signal, refinementDeadline]);
  const { districtId, lang, objects } = input;
  const district = getDistrict(districtId);
  const loads = calculate(district, objects);
  // Bottlenecks describe the original plan on every round, including refinement.
  const schema = reportSchemaFor(loads);
  const selectedDistrictRisks = Object.fromEntries(networks.map(n => [n, loads[n].risk]));
  const affectedUtilityBranches = (["water", "electricity"] as const).flatMap(network =>
    utilitySegments(network, { [districtId]: objects })
      .filter(branch => branch.served.includes(districtId))
      .map(branch => ({
        network, districtId: branch.districtId, risk: branch.risk,
        facilities: countServedFacilities(branch.served),
      })),
  );
  const { districts, networks: networkNames, types, risks, measureNames } = getDictionary(lang);
  const instructions = [
    "You explain Qyzylorda urban planning scenarios for public planners.",
    writingInstructions[lang],
    "Keep JSON keys, IDs and enums in English.",
    "Never write digits, percentages or other numeric values in any prose field. The interface shows every calculated number next to your text. Name networks with the glossary and describe risk with the glossary risk words only. Write each prose field in 1–2 short sentences.",
    "Identify every critical network and any material high-risk network, once each, using its exact post-plan risk. Never list a normal network as a bottleneck.",
    "Copy each bottleneck severity from selectedDistrictRisks. The ranking compares other locations and cannot supply the selected district's severity.",
    "Recommend catalog measures only where justified. Use each measure ID at most once and stay in its allowed range.",
    "Prefer the lowest-cost set that brings every network to 90% or below. Catalog costPerUnit is synthetic, in million KZT per capacity unit or percentage point. The months field is an illustrative lead time. The calculator computes the final estimates.",
    "A demand_reduction_percent measure reduces only the demand added by the planned objects, never the district's existing demand. A capacity measure adds capacity in the network's unit.",
    "Explain each reason qualitatively: why the measure suits this district and what it changes on the ground there. Do not just repeat the measure's name. The calculator separately displays verified amounts and outcomes.",
    "If no measure is warranted return an empty measures array and explicitly explain why in the summary.",
    "Do not recommend, compare or rank districts. The interface shows the calculated district ranking.",
    "The forecast compares first critical years without and with the plan at fixed capacity. Only existing demand grows at synthetic annual rates. Zero means critical now and null means the threshold was not crossed within the horizon. Describe these estimates as illustrative.",
    "Use socialNeeds as an illustrative Almaty reference for this plan. If schoolPlacesBalance is negative, mention the shortfall in the summary and suggest adding a school. If kindergartenPlacesRequired is positive, mention the need in the summary and suggest including a kindergarten. Keep these suggestions out of the measures catalog.",
    "Mapped facility counts come from an OpenStreetMap snapshot assigned to the nearest district marker. Branch risks model the submitted district plan on illustrative water and electricity networks. Give higher priority to a critical utility serving a mapped hospital: use the selected district's risk and hospital count for local advice, or the same branch's risk and hospital count for branch advice. Keep branch risks separate from selectedDistrictRisks. Do not imply confirmed connections or outages.",
    "All district data and coefficients are synthetic. Never present them as measured values, engineering norms or development approvals.",
  ].join("\n");
  const facts = {
    district, plannedObjects: objects, loads, selectedDistrictRisks, measureCatalog,
    socialNeeds: socialNeeds(objects),
    mappedFacilities: { selectedDistrict: facilitiesByDistrict[districtId], affectedUtilityBranches },
    forecast: { horizonYears: forecastHorizon, syntheticAnnualGrowth: annualGrowth, yearsUntilCritical: forecastCriticalYears(loads) },
    units: { transport: "veh/h", water: "m³/day", electricity: "MW" },
    riskThresholds: { highStartsAtPercent: 75, criticalStrictlyAbovePercent: 90 },
    glossary: { districts, networks: networkNames, types, risks, measureNames },
  };
  const verifyReport = (report: Report) => checkReport(report, loads, lang);
  function verifyRound(report: Report): AnalysisRound {
    const verified = applyMeasures(district, objects, report.measures);
    return { measures: verified.measures, afterMeasures: summarizeLoads(verified.loads) };
  }

  let generated = await generateJson(schema, instructions, facts, signal, verifyReport, stripNumericProse);
  let latest = verifyRound(generated.value);
  const rounds = [latest];
  const refineInstructions = [
    instructions,
    "The calculator found critical loads in the previous round. Replace the complete set of measures to bring every network to 90% or below.",
    "Adjust amounts or include additional catalog measures. Keep effective measures in the replacement set. Bottlenecks still describe the original after-plan loads.",
    "Only call the target unattainable if a load at the catalog limits exceeds 90%. Identify that network and explain the verified shortfall in the summary.",
  ].join("\n");
  const refinementExpired = () => refinementDeadline.aborted || Date.now() - started >= refinementWindowMs;
  while (rounds.length < maxRounds && networks.some(n => latest.afterMeasures[n].risk === "critical")) {
    signal.throwIfAborted();
    if (refinementExpired()) break;
    const maxMeasures = measureIds.map(measureId => ({ measureId, amount: measureCatalog[measureId].max }));
    const loadsAtCatalogLimits = summarizeLoads(applyMeasures(district, objects, maxMeasures).loads);
    try {
      const revised = await generateJson(schema, refineInstructions, {
        ...facts, previousRound: latest, loadsAtCatalogLimits,
      }, refinementSignal, verifyReport, stripNumericProse);
      signal.throwIfAborted();
      if (refinementExpired()) break;
      latest = verifyRound(revised.value);
      rounds.push(latest);
      generated = revised;
    } catch (error) {
      signal.throwIfAborted();
      if (refinementExpired()) break;
      throw error;
    }
  }
  return {
    report: { ...generated.value, measures: latest.measures },
    model: generated.model, provider: generated.provider, generatedAt: generated.generatedAt,
    durationMs: Date.now() - started, afterMeasures: latest.afterMeasures, rounds,
    measureEstimate: estimateMeasures(latest.measures),
  };
}
