import { z } from "zod";

const timeoutMs = 30_000;

/** Validation happens before either attempt can return a recommendation. */
export async function generateJson<T>(
  schema: z.ZodType<T>,
  instructions: string,
  input: unknown,
  signal: AbortSignal,
  verify?: (value: T) => string | undefined,
) {
  const start = Date.now();
  const model = process.env.OLLAMA_MODEL || "qwen3:8b";
  const base = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
  const url = base + "/api/chat";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.OLLAMA_API_KEY) headers.Authorization = "Bearer " + process.env.OLLAMA_API_KEY;

  const { $schema: _schemaVersion, ...format } = z.toJSONSchema(schema);
  const messages = [
    { role: "system", content: instructions + "\nReturn JSON matching this schema:\n" + JSON.stringify(format) },
    { role: "user", content: JSON.stringify(input) },
  ];
  for (let attempt = 1; attempt <= 2; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model, messages, format, stream: false, think: false, keep_alive: "15m",
          options: { temperature: 0, num_ctx: 8192, num_predict: 1000 },
        }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
      });
      if (!response.ok) throw new Error("Ollama request failed");
      const result = await response.json();
      if (result.done !== true || typeof result.message?.content !== "string") {
        throw new Error("Incomplete Ollama response");
      }
      let json: unknown;
      try { json = JSON.parse(result.message.content); } catch { /* handled by schema validation */ }
      const parsed = schema.safeParse(json);
      const correction = parsed.success
        ? verify?.(parsed.data)
        : "Return a complete valid JSON object with every required property of the specified type.";
      if (!parsed.success || correction) {
        messages[0].content += "\nCorrect the previous attempt. " + correction;
        throw new Error("Invalid model output");
      }
      return {
        value: parsed.data, model: typeof result.model === "string" ? result.model : model,
        generatedAt: new Date().toISOString(), durationMs: Date.now() - start,
      };
    } catch {
      signal.throwIfAborted();
      // Only operational metadata belongs in logs. Keep prompts, credentials and output private.
      console.warn("QalaTwin local model request failed", { model, attempt });
    }
  }
  throw new Error("ai_unavailable");
}

export async function handleModelRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
  run: (input: T, signal: AbortSignal) => Promise<unknown>,
) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  const headers = { "Cache-Control": "no-store" };
  if (!parsed.success) {
    return Response.json({ error: "invalid_input" }, { status: 400, headers });
  }
  try {
    return Response.json(await run(parsed.data, request.signal), { headers });
  } catch {
    return Response.json({ error: "ai_unavailable" }, { status: 503, headers });
  }
}
