import type { SupabaseClient } from "@supabase/supabase-js";
import { storageGetItem, storageSetItem } from "@/lib/identity-storage";

const ACTIVITY_TOUCH_KEY = "launchpad_activity_touch_v1";
const TOUCH_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function touchUserActivity(client: SupabaseClient): Promise<void> {
  const lastTouch = Number(storageGetItem(ACTIVITY_TOUCH_KEY) ?? 0);
  if (Number.isFinite(lastTouch) && Date.now() - lastTouch < TOUCH_INTERVAL_MS) return;
  const { error } = await client.rpc("touch_user_activity");
  if (error) throw error;
  storageSetItem(ACTIVITY_TOUCH_KEY, String(Date.now()));
}
