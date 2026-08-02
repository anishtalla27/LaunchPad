export const STORAGE_SCOPE_CHANGED_EVENT = "launchpad:storage-scope-changed";

const ACTIVE_SCOPE_KEY = "launchpad_active_cache_scope_v1";
const LEGACY_MIGRATED_KEY = "launchpad_legacy_cache_migrated_v1";

export const SCOPED_CACHE_KEYS = [
  "priceit_app_state_v1",
  "launchpad_saved_products_v1",
  "priceit_tracker_v1",
  "priceit_pricing_lab_draft_v1",
  "priceit_pricing_strategy_draft_v1",
  "priceit_results_analysis_cache_v1",
  "launchpad_draft_cache_meta_v1",
  "launchpad_tracker_cache_meta_v1",
] as const;

export function activeStorageScope(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_SCOPE_KEY);
}

export function scopedStorageKey(key: string, scope = activeStorageScope()): string {
  return scope ? `${key}::${scope}` : key;
}

export function storageGetItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(scopedStorageKey(key));
}

export function storageSetItem(key: string, value: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(scopedStorageKey(key), value);
}

export function storageRemoveItem(key: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(scopedStorageKey(key));
}

export function setActiveStorageScope(scope: string, options: { migrateLegacy?: boolean } = {}) {
  if (typeof window === "undefined") return;
  const previous = activeStorageScope();
  if (options.migrateLegacy && !window.localStorage.getItem(LEGACY_MIGRATED_KEY)) {
    for (const key of SCOPED_CACHE_KEYS) {
      const legacy = window.localStorage.getItem(key);
      const destination = scopedStorageKey(key, scope);
      if (legacy !== null && window.localStorage.getItem(destination) === null) {
        window.localStorage.setItem(destination, legacy);
      }
    }
    window.localStorage.setItem(LEGACY_MIGRATED_KEY, scope);
  }
  window.localStorage.setItem(ACTIVE_SCOPE_KEY, scope);
  if (previous !== scope) window.dispatchEvent(new CustomEvent(STORAGE_SCOPE_CHANGED_EVENT));
}

export function clearActiveStorageScope() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACTIVE_SCOPE_KEY);
  window.dispatchEvent(new CustomEvent(STORAGE_SCOPE_CHANGED_EVENT));
}
