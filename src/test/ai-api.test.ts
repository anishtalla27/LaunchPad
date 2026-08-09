import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ auth: { getUser: mocks.getUser }, rpc: mocks.rpc })),
}));

import handler from "../../api/ai";

function responseMock() {
  const result = { statusCode: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const response = {
    status(code: number) { result.statusCode = code; return response; },
    json(body: unknown) { result.body = body; return response; },
    setHeader(name: string, value: string) { result.headers[name] = value; return response; },
  } as unknown as VercelResponse;
  return { response, result };
}

function request(authorization?: string): VercelRequest {
  return {
    method: "POST",
    headers: authorization ? { authorization } : {},
    body: { messages: [{ role: "user", content: "Help" }] },
  } as unknown as VercelRequest;
}

describe("AI API authentication and quotas", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.OPENROUTER_API_KEY = "test-openrouter";
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: { allowed: true, limit: 20, remaining: 19 }, error: null });
  });

  it("rejects a missing Supabase token before calling OpenRouter", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { response, result } = responseMock();
    await handler(request(), response);
    expect(result.statusCode).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns quota metadata and never calls OpenRouter when exhausted", async () => {
    mocks.rpc.mockResolvedValue({ data: { allowed: false, limit: 20, remaining: 0, reset_at: new Date(Date.now() + 60_000).toISOString(), window: "10m" }, error: null });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { response, result } = responseMock();
    await handler(request("Bearer valid-token"), response);
    expect(result.statusCode).toBe(429);
    expect(result.headers["Retry-After"]).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forwards an allowed request and reports remaining quota", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "You can do it!" } }] }), { status: 200 }));
    const { response, result } = responseMock();
    await handler(request("Bearer valid-token"), response);
    expect(result.statusCode).toBe(200);
    expect(result.headers["X-RateLimit-Remaining"]).toBe("19");
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("allows one complete results report while capping unexpectedly large requests", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 }));
    const cappedRequest = request("Bearer valid-token");
    cappedRequest.body = { messages: [{ role: "user", content: "Build one report" }], max_tokens: 9_999 };
    const { response } = responseMock();

    await handler(cappedRequest, response);

    const upstreamInit = vi.mocked(globalThis.fetch).mock.calls[0]?.[1];
    const upstreamBody = JSON.parse(String(upstreamInit?.body)) as { max_tokens: number };
    expect(upstreamBody.max_tokens).toBe(3000);
  });

  it("forwards a deterministic seed and disables parallel writes for tool requests", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "Done" } }] }), { status: 200 }));
    const toolRequest = request("Bearer valid-token");
    toolRequest.body = {
      messages: [{ role: "user", content: "Add an expense" }],
      seed: 57721,
      tools: [{ type: "function", function: { name: "add_expense", parameters: { type: "object" } } }],
      tool_choice: "auto",
    };
    const { response } = responseMock();

    await handler(toolRequest, response);

    const upstreamInit = vi.mocked(globalThis.fetch).mock.calls[0]?.[1];
    const upstreamBody = JSON.parse(String(upstreamInit?.body)) as { seed: number; parallel_tool_calls: boolean };
    expect(upstreamBody.seed).toBe(57721);
    expect(upstreamBody.parallel_tool_calls).toBe(false);
  });
});
