const RETRY_DELAYS_MS = [1000, 4000] as const;

function numericStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const record = error as Record<string, unknown>;
  const value = record.status ?? record.statusCode;
  if (typeof value === "number") return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

export function isTransientPersistenceError(error: unknown): boolean {
  const status = numericStatus(error);
  if (status === 429 || (status !== null && status >= 500)) return true;
  const message = error && typeof error === "object" && "message" in error
    ? String((error as { message?: unknown }).message ?? "")
    : String(error ?? "");
  return /network|fetch|timeout|timed out|temporar|connection|offline|rate limit|too many requests/i.test(message);
}

function wait(delay: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, delay));
}

export interface PersistenceRetryEvent {
  error: unknown;
  retryCount: number;
  delayMs: number;
}

export async function withPersistenceRetry<T>(
  operation: () => Promise<T>,
  onRetry?: (event: PersistenceRetryEvent) => void
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientPersistenceError(error) || attempt === RETRY_DELAYS_MS.length) throw error;
      const delayMs = RETRY_DELAYS_MS[attempt];
      onRetry?.({ error, retryCount: attempt + 1, delayMs });
      await wait(delayMs);
    }
  }
  throw lastError;
}
