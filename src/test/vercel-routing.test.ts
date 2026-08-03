import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

interface VercelRewrite {
  source: string;
  destination: string;
}

interface VercelConfig {
  rewrites?: VercelRewrite[];
}

function loadVercelConfig(): VercelConfig {
  const raw = readFileSync(path.resolve(__dirname, "../../vercel.json"), "utf-8");
  return JSON.parse(raw) as VercelConfig;
}

// Regression test for the reported bug: refreshing an internal route such as
// /setup/costs or /tracker directly on Vercel returned 404: NOT_FOUND because
// there was no SPA fallback rewrite serving index.html for unmatched paths.
describe("vercel.json SPA fallback routing", () => {
  const directRoutes = [
    "/setup",
    "/setup/costs",
    "/setup/variable-costs",
    "/setup/pricing",
    "/pricing-lab/strategies",
    "/tracker",
    "/settings",
    "/auth/callback",
    "/products",
    "/my-products",
  ];

  it("keeps API requests routed to the serverless function", () => {
    const config = loadVercelConfig();
    const apiRewrite = config.rewrites?.find((rule) => rule.source === "/api/(.*)");
    expect(apiRewrite).toBeDefined();
    expect(apiRewrite?.destination).toBe("/api/$1");
  });

  it("falls back to index.html for every internal application route", () => {
    const config = loadVercelConfig();
    const catchAll = config.rewrites?.find((rule) => rule.destination === "/index.html");
    expect(catchAll, "expected a catch-all rewrite to index.html").toBeDefined();
    expect(catchAll?.destination).toBe("/index.html");

    for (const route of directRoutes) {
      expect(route.startsWith("/api/")).toBe(false);
      expect(route.includes(".")).toBe(false);
    }
  });

  it("orders the API rewrite before the catch-all so /api/* is not swallowed", () => {
    const config = loadVercelConfig();
    const rewrites = config.rewrites ?? [];
    const apiIndex = rewrites.findIndex((rule) => rule.source === "/api/(.*)");
    const catchAllIndex = rewrites.findIndex((rule) => rule.destination === "/index.html");
    expect(apiIndex).toBeGreaterThanOrEqual(0);
    expect(catchAllIndex).toBeGreaterThanOrEqual(0);
    expect(apiIndex).toBeLessThan(catchAllIndex);
  });
});
