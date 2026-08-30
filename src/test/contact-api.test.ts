import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactApiRequest, ContactApiResponse } from "../../api/contact";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ from: vi.fn(() => ({ insert: mocks.insert })) })),
}));

import handler from "../../api/contact";

function responseMock() {
  const result = { statusCode: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const response = {
    status(code: number) { result.statusCode = code; return response; },
    json(body: unknown) { result.body = body; return response; },
    setHeader(name: string, value: string) { result.headers[name] = value; return response; },
  } as unknown as ContactApiResponse;
  return { response, result };
}

function request(body: Record<string, unknown>): ContactApiRequest {
  return { method: "POST", headers: { "x-forwarded-host": "www.launchpad143.com" }, body };
}

describe("contact API", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    mocks.insert.mockReset().mockResolvedValue({ error: null });
  });

  it("validates required fields before contacting Supabase", async () => {
    const { response, result } = responseMock();
    await handler(request({ name: "", message: "" }), response);
    expect(result.statusCode).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("silently accepts honeypot submissions without writing a record", async () => {
    const { response, result } = responseMock();
    await handler(request({ name: "Bot", message: "Spam", website: "https://spam.example" }), response);
    expect(result.statusCode).toBe(200);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("writes a validated submission to Supabase", async () => {
    const { response, result } = responseMock();
    await handler(request({
      name: "Jamie",
      email: "jamie@example.com",
      category: "Issue",
      subject: "Button problem",
      message: "The save button did not respond.",
      pageUrl: "https://www.launchpad143.com/terms?source=test",
      website: "",
    }), response);

    expect(result.statusCode).toBe(201);
    expect(mocks.insert).toHaveBeenCalledWith({
      name: "Jamie",
      email: "jamie@example.com",
      category: "Issue",
      subject: "Button problem",
      message: "The save button did not respond.",
      page_url: "https://www.launchpad143.com/terms",
      status: "new",
    });
  });

  it("returns a safe error when Supabase configuration is missing", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    const { response, result } = responseMock();
    await handler(request({ name: "Jamie", message: "Hello", email: "", category: "", subject: "", website: "" }), response);
    expect(result.statusCode).toBe(503);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
