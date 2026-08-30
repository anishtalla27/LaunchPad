import type { SupabaseClient } from "@supabase/supabase-js";
import { storageGetItem } from "@/lib/identity-storage";
import type { AppState } from "@/context/AppStateContext";
import type { TrackerData } from "@/context/TrackerContext";
import {
  collectActiveProductSidecars,
  readSavedProducts,
} from "@/lib/saved-products";
import { saveDraftRemote, saveProductRemote } from "@/lib/supabase/product-repository";
import { saveTrackerRemote } from "@/lib/supabase/tracker-repository";

export const LOCAL_DATA_MIGRATION_VERSION = 1;
const APP_STATE_KEY = "launchpad_app_state_v1";
const TRACKER_KEY = "launchpad_tracker_v1";

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(storageGetItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function readLocalAppState(): AppState | null {
  return readJson<AppState>(APP_STATE_KEY);
}

export function readLocalTrackerData(): TrackerData {
  const parsed = readJson<Partial<TrackerData>>(TRACKER_KEY) ?? {};
  return {
    inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
    materials: Array.isArray(parsed.materials) ? parsed.materials : [],
    productionRecords: Array.isArray(parsed.productionRecords) ? parsed.productionRecords : [],
    sales: Array.isArray(parsed.sales) ? parsed.sales : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    events: Array.isArray(parsed.events) ? parsed.events : [],
    feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
  };
}

async function checksum(value: unknown): Promise<string> {
  const input = new TextEncoder().encode(JSON.stringify(value));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hasCompletedLocalMigration(client: SupabaseClient): Promise<boolean> {
  const result = await client
    .from("user_data_migrations")
    .select("migration_version")
    .eq("migration_version", LOCAL_DATA_MIGRATION_VERSION)
    .maybeSingle();
  if (result.error) throw result.error;
  return Boolean(result.data);
}

export async function migrateLocalStorageOnce(
  client: SupabaseClient,
  ownerId: string
): Promise<{ migrated: boolean; productCount: number }> {
  if (await hasCompletedLocalMigration(client)) {
    return { migrated: false, productCount: 0 };
  }

  const products = readSavedProducts();
  const appState = readLocalAppState();
  const tracker = readLocalTrackerData();
  const sidecars = collectActiveProductSidecars();
  const payloadChecksum = await checksum({ products, appState, tracker, sidecars });

  for (const product of products) {
    await saveProductRemote(product, client);
  }
  if (appState) await saveDraftRemote(ownerId, appState, sidecars, client);
  await saveTrackerRemote(tracker, client);

  const marker = await client.from("user_data_migrations").upsert({
    migration_version: LOCAL_DATA_MIGRATION_VERSION,
    payload_checksum: payloadChecksum,
    completed_at: new Date().toISOString(),
  }, { onConflict: "owner_id" });
  if (marker.error) throw marker.error;

  return { migrated: true, productCount: products.length };
}
