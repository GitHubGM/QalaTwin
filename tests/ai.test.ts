import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { POST as analyze } from "../src/app/api/analysis/route.ts";
import { POST as parse } from "../src/app/api/parse/route.ts";
import { stripNumericProse, type AnalysisResponse } from "../src/lib/ai-analysis.ts";
import { districtIds } from "../src/lib/calc.ts";
import { countServedFacilities, facilitiesByDistrict } from "../src/lib/facilities.ts";

const localBase = "http://ollama.test:11434";
const cloudEnv = {
  AI_FALLBACK_BASE_URL: "https://cloud.test/v1/",
  AI_FALLBACK_API_KEY: "test-only-cloud-key",
  AI_FALLBACK_MODEL: "cloud-alias",
};
const localEndpoint = localBase + "/api/chat";
const cloudEndpoint = "https://cloud.test/v1/chat/completions";

const originalEnvironment = new Map<string, string | undefined>();
test.beforeEach(() => {
  const environment = {
    OLLAMA_BASE_URL: localBase,
    OLLAMA_MODEL: "local-alias",
    OLLAMA_API_KEY: "test-only-local-key",
    AI_FALLBACK_BASE_URL: "",
    AI_FALLBACK_API_KEY: "",
    AI_FALLBACK_MODEL: "",
  };
  for (const [key, value] of Object.entries(environment)) {
    originalEnvironment.set(key, process.env[key]);
    process.env[key] = value;
  }
});
test.afterEach(() => {
  for (const [key, original] of originalEnvironment) {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
  originalEnvironment.clear();
});

function request(body: unknown) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const plan = { districtId: "merey", objects: [{ type: "residential", floors: 12, people: 1200 }], lang: "kk" };

function report(waterSeverity: "critical" | "normal" = "critical") {
  const text = "Талдау.";
  return {
    summary: text,
    bottlenecks: [{ network: "water", severity: waterSeverity, explanation: text }],
    measures: [{ measureId: "water_main", amount: 99999, reason: text }],
  };
}

function waterReport(measureId: "water_main" | "water_saving", amount: number, model = "test") {
  const output = report();
  output.measures = [{ measureId, amount, reason: output.summary }];
  return Response.json({ done: true, model, message: { content: JSON.stringify(output) } });
}

test("analysis accepts scenario inputs only and rejects forged calculations", async () => {
  for (const invalid of [
    { ...plan, loads: {} },
    { ...plan, selectedDistrictRisks: { water: "normal" } },
    { ...plan, socialNeeds: { schoolPlacesBalance: 1000 } },
    { ...plan, mappedFacilities: { selectedDistrict: { hospital: 999 } } },
    { ...plan, forecast: { yearsUntilCritical: {} } },
    { ...plan, districtId: "unknown" },
    { ...plan, lang: "fr" },
    { ...plan, objects: [{ ...plan.objects[0], floors: 3.5 }] },
    { ...plan, objects: [{ ...plan.objects[0], people: 10001 }] },
  ]) {
    const res = await analyze(request(invalid));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "invalid_input" });
  }
});

test("both routes report an outage without inventing a report or form values", async t => {
  const endpoints: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    endpoints.push(String(url));
    throw new Error("Unreachable");
  });
  const reports = [
    await analyze(request(plan)),
    await parse(request({ lang: "en", text: "A home for 20 people" })),
  ];
  for (const res of reports) {
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "ai_unavailable" });
  }
  assert.deepEqual([...new Set(endpoints)], [localEndpoint]);
});

test("AI context pairs a critical utility's risk with hospitals in its own modelled service area", async t => {
  const districtId = districtIds.find(id => facilitiesByDistrict[id].hospital > 0);
  assert.ok(districtId);
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    requests.push(String(init?.body));
    throw new Error("Offline provider");
  });
  const buildings = Array(15).fill({ type: "residential", floors: 25, people: 10000 });
  const response = await analyze(request({ ...plan, districtId, objects: buildings }));
  assert.equal(response.status, 503);
  assert.ok(requests.length > 0);
  const { messages } = JSON.parse(requests[0]);
  const { mappedFacilities, selectedDistrictRisks } = JSON.parse(messages[1].content);
  assert.ok(mappedFacilities.selectedDistrict.hospital > 0);
  assert.equal(selectedDistrictRisks.water, "critical");
  const branch = mappedFacilities.affectedUtilityBranches.find(
    (item: { network: string; districtId: string }) => item.network === "water" && item.districtId === districtId,
  );
  assert.equal(branch.risk, "critical");
  assert.ok(branch.facilities.hospital >= mappedFacilities.selectedDistrict.hospital);
});

test("parser rejects empty input and accepts missing fields in a provider response", async t => {
  assert.equal((await parse(request({ lang: "ru", text: "  " }))).status, 400);
  const draft = { districtId: null, type: "school", people: 120, floors: null };
  const provider = t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, opts?: RequestInit) => {
    assert.ok(String(url).endsWith("/api/chat"));
    const args = JSON.parse(String(opts?.body));
    assert.equal(args.think, false);
    assert.equal(args.stream, false);
    assert.equal(args.format.type, "object");
    return Response.json({ model: "test", done: true, message: { content: JSON.stringify(draft) } });
  });
  const response = await parse(request({ lang: "ru", text: "Школа на 120 учеников" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ...draft, model: "test" });
  assert.equal(provider.mock.callCount(), 1);
});

test("an invalid provider response is retried once and then reported as unavailable", async t => {
  const provider = t.mock.method(globalThis, "fetch", async () => {
    return Response.json({ done: true, message: { content: "{}" } });
  });
  const res = await analyze(request(plan));
  assert.equal(provider.mock.callCount(), 2);
  assert.equal(res.status, 503);
});

test("the Center housing schema rules out both incorrect bottleneck combinations reported by Qwen", async t => {
  Object.assign(process.env, cloudEnv);
  const fixture = "English test fixture.";
  function centerReport(water: "critical" | "high", electricity: "critical" | "high") {
    return {
      summary: fixture,
      bottlenecks: [
        { network: "transport", severity: "critical", explanation: fixture },
        { network: "water", severity: water, explanation: fixture },
        { network: "electricity", severity: electricity, explanation: fixture },
      ],
      measures: [{ measureId: "road_capacity", amount: 300, reason: fixture }],
    };
  }
  const first = centerReport("critical", "high");
  const second = centerReport("critical", "critical");
  const correct = centerReport("high", "high");
  const requests: { url: string; body: string }[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(url), body: String(init?.body) });
    if (String(url) === localEndpoint) {
      const content = JSON.stringify(requests.length === 1 ? first : second);
      return Response.json({ model: "local-test", done: true, message: { content } });
    }
    return Response.json({ model: "cloud-test", choices: [{ message: { content: JSON.stringify(correct) } }] });
  });

  const res = await analyze(request({ ...plan, districtId: "center", lang: "en" }));
  assert.equal(res.status, 200);
  assert.deepEqual(requests.map(r => r.url), [localEndpoint, localEndpoint, cloudEndpoint]);
  const initial = JSON.parse(requests[0].body);
  const schema = z.fromJSONSchema(initial.format);
  assert.equal(schema.safeParse(first).success, false);
  assert.equal(schema.safeParse(second).success, false);
  assert.equal(schema.safeParse(centerReport("high", "critical")).success, false);
  assert.equal(schema.safeParse(correct).success, true);
  const facts = JSON.parse(initial.messages[1].content);
  const mapped = facts.mappedFacilities;
  assert.deepEqual(mapped.selectedDistrict, facilitiesByDistrict.center);
  const branches: Array<{ network: string; districtId: string; facilities: unknown }> = mapped.affectedUtilityBranches;
  assert.deepEqual(branches.find(b => b.network === "water" && b.districtId === "center")?.facilities,
    facilitiesByDistrict.center);
  assert.deepEqual(branches.find(b => b.network === "electricity" && b.districtId === "left_bank")?.facilities,
    countServedFacilities(districtIds));
  assert.ok(branches.every(b => b.districtId !== "tasboget"));
  assert.deepEqual(facts.selectedDistrictRisks, {
    transport: "critical", water: "high", electricity: "high",
  });
  assert.deepEqual(facts.socialNeeds, {
    residents: 1200, schoolPlacesRequired: 216, kindergartenPlacesRequired: 120,
    schoolPlacesPlanned: 0, schoolPlacesBalance: -216,
  });
  assert.deepEqual(facts.forecast, {
    horizonYears: 30, syntheticAnnualGrowth: { transport: 0.03, water: 0.02, electricity: 0.04 },
    yearsUntilCritical: {
      transport: { withoutPlan: 1, withPlan: 0 }, water: { withoutPlan: 12, withPlan: 9 },
      electricity: { withoutPlan: 4, withPlan: 2 },
    },
  });
  const result: AnalysisResponse = await res.json();
  assert.deepEqual(result.report, correct);
  assert.equal(result.rounds.length, 1);
  assert.equal(result.afterMeasures.transport.risk, "high");
  assert.equal(result.afterMeasures.water.risk, "high");
  assert.equal(result.afterMeasures.electricity.risk, "high");
});

test("an all-normal district allows an empty bottleneck list and forbids invented bottlenecks", async t => {
  const output = { ...report(), bottlenecks: [], measures: [] };
  let format = "";
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    format = JSON.stringify(JSON.parse(String(init?.body)).format);
    return Response.json({ model: "test", done: true, message: { content: JSON.stringify(output) } });
  });
  const res = await analyze(request({ ...plan, districtId: "left_bank" }));
  assert.equal(res.status, 200);
  const schema = z.fromJSONSchema(JSON.parse(format));
  assert.equal(schema.safeParse(output).success, true);
  assert.equal(schema.safeParse({ ...output, bottlenecks: report().bottlenecks }).success, false);
  const result: AnalysisResponse = await res.json();
  assert.deepEqual(result.report.bottlenecks, []);
  assert.equal(result.rounds.length, 1);
});

test("analysis corrects inconsistent risk and recomputes the effect of a clamped measure", async t => {
  const marker = "Тест";
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    requests++;
    const body = JSON.parse(String(init?.body));
    const facts = JSON.parse(body.messages[1].content);
    assert.equal(facts.loads.water.risk, "critical");
    assert.equal(facts.ranking, undefined);
    if (requests === 2) assert.match(body.messages[0].content, /Correct the previous attempt/);
    const content = JSON.stringify({
      summary: marker,
      bottlenecks: [{ network: "water", severity: requests === 1 ? "normal" : "critical", explanation: marker }],
      measures: [{ measureId: "water_main", amount: 99999, reason: marker }],
    });
    return Response.json({ done: true, model: "test", message: { content } });
  });
  const response = await analyze(request(plan));
  assert.equal(response.status, 200);
  assert.equal(requests, 2);
  const result = await response.json();
  assert.equal(result.report.measures[0].amount, 1500);
  assert.equal(result.afterMeasures.water.risk, "normal");
  assert.equal(result.afterMeasures.water.load.toFixed(1), "63.6");
  assert.equal(result.model, "test");
});

test("a connection failure switches directly to the cloud, which must pass the same report checks", async t => {
  Object.assign(process.env, cloudEnv);
  const endpoints: string[] = [];
  const bodies: string[] = [];
  const headers: Headers[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    endpoints.push(String(url));
    bodies.push(String(init?.body));
    headers.push(new Headers(init?.headers));
    if (String(url) === localEndpoint) throw new TypeError("Connection refused");
    const content = JSON.stringify(report(endpoints.length === 2 ? "normal" : "critical"));
    return Response.json({ model: "cloud-actual", choices: [{ finish_reason: "stop", message: { content } }] });
  });

  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  assert.deepEqual(endpoints, [localEndpoint, cloudEndpoint, cloudEndpoint]);
  const [local, cloud, corrected] = bodies.map(body => JSON.parse(body));
  assert.equal(local.options.num_predict, 2048);
  assert.equal(headers[0].get("authorization"), "Bearer test-only-local-key");
  assert.equal(headers[1].get("authorization"), "Bearer test-only-cloud-key");
  assert.deepEqual(cloud.messages, local.messages);
  assert.deepEqual(cloud.response_format, { type: "json_object" });
  assert.equal(cloud.temperature, 0);
  assert.equal(cloud.max_tokens, 2048);
  assert.equal(cloud.model, cloudEnv.AI_FALLBACK_MODEL);
  assert.match(JSON.stringify(corrected.messages), /severity/i);
  assert.notDeepEqual(corrected.messages, cloud.messages);
  const result = await res.json();
  assert.equal(result.provider, "cloud");
  assert.equal(result.model, "cloud-actual");
  assert.equal(result.report.measures[0].amount, 1500);
  assert.equal(result.afterMeasures.water.risk, "normal");
});

test("an Ollama length stop triggers a concise retry even when the partial JSON happens to validate", async t => {
  Object.assign(process.env, cloudEnv);
  const endpoints: string[] = [];
  const prompts: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    endpoints.push(String(url));
    const body = JSON.parse(String(init?.body));
    prompts.push(body.messages.map((message: { content: string }) => message.content).join("\n"));
    return Response.json({
      done: true, done_reason: prompts.length === 1 ? "length" : "stop", model: "local-actual",
      message: { content: JSON.stringify(report()) },
    });
  });

  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  assert.deepEqual(endpoints, [localEndpoint, localEndpoint]);
  assert.notEqual(prompts[0], prompts[1]);
  assert.match(prompts[1], /cut off|truncat/i);
  assert.match(prompts[1], /short sentences/i);
  const result = await res.json();
  assert.equal(result.provider, "local");
  assert.equal(result.model, "local-actual");
});

test("repeated cloud truncation after a local outage returns only ai_unavailable", async t => {
  Object.assign(process.env, cloudEnv);
  const endpoints: string[] = [];
  const prompts: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    endpoints.push(String(url));
    if (String(url) === localEndpoint) throw new TypeError("Connection refused");
    prompts.push(JSON.parse(String(init?.body)).messages[0].content);
    return Response.json({
      model: "cloud-actual", choices: [{ finish_reason: "length", message: { content: JSON.stringify(report()) } }],
    });
  });
  const res = await analyze(request(plan));
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "ai_unavailable" });
  assert.deepEqual(endpoints, [localEndpoint, cloudEndpoint, cloudEndpoint]);
  assert.notEqual(prompts[0], prompts[1]);
  assert.match(prompts[1], /cut off|truncat/i);
});

test("loss of both connections returns the outage contract after trying the configured fallback", async t => {
  Object.assign(process.env, cloudEnv);
  const endpoints: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    endpoints.push(String(url));
    throw new TypeError("Connection refused");
  });
  const res = await analyze(request(plan));
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "ai_unavailable" });
  assert.equal(endpoints[0], localEndpoint);
  const fallbackAttempts = endpoints.slice(1);
  assert.ok(fallbackAttempts.length >= 1 && fallbackAttempts.length <= 2);
  assert.ok(fallbackAttempts.every(url => url === cloudEndpoint));
});

test("each fallback setting is required before any request can reach the cloud", async t => {
  const endpoints: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL) => {
    endpoints.push(String(url));
    throw new TypeError("Connection refused");
  });
  for (const key of Object.keys(cloudEnv)) {
    Object.assign(process.env, cloudEnv);
    process.env[key] = "";
    endpoints.length = 0;
    const res = await analyze(request(plan));
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "ai_unavailable" });
    assert.deepEqual([...new Set(endpoints)], [localEndpoint], key);
  }
});

test("a verified load of exactly 90 percent ends the analysis after the first round", async t => {
  const provider = t.mock.method(globalThis, "fetch", async () => waterReport("water_main", 300));
  const largerPlan = { ...plan, objects: [{ ...plan.objects[0], people: 2000 }] };
  const res = await analyze(request(largerPlan));
  assert.equal(res.status, 200);
  const result: AnalysisResponse = await res.json();
  assert.equal(provider.mock.callCount(), 1);
  assert.equal(result.rounds.length, 1);
  assert.deepEqual(result.rounds[0].afterMeasures.water, { load: 90, risk: "high" });
  assert.deepEqual(result.rounds[0].afterMeasures, result.afterMeasures);
  assert.deepEqual(result.rounds[0].measures, result.report.measures);
});

test("refinement uses the verified round and replaces its measures before recalculating", async t => {
  const inputs: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    inputs.push(JSON.parse(String(init?.body)).messages[1].content);
    return inputs.length === 1
      ? waterReport("water_saving", 99999, "initial")
      : waterReport("water_main", 1, "refined");
  });
  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  const result: AnalysisResponse = await res.json();
  assert.equal(inputs.length, 2);
  assert.equal(result.rounds.length, 2);
  const [first, final] = result.rounds;
  const refinement = JSON.parse(inputs[1]);
  assert.equal(first.measures[0].amount, 20);
  assert.deepEqual(first.afterMeasures.water, { load: 2942 * 100 / 3200, risk: "critical" });
  assert.deepEqual(refinement.previousRound, first);
  assert.equal(refinement.measureCatalog.water_main.min, 200);
  assert.equal(refinement.measureCatalog.water_main.max, 1500);
  assert.deepEqual(refinement.loads, JSON.parse(inputs[0]).loads);
  assert.deepEqual(refinement.loadsAtCatalogLimits.water, { load: 2942 * 100 / 4700, risk: "normal" });
  assert.equal(final.measures.length, 1);
  assert.equal(final.measures[0].measureId, "water_main");
  assert.equal(final.measures[0].amount, 200);
  assert.deepEqual(final.afterMeasures.water, { load: 2990 * 100 / 3400, risk: "high" });
  assert.deepEqual(result.afterMeasures, final.afterMeasures);
  assert.deepEqual(result.report.measures, final.measures);
  assert.deepEqual(result.measureEstimate, { costMillionKzt: 30, leadMonths: 6 });
  assert.equal(result.model, "refined");
});

test("critical water load remains visible after the two-refinement limit", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => waterReport("water_saving", ++calls * 5));
  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  const result: AnalysisResponse = await res.json();
  assert.equal(calls, 3);
  assert.equal(result.rounds.length, 3);
  for (const [index, round] of result.rounds.entries()) {
    const percent = (index + 1) * 5;
    assert.equal(round.measures[0].amount, percent);
    const expected = (2750 + 240 * (100 - percent) / 100) * 100 / 3200;
    assert.deepEqual(round.afterMeasures.water, { load: expected, risk: "critical" });
  }
  assert.deepEqual(result.report.measures, result.rounds[2].measures);
  assert.deepEqual(result.afterMeasures, result.rounds[2].afterMeasures);
});

test("a first report taking sixty seconds returns its verified round without starting refinement", async t => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const provider = t.mock.method(globalThis, "fetch", async () => {
    now += 60000;
    return waterReport("water_saving", 5);
  });
  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  const result: AnalysisResponse = await res.json();
  assert.equal(provider.mock.callCount(), 1);
  assert.equal(result.rounds.length, 1);
  assert.equal(result.afterMeasures.water.risk, "critical");
});

test("cancelling an in-flight refinement stops provider attempts", async t => {
  const controller = new AbortController();
  let calls = 0;
  let refinementSignal: AbortSignal | null | undefined;
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    if (++calls === 2) {
      refinementSignal = init?.signal;
      controller.abort();
      throw controller.signal.reason;
    }
    return waterReport("water_saving", 5);
  });
  const res = await analyze(new Request(request(plan), { signal: controller.signal }));
  assert.equal(calls, 2);
  assert.equal(refinementSignal?.aborted, true);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "ai_unavailable" });
});

test("numeric sentences are removed from model prose so it cannot contradict the calculator", () => {
  const cleaned = stripNumericProse({
    summary: "Көлік жүктемесі 93,5%-ға жетеді. Бұл қауіпті деңгей.",
    bottlenecks: [{ network: "transport", severity: "critical", explanation: "Жаңа үй көлік ағынын арттырады. Бұл 90% шектен асады." }],
    measures: [{ measureId: "road_capacity", amount: 300, reason: "Көше өткізу қабілеті артады." }],
  });
  assert.equal(cleaned.summary, "Бұл қауіпті деңгей.");
  assert.equal(cleaned.bottlenecks[0].explanation, "Жаңа үй көлік ағынын арттырады.");
  assert.equal(cleaned.measures[0].reason, "Көше өткізу қабілеті артады.");
  assert.equal(cleaned.measures[0].amount, 300);
});

test("a summary made only of numbers is sent back for a words-only retry", async t => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    requests.push(body.messages[0].content);
    const output = report();
    if (requests.length === 1) output.summary = "Су жүктемесі 75% аспайды.";
    return Response.json({ done: true, model: "test", message: { content: JSON.stringify(output) } });
  });
  const res = await analyze(request(plan));
  assert.equal(res.status, 200);
  assert.ok(requests.length >= 2);
  assert.match(requests[1], /words only/);
  const result: AnalysisResponse = await res.json();
  assert.equal(result.report.summary, "Талдау.");
  assert.ok(!/\p{Nd}/u.test(JSON.stringify([result.report.summary, result.report.bottlenecks, result.report.measures.map(m => m.reason)])));
});
