import { parseDescription, parseRequestSchema } from "../../../lib/ai-parse.ts";
import { handleModelRequest } from "../../../lib/ai-provider.ts";

export const runtime = "nodejs";
export const maxDuration = 120;

export function POST(request: Request) {
  return handleModelRequest(request, parseRequestSchema, parseDescription);
}
