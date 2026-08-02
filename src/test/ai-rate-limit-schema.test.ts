import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("AI rate-limit database migration", () => {
  const migration = readFileSync(path.resolve(__dirname, "../../supabase/migrations/202608010001_ai_rate_limits.sql"), "utf8");

  it("keeps counters private and exposes only an authenticated atomic function", () => {
    expect(migration).toContain("alter table public.ai_rate_limits enable row level security");
    expect(migration).toContain("revoke all on public.ai_rate_limits from anon, authenticated, public");
    expect(migration).toContain("security definer");
    expect(migration).toContain("grant execute on function public.consume_ai_rate_limit() to authenticated");
    expect(migration).toContain("for update");
  });

  it("enforces the selected short and daily quotas", () => {
    expect(migration).toContain("cardinality(short_requests) >= 20");
    expect(migration).toContain("cardinality(daily_requests) >= 150");
    expect(migration).toContain("interval '10 minutes'");
    expect(migration).toContain("interval '24 hours'");
  });
});
