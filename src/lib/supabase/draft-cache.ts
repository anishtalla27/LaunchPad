import { markDraftCachePending } from "@/lib/supabase/cache-meta";

export const DRAFT_CACHE_CHANGED_EVENT = "launchpad:draft-cache-changed";

function notify() {
  markDraftCachePending();
  window.dispatchEvent(new CustomEvent(DRAFT_CACHE_CHANGED_EVENT));
}

export function writeDraftCache(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
  notify();
}

export function removeDraftCache(key: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key);
  notify();
}

