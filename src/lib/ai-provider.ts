import { z } from "zod";

const timeoutMs = 30_000;
const overallTimeoutMs = 95_000;
const maxTokens = 2048;
const invalidJson = "Return a complete valid JSON object with every required property of the specified type.";
const truncated = "Your previous answer was cut off. Keep each explanation to 1–2 short sentences and finish the JSON object.";

export type ModelProvider = "local" | "cloud";
type Endpoint = { provider: ModelProvider; url: string; model: string; headers: Record<string, string> };
class InvalidOutput extends Error {}

function providerHeaders(key?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers.Authorization = "Bearer " + key;
  return headers;
}

export function localOllama() {
  const retention = process.env.AI_KEEP_ALIVE?.trim() || "24h";
  return {
    base: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
    model: process.env.OLLAMA_MODEL || "qwen3:8b",
    headers: providerHeaders(process.env.OLLAMA_API_KEY),
    keepAlive: /^-?\d+$/.test(retention) ? Number(retention) : retention,
  };
}

export function cloudFallback(): Endpoint | undefined {
  const base = process.env.AI_FALLBACK_BASE_URL?.trim();
  const key = process.env.AI_FALLBACK_API_KEY?.trim();
  const model = process.env.AI_FALLBACK_MODEL?.trim();
  if (base && key && model) return {
    provider: "cloud", url: base.replace(/\/+$/, "") + "/chat/completions", model, headers: providerHeaders(key),
  };
}

async function readCompletion(response: Response, endpoint: Endpoint) {
  if (!response.ok) throw new Error("Provider request failed");
  const result = await response.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) throw new InvalidOutput(invalidJson);
    throw error;
  });
  const local = endpoint.provider === "local";
  const choice = result?.choices?.[0];
  const stopReason = local ? result?.done_reason : choice?.finish_reason;
  if (stopReason === "length") throw new InvalidOutput(truncated);
  const content = local ? result?.message?.content : choice?.message?.content;
  const model = typeof result?.model === "string" && result.model.trim() ? result.model : undefined;
  if (typeof content !== "string" || (local ? result.done !== true : !model)) {
    throw new InvalidOutput(invalidJson);
  }
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw new InvalidOutput(invalidJson); }
  return { value, model: model ?? endpoint.model };
}

/** Both providers must pass the same schema and domain checks. */
export async function generateJson<T>(
  schema: z.ZodType<T>,
  instructions: string,
  input: unknown,
  signal: AbortSignal,
  verify?: (value: T) => string | undefined,
  prepare?: (value: T) => T,
) {
  const start = Date.now();
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(overallTimeoutMs)]);
  const local = localOllama();
  const endpoints: Endpoint[] = [{ provider: "local", url: local.base + "/api/chat", model: local.model, headers: local.headers }];
  const fallback = cloudFallback();
  if (fallback) endpoints.push(fallback);
  const { $schema: _schemaVersion, ...format } = z.toJSONSchema(schema);
  const messages = [
    { role: "system", content: instructions + "\nReturn JSON matching this schema:\n" + JSON.stringify(format) },
    { role: "user", content: JSON.stringify(input) },
  ];
  for (const endpoint of endpoints) {
    const { provider, url, model, headers } = endpoint;
    for (let attempt = 1; attempt <= 2; attempt++) {
      deadline.throwIfAborted();
      const attemptSignal = AbortSignal.any([deadline, AbortSignal.timeout(timeoutMs)]);
      try {
        const body = provider === "local" ? {
          model, messages, format, stream: false, think: false, keep_alive: local.keepAlive,
          options: { temperature: 0, num_ctx: 8192, num_predict: maxTokens },
        } : {
          model, messages, response_format: { type: "json_object" }, temperature: 0, max_tokens: maxTokens,
        };
        const response = await fetch(url, {
          method: "POST", headers, body: JSON.stringify(body),
          cache: "no-store", redirect: "error", signal: attemptSignal,
        });
        const completion = await readCompletion(response, endpoint);
        attemptSignal.throwIfAborted();
        const parsed = schema.safeParse(completion.value);
        if (!parsed.success) throw new InvalidOutput(invalidJson);
        const value = prepare ? prepare(parsed.data) : parsed.data;
        const correction = verify?.(value);
        if (correction) throw new InvalidOutput(correction);
        return {
          value, model: completion.model, provider,
          generatedAt: new Date().toISOString(), durationMs: Date.now() - start,
        };
      } catch (error) {
        deadline.throwIfAborted();
        console.warn("QalaTwin " + provider + " model request failed", { model, attempt });
        if (error instanceof InvalidOutput && !attemptSignal.aborted) {
          messages[0].content += "\nCorrect the previous attempt. " + error.message;
        } else if (provider === "local" && endpoints.length > 1) {
          break;
        }
      }
    }
  }
  throw new Error("ai_unavailable");
}

export async function handleModelRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
  run: (input: T, signal: AbortSignal, startedAt: number) => Promise<unknown>,
) {
  const startedAt = Date.now();
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(overallTimeoutMs)]);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  const headers = { "Cache-Control": "no-store" };
  if (!parsed.success) {
    return Response.json({ error: "invalid_input" }, { status: 400, headers });
  }
  try {
    deadline.throwIfAborted();
    return Response.json(await run(parsed.data, deadline, startedAt), { headers });
  } catch {
    return Response.json({ error: "ai_unavailable" }, { status: 503, headers });
  }
}
