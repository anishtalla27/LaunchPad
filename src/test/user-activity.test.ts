import { beforeEach, describe, expect, it, vi } from "vitest";
import { setActiveStorageScope } from "@/lib/identity-storage";
import { touchUserActivity } from "@/lib/supabase/user-activity";
import { FakeSupabase } from "@/test/supabase-fake";

describe("owner activity tracking", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useRealTimers();
  });

  it("updates at bootstrap at most once daily for each identity", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-10T12:00:00.000Z"));
    const alice = new FakeSupabase("11111111-1111-4111-8111-111111111111");
    setActiveStorageScope("user:alice");

    await touchUserActivity(alice.asClient());
    const firstTimestamp = alice.tables.get("user_activity")?.[0]?.last_active_at;
    await touchUserActivity(alice.asClient());
    expect(alice.tables.get("user_activity")).toHaveLength(1);
    expect(alice.tables.get("user_activity")?.[0]?.last_active_at).toBe(firstTimestamp);

    vi.setSystemTime(new Date("2026-08-11T12:00:01.000Z"));
    await touchUserActivity(alice.asClient());
    expect(alice.tables.get("user_activity")).toHaveLength(1);
    expect(alice.tables.get("user_activity")?.[0]?.last_active_at).not.toBe(firstTimestamp);

    const bruno = new FakeSupabase("22222222-2222-4222-8222-222222222222");
    setActiveStorageScope("user:bruno");
    await touchUserActivity(bruno.asClient());
    expect(bruno.tables.get("user_activity")?.[0]?.owner_id).toBe(bruno.userId);
  });
});
