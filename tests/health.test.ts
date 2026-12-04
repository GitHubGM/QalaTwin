import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import { GET } from "../src/app/api/health/route.ts";
import { generateJson } from "../src/lib/ai-provider.ts";

const env = {
  OLLAMA_BASE_URL: "http://ollama.test:11434/",
  OLLAMA_MODEL: "qwen3:8b",
  OLLAMA_API_KEY: "test-local",
  AI_KEEP_ALIVE: "",
  AI_FALLBACK_BASE_URL: "",
  AI_FALLBACK_MODEL: "",
  AI_FALLBACK_API_KEY: "",
};
const original = new Map<string, string | undefined>();
test.beforeEach(() => {
  for (const [key, value] of Object.entries(env)) {
    original.set(key, process.env[key]);
    process.env[key] = value;
  }
});
test.afterEach(() => {
  for (const [key, value] of original) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  original.clear();
});

test("health uses an authenticated read-only Ollama probe and reports the configured model", async t => {
  process.env.AI_FALLBACK_BASE_URL = "https://fallback.test";
  process.env.AI_FALLBACK_MODEL = "test-cloud-model";
  process.env.AI_FALLBACK_API_KEY = "test-cloud";
  const probe = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ models: [{ name: "llama3:latest" }, { model: "qwen3:8b" }] }));
  const response = await GET();
  assert.equal(probe.mock.callCount(), 1);
  const [url, init] = probe.mock.calls[0].arguments;
  assert.equal(url, "http://ollama.test:11434/api/ps");
  assert.equal(init?.method ?? "GET", "GET");
  assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test-local");
  assert.equal(init?.cache, "no-store");
  assert.ok(init?.signal instanceof AbortSignal);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true, ollama: "up", modelLoaded: true, fallbackConfigured: true });
});

test("a cold model and incomplete fallback settings are visible on an operational server", async t => {
  process.env.AI_FALLBACK_API_KEY = "test-cloud";
  t.mock.method(globalThis, "fetch", async () => Response.json({ models: [{ model: "qwen3:4b" }] }));
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, ollama: "up", modelLoaded: false, fallbackConfigured: false });
});

test("health returns a no-store 503 on connection errors, timeouts and rejected probes", async t => {
  const responses = [
    () => { throw new Error("private upstream detail"); },
    () => { throw new DOMException("timed out", "TimeoutError"); },
    () => new Response(null, { status: 401 }),
    () => Response.json({}),
  ];
  let call = 0;
  const mock = t.mock.method(globalThis, "fetch", async () => responses[call++]());
  for (let i = 0; i < responses.length; i++) {
    const response = await GET();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { ok: false, ollama: "down", modelLoaded: false, fallbackConfigured: false });
  }
  assert.equal(mock.mock.callCount(), 4);
});

test("local analysis requests use the judging-day default and configured retention", async t => {
  const received: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    received.push(JSON.parse(String(init?.body)).keep_alive);
    return Response.json({ done: true, model: env.OLLAMA_MODEL, message: { content: "{}" } });
  });
  for (const value of ["", "90m", "-1"]) {
    process.env.AI_KEEP_ALIVE = value;
    await generateJson(z.strictObject({}), "", {}, new AbortController().signal);
  }
  assert.deepEqual(received, ["24h", "90m", -1]);
});

test("warmup loads the configured model and context with an empty prompt and reports elapsed time", async t => {
  const requests: Array<{ method?: string; path?: string; auth?: string; body: string }> = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ method: req.method, path: req.url, auth: req.headers.authorization, body: Buffer.concat(chunks).toString() });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ done: true, done_reason: "load" }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); return new Promise<void>(resolve => server.close(() => resolve())); });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const cli = fileURLToPath(new URL("../scripts/warmup.mjs", import.meta.url));
  const run = await promisify(execFile)(process.execPath, [cli], {
    env: { ...process.env, OLLAMA_BASE_URL: "http://127.0.0.1:" + address.port, AI_KEEP_ALIVE: "7h" },
  });
  assert.match(run.stdout, /qwen3:8b in [\d.]+ s/);
  assert.equal(run.stderr, "");
  assert.equal(requests.length, 1);
  const [{ method, path, auth, body }] = requests;
  assert.equal(method, "POST");
  assert.equal(path, "/api/generate");
  assert.equal(auth, "Bearer test-local");
  assert.deepEqual(JSON.parse(body), { model: env.OLLAMA_MODEL, prompt: "", stream: false, keep_alive: "7h", options: { num_ctx: 8192 } });
});
