import { z } from "zod";
import { getDictionary, languages } from "../i18n/index.ts";
import {
  applyMeasures, calculate, districtIds, getDistrict, measureCatalog, measureIds,
  networks, objectTypes, rankDistricts, validateObject,
  type Loads, type Network, type Risk,
} from "./calc.ts";
import { generateJson } from "./ai-provider.ts";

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
const reportSchema = z.strictObject({
  summary: prose,
  bottlenecks: z.array(z.strictObject({
    network: z.enum(networks),
    severity: z.enum(["normal", "high", "critical"]),
    explanation: prose,
  })).max(networks.length),
  measures: z.array(z.strictObject({
    measureId: z.enum(measureIds),
    amount: z.number(),
    reason: prose,
  })).max(measureIds.length),
  locationAdvice: prose,
  limitations: prose,
});

type Report = z.infer<typeof reportSchema>;
export interface AnalysisResponse {
  report: Report;
  model: string;
  generatedAt: string;
  durationMs: number;
  afterMeasures: Record<Network, { load: number; risk: Risk }>;
}

function checkReport(report: Report, loads: Loads, lang: keyof typeof writingInstructions) {
  const prose = [report.summary, report.locationAdvice, report.limitations].join(" ");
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
  input: z.infer<typeof analysisRequestSchema>, signal: AbortSignal,
): Promise<AnalysisResponse> {
  const { districtId, lang, objects } = input;
  const district = getDistrict(districtId);
  const loads = calculate(district, objects);
  const { districts, networks: networkNames, types, risks, measureNames } = getDictionary(lang);
  const instructions = [
    "You explain Qyzylorda urban planning scenarios for public planners.",
    writingInstructions[lang],
    "Keep JSON keys, IDs and enums in English.",
    "Only use supplied numbers and precomputed comparisons. Write compact plain sentences. Round displayed percentages to one decimal.",
    "Identify every critical network and any material high-risk network, once each, using its exact post-plan risk. Never list a normal network as a bottleneck.",
    "Recommend catalog measures only where justified. Use each measure ID at most once and stay in its allowed range.",
    "Explain each reason qualitatively. The calculator separately displays verified amounts and outcomes.",
    "If no measure is warranted return an empty measures array and explicitly explain why in the summary.",
    "Use the calculated ranking to explain the best location and its trade-off for this same plan.",
    "Identify the synthetic data and illustrative coefficients in limitations. Never claim these are measured values, engineering norms or development approvals.",
  ].join("\n");
  const generated = await generateJson(reportSchema, instructions, {
    district, plannedObjects: objects, loads, ranking: rankDistricts(objects), measureCatalog,
    units: { transport: "veh/h", water: "m³/day", electricity: "MW" },
    riskThresholds: { highStartsAtPercent: 75, criticalStrictlyAbovePercent: 90 },
    glossary: { districts, networks: networkNames, types, risks, measureNames },
  }, signal, report => checkReport(report, loads, lang));

  const verified = applyMeasures(district, objects, generated.value.measures);
  const afterMeasures = {} as AnalysisResponse["afterMeasures"];
  for (const network of networks) {
    afterMeasures[network] = { load: verified.loads[network].after, risk: verified.loads[network].risk };
  }
  return {
    report: { ...generated.value, measures: verified.measures },
    model: generated.model, generatedAt: generated.generatedAt, durationMs: generated.durationMs,
    afterMeasures,
  };
}
