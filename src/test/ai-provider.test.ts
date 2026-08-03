import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIServiceError } from "@/lib/ai-service-error";

const openRouterMocks = vi.hoisted(() => ({
  askOpenRouterText: vi.fn(),
}));

vi.mock("@/lib/openrouter-ai", () => ({
  askOpenRouterText: openRouterMocks.askOpenRouterText,
}));

import { generateAI } from "@/lib/ai-provider";

describe("generateAI fallback", () => {
  beforeEach(() => {
    openRouterMocks.askOpenRouterText.mockReset();
  });

  it.each([
    "NETWORK_ERROR",
    "REQUEST_TIMEOUT",
    "RATE_LIMITED",
    "MODEL_UNAVAILABLE",
    "SERVICE_UNAVAILABLE",
    "NO_RESPONSE",
  ] as const)("uses the grounded template after %s", async (code) => {
    openRouterMocks.askOpenRouterText.mockRejectedValueOnce(new AIServiceError(code));

    await expect(generateAI({
      messages: [{ role: "user", content: "Build the report" }],
      template: () => "grounded fallback report",
    })).resolves.toEqual({
      text: "grounded fallback report",
      provider: "template",
    });
  });

  it("uses the grounded template even when an upstream error loses its typed identity", async () => {
    openRouterMocks.askOpenRouterText.mockRejectedValueOnce(new Error("unexpected parser bug"));

    await expect(generateAI({
      messages: [{ role: "user", content: "Build the report" }],
      template: () => "grounded fallback report",
    })).resolves.toEqual({
      text: "grounded fallback report",
      provider: "template",
    });
  });
});
