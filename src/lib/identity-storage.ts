export const STORAGE_SCOPE_CHANGED_EVENT = "launchpad:storage-scope-changed";

const ACTIVE_SCOPE_KEY = "launchpad_active_cache_scope_v1";
const LEGACY_MIGRATED_KEY = "launchpad_legacy_cache_migrated_v1";
const storageFallback = new Map<string, string>();

export const SCOPED_CACHE_KEYS = [
  "launchpad_app_state_v1",
  "launchpad_saved_products_v1",
  "launchpad_tracker_v1",
  "launchpad_pricing_lab_draft_v1",
  "launchpad_pricing_strategy_draft_v1",
  "launchpad_results_analysis_cache_v1",
  "launchpad_draft_cache_meta_v1",
  "launchpad_tracker_cache_meta_v1",
] as const;

export function rawStorageGetItem(key: string): string | null {
  if (typeof window === "undefined") return storageFallback.get(key) ?? null;
  try {
    return window.localStorage.getItem(key) ?? storageFallback.get(key) ?? null;
  } catch {
    return storageFallback.get(key) ?? null;
  }
}

export function rawStorageSetItem(key: string, value: string): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, value);
      storageFallback.delete(key);
      return;
    } catch {
      // Keep the app usable for this session when storage is blocked or full.
    }
  }
  storageFallback.set(key, value);
}

export function durableStorageSetItem(key: string, value: string): void {
  if (typeof window === "undefined") {
    throw new Error("Browser storage is unavailable.");
  }
  window.localStorage.setItem(key, value);
  storageFallback.delete(key);
}

export function rawStorageRemoveItem(key: string): void {
  storageFallback.delete(key);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // The in-memory copy has still been removed.
  }
}

export function activeStorageScope(): string | null {
  return rawStorageGetItem(ACTIVE_SCOPE_KEY);
}

export function scopedStorageKey(key: string, scope = activeStorageScope()): string {
  return scope ? `${key}::${scope}` : key;
}

export function storageGetItem(key: string): string | null {
  return rawStorageGetItem(scopedStorageKey(key));
}

export function storageSetItem(key: string, value: string) {
  rawStorageSetItem(scopedStorageKey(key), value);
}

export function storageRemoveItem(key: string) {
  rawStorageRemoveItem(scopedStorageKey(key));
}

export function setActiveStorageScope(scope: string, options: { migrateLegacy?: boolean } = {}) {
  if (typeof window === "undefined") return;
  const previous = activeStorageScope();
  if (options.migrateLegacy && !rawStorageGetItem(LEGACY_MIGRATED_KEY)) {
    for (const key of SCOPED_CACHE_KEYS) {
      const legacy = rawStorageGetItem(key);
      const destination = scopedStorageKey(key, scope);
      if (legacy !== null && rawStorageGetItem(destination) === null) {
        rawStorageSetItem(destination, legacy);
      }
    }
    rawStorageSetItem(LEGACY_MIGRATED_KEY, scope);
  }
  rawStorageSetItem(ACTIVE_SCOPE_KEY, scope);
  if (previous !== scope) window.dispatchEvent(new CustomEvent(STORAGE_SCOPE_CHANGED_EVENT));
}

export function clearActiveStorageScope() {
  if (typeof window === "undefined") return;
  rawStorageRemoveItem(ACTIVE_SCOPE_KEY);
  window.dispatchEvent(new CustomEvent(STORAGE_SCOPE_CHANGED_EVENT));
}

export function clearStorageScope(scope: string) {
  const suffix = `::${scope}`;
  const fallbackKeys = Array.from(storageFallback.keys());
  for (const key of fallbackKeys) {
    if (key.endsWith(suffix)) storageFallback.delete(key);
  }

  if (typeof window !== "undefined") {
    const matchingKeys: string[] = [];
    try {
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key?.endsWith(suffix)) matchingKeys.push(key);
      }
      matchingKeys.forEach((key) => window.localStorage.removeItem(key));
    } catch {
      // The in-memory copies are still cleared when storage is unavailable.
    }
  }

  if (activeStorageScope() === scope) clearActiveStorageScope();
}

export function clearAllLaunchpadDeviceData() {
  const isLaunchpadKey = (key: string) => key.startsWith("launchpad_") || key.startsWith("launchpad_");
  const fallbackKeys = Array.from(storageFallback.keys());
  for (const key of fallbackKeys) {
    if (isLaunchpadKey(key)) storageFallback.delete(key);
  }

  if (typeof window === "undefined") return;
  const matchingKeys: string[] = [];
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && isLaunchpadKey(key)) matchingKeys.push(key);
    }
    matchingKeys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Clearing the in-memory fallback still protects this browser session.
  }
  window.dispatchEvent(new CustomEvent(STORAGE_SCOPE_CHANGED_EVENT));
}
