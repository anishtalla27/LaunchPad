import { useSyncExternalStore } from "react";
import {
  getPersistenceSnapshot,
  subscribeToPersistence,
} from "@/lib/supabase/sync-status";

export function SaveStatus() {
  const snapshot = useSyncExternalStore(
    subscribeToPersistence,
    getPersistenceSnapshot,
    getPersistenceSnapshot
  );
  const label = snapshot.status === "saving"
    ? "Saving…"
    : snapshot.status === "saved"
      ? "Saved ✓"
      : "Saved on this device";

  return (
    <p className="text-center text-[11px] text-[#71939B] mt-2 select-none transition-all duration-300">
      {label}
    </p>
  );
}
