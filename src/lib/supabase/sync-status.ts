export type PersistenceStatus = "local" | "saving" | "saved";

interface PersistenceSnapshot {
  status: PersistenceStatus;
  lastSavedAt: number;
}

let snapshot: PersistenceSnapshot = { status: "local", lastSavedAt: 0 };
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

export function markPersistenceSaving() {
  emit({ ...snapshot, status: "saving" });
}

export function markPersistenceSaved() {
  emit({ status: "saved", lastSavedAt: Date.now() });
}

export function markPersistenceLocal() {
  emit({ ...snapshot, status: "local" });
}

