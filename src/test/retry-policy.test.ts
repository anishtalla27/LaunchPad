import { afterEach, describe, expect, it, vi } from "vitest";
import { isTransientPersistenceError, withPersistenceRetry } from "@/lib/supabase/retry-policy";

describe("persistence retry policy", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("retries transient failures at 1s and 4s, then succeeds without a fourth write", async () => {
    vi.useFakeTimers();
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce({ status: 500, message: "server unavailable" })
      .mockRejectedValueOnce({ status: 429, message: "rate limited" })
      .mockResolvedValue("saved");
    const onRetry = vi.fn();

    const result = withPersistenceRetry(operation, onRetry);
    await vi.advanceTimersByTimeAsync(999);
    expect(operation).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(operation).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4000);

    await expect(result).resolves.toBe("saved");
    expect(operation).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenNthCalledWith(1, expect.objectContaining({ retryCount: 1, delayMs: 1000 }));
    expect(onRetry).toHaveBeenNthCalledWith(2, expect.objectContaining({ retryCount: 2, delayMs: 4000 }));
  });

  it("surfaces permanent authorization and RLS failures immediately", async () => {
    const operation = vi.fn<() => Promise<void>>().mockRejectedValue({ status: 403, message: "row-level security" });

    await expect(withPersistenceRetry(operation)).rejects.toMatchObject({ status: 403 });
    expect(operation).toHaveBeenCalledTimes(1);
    expect(isTransientPersistenceError({ status: 403 })).toBe(false);
    expect(isTransientPersistenceError(new TypeError("Failed to fetch"))).toBe(true);
  });
});
