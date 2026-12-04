import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));

async function setup() {
  let original = "";
  try {
    original = await readFile(envFile, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const env = { ...parseEnv(original), ...process.env };
  const base = (env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
  const headers = { "Content-Type": "application/json" };
  if (env.OLLAMA_API_KEY) headers.Authorization = "Bearer " + env.OLLAMA_API_KEY;

  const discovery = await fetch(base + "/api/tags", {
    headers, signal: AbortSignal.timeout(10000), redirect: "error"
  }).catch(() => { throw new Error("Could not reach Ollama. Start Ollama on this server or set OLLAMA_BASE_URL in .env.local."); });
  if (!discovery.ok) throw new Error("Ollama model discovery returned HTTP " + discovery.status);
  const installed = (await discovery.json()).models.filter(row =>
    typeof row.name === "string" && !row.remote_model && !row.remote_host && !/(?:[:_-]cloud$|embed(?:ding)?|reranker)/i.test(row.name)
  );
  const tags = installed.map(row => row.name);
  if (!tags.length) throw new Error("No local chat model found. Install a local Qwen model and run setup again.");
  console.log("Installed local chat models\n" + installed.map((row, index) => {
    const details = [row.details?.parameter_size, row.details?.quantization_level].filter(Boolean).join(", ");
    return (index + 1) + ". " + row.name + (details ? " (" + details + ")" : "");
  }).join("\n"));
  const explicit = process.argv[2];
  let model = explicit || (tags.includes(env.OLLAMA_MODEL) && env.OLLAMA_MODEL);
  if (!model) {
    const qwen = tags.filter(name => /qwen/i.test(name));
    if (qwen.length === 1) model = qwen[0];
    else if (tags.length === 1) model = tags[0];
    else if (stdin.isTTY) {
      const rl = createInterface({ input: stdin, output: stdout });
      try { model = tags[Number(await rl.question("Model number to use? ")) - 1]; }
      finally { rl.close(); }
    }
  }
  if (!tags.includes(model)) throw new Error("Select an installed tag using npm run setup:local -- MODEL_TAG.");

  // Test the selected model before replacing any setting. Allow time for a cold GPU load.
  console.log("Testing a Kazakh response with " + model + "…");
  const sample = await fetch(base + "/api/chat", {
    method: "POST", headers, signal: AbortSignal.timeout(120000), redirect: "error",
    body: JSON.stringify({
      model, stream: false, think: false, keep_alive: "15m",
      messages: [{ role: "user", content: "Қызылорда қаласы туралы қазақ тілінде бір қысқа сөйлем жаз." }],
      options: { num_ctx: 8192, num_predict: 120, temperature: 0 }
    })
  });
  if (!sample.ok) throw new Error("Ollama generation returned HTTP " + sample.status);
  const answer = await sample.json();
  if (!answer.done || !answer.message?.content?.trim()) throw new Error("Ollama returned an incomplete or empty reply.");
  const remaining = original.split(/\r?\n/).filter(line => !/^\s*(?:export\s+)?OLLAMA_MODEL\s*=/.test(line));
  remaining.push("OLLAMA_MODEL=" + model);
  if (!env.OLLAMA_BASE_URL) remaining.push("OLLAMA_BASE_URL=http://127.0.0.1:11434");
  await writeFile(envFile, remaining.filter((line, i) => line || i !== 0).join("\n").trimEnd() + "\n", {mode: 0o600});
  console.log(answer.message.content.trim());
  console.log("Saved the tested model tag in .env.local.");
}

setup().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
