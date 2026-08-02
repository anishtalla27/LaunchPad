export const DRAFT_CACHE_META_KEY = "launchpad_draft_cache_meta_v1";
export const TRACKER_CACHE_META_KEY = "launchpad_tracker_cache_meta_v1";
import { storageGetItem, storageSetItem } from "@/lib/identity-storage";

interface CacheMeta {
  pending: boolean;
  updatedAt: number;
}

function read(key: string): CacheMeta {
  if (typeof window === "undefined") return { pending: false, updatedAt: 0 };
  try {
    const parsed = JSON.parse(storageGetItem(key) ?? "null") as Partial<CacheMeta> | null;
    return {
      pending: parsed?.pending === true,
      updatedAt: typeof parsed?.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return { pending: false, updatedAt: 0 };
  }
}

function write(key: string, pending: boolean) {
  if (typeof window === "undefined") return;
  storageSetItem(key, JSON.stringify({ pending, updatedAt: Date.now() } satisfies CacheMeta));
}

export const readDraftCacheMeta = () => read(DRAFT_CACHE_META_KEY);
export const readTrackerCacheMeta = () => read(TRACKER_CACHE_META_KEY);
export const markDraftCachePending = () => write(DRAFT_CACHE_META_KEY, true);
export const markDraftCacheSynced = () => write(DRAFT_CACHE_META_KEY, false);
export const markTrackerCachePending = () => write(TRACKER_CACHE_META_KEY, true);
export const markTrackerCacheSynced = () => write(TRACKER_CACHE_META_KEY, false);
