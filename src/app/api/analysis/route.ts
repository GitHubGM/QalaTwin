import { analysisRequestSchema, analyzePlan } from "../../../lib/ai-analysis.ts";
import { handleModelRequest } from "../../../lib/ai-provider.ts";

export const runtime = "nodejs";
export const maxDuration = 100;

export function POST(request: Request) {
  return handleModelRequest(request, analysisRequestSchema, analyzePlan);
}
