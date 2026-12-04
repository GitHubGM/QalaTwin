import assert from "node:assert/strict";
import test from "node:test";
import { POST as analyze } from "../src/app/api/analysis/route.ts";
import { POST as parse } from "../src/app/api/parse/route.ts";

function request(body: unknown) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const plan = { districtId: "merey", objects: [{ type: "residential", floors: 12, people: 1200 }], lang: "kk" };

test("analysis accepts scenario inputs only and rejects forged calculations", async () => {
  for (const invalid of [
    { ...plan, loads: {} },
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
  t.mock.method(globalThis, "fetch", async () => { throw new Error("Unreachable"); });
  const reports = [
    await analyze(request(plan)),
    await parse(request({ lang: "en", text: "A home for 20 people" })),
  ];
  for (const res of reports) {
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "ai_unavailable" });
  }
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

test("analysis corrects inconsistent risk and recomputes the effect of a clamped measure", async t => {
  const marker = "Тест";
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    requests++;
    const body = JSON.parse(String(init?.body));
    const facts = JSON.parse(body.messages[1].content);
    assert.equal(facts.loads.water.risk, "critical");
    assert.equal(facts.ranking[0].districtId, "left_bank");
    if (requests === 2) assert.match(body.messages[0].content, /Correct the previous attempt/);
    const content = JSON.stringify({
      summary: marker, limitations: marker, locationAdvice: marker,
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
