import { cloudFallback, localOllama } from "../../../lib/ai-provider.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { base, model, headers } = localOllama();
  const fallbackConfigured = Boolean(cloudFallback());
  const responseHeaders = { "Cache-Control": "no-store" };
  try {
    const response = await fetch(base + "/api/ps", {
      headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Ollama unavailable");
    const listing = await response.json();
    if (!Array.isArray(listing?.models)) throw new Error("Invalid model listing");
    // Ollama adds the latest tag when the configured model name omits it.
    const tag = model.replace(/:latest$/, "");
    const matches = (name: unknown) => typeof name === "string" && name.replace(/:latest$/, "") === tag;
    const modelLoaded = listing.models.some((row: { name?: string; model?: string } | null) =>
      matches(row?.name) || matches(row?.model));
    return Response.json({ ok: true, ollama: "up", modelLoaded, fallbackConfigured }, { headers: responseHeaders });
  } catch {
    return Response.json({ ok: false, ollama: "down", modelLoaded: false, fallbackConfigured },
      { status: 503, headers: responseHeaders });
  }
}
