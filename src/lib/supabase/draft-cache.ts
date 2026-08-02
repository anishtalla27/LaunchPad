import { markDraftCachePending } from "@/lib/supabase/cache-meta";
import { storageRemoveItem, storageSetItem } from "@/lib/identity-storage";

export const DRAFT_CACHE_CHANGED_EVENT = "launchpad:draft-cache-changed";

function notify() {
  markDraftCachePending();
  window.dispatchEvent(new CustomEvent(DRAFT_CACHE_CHANGED_EVENT));
}

export function writeDraftCache(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  storageSetItem(key, JSON.stringify(value));
  notify();
}

export function removeDraftCache(key: string) {
  if (typeof window === "undefined") return;
  storageRemoveItem(key);
  notify();
}
