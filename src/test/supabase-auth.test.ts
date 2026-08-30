import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { initializeAnonymousSession } from "@/context/AuthContext";

describe("anonymous Supabase session initialization", () => {
  it("restores an existing browser session without creating another user", async () => {
    const session = { user: { id: "existing-user" } };
    const signInAnonymously = vi.fn();
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        signInAnonymously,
      },
    } as unknown as SupabaseClient;

    await expect(initializeAnonymousSession(client)).resolves.toBe(session);
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent first-visit anonymous sign-ins", async () => {
    const session = { user: { id: "new-user" } };
    const signInAnonymously = vi.fn().mockResolvedValue({ data: { session }, error: null });
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        signInAnonymously,
      },
    } as unknown as SupabaseClient;

    const [first, second] = await Promise.all([
      initializeAnonymousSession(client),
      initializeAnonymousSession(client),
    ]);
    expect(first).toBe(session);
    expect(second).toBe(session);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(signInAnonymously).toHaveBeenCalledWith();
  });
});
