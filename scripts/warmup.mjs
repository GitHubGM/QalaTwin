const base = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
const model = process.env.OLLAMA_MODEL || "qwen3:8b";
const retention = process.env.AI_KEEP_ALIVE?.trim() || "24h";
const keepAlive = /^-?\d+$/.test(retention) ? Number(retention) : retention;
const headers = { "Content-Type": "application/json" };
if (process.env.OLLAMA_API_KEY) headers.Authorization = "Bearer " + process.env.OLLAMA_API_KEY;

const started = performance.now();
try {
  const response = await fetch(base + "/api/generate", {
    method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model, prompt: "", stream: false, keep_alive: keepAlive,
      options: { num_ctx: 8192 },
    }),
  });
  if (!response.ok) throw new Error();
  const result = await response.json();
  if (result?.done !== true || result.error) throw new Error();
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log("Ollama warmup completed for %s in %s s.", model, seconds);
} catch {
  console.error("Ollama warmup failed. Check the local endpoint, model tag and authentication.");
  process.exitCode = 1;
}
