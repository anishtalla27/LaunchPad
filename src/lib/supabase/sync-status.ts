export type PersistenceStatus = "local" | "saving" | "saved" | "sync-paused";

export interface PersistenceSnapshot {
  status: PersistenceStatus;
  lastSavedAt: number;
  error: string | null;
  retryCount: number;
  lastAttemptAt: number;
  nextRetryAt: number | null;
}

let snapshot: PersistenceSnapshot = {
  status: "local",
  lastSavedAt: 0,
  error: null,
  retryCount: 0,
  lastAttemptAt: 0,
  nextRetryAt: null,
};
const listeners = new Set<() => void>();

function emit(next: PersistenceSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function getPersistenceSnapshot(): PersistenceSnapshot {
  return snapshot;
}

export function subscribeToPersistence(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function markPersistenceSaving(options: { resetPaused?: boolean } = {}) {
  if (snapshot.status === "sync-paused" && !options.resetPaused) {
    emit({ ...snapshot, lastAttemptAt: Date.now() });
    return;
  }
  emit({ ...snapshot, status: "saving", error: null, retryCount: 0, lastAttemptAt: Date.now(), nextRetryAt: null });
}

export function markPersistenceRetrying(error: unknown, retryCount: number, delayMs: number) {
  const message = error && typeof error === "object" && "message" in error
    ? String((error as { message?: unknown }).message ?? "")
    : null;
  emit({
    ...snapshot,
    status: snapshot.status === "sync-paused" ? "sync-paused" : "saving",
    error: message || null,
    retryCount,
    lastAttemptAt: Date.now(),
    nextRetryAt: Date.now() + delayMs,
  });
}

export function markPersistenceSaved() {
  if (snapshot.status === "sync-paused") return;
  emit({ status: "saved", lastSavedAt: Date.now(), error: null, retryCount: 0, lastAttemptAt: Date.now(), nextRetryAt: null });
}

export function markPersistenceLocal() {
  emit({ ...snapshot, status: "local", error: null, retryCount: 0, nextRetryAt: null });
}

export function markPersistencePaused(error?: unknown) {
  if (import.meta.env.DEV && error) {
    const diagnostic = error instanceof Error
      ? error.message
      : typeof error === "object"
        ? JSON.stringify(error)
        : String(error);
    console.warn(`LaunchPad cloud sync paused: ${diagnostic}`);
  }
  const message = error && typeof error === "object" && "message" in error
    ? String((error as { message?: unknown }).message ?? "")
    : null;
  emit({ ...snapshot, status: "sync-paused", error: message || null, lastAttemptAt: Date.now(), nextRetryAt: null });
}
